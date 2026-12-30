import { useEffect, useMemo, useState } from "react";
import {
  resolvePreviewData, computeLiveJobProgress, computePrinterQueueBadge, planParallelRenderChunks, estimateParallelRenderGain,
  createSendCheckpoint, recordConfirmedBatchItems, planCheckpointResume, QueryResultCache, planPoolAcquire,
  buildCustomInstallerDeployment, exportDriverProfileDat, importDriverProfileDat, buildGpoDeploymentFiles, normalizeComponentSelection,
  createSystemBackupBundle, planSystemRestore, DiagnosticLogBuffer, buildRemoteDiagnosticBundle,
  evaluateSandboxAdmission, reduceSandboxWatchdog, createDocMetadata, touchDocMetadata, searchMetadataMatches,
  cloneTemplateContent, markDefaultTemplate, resolveStartupTemplate,
  type AppLogRecord, type DocMetadata, type DriverConfigProfile, type InstallComponentFlags, type LiveJobState, type LogSeverity,
  type NamedTemplateEntry, type SandboxPolicy, type SandboxState,
} from "@lwlabel/core/lib/audit155/opsAndPreview";
import { SectionCard, NumField, TextField, SelectField, SwitchRow, ActionBtn, Badge, SubTabBar, CodePreview } from "./workbenchUi";
import { downloadTextFile } from "./workbenchDownload";

const TABS = [
  { id: "previewJobs", label: "实时数据预览与队列监控" },
  { id: "parallelResume", label: "并行渲染与断点续传" },
  { id: "poolDat", label: "连接池缓存与 .dat 驱动" },
  { id: "deploy", label: "定制安装 / GPO / 组件裁剪" },
  { id: "backupLogs", label: "备份还原与诊断日志" },
  { id: "diagSandbox", label: "远程诊断包(.zip)与沙箱" },
  { id: "metaClone", label: "元数据与模板克隆" },
];

const BACKUP_SAMPLE_ITEMS = [
  { category: "templates", name: "箱唛-100x80.lw", content: "{\"schema\":\"lw1\",\"name\":\"箱唛\"}" },
  { category: "datasources", name: "MES主数据源.json", content: "{\"driver\":\"mysql\",\"host\":\"db.local\"}" },
  { category: "namedSubstrings", name: "全局变量表.json", content: "{\"Batch\":\"LOT-001\"}" },
];

