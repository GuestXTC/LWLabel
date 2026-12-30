import { useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { isGroup, type LabelObject } from "@lwlabel/core/types/Group";
import { BUILTIN_NAMED_FORMULAS, evaluateNamedFormula, type NamedFormula } from "@lwlabel/core/lib/audit155/namedFormula";
import { toRoman, fromRoman, toCustomBase, fromCustomBase, applySerializeTransform, toPinyinInitials, convertChineseVariant } from "@lwlabel/core/lib/audit155/serialTextHelpers";
import {
  EXTENDED_SCRIPT_EVENTS, runScriptWithPolicy, applyObjectPropertyRules,
  type SharedScriptModule, type ScriptErrorBranch, type ObjectPropertyRule,
} from "@lwlabel/core/lib/audit155/scriptLibrary";
import { findDatasetErrorRows } from "@lwlabel/core/lib/audit155/batchAndJobs";
import { useWorkbenchHighlightStore } from "../../store/workbenchHighlightStore";
import { SectionCard, Row, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";
import { parseDatasetText, leafProps, objectContent } from "./workbenchDownload";
import { useWorkbenchPersisted } from "./useWorkbenchPersisted";

const EMPTY_OBJECTS: LabelObject[] = [];
const TABS = [
  { id: "serialize", label: "序列化作为变换" },
  { id: "scriptEvents", label: "多事件脚本与打印机属性" },
  { id: "scriptLib", label: "共享VB库与错误分支" },
  { id: "namedFormula", label: "命名公式与函数库" },
  { id: "customBase", label: "罗马数字/自定义进制" },
  { id: "pinyinTrad", label: "拼音首字母与简繁转换" },
  { id: "objRules", label: "条件控制对象属性" },
  { id: "uniqHighlight", label: "唯一性与合法性红框" },
];

function downloadQuick(name: string, text: string) {
  const blob = new Blob([text], { type: "text/plain;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function FormulaScriptPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const label = useLabelStore((s) => s.label);
  const pages = useLabelStore((s) => s.pages);
  const currentPageIndex = useLabelStore((s) => s.currentPageIndex);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const updateObject = useLabelStore((s) => s.updateObject);
  const updateObjects = useLabelStore((s) => s.updateObjects);
  const setErrorObjectIds = useWorkbenchHighlightStore((s) => s.setErrorObjectIds);
  const objects = pages[currentPageIndex]?.objects ?? EMPTY_OBJECTS;
  const dpmm = label.dpmm || 8;

  const [serSeed, setSerSeed] = useState("9");
  const [serFormat, setSerFormat] = useState<"decimal" | "alpha" | "roman" | "custom">("decimal");
  const [serWidth, setSerWidth] = useState(4);
  const [serStep, setSerStep] = useState(1);
  const [serCharset, setSerCharset] = useState("ABCDEFGHJKLMNPQRSTUVWXYZ23456789");
  const serList: string[] = [];
  const seedNum = Number(serSeed) || 1;
  for (let i = 0; i < 8; i++) {
    try {
      serList.push(applySerializeTransform(String(seedNum + i), { format: serFormat, minWidth: serWidth, step: serStep, charset: serCharset }));
    } catch (e) {
      serList.push(`#${e instanceof Error ? e.message : String(e)}#`);
    }
  }

  const [eventId, setEventId] = useState("onProcess");
  const [scriptCode, setScriptCode] = useState('value = "PRINTER:" + printer + " QTY:" + copies\nprint("处理记录: " + record.SN)');
  const [printerName, setPrinterName] = useState("启锐 QR-588");
  const [qty, setQty] = useState(5);
  const [runResult, setRunResult] = useState("点击运行查看输出");

  const [libs, setLibs] = useWorkbenchPersisted<SharedScriptModule[]>("script.sharedLibs", [
    { id: "lib_gs", name: "gs1", enabled: true, source: 'function gsCheckDigit(s) { var sum = 0; for (var i = 0; i < s.length; i++) { sum += Number(s.charAt(i)) * (i % 2 === 0 ? 3 : 1); } return String((10 - (sum % 10)) % 10); }' },
  ]);
  const [errBranch, setErrBranch] = useState<ScriptErrorBranch>("hashError");
  const [customErr, setCustomErr] = useState("#非法数据#");
  const [libScript, setLibScript] = useState('#include "gs1"\nvalue = gsCheckDigit("123456789")');
  const [libRunMsg, setLibRunMsg] = useState("");
  const [simThrow, setSimThrow] = useState(false);

  const [customFormulas, setCustomFormulas] = useWorkbenchPersisted<NamedFormula[]>("formula.named", []);
  const allFormulas = [...BUILTIN_NAMED_FORMULAS, ...customFormulas];
  const [nfName, setNfName] = useState("");
  const [nfExpr, setNfExpr] = useState("");
  const [nfTest, setNfTest] = useState('nf("净重两位小数", 重量) + " kg"');
  const [varsJson, setVarsJson] = useState('{"重量":"23.456","批次":"lot-a2026","生产日期":"2026-12-30"}');
  const nfLookup = (name: string): string | undefined => {
    try {
      const obj: unknown = JSON.parse(varsJson);
      if (typeof obj === "object" && obj !== null && name in obj) return String((obj as Record<string, unknown>)[name]);
    } catch {
      // invalid JSON
    }
    return undefined;
  };
  const nfEval = evaluateNamedFormula(nfTest, nfLookup, customFormulas);

  const [baseInput, setBaseInput] = useState("2026");
  const [charsetIn, setCharsetIn] = useState("01");
  const [variantText, setVariantText] = useState("标签打印机与重庆物流");

  const [rules, setRules] = useWorkbenchPersisted<ObjectPropertyRule[]>("object.propertyRules", [
    { id: "rule1", enabled: true, condition: "len(content) > 8", xOffsetMm: 2, fontScalePct: 90, hidden: false },
  ]);
  const [rulePreviewMsg, setRulePreviewMsg] = useState("");
  const rulePreview = applyObjectPropertyRules(objects, rules, {}, dpmm);

  const [uniqData, setUniqData] = useState('[{"SN":"A01","品名":"标签纸"},{"SN":"A01","品名":"标签纸"},{"SN":"B03","品名":"标签纸"}]');
  const [uniqField, setUniqField] = useState("SN");
  const uniqParsed = parseDatasetText(uniqData);
  const seenMap = new Map<string, number[]>();
  uniqParsed.rows.forEach((r, i) => {
    const key = (r[uniqField] ?? "").trim();
    if (!key) return;
    const arr = seenMap.get(key) ?? [];
    arr.push(i + 1);
    seenMap.set(key, arr);
  });
  const dupGroups = Array.from(seenMap.entries()).filter(([, rows]) => rows.length > 1);
  const missingRows = findDatasetErrorRows(uniqParsed.rows, { requiredFields: [uniqField] }).map((e) => e.rowNumber);

  return (
    <div className="space-y-4">
      <SubTabBar tabs={TABS} active={subTab} onChange={onSubTabChange} />

      {subTab === "serialize" ? (
        <SectionCard title="序列化作为一种变换 (#253)" desc="把序列化能力作为数据变换管线的一步，支持十进制补零、罗马数字、纯字母及自定义字符进制（可排除易混淆的 0/O、1/I）。">
          <Row label="序列化格式">
            <SelectField value={serFormat} onChange={(v) => setSerFormat(v as typeof serFormat)} options={[
              { value: "decimal", label: "十进制数字 (0009, 0010...)" },
              { value: "alpha", label: "纯字母 A-Z" },
              { value: "roman", label: "罗马数字 I, II, III..." },
              { value: "custom", label: "自定义字符进制" },
            ]} />
          </Row>
          <div className="flex flex-wrap gap-4">
            <TextField label="起始种子" value={serSeed} onChange={setSerSeed} />
            <NumField label="最小位数" min={1} max={16} value={serWidth} onChange={setSerWidth} />
            <NumField label="步进系数" min={1} max={100} value={serStep} onChange={setSerStep} />
          </div>
          {serFormat === "custom" ? <TextField label="自定义字符表（需互不重复）" value={serCharset} onChange={setSerCharset} /> : null}
          <div className="flex flex-wrap gap-2">
            {serList.map((v, i) => <Badge key={i} tone="ok">{v}</Badge>)}
          </div>
          <Row label="应用到选中文字对象的编号预览">
            <ActionBtn variant="primary" disabled={selectedIds.length === 0} onClick={() => {
              selectedIds.forEach((id, idx) => { const found = objects.find((o) => o.id === id); if (!found) return; updateObject(id, { props: { ...leafProps(found), content: serList[idx % serList.length] ?? "" } }); });
            }}>写入首个序列值到选中对象</ActionBtn>
          </Row>
        </SectionCard>
      ) : null}

      {subTab === "scriptEvents" ? (
        <>
          <SectionCard title="多事件触发点脚本 (#257)" desc="支持文档打开、新记录、记录处理、数据处理、后处理、打印前、打印后等 8 个触发点。脚本引擎内置沙箱超时与步数保护。">
            <Row label="脚本触发事件">
              <SelectField value={eventId} onChange={setEventId} options={EXTENDED_SCRIPT_EVENTS.map((e) => ({ value: e.id, label: e.label }))} />
            </Row>
            <p className="text-xs text-muted">{EXTENDED_SCRIPT_EVENTS.find((e) => e.id === eventId)?.description}</p>
            <label className="block text-xs text-muted space-y-1">
              <span>脚本源码（支持类 VB 语法或 JS 风格赋值/print() 日志，value 为输出值）</span>
              <textarea value={scriptCode} onChange={(e) => setScriptCode(e.target.value)} rows={6} className="w-full rounded-md border border-border bg-surface-2 px-2.5 py-2 font-mono text-xs text-text focus:border-accent focus:outline-none" />
            </label>
          </SectionCard>
          <SectionCard title="脚本内读写打印机属性与变量 (#259)" desc="在脚本中直接引用 printer（当前打印机名称）与 copies（打印份数）变量，并在变量输出中查看修改后的记录与上下文。">
            <Row label="模拟打印机名称"><TextField value={printerName} onChange={setPrinterName} /></Row>
            <Row label="模拟打印份数"><NumField label="" min={1} max={9999} value={qty} onChange={setQty} suffix="份" /></Row>
            <ActionBtn variant="primary" onClick={() => {
              const r = runScriptWithPolicy(scriptCode, { record: { SN: "SN-TEST-001", 品名: "热敏标签" }, value: "默认初值" }, { extendedEvent: eventId, printerName, printQuantity: qty, errorBranch: "hashError" });
              setRunResult(JSON.stringify({ ok: r.ok, 输出值: r.value, 跳过本记录: r.skippedRecord, 中止打印: r.aborted, 记录: r.record, 日志: r.logs, 错误: r.errorText ?? null }, null, 2));
            }}>运行当前事件脚本</ActionBtn>
            <CodePreview value={runResult} />
          </SectionCard>
        </>
      ) : null}

      {subTab === "scriptLib" ? (
        <>
          <SectionCard
            title="共享脚本库 / 外部脚本模块 (#262)"
            desc="将通用校验、校验位计算、编码规则等公共函数保存为共享模块，在任意脚本开头写 #include &quot;模块名&quot; 即可引用（自动防循环引用与重复包含）。"
            right={<ActionBtn onClick={() => setLibs((prev) => [...prev, { id: `m_${Date.now()}`, name: `mod${prev.length + 1}`, enabled: true, source: "function hello() { return 'OK' }" }])}>+ 新建共享模块</ActionBtn>}
          >
            {libs.map((m, idx) => (
              <div key={m.id} className="rounded-lg border border-border bg-surface-2/40 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <label className="flex items-center gap-2 text-xs">
                    <input type="checkbox" checked={m.enabled} onChange={(e) => setLibs((prev) => prev.map((x, i) => i === idx ? { ...x, enabled: e.target.checked } : x))} />
                    <span className="text-muted">模块名：</span>
                    <input value={m.name} onChange={(e) => setLibs((prev) => prev.map((x, i) => i === idx ? { ...x, name: e.target.value } : x))} className="rounded border border-border bg-surface px-2 py-1 text-xs text-text font-mono w-28" />
                  </label>
                  <div className="flex gap-1.5">
                    <ActionBtn onClick={() => downloadQuick(`${m.name || "module"}.bas`, m.source)}>导出 .bas</ActionBtn>
                    <ActionBtn variant="ghost" onClick={() => setLibs((prev) => prev.filter((_, i) => i !== idx))}>删除</ActionBtn>
                  </div>
                </div>
                <textarea value={m.source} onChange={(e) => setLibs((prev) => prev.map((x, i) => i === idx ? { ...x, source: e.target.value } : x))} rows={3} className="w-full rounded border border-border bg-surface px-2 py-1.5 font-mono text-xs text-text" />
              </div>
            ))}
          </SectionCard>

          <SectionCard title="脚本错误处理分支 (#261)" desc="当脚本运行超时、语法错误或执行报错时，按所选分支输出替代值、跳过当前记录或中止打印。">
            <Row label="错误分支策略">
              <SelectField value={errBranch} onChange={(v) => setErrBranch(v as ScriptErrorBranch)} options={[
                { value: "hashError", label: "输出 #ERROR# 标识 (hashError)" },
                { value: "empty", label: "输出空字符串 (empty)" },
                { value: "custom", label: "输出自定义错误文本 (custom)" },
                { value: "skipRecord", label: "跳过当前出错数据记录 (skipRecord)" },
                { value: "abort", label: "立即中止整个打印任务 (abort)" },
              ]} />
            </Row>
            {errBranch === "custom" ? <TextField label="自定义错误提示文本" value={customErr} onChange={setCustomErr} /> : null}
            <SwitchRow label="模拟故意执行报错脚本" hint="关闭则运行上方正常的共享库校验位示例" checked={simThrow} onChange={setSimThrow} />
            <label className="block text-xs text-muted space-y-1">
              <span>入口脚本（含 #include）</span>
              <textarea value={libScript} onChange={(e) => setLibScript(e.target.value)} rows={4} className="w-full rounded-md border border-border bg-surface-2 px-2.5 py-2 font-mono text-xs text-text" />
            </label>
            <ActionBtn variant="primary" onClick={() => {
              const code = simThrow ? `${libScript}\nnot_existing_function(1)` : libScript;
              const r = runScriptWithPolicy(code, { record: {}, value: "" }, { libraries: libs, errorBranch: errBranch, customErrorText: customErr });
              setLibRunMsg(JSON.stringify({ ok: r.ok, 输出value: r.value, 跳过记录: r.skippedRecord, 中止任务: r.aborted, 已包含模块: r.includedLibraries, 日志: r.logs, 错误详情: r.errorText ?? null }, null, 2));
            }}>按当前错误分支运行</ActionBtn>
            {libRunMsg ? <CodePreview value={libRunMsg} /> : null}
          </SectionCard>
        </>
      ) : null}

      {subTab === "namedFormula" ? (
        <>
          <SectionCard title="命名公式与函数库 (#263)" desc="定义可复用的命名公式（如“净重两位小数”、“超重判断”），支持四则运算、比较逻辑运算符及 len/upper/round/iif/substr 等 30+ 内置函数，通过 nf(&quot;名称&quot;, 参数...) 调用。">
            <TextField label="公式测试表达式" value={nfTest} onChange={setNfTest} />
            <TextField label="输入变量上下文 (JSON)" value={varsJson} onChange={setVarsJson} />
            <div className={`rounded-lg border p-3 text-sm font-mono ${nfEval.ok ? "border-emerald-500/40 bg-emerald-500/5 text-emerald-600" : "border-red-500/40 bg-red-500/5 text-red-500"}`}>
              {nfEval.ok ? `计算结果：${nfEval.value}` : `计算失败：${nfEval.error}`}
            </div>
            <div className="space-y-1.5 max-h-48 overflow-y-auto">
              {allFormulas.map((f) => (
                <div key={f.id} className="flex items-center justify-between rounded-lg border border-border px-3 py-2 text-xs bg-surface-2/40">
                  <div>
                    <span className="font-semibold text-text">{f.name}</span>
                    {f.builtin ? <Badge tone="neutral">内置</Badge> : null}
                    <div className="font-mono text-[11px] text-muted mt-0.5">{f.expression}</div>
                  </div>
                  <div className="flex gap-1.5">
                    <ActionBtn onClick={() => setNfTest(f.name.includes("重量") || f.name.includes("批次") ? `nf("${f.name}")` : `nf("${f.name}", 值)`)}>载入测试</ActionBtn>
                    {!f.builtin ? <ActionBtn variant="ghost" onClick={() => setCustomFormulas((prev) => prev.filter((x) => x.id !== f.id))}>删除</ActionBtn> : null}
                  </div>
                </div>
              ))}
            </div>
          </SectionCard>
          <SectionCard title="新增自定义命名公式" desc="参数按 arg1、arg2…（或 a1、a2…）引用，也支持直接引用记录字段名（如 重量）。">
            <div className="flex flex-wrap items-end gap-3">
              <TextField label="公式名称" value={nfName} onChange={setNfName} placeholder="如 双倍重量" />
              <TextField label="表达式" value={nfExpr} onChange={setNfExpr} placeholder="如 arg1 * 2" className="flex-1 min-w-[220px]" />
              <ActionBtn variant="primary" disabled={!nfName.trim() || !nfExpr.trim()} onClick={() => {
                setCustomFormulas((prev) => [...prev.filter((x) => x.name !== nfName.trim()), { id: `nf_${Date.now()}`, name: nfName.trim(), expression: nfExpr.trim() }]);
                setNfTest(`nf("${nfName.trim()}", 25)`);
                setNfName("");
                setNfExpr("");
              }}>保存命名公式</ActionBtn>
            </div>
          </SectionCard>
        </>
      ) : null}

      {subTab === "customBase" ? (
        <SectionCard title="罗马数字与自定义字符进制 (#267)" desc="支持标准十进制转罗马数字及严格校验的罗马数字反解析，以及任意不重复字符表构成的自定义进制编码与解码。">
          <TextField label="输入十进制整数或编码串" value={baseInput} onChange={setBaseInput} />
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
            <div className="rounded-lg border border-border p-3 bg-surface-2/40 space-y-1">
              <div className="font-semibold text-text">罗马数字</div>
              <div className="font-mono">十进制 → 罗马：{toRoman(Math.max(1, Math.floor(Number(baseInput) || 1)))}</div>
              <div className="font-mono">罗马 → 十进制：{fromRoman(baseInput.trim().toUpperCase()) ?? "（非法罗马数字组合）"}</div>
            </div>
            <div className="rounded-lg border border-border p-3 bg-surface-2/40 space-y-1">
              <div className="font-semibold text-text">自定义字符进制</div>
              <div className="font-mono">编码结果：{toCustomBase(Math.max(0, Math.floor(Number(baseInput) || 0)), charsetIn, 1)}</div>
              <div className="font-mono">解码结果：{fromCustomBase(baseInput.trim(), charsetIn) ?? "（含字符表之外的字符）"}</div>
            </div>
          </div>
          <TextField label="自定义字符表（字符不可重复）" value={charsetIn} onChange={setCharsetIn} />
          <div className="flex flex-wrap gap-1.5">
            <ActionBtn onClick={() => setCharsetIn("01")}>二进制 01</ActionBtn>
            <ActionBtn onClick={() => setCharsetIn("ABCDEFGHJKLMNPQRSTUVWXYZ23456789")}>Base32 去混淆</ActionBtn>
            <ActionBtn onClick={() => setCharsetIn("0123456789ABCDEF")}>十六进制</ActionBtn>
          </div>
        </SectionCard>
      ) : null}

      {subTab === "pinyinTrad" ? (
        <SectionCard title="汉字拼音首字母与简繁转换 (#268)" desc="提取汉字拼音首字母（内置多音词优先识别，如 重庆→CQ、银行→YH），支持中文简体与繁体互转，可直接一键写入当前选中的文字对象。">
          <TextField label="中文源文本" value={variantText} onChange={setVariantText} />
          <div className="space-y-2 text-xs">
            <Row label="拼音首字母"><span className="font-mono text-sm font-semibold text-accent">{toPinyinInitials(variantText)}</span></Row>
            <Row label="简体 → 繁体"><span className="font-mono text-sm text-text">{convertChineseVariant(variantText, "toTraditional")}</span></Row>
            <Row label="繁体 → 简体"><span className="font-mono text-sm text-text">{convertChineseVariant(variantText, "toSimplified")}</span></Row>
          </div>
          <div className="flex flex-wrap gap-2">
            <ActionBtn variant="primary" disabled={selectedIds.length === 0} onClick={() => selectedIds.forEach((id) => updateObject(id, { props: { content: toPinyinInitials(variantText) } }))}>写入拼音首字母到选中对象</ActionBtn>
            <ActionBtn disabled={selectedIds.length === 0} onClick={() => selectedIds.forEach((id) => updateObject(id, { props: { content: convertChineseVariant(variantText, "toTraditional") } }))}>写入繁体到选中对象</ActionBtn>
          </div>
        </SectionCard>
      ) : null}

      {subTab === "objRules" ? (
        <SectionCard
          title="条件控制对象属性 (#270)"
          desc="按布尔条件（可引用 content 文本长度、x/y 毫米位置、rotation 或自定义变量）动态决定对象是否打印/隐藏、X/Y 偏移、字号缩放比例、颜色与旋转角度。"
          right={<Badge tone="ok">当前页命中 {rulePreview.matchedObjectIds.length} 个对象</Badge>}
          >
          {rules.map((r, idx) => (
            <div key={r.id} className="rounded-lg border border-border bg-surface-2/40 p-3 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label className="flex items-center gap-2 text-xs font-medium">
                  <input type="checkbox" checked={r.enabled} onChange={(e) => setRules((prev) => prev.map((x, i) => i === idx ? { ...x, enabled: e.target.checked } : x))} />
                  规则 {idx + 1}
                </label>
                <ActionBtn variant="ghost" onClick={() => setRules((prev) => prev.filter((_, i) => i !== idx))}>删除规则</ActionBtn>
              </div>
              <TextField label="条件表达式" value={r.condition} onChange={(v) => setRules((prev) => prev.map((x, i) => i === idx ? { ...x, condition: v } : x))} placeholder="如 len(content) > 10" />
              <div className="flex flex-wrap items-center gap-4">
                <NumField label="X偏移(mm)" min={-50} max={50} value={r.xOffsetMm ?? 0} onChange={(v) => setRules((prev) => prev.map((x, i) => i === idx ? { ...x, xOffsetMm: v } : x))} />
                <NumField label="字号缩放%" min={20} max={300} value={r.fontScalePct ?? 100} onChange={(v) => setRules((prev) => prev.map((x, i) => i === idx ? { ...x, fontScalePct: v } : x))} />
                <NumField label="旋转(°)" min={-360} max={360} value={r.rotationDeg ?? 0} onChange={(v) => setRules((prev) => prev.map((x, i) => i === idx ? { ...x, rotationDeg: v } : x))} />
                <SwitchRow label="命中则不打印/隐藏" checked={Boolean(r.hidden)} onChange={(v) => setRules((prev) => prev.map((x, i) => i === idx ? { ...x, hidden: v } : x))} />
              </div>
            </div>
          ))}
          <div className="flex flex-wrap gap-2">
            <ActionBtn onClick={() => setRules((prev) => [...prev, { id: `r_${Date.now()}`, enabled: true, condition: "x > 20", xOffsetMm: 1, fontScalePct: 100 }])}>+ 添加规则</ActionBtn>
            <ActionBtn variant="primary" onClick={() => {
              const out = applyObjectPropertyRules(objects, rules, {}, dpmm);
              const updates: Parameters<typeof updateObjects>[0] = [];
              for (const orig of objects) {
                if (!out.matchedObjectIds.includes(orig.id)) continue;
                const mod = out.objects.find((x) => x.id === orig.id);
                if (!mod) continue;
                updates.push({ id: orig.id, changes: { x: mod.x, y: mod.y, rotation: mod.rotation, visible: mod.visible, includeInExport: mod.includeInExport, ...(!isGroup(mod) ? { props: mod.props } : {}) } });
              }
              updateObjects(updates);
              setErrorObjectIds(out.matchedObjectIds);
              setRulePreviewMsg(`已将 ${updates.length} 个命中对象的属性修改应用到画布（同时标记红框便于确认，可点“清除红框”移除标记）。`);
            }}>应用到当前页面对象</ActionBtn>
            <ActionBtn onClick={() => setErrorObjectIds([])}>清除红框</ActionBtn>
          </div>
          {rulePreviewMsg ? <p className="text-xs text-emerald-600">{rulePreviewMsg}</p> : null}
        </SectionCard>
      ) : null}

      {subTab === "uniqHighlight" ? (
        <>
          <SectionCard
            title="数据库唯一性校验 (#273)"
            desc="检查指定字段（如序列号 SN）在整批数据内是否重复或为空，输出重复值分组与对应行号。"
            right={<Badge tone={dupGroups.length === 0 ? "ok" : "warn"}>{dupGroups.length === 0 ? "无重复" : `${dupGroups.length} 组重复值`}</Badge>}
          >
            <Row label="唯一性校验字段"><TextField value={uniqField} onChange={setUniqField} placeholder="SN" /></Row>
            <label className="block text-xs text-muted space-y-1">
              <span>数据记录 (JSON / CSV)</span>
              <textarea value={uniqData} onChange={(e) => setUniqData(e.target.value)} rows={5} className="w-full rounded-md border border-border bg-surface-2 px-2.5 py-2 font-mono text-xs text-text" />
            </label>
            {dupGroups.length > 0 ? (
              <ul className="text-xs text-red-500 space-y-1">
                {dupGroups.map(([k, rows]) => <li key={k}>字段 {uniqField} = “{k}” 重复出现 {rows.length} 次，位于行：{rows.join("、")}</li>)}
              </ul>
            ) : <p className="text-xs text-emerald-600">所有非空记录在该字段上均唯一。</p>}
            {missingRows.length > 0 ? <p className="text-xs text-amber-600">以下 {missingRows.length} 行缺少必填字段 {uniqField}：{missingRows.join("、")}</p> : null}
          </SectionCard>

          <SectionCard title="数据合法性高亮标识（红色虚线框） (#274)" desc="开启后画布上会对校验异常的数据绑定对象或选中对象绘制红色虚线框；该标识仅在设计器屏幕上可见，绝不写入 ZPL / TSPL 或导出文件。">
            <div className="flex flex-wrap gap-2">
              <ActionBtn variant="primary" onClick={() => {
                const badVals = new Set<string>([...dupGroups.map(([k]) => k), ...missingRows.map((rn) => uniqParsed.rows[rn - 1]?.[uniqField] ?? "")]);
                const ids: string[] = [];
                for (const o of objects) {
                  if (isGroup(o)) continue;
                  if (badVals.has(objectContent(o))) ids.push(o.id);
                }
                if (ids.length === 0) {
                  if (selectedIds.length > 0) ids.push(...selectedIds);
                  else ids.push(...objects.filter((o) => !isGroup(o)).map((o) => o.id));
                }
                setErrorObjectIds(ids);
              }}>在画布显示红色虚线高亮</ActionBtn>
              <ActionBtn onClick={() => setErrorObjectIds([])}>清除红色虚线框</ActionBtn>
              <ActionBtn onClick={() => downloadQuick("unique-check-report.txt", `字段 ${uniqField} 唯一性报告\n重复组数：${dupGroups.length}\n缺失行：${missingRows.join(",")}`)}>导出校验报告</ActionBtn>
            </div>
            <p className="text-xs text-muted">提示：关闭工作台窗口即可查看主画布上的红色虚线叠加层（如有重复值但未匹配到画布文本，会自动框选当前选中对象或全部对象供你核对）。</p>
          </SectionCard>
        </>
      ) : null}
    </div>
  );
}
