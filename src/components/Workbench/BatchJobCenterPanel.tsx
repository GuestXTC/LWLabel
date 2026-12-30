import { useRef, useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { isGroup, type LabelObject } from "@lwlabel/core/types/Group";
import {
  planBatchSequence, buildSeparatorZpl, findDatasetErrorRows, composePrintCenterZpl,
  createBatchPackage, parseBatchPackage, applyReprintSerialToZpl,
  BatchQueueController, executeWithFailurePolicy, executePostPrintActions,
  type FailurePolicy, type PostPrintAction, type PostPrintExecutor,
  ZPL_PAUSE_PRINTER_CMD, ZPL_RESUME_PRINTER_CMD,
} from "@lwlabel/core/lib/audit155/batchAndJobs";
import { runScriptWithPolicy } from "@lwlabel/core/lib/audit155/scriptLibrary";
import { loadPrintHistory } from "../../lib/reprintHistory";
import { useWorkbenchHighlightStore } from "../../store/workbenchHighlightStore";
import { SectionCard, Row, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";
import { downloadTextFile, parseDatasetText, leafProps, objectContent } from "./workbenchDownload";
import { useWorkbenchPersisted } from "./useWorkbenchPersisted";

const EMPTY_OBJECTS: LabelObject[] = [];
const TABS = [
  { id: "batchPlan", label: "批次封条与出错定位" },
  { id: "previewMulti", label: "预览缩放与并排查看" },
  { id: "printCenter", label: "打印中心 (Print Center)" },
  { id: "batchPkg", label: "Batch Maker 打印包" },
  { id: "reprintHist", label: "历史选择性重印" },
  { id: "queueCtrl", label: "队列控制与失败策略" },
];

const SAMPLE_DATA = '[{"SN":"SN001","客户":"甲公司","重量":"24"},{"SN":"SN002","客户":"甲公司","重量":"30"},{"SN":"SN003","客户":"乙公司","重量":"22"}]';

function MiniLabelSvg({ widthMm, heightMm, objects, dpmm, zoom }: { widthMm: number; heightMm: number; objects: readonly LabelObject[]; dpmm: number; zoom: number }) {
  const scalePx = 3.2 * (zoom / 100);
  const w = Math.max(40, widthMm * scalePx);
  const h = Math.max(30, heightMm * scalePx);
  return (
    <svg width={w} height={h} viewBox={`0 0 ${widthMm} ${heightMm}`} className="rounded border border-border bg-white shadow-sm block" style={{ minWidth: w, minHeight: h }}>
      {objects.map((o) => {
        if (isGroup(o) || o.visible === false || o.includeInExport === false) return null;
        const p = leafProps(o);
        const xMm = o.x / dpmm;
        const yMm = o.y / dpmm;
        const wDots = typeof p["width"] === "number" ? Number(p["width"]) : Number(p["fontHeight"] ?? 24) * Math.max(2, objectContent(o).length * 0.65);
        const hDots = typeof p["height"] === "number" ? Number(p["height"]) : Number(p["fontHeight"] ?? 24);
        const wMm = Math.max(2, wDots / dpmm);
        const hMm = Math.max(2, hDots / dpmm);
        const col = typeof p["color"] === "string" ? p["color"] : "#111827";
        const ot: string = o.type;
        if (ot !== "text" && (ot === "box" || ot.includes("code") || ot === "qrcode" || ot === "datamatrix" || ot === "aztec" || ot === "pdf417")) {
          return (
            <g key={o.id} transform={`rotate(${o.rotation || 0} ${xMm} ${yMm})`}>
              <rect x={xMm} y={yMm} width={wMm} height={hMm} fill={ot.includes("code") || ot === "qrcode" ? "#e5e7eb" : "none"} stroke="#111827" strokeWidth={0.5} />
              <text x={xMm + 0.6} y={yMm + hMm / 2} fontSize={Math.min(4, hMm * 0.5)} fill="#111827">{objectContent(o).slice(0, 12)}</text>
            </g>
          );
        }
        if (o.type === "line") {
          return <line key={o.id} x1={xMm} y1={yMm} x2={xMm + wMm} y2={yMm} stroke="#111827" strokeWidth={0.5} />;
        }
        return (
          <text key={o.id} x={xMm} y={yMm + hMm * 0.8} fontSize={Math.max(2, hDots / dpmm * 0.8)} fill={col}>
            {objectContent(o).slice(0, 24)}
          </text>
        );
      })}
    </svg>
  );
}

export function BatchJobCenterPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const label = useLabelStore((s) => s.label);
  const pages = useLabelStore((s) => s.pages);
  const currentPageIndex = useLabelStore((s) => s.currentPageIndex);
  const setErrorObjectIds = useWorkbenchHighlightStore((s) => s.setErrorObjectIds);

  const objects = pages[currentPageIndex]?.objects ?? EMPTY_OBJECTS;
  const dpmm = label.dpmm || 8;

  const [rawData, setRawData] = useState(SAMPLE_DATA);
  const [triggerMode, setTriggerMode] = useState<"byField" | "everyN">("byField");
  const [batchField, setBatchField] = useState("客户");
  const [everyN, setEveryN] = useState(2);
  const [insHeader, setInsHeader] = useState(true);
  const [insFooter, setInsFooter] = useState(false);
  const [insBetween, setInsBetween] = useState(true);
  const [cutBetween, setCutBetween] = useState(true);
  const [reqField, setReqField] = useState("SN");
  const [jumpRow, setJumpRow] = useState<number | null>(null);

  const parsed = parseDatasetText(rawData);
  const plan = planBatchSequence(parsed.rows, {
    triggerMode, batchField, everyN,
    insertHeader: insHeader, insertFooter: insFooter, insertBetween: insBetween, cutBetween,
  });
  const separators = plan.filter((p) => p.kind !== "record");
  const errors = findDatasetErrorRows(parsed.rows, { requiredFields: reqField.trim() ? [reqField.trim()] : [] });

  const [zoom, setZoom] = useState(120);
  const [previewRecordIdx, setPreviewRecordIdx] = useState(0);

  interface PrintCenterItem { id: string; label: string; enabled: boolean; copies: number; zpl: string }
  const defaultCenterItems: PrintCenterItem[] = pages.map((p, idx) => ({
    id: `pg_${idx}`,
    label: `模板页 ${idx + 1}（${(p.objects ?? EMPTY_OBJECTS).length} 个对象）`,
    enabled: true,
    copies: 1,
    zpl: `^XA^PW${Math.round(label.widthMm * dpmm)}^LL${Math.round(label.heightMm * dpmm)}^FO30,30^A0N,32,32^FDPage ${idx + 1} - LWLabel^FS^XZ`,
  }));
  const [centerItems, setCenterItems] = useState<PrintCenterItem[]>(defaultCenterItems.length > 0 ? defaultCenterItems : [{ id: "demo", label: "示例标签", enabled: true, copies: 1, zpl: "^XA^FO20,20^FDLWLabel^FS^XZ" }]);
  const mergedCenterZpl = composePrintCenterZpl(centerItems.filter((i) => i.enabled).map((i) => ({ id: i.id, name: i.label, enabled: i.enabled, copies: i.copies, zpl: i.zpl })));

  const [pkgName, setPkgName] = useState("生产批次打印包");
  const [pkgMsg, setPkgMsg] = useState("");

  const history = loadPrintHistory();
  const [selectedJobs, setSelectedJobs] = useState<string[]>([]);
  const [reprintMode, setReprintMode] = useState<"keep" | "increment">("keep");
  const [reprintResult, setReprintResult] = useState("");

  const ctrlRef = useRef<BatchQueueController | null>(null);
  const getCtrl = () => {
    if (!ctrlRef.current) ctrlRef.current = new BatchQueueController();
    return ctrlRef.current;
  };
  const [queueState, setQueueState] = useState({ status: "idle", done: 0, total: 5 });
  const [failPolicy, setFailPolicy] = useState<FailurePolicy>("retryThenSkip");
  const [failIndexText, setFailIndexText] = useState("2");
  const [postWebhook, setPostWebhook] = useState("");
  const [postBeep, setPostBeep] = useState(true);
  const [postLog, setPostLog] = useState<string[]>([]);
  const [queueRunning, setQueueRunning] = useState(false);
  const [storedQueueLog] = useWorkbenchPersisted<string[]>("batch.queue.lastRun", []);
  void storedQueueLog;

  const jumpToError = (rowNumber: number) => {
    setJumpRow(rowNumber);
    const matched = new Set<string>();
    const targetRow = parsed.rows[rowNumber - 1];
    for (const o of objects) {
      if (isGroup(o)) continue;
      const c = objectContent(o);
      if (!targetRow || c === "" || c === targetRow[reqField] || Object.values(targetRow).includes(c)) matched.add(o.id);
    }
    setErrorObjectIds(Array.from(matched));
  };

  const runSimulatedQueue = async () => {
    const ctrl = getCtrl();
    ctrl.cancel();
    ctrl.start();
    setQueueRunning(true);
    const failIdxs = new Set(failIndexText.split(/[,，\s]+/).map((x) => Number(x)).filter((n) => Number.isInteger(n) && n >= 1));
    const total = 5;
    let done = 0;
    const refresh = () => setQueueState({ status: ctrl.state, done, total });
    refresh();
    const res = await executeWithFailurePolicy(total, async (itemIndex) => {
      const proceed = await ctrl.beforeNextItem();
      if (!proceed) throw new Error("作业已取消");
      await new Promise((r) => setTimeout(r, 180));
      done = itemIndex;
      refresh();
      if (failIdxs.has(itemIndex)) throw new Error(`第 ${itemIndex} 张模拟打印故障`);
    }, failPolicy, 2, ctrl);
    ctrl.markCompleted();
    refresh();
    setQueueRunning(false);
    const actions: PostPrintAction[] = [];
    if (postBeep) actions.push({ id: "beep", type: "beep", times: 2 });
    if (postWebhook.trim()) actions.push({ id: "hook", type: "webhook", url: postWebhook.trim() });
    const executor: PostPrintExecutor = {
      beep: (n) => {
        try {
          const Ctor = (window as unknown as { AudioContext?: typeof AudioContext }).AudioContext;
          if (Ctor) {
            const ctx = new Ctor();
            for (let i = 0; i < n; i++) {
              const osc = ctx.createOscillator();
              const gain = ctx.createGain();
              osc.connect(gain);
              gain.connect(ctx.destination);
              gain.gain.value = 0.08;
              osc.frequency.value = 880;
              osc.start(ctx.currentTime + i * 0.2);
              osc.stop(ctx.currentTime + i * 0.2 + 0.12);
            }
          }
        } catch {
          // audio unavailable
        }
      },
      webhook: async (url, method) => {
        const u = new URL(url);
        if (u.protocol !== "https:" && u.hostname !== "localhost" && u.hostname !== "127.0.0.1") throw new Error("仅允许 https 或本机地址");
        await fetch(u.toString(), { method, body: JSON.stringify({ document: "LWLabel 批次", completed: done }), headers: { "Content-Type": "application/json" } });
      },
      downloadResult: (filename, content) => downloadTextFile(filename, content),
      runScript: (src) => { runScriptWithPolicy(src, {}); },
      closeDocument: () => setPostLog((prev) => [...prev, "已执行关闭文档动作回调"]),
      copyText: () => undefined,
    };
    const postRes = await executePostPrintActions(actions, { documentName: "模拟批次", jobCount: done }, executor);
    setPostLog([
      `完成 ${res.succeeded} 张，跳过 ${res.skipped} 张，是否中止：${res.aborted ? "是" : "否"}`,
      ...res.reports.filter((r) => !r.ok).map((r) => `失败项 #${r.index}：${r.error}`),
      ...postRes.okIds.map((id) => `完成后动作 ${id}: 成功`),
      ...postRes.failed.map((f) => `完成后动作 ${f.id}: 失败 (${f.error})`),
    ]);
  };

  return (
    <div className="space-y-4">
      <SubTabBar tabs={TABS} active={subTab} onChange={onSubTabChange} />

      {subTab === "batchPlan" ? (
        <>
          <SectionCard
            title="批次分隔标记与头尾封条 (#348 / #349)"
            desc="按指定字段值变化或固定张数切分批次，在批次之间插入分页/切刀分隔标签，并可在整批首尾插入封条标签。"
            right={<Badge tone="ok">共 {plan.filter((p) => p.kind === "record").length} 张数据 + {separators.length} 张封条/分隔</Badge>}
          >
            <Row label="批次划分方式">
              <SelectField value={triggerMode} onChange={(v) => setTriggerMode(v as "byField" | "everyN")} options={[
                { value: "byField", label: "指定字段值变化时切批" },
                { value: "everyN", label: "每固定 N 张切批" },
              ]} />
            </Row>
            {triggerMode === "byField"
              ? <TextField label="分组字段名" value={batchField} onChange={setBatchField} placeholder="如 客户 / 订单号" />
              : <Row label="每批张数"><NumField label="N" min={1} max={10000} value={everyN} onChange={setEveryN} suffix="张" /></Row>}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-2">
              <SwitchRow label="插入整批头封条" checked={insHeader} onChange={setInsHeader} />
              <SwitchRow label="插入整批尾封条" checked={insFooter} onChange={setInsFooter} />
              <SwitchRow label="插入批次间分隔标签" checked={insBetween} onChange={setInsBetween} />
              <SwitchRow label="批次分隔后触发切刀标记" checked={cutBetween} onChange={setCutBetween} />
            </div>
            <label className="block text-xs text-muted space-y-1">
              <span>数据集（支持 JSON 数组或带表头 CSV / 制表符文本）</span>
              <textarea value={rawData} onChange={(e) => setRawData(e.target.value)} rows={4} className="w-full rounded-md border border-border bg-surface-2 px-2.5 py-2 font-mono text-xs text-text focus:border-accent focus:outline-none" />
            </label>
            {parsed.error ? <p className="text-xs text-red-500">数据解析失败：{parsed.error}</p> : null}
            <CodePreview value={separators.length > 0 ? buildSeparatorZpl({ widthMm: label.widthMm, heightMm: label.heightMm, dpmm }, separators[0]?.textLines ?? []) : "未开启任何封条/分隔选项"} />
          </SectionCard>

          <SectionCard title="出错记录一键跳转与画布红框定位 (#353)" desc="对必填字段与格式进行逐行扫描，点击出错行立即高亮列表对应记录，并在标签画布中以红色虚线框标出关联对象（关闭工作台即可查看）。">
            <Row label="必填校验字段名">
              <TextField value={reqField} onChange={setReqField} placeholder="字段名（如 SN）" />
            </Row>
            {errors.length === 0 ? (
              <p className="text-xs text-emerald-600">未发现必填项缺失或超限行，全部 {parsed.rows.length} 行数据合法。</p>
            ) : (
              <div className="space-y-1.5 max-h-48 overflow-y-auto">
                {errors.map((er, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => jumpToError(er.rowNumber)}
                    className={`w-full text-left rounded-lg border px-3 py-2 text-xs transition-colors ${jumpRow === er.rowNumber ? "border-accent bg-accent/10" : "border-border bg-surface-2 hover:border-accent"}`}
                  >
                    <div className="font-semibold text-red-500">第 {er.rowNumber} 行出错 · 点击定位</div>
                    <div className="text-muted mt-0.5">{er.issues.join("；")}</div>
                  </button>
                ))}
              </div>
            )}
            <div className="flex justify-end gap-2">
              <ActionBtn onClick={() => { setJumpRow(null); setErrorObjectIds([]); }}>清除画布红框高亮</ActionBtn>
            </div>
          </SectionCard>
        </>
      ) : null}

      {subTab === "previewMulti" ? (
        <SectionCard
          title="预览缩放与并排对比 (#351)"
          desc="支持 25%–400% 自由缩放、原稿与数据预览并排对照；右侧实时带入所选数据记录的字段内容，便于批量打印前核对版式。"
        >
          <Row label="预览缩放倍率">
            <div className="flex items-center gap-3">
              <input type="range" min={25} max={400} step={5} value={zoom} onChange={(e) => setZoom(Number(e.target.value))} className="w-40 accent-current" />
              <NumField label="" min={25} max={400} value={zoom} onChange={setZoom} suffix="%" />
            </div>
          </Row>
          <Row label="右侧对比数据源记录">
            <SelectField
              value={String(Math.min(previewRecordIdx, Math.max(0, parsed.rows.length - 1)))}
              onChange={(v) => setPreviewRecordIdx(Number(v))}
              options={parsed.rows.length > 0 ? parsed.rows.map((r, i) => ({ value: String(i), label: `记录 #${i + 1}（${Object.values(r)[0] ?? ""}）` })) : [{ value: "0", label: "设计原稿" }]}
            />
          </Row>
          <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
            <div className="rounded-xl border border-border p-3 bg-surface-2/30 space-y-2 overflow-auto">
              <div className="text-xs font-semibold text-text">左侧：模板原稿（1:1 设计态）</div>
              <MiniLabelSvg widthMm={label.widthMm} heightMm={label.heightMm} objects={objects} dpmm={dpmm} zoom={zoom} />
            </div>
            <div className="rounded-xl border border-border p-3 bg-surface-2/30 space-y-2 overflow-auto">
              <div className="text-xs font-semibold text-text">右侧：记录数据映射预览</div>
              <MiniLabelSvg
                widthMm={label.widthMm}
                heightMm={label.heightMm}
                dpmm={dpmm}
                zoom={zoom}
                objects={objects.map((o, i) => {
                  const row = parsed.rows[previewRecordIdx];
                  if (!row) return o;
                  const vals = Object.values(row);
                  const text = vals[i % Math.max(1, vals.length)] ?? objectContent(o);
                  return { ...o, props: { ...leafProps(o), content: text } } as LabelObject;
                })}
              />
            </div>
          </div>
        </SectionCard>
      ) : null}

      {subTab === "printCenter" ? (
        <SectionCard
          title="打印中心 (Print Center) (#354)"
          desc="在一个窗口集中管理多个标签模板任务，分别设置启用状态与打印份数，合并生成单一打印任务文件（^PQ 份数展开）统一下发。"
          right={<ActionBtn variant="primary" onClick={() => downloadTextFile("print-center-batch.prn", mergedCenterZpl)}>导出合并打印任务 (.prn)</ActionBtn>}
        >
          {centerItems.map((it, idx) => (
            <div key={it.id} className="rounded-lg border border-border bg-surface-2/50 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-medium text-text">
                  <input type="checkbox" checked={it.enabled} onChange={(e) => setCenterItems((prev) => prev.map((x, i) => i === idx ? { ...x, enabled: e.target.checked } : x))} />
                  {it.label}
                </label>
                <div className="flex items-center gap-2">
                  <NumField label="份数" min={1} max={9999} value={it.copies} onChange={(v) => setCenterItems((prev) => prev.map((x, i) => i === idx ? { ...x, copies: Math.round(v) } : x))} />
                  <ActionBtn variant="ghost" onClick={() => setCenterItems((prev) => prev.filter((_, i) => i !== idx))}>移除</ActionBtn>
                </div>
              </div>
              <input type="text" value={it.zpl} onChange={(e) => setCenterItems((prev) => prev.map((x, i) => i === idx ? { ...x, zpl: e.target.value } : x))} className="w-full rounded border border-border bg-surface px-2 py-1 font-mono text-[11px] text-text" />
            </div>
          ))}
          <ActionBtn onClick={() => setCenterItems((prev) => [...prev, { id: `custom_${Date.now()}`, label: `自定义任务 ${prev.length + 1}`, enabled: true, copies: 1, zpl: "^XA^FO30,30^FDCustom^FS^XZ" }])}>+ 添加打印任务</ActionBtn>
          <CodePreview value={mergedCenterZpl} />
        </SectionCard>
      ) : null}

      {subTab === "batchPkg" ? (
        <>
          <SectionCard title="Batch Maker 自包含打印包 (#355)" desc="把标签设计快照、目标数据记录、默认打印机与份数打包成一个独立的 .lwbatch.json 文件，发到车间任意装了 LWLabel 的电脑上即可离线复现整批任务。">
            <TextField label="打印包名称" value={pkgName} onChange={setPkgName} />
            <Row label="导出当前文档与上面批次数据">
              <ActionBtn variant="primary" onClick={() => {
                const pkg = createBatchPackage(pkgName || "未命名打印包", [{
                  id: "entry_1",
                  name: label.widthMm + "x" + label.heightMm + " 模板",
                  designJson: JSON.stringify({ label, pages }),
                  records: parsed.rows,
                  copies: 1,
                  printer: "启锐 QR-588",
                }]);
                downloadTextFile(`${pkgName || "batch"}.lwbatch.json`, pkg, "application/json");
              }}>生成并下载打印包</ActionBtn>
            </Row>
            <Row label="校验/导入 .lwbatch.json">
              <input type="file" accept=".json,.lwbatch.json" className="text-xs text-text max-w-[260px]" onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                void file.text().then((txt) => {
                  const res = parseBatchPackage(txt);
                  if (res.ok) {
                    const b = res.bundle;
                    setPkgName(b.packageName);
                    setPkgMsg(`校验通过：共 ${b.entries.length} 个模板条目，合计 ${b.entries.reduce((s, x) => s + x.records.length, 0)} 条数据快照。`);
                  } else {
                    setPkgMsg(`导入失败：${res.error}`);
                  }
                }).catch(() => setPkgMsg("读取文件失败"));
              }} />
            </Row>
            {pkgMsg ? <p className="text-xs text-accent">{pkgMsg}</p> : null}
          </SectionCard>
        </>
      ) : null}

      {subTab === "reprintHist" ? (
        <SectionCard
          title="历史作业选择性重印 (#357)"
          desc="从历史打印快照中勾选部分作业重印，可选保持原序列号（补打不良品标签场景）或对流水号自动递增（防止重复追溯码）后导出。"
          right={<button type="button" onClick={() => setSelectedJobs(history.map((h) => h.jobId))} className="text-xs text-accent hover:underline">全选历史</button>}
        >
          {history.length === 0 ? (
            <p className="text-xs text-muted">当前浏览器/客户端暂无历史打印快照（在常规打印对话框发送打印任务后会自动记录最近 {20} 次作业）。</p>
          ) : (
            <div className="space-y-1.5 max-h-52 overflow-y-auto">
              {history.map((h) => {
                const checked = selectedJobs.includes(h.jobId);
                return (
                  <label key={h.jobId} className="flex items-center justify-between rounded-lg border border-border bg-surface-2/50 px-3 py-2 text-xs cursor-pointer hover:border-accent">
                    <span className="flex items-center gap-2">
                      <input type="checkbox" checked={checked} onChange={(e) => setSelectedJobs((prev) => e.target.checked ? [...prev, h.jobId] : prev.filter((id) => id !== h.jobId))} />
                      <span className="font-medium text-text">{h.title || h.jobId.slice(0, 8)}</span>
                      <span className="text-muted">{new Date(h.createdAt).toLocaleString()}</span>
                    </span>
                    <Badge tone="neutral">{h.pages.length} 页</Badge>
                  </label>
                );
              })}
            </div>
          )}
          <Row label="序列号处理策略">
            <SelectField value={reprintMode} onChange={(v) => setReprintMode(v as "keep" | "increment")} options={[
              { value: "keep", label: "保持原序列号不变（补印）" },
              { value: "increment", label: "流水号自动递增 +1（防重码）" },
            ]} />
          </Row>
          <ActionBtn variant="primary" disabled={selectedJobs.length === 0} onClick={() => {
            const chosen = history.filter((h) => selectedJobs.includes(h.jobId));
            const outParts: string[] = [];
            for (const job of chosen) {
              for (const p of job.pages) {
                const body = reprintMode === "increment" ? applyReprintSerialToZpl(p.payload, { mode: "increment", step: 1 }) : p.payload;
                outParts.push(body);
              }
            }
            downloadTextFile(`reprint-${selectedJobs.length}jobs.prn`, outParts.join("\n"));
            setReprintResult(`已生成包含 ${chosen.length} 个历史作业的合并重印文件（共 ${outParts.length} 页指令），策略：${reprintMode === "keep" ? "原序列号不变" : "流水号递增"}`);
          }}>导出所选 {selectedJobs.length} 个作业的重印文件 (.prn)</ActionBtn>
          {reprintResult ? <p className="text-xs text-emerald-600">{reprintResult}</p> : null}
        </SectionCard>
      ) : null}

      {subTab === "queueCtrl" ? (
        <>
          <SectionCard
            title="打印队列暂停 / 继续 / 取消与失败处理 (#360 / #364)"
            desc="本地模拟队列控制器：演练每条记录下发前挂起、暂停后恢复（对应打印机 ~PS 暂停 / ~PP 恢复指令）、取消终止后续任务，以及失败策略（中止整批、跳过、重试后跳过或重试后中止）。该演练不向真实打印机发送任务。"
          >
            <div className="flex flex-wrap items-center gap-2">
              <Badge tone={queueState.status === "running" ? "ok" : queueState.status === "paused" || queueState.status === "aborted" ? "warn" : "neutral"}>状态：{queueState.status}</Badge>
              <span className="text-xs text-text">进度 {queueState.done} / {queueState.total} 张</span>
              <span className="text-xs text-muted font-mono">暂停指令 {ZPL_PAUSE_PRINTER_CMD} / 恢复指令 {ZPL_RESUME_PRINTER_CMD}</span>
            </div>
            <div className="h-2 w-full rounded-full bg-surface-2 overflow-hidden">
              <div className="h-full bg-accent transition-all" style={{ width: `${Math.min(100, Math.round(queueState.done / Math.max(1, queueState.total) * 100))}%` }} />
            </div>
            <div className="flex flex-wrap gap-2">
              <ActionBtn variant="primary" disabled={queueRunning} onClick={() => { void runSimulatedQueue(); }}>演练队列控制（本地模拟）</ActionBtn>
              <ActionBtn disabled={!queueRunning} onClick={() => { getCtrl().pause(); setQueueState((s) => ({ ...s, status: "paused" })); }}>暂停队列</ActionBtn>
              <ActionBtn disabled={!queueRunning} onClick={() => { getCtrl().resume(); setQueueState((s) => ({ ...s, status: "running" })); }}>继续队列</ActionBtn>
              <ActionBtn disabled={!queueRunning} onClick={() => { getCtrl().cancel(); setQueueState((s) => ({ ...s, status: "cancelled" })); }}>取消队列</ActionBtn>
            </div>
            <Row label="打印失败处理策略">
              <SelectField value={failPolicy} onChange={(v) => setFailPolicy(v as FailurePolicy)} options={[
                { value: "abort", label: "立即中止整批 (Abort)" },
                { value: "skip", label: "跳过出错张继续 (Skip)" },
                { value: "retryThenSkip", label: "重试 2 次后跳过" },
                { value: "retryThenAbort", label: "重试 2 次失败后中止" },
              ]} />
            </Row>
            <TextField label="模拟失败张号（逗号分隔，如 2,4）" value={failIndexText} onChange={setFailIndexText} />
          </SectionCard>

          <SectionCard title="打印完成后动作 (#363)" desc="批次完成（或按失败策略结束）后执行本地提示（蜂鸣日志）以及可选的回调 Webhook 通知；Webhook 会在本机发起 HTTPS 请求。">
            <SwitchRow label="完成后打印机/电脑蜂鸣提示 2 声" checked={postBeep} onChange={setPostBeep} />
            <TextField label="MES Webhook 回调地址（可选，https）" value={postWebhook} onChange={setPostWebhook} placeholder="https://mes.example.com/api/print-done" />
            {postLog.length > 0 ? (
              <ul className="rounded-lg border border-border bg-surface-2 p-3 text-xs space-y-1 text-text">
                {postLog.map((line, i) => <li key={i}>{line}</li>)}
              </ul>
            ) : null}
          </SectionCard>
        </>
      ) : null}
    </div>
  );
}