function downloadBinaryFile(name: string, bytes: Uint8Array, mime: string) {
  const buf = new ArrayBuffer(bytes.byteLength);
  new Uint8Array(buf).set(bytes);
  const url = URL.createObjectURL(new Blob([buf], { type: mime }));
  const a = document.createElement("a");
  a.href = url; a.download = name;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export function PreviewOpsPanel({ subTab, onSubTabChange }: { subTab: string; onSubTabChange: (id: string) => void }) {
  const active = TABS.some((t) => t.id === subTab) ? subTab : "previewJobs";
  return (
    <div className="space-y-4">
      <div className="rounded-lg border border-accent/25 bg-accent/5 px-3 py-2 text-xs text-text">
        可用性说明：.dat 配置、GPO 脚本、ZIP 诊断包、备份包与断点续传哈希均为真实生成/解析并可直接下载使用；远程进程推送、GPO 域控写入与沙箱进程隔离在真实网络/系统服务环境中由宿主执行器接管，本面板完整实现其策略、脚本与状态机。
      </div>
      <SubTabBar tabs={TABS} active={active} onChange={onSubTabChange} />
      {active === "previewJobs" ? <PreviewJobsSection /> : null}
      {active === "parallelResume" ? <ParallelResumeSection /> : null}
      {active === "poolDat" ? <PoolDatSection /> : null}
      {active === "deploy" ? <DeploySection /> : null}
      {active === "backupLogs" ? <BackupLogsSection /> : null}
      {active === "diagSandbox" ? <DiagSandboxSection /> : null}
      {active === "metaClone" ? <MetaCloneSection /> : null}
    </div>
  );
}

function PreviewJobsSection() {
  const [mode, setMode] = useState<"live" | "placeholder">("live");
  const [rowIdx, setRowIdx] = useState(0);
  const sampleRows = [
    { sku: "PN-A8801", batch: "20261230", spec: "50x30mm 铜版纸" },
    { sku: "PN-B1205", batch: "20261230", spec: "100x70mm 热敏" },
    { sku: "PN-C3390", batch: "20270102", spec: "60x40mm 合成纸" },
  ];
  const objects = [
    { id: "t1", content: "料号: PN-XXXXX", field: "sku" },
    { id: "t2", content: "批次: XXXXXXXX", field: "batch" },
    { id: "t3", content: "规格: 默认规格", field: "spec" },
  ];
  const pv = resolvePreviewData(objects, sampleRows, rowIdx, mode);

  const [job, setJob] = useState<LiveJobState>({ id: "JOB-2026-091", printerName: "QR-588", currentPage: 120, totalPages: 500, status: "printing", startedAtMs: 0, elapsedMs: 24000 });
  useEffect(() => {
    if (job.status !== "printing") return undefined;
    const timer = setInterval(() => {
      setJob((j) => {
        if (j.status !== "printing" || j.currentPage >= j.totalPages) return j;
        const nextPage = Math.min(j.totalPages, j.currentPage + 10);
        return { ...j, currentPage: nextPage, elapsedMs: j.elapsedMs + 2000, status: nextPage >= j.totalPages ? "completed" : "printing" };
      });
    }, 2000);
    return () => clearInterval(timer);
  }, [job.status]);
  const prog = computeLiveJobProgress(job);

  const queueInputs = useMemo(() => [
    { printerName: "QR-588 一车间", runningJobs: 2, waitingJobs: 6, failedJobs: 0, paused: false },
    { printerName: "ZT411 二车间", runningJobs: 1, waitingJobs: 0, failedJobs: 1, paused: false },
    { printerName: "TSPL 备用机", runningJobs: 0, waitingJobs: 0, failedJobs: 0, paused: true },
  ], []);
  const badges = queueInputs.map((q) => ({ q, b: computePrinterQueueBadge(q) }));

  return (
    <>
      <SectionCard title="实时预览数据库数据（真数据 vs 占位符一键切换）" desc="切换“真实数据”实时显示绑定记录字段值；切换“占位符”显示设计态示例文字，方便排版不受长数据干扰。">
        <div className="flex flex-wrap items-center gap-3">
          <SwitchRow label={mode === "live" ? "当前：真实数据库数据" : "当前：设计占位符"} checked={mode === "live"} onChange={(v) => setMode(v ? "live" : "placeholder")} />
          <ActionBtn onClick={() => setRowIdx((r) => (r + 1) % sampleRows.length)}>下一条数据（{rowIdx + 1}/{sampleRows.length}）</ActionBtn>
          <Badge tone={mode === "placeholder" ? "warn" : "ok"}>{pv.notice}</Badge>
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          {pv.resolved.map((r, i) => (
            <div key={r.id} className="rounded-lg border border-border bg-white text-gray-800 p-3 shadow-sm">
              <div className="text-[10px] text-gray-400 font-mono">{r.isRealData ? `真数据字段 ${objects[i]?.field ?? ""}` : "设计占位文本"}</div>
              <div className="text-base font-bold mt-1">{r.displayText}</div>
            </div>
          ))}
        </div>
      </SectionCard>
      <SectionCard title="打印作业状态实时监控（页码 / 百分比 / ETA）" desc="实时计算完成百分比、已用时间与预计剩余秒数；支持暂停、继续与重置。">
        <div className="space-y-2">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-text">
            <span>作业 <b>{job.id}</b> → {job.printerName}</span>
            <Badge tone={prog.tone === "danger" ? "off" : prog.tone === "ok" ? "ok" : prog.tone === "warn" ? "warn" : "neutral"}>{prog.statusLabel}</Badge>
          </div>
          <div className="h-3 w-full rounded-full bg-surface-2 overflow-hidden">
            <div className="h-full bg-accent transition-all" style={{ width: `${prog.percent}%` }} />
          </div>
          <div className="text-xs text-muted">
            当前第 {job.currentPage} / {job.totalPages} 页（{prog.percent}%）· 已用 {Math.floor(job.elapsedMs / 1000)}s · 预计剩余 {prog.etaSeconds !== null ? `${prog.etaSeconds}s` : "—"} · 平均 {job.elapsedMs > 0 ? (job.currentPage / (job.elapsedMs / 1000)).toFixed(2) : "0.00"} 张/秒
          </div>
          <div className="flex gap-2">
            {job.status === "printing" ? <ActionBtn onClick={() => setJob((j) => ({ ...j, status: "paused" }))}>暂停</ActionBtn> : null}
            {job.status === "paused" ? <ActionBtn variant="primary" onClick={() => setJob((j) => ({ ...j, status: "printing" }))}>继续打印</ActionBtn> : null}
            <ActionBtn variant="ghost" onClick={() => setJob((j) => ({ ...j, currentPage: 0, elapsedMs: 0, status: "printing" }))}>重置进度演示</ActionBtn>
          </div>
        </div>
      </SectionCard>
      <SectionCard title="打印机队列状态角标" desc="图标右上角角标实时反映队列规模与异常：数字角标=排队/执行数，红底错误标=存在失败作业，黄底=队列已暂停。">
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          {badges.map(({ q, b }) => (
            <div key={q.printerName} title={b.tooltip} className="rounded-xl border border-border p-3 flex items-center justify-between">
              <div>
                <div className="text-xs font-semibold text-text">🖨 {q.printerName}</div>
                <div className="text-[11px] text-muted mt-1">{b.tooltip}</div>
              </div>
              {b.show ? <span className={`inline-flex min-w-8 items-center justify-center rounded-full px-2 py-1 text-xs font-bold ${b.tone === "danger" ? "bg-red-500 text-white" : b.tone === "warn" ? "bg-amber-500 text-white" : "bg-emerald-600 text-white"}`}>{b.text}</span> : <Badge>空闲</Badge>}
            </div>
          ))}
        </div>
      </SectionCard>
    </>
  );
}

function ParallelResumeSection() {
  const [total, setTotal] = useState(20000);
  const [workers, setWorkers] = useState(4);
  const [serialShare, setSerialShare] = useState(0.1);
  const chunks = useMemo(() => planParallelRenderChunks(total, workers), [total, workers]);
  const gain = estimateParallelRenderGain(workers, serialShare);

  const [batchLen, setBatchLen] = useState(500);
  const [payloadText, setPayloadText] = useState("ORDER-A-2026");
  const [cp, setCp] = useState(() => createSendCheckpoint("BATCH-1", "ORDER-A-2026", 500));
  const typedPayload = `${payloadText}::${batchLen}`;
  const origPayload = `ORDER-A-2026::500`;
  const resumeTyped = planCheckpointResume(cp, typedPayload);
  const resumeOrig = planCheckpointResume(cp, origPayload);

  return (
    <>
      <SectionCard title="多进程并行渲染加速（均衡分片 + Amdahl 加速比预估）" desc="按连续区间把大数据量记录均分给多个渲染进程，避免末进程拖尾；Amdahl 定律结合串行段比例预估理论加速上限。">
        <div className="flex flex-wrap items-center gap-3">
          <NumField label="标签总张数" value={total} min={10} max={5000000} step={100} onChange={setTotal} />
          <NumField label="并行进程数" value={workers} min={1} max={64} onChange={setWorkers} />
          <NumField label="串行通信占比" value={serialShare} min={0.01} max={0.8} step={0.01} onChange={setSerialShare} />
          <Badge tone="ok">预估加速 {gain.speedup.toFixed(2)}× · 耗时比 {gain.estimatedTimeRatioPct}%</Badge>
        </div>
        <CodePreview value={chunks.map((c) => `Worker #${c.workerIndex + 1}: [${c.startIndex} .. ${c.endIndexExclusive - 1}] 共 ${c.count} 张`).join("\n")} />
      </SectionCard>
      <SectionCard title="防重复发送断点重传（数据指纹校验 + 已确认边界）" desc="仅按已连续确认的批次下标推进断点；若重连后发现模板内容或参数指纹已变化，拒绝盲目续传并强制从头开始防止错料。">
        <div className="flex flex-wrap items-center gap-3">
          <TextField label="模拟数据内容（改动即改变指纹）" value={payloadText} onChange={setPayloadText} />
          <NumField label="本批总张数" value={batchLen} min={10} max={50000} step={10} onChange={(v) => { setBatchLen(v); setCp(createSendCheckpoint("BATCH-1", "ORDER-A-2026", v)); }} />
        </div>
        <div className="text-xs text-text">已确认连续边界：第 <b>{cp.confirmedBoundary}</b> / {cp.totalItems} 张（下次从下标 {cp.confirmedBoundary} 发送）· 数据指纹 `{cp.dataFingerprint}`</div>
        <div className="flex flex-wrap gap-2">
          <ActionBtn onClick={() => setCp((c) => recordConfirmedBatchItems(c, Array.from({ length: 25 }, (_, k) => c.confirmedBoundary + k).filter((i) => i < c.totalItems)))}>模拟成功确认 25 张</ActionBtn>
          <ActionBtn variant="ghost" onClick={() => setCp(createSendCheckpoint(cp.batchId, typedPayload, batchLen))}>以当前数据开启新批次</ActionBtn>
        </div>
        <div className="space-y-1 text-xs">
          <Badge tone={resumeTyped.canResume ? "ok" : "warn"}>当前界面输入内容预检：{resumeTyped.reason}</Badge>
          <div className="text-muted">原始未改动数据恢复预检：{resumeOrig.reason}</div>
        </div>
      </SectionCard>
    </>
  );
}

function PoolDatSection() {
  const [idleConns, setIdleConns] = useState(2);
  const [inUseConns, setInUseConns] = useState(3);
  const [maxConns, setMaxConns] = useState(5);
  const [hitRateInfo, setHitRateInfo] = useState<{ hits: number; misses: number; hitsList: string[] }>({ hits: 0, misses: 0, hitsList: [] });
  const poolAction = planPoolAcquire(idleConns, inUseConns, maxConns);
  const cacheInfoRef = useState(() => ({ cache: new QueryResultCache(8, 60000) }))[0];

  const [drv, setDrv] = useState<DriverConfigProfile>({ modelName: "QR-588", commandLanguage: "TSPL", dpi: 203, speedIps: 4, darkness: 10, tearOffsetDots: 0, labelTopOffset: 0, mediaType: "directThermal", customCommands: "GAP 2 mm,0\nBLINE 2 mm,0" });
  const [datText, setDatText] = useState("");
  const [importMsg, setImportMsg] = useState("");
  const liveDat = useMemo(() => exportDriverProfileDat(drv), [drv]);

  return (
    <>
      <SectionCard title="数据库连接池与查询结果缓存（LRU + TTL）" desc="并发超过池上限时自动排队而不报错拖垮数据库；缓存键支持 TTL 过期与 LRU 淘汰，避免频繁重复全表查询。">
        <div className="flex flex-wrap items-center gap-3">
          <NumField label="最大连接池上限" value={maxConns} min={1} max={50} onChange={setMaxConns} />
          <NumField label="空闲可复用连接数" value={idleConns} min={0} max={100} onChange={setIdleConns} />
          <NumField label="当前在用连接数" value={inUseConns} min={0} max={100} onChange={setInUseConns} />
          <Badge tone={poolAction.action === "waitQueue" ? "warn" : "ok"}>{poolAction.action}：{poolAction.waitEstimatedNote}</Badge>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <ActionBtn onClick={() => {
            const now = Date.now();
            const key = `SELECT * FROM labels WHERE sku='SKU-${Math.floor(Math.random() * 4)}'`;
            const cached = cacheInfoRef.cache.get(key, now);
            if (cached) setHitRateInfo((s) => ({ hits: s.hits + 1, misses: s.misses, hitsList: [`命中缓存（TTL 60s）：${key}`, ...s.hitsList.slice(0, 5)] }));
            else {
              cacheInfoRef.cache.set(key, [{ value: "结果集-50行" }], now);
              setHitRateInfo((s) => ({ hits: s.hits, misses: s.misses + 1, hitsList: [`回源查询并写入缓存：${key}`, ...s.hitsList.slice(0, 5)] }));
            }
          }}>模拟执行 1 次随机 SKU 查询（4 种可能）</ActionBtn>
          <Badge tone="ok">命中 {hitRateInfo.hits} / 回源 {hitRateInfo.misses}</Badge>
        </div>
        <div className="text-xs text-muted space-y-0.5">{hitRateInfo.hitsList.map((l, i) => <div key={`${i}-${l}`}>{l}</div>)}</div>
      </SectionCard>
      <SectionCard title="驱动配置文件导出 / 导入（.dat 含防篡改校验行）" desc="导出标准文本配置（可在驱动管理工具中导入）；重新导入自动校验字段完整性与行哈希。">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <TextField label="机型" value={drv.modelName} onChange={(v) => setDrv((d) => ({ ...d, modelName: v }))} />
          <SelectField label="指令集" value={drv.commandLanguage} onChange={(v) => setDrv((d) => ({ ...d, commandLanguage: v as DriverConfigProfile["commandLanguage"] }))} options={[{ value: "TSPL", label: "TSPL" }, { value: "ZPL", label: "ZPL" }, { value: "EPL", label: "EPL" }, { value: "DPL", label: "DPL" }]} />
          <NumField label="DPI" value={drv.dpi} min={100} onChange={(v) => setDrv((d) => ({ ...d, dpi: v }))} />
          <NumField label="速度 (ips)" value={drv.speedIps} min={1} step={0.5} onChange={(v) => setDrv((d) => ({ ...d, speedIps: v }))} />
          <NumField label="浓度" value={drv.darkness} min={0} max={30} onChange={(v) => setDrv((d) => ({ ...d, darkness: v }))} />
          <SelectField label="介质类型" value={drv.mediaType} onChange={(v) => setDrv((d) => ({ ...d, mediaType: v as DriverConfigProfile["mediaType"] }))} options={[{ value: "directThermal", label: "热敏直打" }, { value: "thermalTransfer", label: "热转印碳带" }]} />
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionBtn variant="primary" onClick={() => downloadTextFile(`${drv.modelName || "driver"}.dat`, liveDat, "text/plain")}>导出 .dat 文件</ActionBtn>
          <ActionBtn onClick={() => { setDatText(liveDat); setImportMsg("已载入当前配置到导入框"); }}>载入当前配置文本</ActionBtn>
        </div>
        <textarea value={datText || liveDat} onChange={(e) => setDatText(e.target.value)} rows={8} className="w-full rounded-lg border border-border bg-surface-2 p-2 font-mono text-[11px] text-text" />
        <div className="flex flex-wrap items-center gap-2">
          <ActionBtn onClick={() => {
            const r = importDriverProfileDat(datText || liveDat);
            if (r.ok && r.profile) { setDrv(r.profile); setImportMsg(`导入成功：${r.profile.modelName}（${r.profile.commandLanguage} ${r.profile.dpi}dpi）校验全部通过`); }
            else setImportMsg(`导入失败：${r.error ?? "未知错误"}`);
          }}>校验并导入 .dat</ActionBtn>
          {importMsg ? <Badge tone={importMsg.startsWith("导入成功") || importMsg.startsWith("已载入") ? "ok" : "off"}>{importMsg}</Badge> : null}
        </div>
      </SectionCard>
    </>
  );
}

function DeploySection() {
  const [brand, setBrand] = useState("ACME 制造");
  const [printer, setPrinter] = useState("QR-588");
  const [drvModel, setDrvModel] = useState("TSPL Generic");
  const [silent, setSilent] = useState(true);
  const [preload, setPreload] = useState(true);
  const ci = useMemo(() => buildCustomInstallerDeployment({ companyName: brand, appDisplayName: `${brand}标签打印系统`, defaultPrinterName: printer, bundledDriverModel: drvModel, silentInstall: silent, preloadTemplates: preload, createDesktopShortcut: true }), [brand, printer, drvModel, silent, preload]);

  const [unc, setUnc] = useState("\\\\corp.local\\IT\\LWLabel");
  const [verTag, setVerTag] = useState("1.0.9");
  const gpo = useMemo(() => buildGpoDeploymentFiles({ uncSharePath: unc, versionTag: verTag, useMachineStartupScript: true, installToAllUsers: true }), [unc, verTag]);

  const [comps, setComps] = useState<InstallComponentFlags>({ designer: true, printEngineRuntime: true, printStation: true, aiLayoutModule: false, bundledFontPack: true });
  const norm = normalizeComponentSelection(comps);

  return (
    <>
      <SectionCard title="集中驱动部署与定制安装包参数生成" desc="预置企业名称、默认打印机、内置驱动型号与模板预装策略，一键生成 NSIS 静默安装参数与批量部署 PowerShell 脚本。">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          <TextField label="企业 / 品牌名称" value={brand} onChange={setBrand} />
          <TextField label="默认标签打印机" value={printer} onChange={setPrinter} />
          <TextField label="预装驱动型号（留空跳过）" value={drvModel} onChange={setDrvModel} />
          <SwitchRow label="静默安装 (/VERYSILENT)" checked={silent} onChange={setSilent} />
          <SwitchRow label="预装标准行业模板包" checked={preload} onChange={setPreload} />
        </div>
        <div className="flex flex-wrap gap-2">
          <ActionBtn variant="primary" onClick={() => downloadTextFile("deploy-LWLabel.ps1", ci.powershellDeployScript, "text/plain")}>下载部署 PowerShell 脚本</ActionBtn>
          <ActionBtn onClick={() => downloadTextFile("custom-install-manifest.json", ci.configJson, "application/json")}>下载定制清单 JSON</ActionBtn>
        </div>
        <CodePreview value={ci.silentCommandLine + "\n\n" + ci.powershellDeployScript} />
      </SectionCard>
      <SectionCard title="组策略 GPO 企业静默分发（启动脚本 + 策略注册表文件）" desc="生成放到 SYSVOL 共享下的计算机启动 PowerShell 脚本与幂等版本标记；配合 gpmc.msc 计算机配置→脚本(启动) 一次下发全车间电脑。">
        <div className="flex flex-wrap items-center gap-3">
          <TextField label="软件分发共享 UNC 路径" value={unc} onChange={setUnc} />
          <TextField label="强制升级版本号" value={verTag} onChange={setVerTag} />
          <ActionBtn onClick={() => downloadTextFile("LWLabel-GPO-Startup.ps1", gpo.startupPs1, "text/plain")}>下载 GPO 启动脚本 (.ps1)</ActionBtn>
          <ActionBtn onClick={() => downloadTextFile("deploy-package.reg", gpo.registryReg, "text/plain")}>下载策略注册表模板 (.reg)</ActionBtn>
        </div>
        <div className="text-xs text-muted">{gpo.policyNote} {gpo.readmeSteps.join(" ")}</div>
      </SectionCard>
      <SectionCard title="安装组件按需裁剪（自动依赖闭环检查）" desc="纯打印工位可只装 Print Station / 运行时，省掉设计器与 AI 模型体积；勾选打印站或设计器时自动强制保留运行时依赖。">
        <div className="flex flex-wrap gap-3">
          <SwitchRow label="设计器 Designer" checked={comps.designer} onChange={(v) => setComps((c) => ({ ...c, designer: v }))} />
          <SwitchRow label="打印引擎运行时 Runtime" checked={comps.printEngineRuntime} onChange={(v) => setComps((c) => ({ ...c, printEngineRuntime: v }))} />
          <SwitchRow label="打印工作站 Print Station" checked={comps.printStation} onChange={(v) => setComps((c) => ({ ...c, printStation: v }))} />
          <SwitchRow label="本地 AI 排版模块" checked={comps.aiLayoutModule} onChange={(v) => setComps((c) => ({ ...c, aiLayoutModule: v }))} />
          <SwitchRow label="免费可商用中文字体包" checked={comps.bundledFontPack} onChange={(v) => setComps((c) => ({ ...c, bundledFontPack: v }))} />
        </div>
        <div className="text-xs text-text">裁剪后预计下载体积：<b>{norm.estimatedDownloadMb} MB</b> · 核心组件 {norm.selectedCount} 个 · 构建参数：<code className="font-mono">{norm.buildFeaturesFlags.join(" ") || "default"}</code></div>
        {norm.notes.length > 0 ? <div className="text-xs text-amber-600">{norm.notes.join("；")}</div> : null}
      </SectionCard>
    </>
  );
}

function BackupLogsSection() {
  const bk = useMemo(() => createSystemBackupBundle(BACKUP_SAMPLE_ITEMS, "full"), []);
  const [restoreInput, setRestoreInput] = useState(bk.json);
  const [strategy, setStrategy] = useState<"merge" | "overwrite">("merge");
  const [showResult, setShowResult] = useState(false);
  const rst = useMemo(() => planSystemRestore(restoreInput, strategy, BACKUP_SAMPLE_ITEMS.map((i) => `${i.category}:${i.name}`)), [restoreInput, strategy]);

  const [logBuf] = useState(() => new DiagnosticLogBuffer(500, "info"));
  const [levelFilter, setLevelFilter] = useState<LogSeverity>("info");
  const [diagMode, setDiagMode] = useState(false);
  const [keyword, setKeyword] = useState("");
  const [logs, setLogs] = useState<AppLogRecord[]>(() => {
    const seed: AppLogRecord[] = [
      { timeIso: "2026-12-30T10:00:01Z", level: "info", category: "engine", message: "打印引擎启动，加载 TSPL/ZPL 双通道" },
      { timeIso: "2026-12-30T10:00:04Z", level: "debug", category: "sql", message: "SELECT id, sku FROM work_order LIMIT 100" },
      { timeIso: "2026-12-30T10:00:09Z", level: "warn", category: "printer", message: "QR-588 碳带余量估算偏低，请准备更换" },
      { timeIso: "2026-12-30T10:00:12Z", level: "error", category: "rfid", message: "标签 Inlay 写入校验失败，已按 VOID 策略隔离" },
    ];
    for (const s of seed) logBuf.push(s);
    return logBuf.query({ minLevel: "debug" });
  });

  const refreshLogs = (lv: LogSeverity, kw: string) => setLogs(logBuf.query({ minLevel: lv, keyword: kw || undefined }));

  return (
    <>
      <SectionCard title="系统数据库备份与还原向导（SHA-256 清单逐项校验）" desc="打包模板库、数据源连接说明、全局变量与系统配置；还原前逐文件核对哈希值，防止损坏的备份覆盖正式库。">
        <div className="flex flex-wrap items-center gap-2">
          <ActionBtn variant="primary" onClick={() => downloadTextFile("lwlabel-backup-20261230.json", bk.json, "application/json")}>下载系统完整备份 (.json)</ActionBtn>
          <label className="text-xs text-accent cursor-pointer underline">从本地备份文件还原并校验<input type="file" accept=".json" className="hidden" onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) { setRestoreInput(await f.text()); setShowResult(true); }
          }} /></label>
          <SelectField label="冲突还原策略" value={strategy} onChange={(v) => { setStrategy(v as "merge" | "overwrite"); setShowResult(true); }} options={[{ value: "merge", label: "合并：仅补充新增项" }, { value: "overwrite", label: "覆盖：同名项用备份替换" }]} />
          <ActionBtn onClick={() => setShowResult(true)}>执行还原前预检</ActionBtn>
        </div>
        {showResult ? (
          <div className={`rounded-lg border p-3 text-xs space-y-1 ${rst.ok ? "border-emerald-500/40 bg-emerald-500/5" : "border-red-500/40 bg-red-500/5"}`}>
            <div className="font-semibold">{rst.ok ? "预检通过，可安全执行还原" : "预检未通过"}</div>
            {rst.error ? <div className="text-red-500">{rst.error}</div> : null}
            {rst.warnings.map((w) => <div key={w} className="text-amber-600">{w}</div>)}
            <div>计划步骤：{rst.steps.join(" → ")}</div>
          </div>
        ) : null}
      </SectionCard>
      <SectionCard title="系统日志分级与诊断模式" desc="默认 INFO 级过滤高频 DEBUG 细节；开启“诊断模式”后实时放行 DEBUG 日志，支持级别/关键字筛选与一键导出。">
        <div className="flex flex-wrap items-center gap-3">
          <SwitchRow label="诊断模式（放行 DEBUG）" checked={diagMode} onChange={(v) => { setDiagMode(v); logBuf.setDiagnosticMode(v); setLogs(logBuf.query({ minLevel: levelFilter, keyword: keyword || undefined })); }} />
          <SelectField label="显示最低级别" value={levelFilter} onChange={(v) => { const lv = v as LogSeverity; setLevelFilter(lv); refreshLogs(lv, keyword); }} options={[
            { value: "debug", label: "DEBUG 调试" }, { value: "info", label: "INFO 信息" }, { value: "warn", label: "WARN 警告" }, { value: "error", label: "ERROR 错误" },
          ]} />
          <TextField label="关键字过滤" value={keyword} onChange={(v) => { setKeyword(v); refreshLogs(levelFilter, v); }} />
          <ActionBtn onClick={() => {
            const samples: AppLogRecord[] = [
              { timeIso: new Date().toISOString(), level: "debug", category: "diag", message: `手动抓取诊断快照 diag=${diagMode}` },
              { timeIso: new Date().toISOString(), level: "info", category: "ui", message: "操作员手动注入测试日志" },
            ];
            samples.forEach((s) => logBuf.push(s));
            refreshLogs(levelFilter, keyword);
          }}>注入实时日志</ActionBtn>
          <ActionBtn variant="primary" onClick={() => downloadTextFile("lwlabel-runtime.log", logs.map((l) => `[${l.timeIso}] [${l.level.toUpperCase()}] [${l.category}] ${l.message}`).join("\n"), "text/plain")}>导出日志文件</ActionBtn>
        </div>
        <div className="max-h-44 overflow-auto rounded-lg border border-border bg-surface-2 p-2 font-mono text-[11px] space-y-1">
          {logs.map((l, i) => <div key={`${i}-${l.timeIso}`} className={l.level === "error" ? "text-red-500" : l.level === "warn" ? "text-amber-600" : l.level === "debug" ? "text-sky-500" : "text-text"}>[{l.level}] [{l.category}] {l.message}</div>)}
          {logs.length === 0 ? <div className="text-muted">无匹配日志（低于推送阈值的历史日志不会留存，开启诊断模式后新日志将完整记录）</div> : null}
        </div>
      </SectionCard>
    </>
  );
}

function DiagSandboxSection() {
  const [appVer, setAppVer] = useState("1.0.9");
  const [fakePwd, setFakePwd] = useState("DbP@ssw0rd123");
  const [token, setToken] = useState("ghp_exampleTokenSecret999");
  const bundleInfo = useMemo(() => buildRemoteDiagnosticBundle({
    appVersion: appVer, osInfo: "Windows 10/11 x64", printers: ["QR-588 (USB002)", "ZT411 (192.168.1.50)"],
    configSummary: { databaseUrl: "mysql://mes-db:3306/lwlabel", password: fakePwd, apiToken: token, defaultPrinter: "QR-588" },
    logs: [{ timeIso: "2026-12-30T10:00:09Z", level: "warn", category: "printer", message: "碳带余量偏低" }, { timeIso: "2026-12-30T10:00:12Z", level: "info", category: "engine", message: "自检通过" }],
    recentJobSummary: "近 1 小时打印 12,400 张，失败 0 张，平均 3.8 张/秒",
  }), [appVer, fakePwd, token]);

  const [pol, setPol] = useState<SandboxPolicy>({ maxConcurrentJobs: 2, jobTimeoutMs: 30000, memoryCapMb: 512, maxRestartsInWindow: 2, circuitCooldownMs: 60000 });
  const [st, setSt] = useState<SandboxState>({ activeJobs: 0, recentCrashesMs: [], circuitOpenUntilMs: 0, crashedWorkerPid: null });
  const [events, setEvents] = useState<string[]>([]);
  const [nowBase, setNowBase] = useState(() => Date.now());
  const adm = evaluateSandboxAdmission(st, pol, nowBase);

  const act = (ev: "jobStart" | "jobFinish" | "jobTimeout" | "workerCrash", label: string) => {
    const t = nowBase + events.length * 1000;
    const next = reduceSandboxWatchdog(st, ev, pol, t);
    setSt(next);
    setNowBase(t + 1000);
    setEvents((list) => [`${new Date(t).toLocaleTimeString()} · ${label} → 当前活跃槽 ${next.activeJobs}，窗口内崩溃/超时 ${next.recentCrashesMs.length} 次${next.circuitOpenUntilMs > t ? `，熔断冷却至 ${new Date(next.circuitOpenUntilMs).toLocaleTimeString()}` : ""}`, ...list.slice(0, 6)]);
  };

  return (
    <>
      <SectionCard title="远程诊断包收集（真实生成可解压 ZIP 并自动脱敏）" desc="自动打包系统概况、打印机列表、已脱敏配置摘要、近期日志与诊断报告 5 个文件为标准 .zip；敏感字段自动替换打码。">
        <div className="flex flex-wrap items-center gap-3">
          <TextField label="当前版本号" value={appVer} onChange={setAppVer} />
          <TextField label="测试敏感密码（将被打码）" value={fakePwd} onChange={setFakePwd} />
          <TextField label="测试令牌（将被打码）" value={token} onChange={setToken} />
          <ActionBtn variant="primary" onClick={() => downloadBinaryFile(`LWLabel-Diag-${appVer}.zip`, bundleInfo.zipBytes, "application/zip")}>下载远程诊断包 (.zip)</ActionBtn>
          <Badge tone="ok">已自动脱敏 {bundleInfo.sensitiveMaskedCount} 处敏感值</Badge>
        </div>
        <div className="text-xs text-muted">包内清单：{bundleInfo.files.map((f) => `${f.name} (${f.content.length}字符)`).join(" · ")}</div>
        <CodePreview value={bundleInfo.files.map((f) => `// ${f.name}\n${f.content.slice(0, 400)}`).join("\n\n")} />
      </SectionCard>
      <SectionCard title="打印引擎运行沙箱隔离（并发上限 / 崩溃熔断 / 超时不拖垮主程序）" desc="打印作业放入独立沙箱 Worker 运行；短时间内反复崩溃超过阈值即跳闸熔断，冷却期内拒绝派单，保护设计界面与历史作业数据不崩溃。">
        <div className="flex flex-wrap items-center gap-3">
          <NumField label="沙箱最大并发作业" value={pol.maxConcurrentJobs} min={1} max={16} onChange={(v) => setPol((p) => ({ ...p, maxConcurrentJobs: v }))} />
          <NumField label="熔断最大重启次数" value={pol.maxRestartsInWindow} min={1} max={10} onChange={(v) => setPol((p) => ({ ...p, maxRestartsInWindow: v }))} />
          <NumField label="熔断冷却(秒)" value={pol.circuitCooldownMs / 1000} min={5} max={600} onChange={(v) => setPol((p) => ({ ...p, circuitCooldownMs: v * 1000 }))} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Badge tone={adm.admitted ? "ok" : "off"}>{adm.admitted ? "运行正常 · 允许派单" : `熔断中 · ${adm.reason}`}</Badge>
          <ActionBtn onClick={() => act("jobStart", "提交沙箱作业")}>提交作业</ActionBtn>
          <ActionBtn onClick={() => act("jobFinish", "沙箱作业完成释放槽")}>作业完成</ActionBtn>
          <ActionBtn onClick={() => act("workerCrash", "沙箱 Worker 崩溃（独立进程）")}>模拟 Worker 崩溃</ActionBtn>
          <ActionBtn variant="ghost" onClick={() => { setSt({ activeJobs: 0, recentCrashesMs: [], circuitOpenUntilMs: 0, crashedWorkerPid: null }); setNowBase(Date.now() + 3600000); setEvents([]); }}>重置沙箱状态</ActionBtn>
        </div>
        <div className="text-xs text-muted">主设计器状态：✅ 始终保持响应（模拟崩溃不导致本页面报错退出）· 当前活跃沙箱作业 {st.activeJobs}</div>
        <div className="text-xs space-y-1">{events.map((e, i) => <div key={`${i}-${e}`} className="text-text">• {e}</div>)}</div>
      </SectionCard>
    </>
  );
}

function MetaCloneSection() {
  const [meta, setMeta] = useState<DocMetadata>(() => createDocMetadata({ title: "医疗器械 UDI 标签-中性盐雾型", author: "张工", company: "苏州精密制造", department: "包装工程部", keywords: "UDI GS1 DI 盐雾 医疗", customProperties: { 客户编码: "CUS-904", 法规等级: "II类" } }));
  const [query, setQuery] = useState("");
  const [customKey, setCustomKey] = useState("");
  const [customVal, setCustomVal] = useState("");
  const match = searchMetadataMatches(meta, query);

  const [templates, setTemplates] = useState<NamedTemplateEntry[]>([
    { id: "tpl-std-100x70", name: "标准外箱标签 100x70", isDefault: true },
    { id: "tpl-udi-6040", name: "UDI 医疗器械标签 60x40", isDefault: false },
  ]);
  const [docJson, setDocJson] = useState('{"schemaVersion":1,"name":"标准外箱标签 100x70","objects":[{"id":"obj-1","type":"text","content":"{{料号}}"},{"id":"obj-2","type":"barcode","barcodeType":"Code128","content":"{{SN}}"}]}');
  const [cloneMsg, setCloneMsg] = useState("");
  const startup = resolveStartupTemplate(templates);

  return (
    <>
      <SectionCard title="文档属性与元数据记录（支持自定义属性与全文检索）" desc="记录标题、作者、公司、部门、标签与修订号；每次编辑自动递增修订号并更新修改时间。">
        <div className="grid grid-cols-2 md:grid-cols-4 gap-2">
          <TextField label="标题" value={meta.title} onChange={(v) => setMeta((m) => touchDocMetadata({ ...m, title: v }))} />
          <TextField label="作者" value={meta.author} onChange={(v) => setMeta((m) => touchDocMetadata({ ...m, author: v }))} />
          <TextField label="公司" value={meta.company} onChange={(v) => setMeta((m) => touchDocMetadata({ ...m, company: v }))} />
          <TextField label="部门" value={meta.department} onChange={(v) => setMeta((m) => touchDocMetadata({ ...m, department: v }))} />
          <TextField label="关键词（空格分隔）" value={meta.keywords} onChange={(v) => setMeta((m) => touchDocMetadata({ ...m, keywords: v }))} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <TextField label="自定义属性名" value={customKey} onChange={setCustomKey} />
          <TextField label="自定义属性值" value={customVal} onChange={setCustomVal} />
          <ActionBtn disabled={!customKey.trim()} onClick={() => { setMeta((m) => touchDocMetadata({ ...m, customProperties: { ...m.customProperties, [customKey.trim()]: customVal } })); setCustomKey(""); setCustomVal(""); }}>添加属性</ActionBtn>
        </div>
        <div className="text-xs text-muted">修订号 v{meta.revisionNumber} · 修改时间 {meta.modifiedAtIso} · 属性：{Object.entries(meta.customProperties).map(([k, v]) => `${k}=${v}`).join(", ")}</div>
        <div className="flex flex-wrap items-center gap-3">
          <TextField label="全文检索测试（输入标题/关键词/自定义值如 盐雾 或 CUS-904）" value={query} onChange={setQuery} />
          <Badge tone={match ? "ok" : "off"}>{match ? "命中匹配" : "未命中"}</Badge>
          <ActionBtn onClick={() => downloadTextFile("metadata.json", JSON.stringify(meta, null, 2), "application/json")}>导出文档属性 JSON</ActionBtn>
        </div>
      </SectionCard>
      <SectionCard title="默认模板与模板克隆（Clone 自动重建对象 ID 防止跨文档引用冲突）" desc="克隆模板时深拷贝全部对象并重发全新唯一 ID，原模板不受影响；设为默认模板后新标签/启动可直接基于它创建。">
        <TextField label="模板 JSON 预览（可编辑）" value={docJson} onChange={setDocJson} />
        <div className="space-y-2 text-xs">
          {templates.map((t) => (
            <div key={t.id} className="flex flex-wrap items-center justify-between rounded-lg border border-border p-2.5">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-text">{t.name}</span>
                {t.isDefault ? <Badge tone="ok">默认模板</Badge> : null}
              </div>
              <div className="flex gap-2">
                <ActionBtn onClick={() => setTemplates((list) => markDefaultTemplate(list, t.id))}>设为默认</ActionBtn>
                <ActionBtn onClick={() => {
                  const target = templates.find((x) => x.id === t.id);
                  const c = cloneTemplateContent(docJson, `${target?.name ?? "模板"}-副本`);
                  if (!c.ok) { setCloneMsg(`克隆失败：${c.error ?? "未知错误"}`); return; }
                  const clonedObj = JSON.parse(c.json) as { name?: string };
                  const newId = `tpl-clone-${templates.length + 1}`;
                  const resolvedName = clonedObj.name ?? `${target?.name ?? "模板"}-副本`;
                  setTemplates((list) => [...list, { id: newId, name: resolvedName, isDefault: false }]);
                  setCloneMsg(`已克隆为「${resolvedName}」，重发 ${c.newObjectIds} 个对象新 ID`);
                }}>克隆</ActionBtn>
              </div>
            </div>
          ))}
        </div>
        {cloneMsg ? <Badge tone="ok">{cloneMsg}</Badge> : null}
        <div className="text-xs text-muted">当前启动/新建将优先使用默认模板：<b>{startup?.name ?? "（系统空白模板）"}</b></div>
      </SectionCard>
    </>
  );
}
