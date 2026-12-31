/** 预览、监控、运维与企业部署（16 项：#440/#443/#444/#450/#452/#453/#455-#458/#461-#466）。 */
import { sha256Hex } from "./sha256";

export type DataRow = Record<string, string>;

/** #440 实时预览数据库数据（真数据 vs 占位符一键切换） */
export interface PreviewObjectBinding { id: string; content: string; field?: string; fallbackText?: string }
export function resolvePreviewData(
  objects: readonly PreviewObjectBinding[],
  rows: readonly DataRow[],
  currentRowIndex: number,
  mode: "live" | "placeholder",
): { rowIndex: number; rowCount: number; resolved: { id: string; displayText: string; isRealData: boolean }[]; notice: string } {
  const rowIndex = rows.length > 0 ? Math.min(rows.length - 1, Math.max(0, Math.floor(currentRowIndex))) : 0;
  const row = rows[rowIndex];
  const resolved = objects.map((o) => {
    if (mode === "placeholder" || !o.field) return { id: o.id, displayText: o.content || o.fallbackText || "占位文本", isRealData: false };
    const v = row?.[o.field];
    return { id: o.id, displayText: v !== undefined && v !== "" ? v : `〈${o.field} 空值〉`, isRealData: true };
  });
  return {
    rowIndex,
    rowCount: rows.length,
    resolved,
    notice: mode === "live" ? `实时真数据预览（第 ${rows.length ? rowIndex + 1 : 0} / ${rows.length} 条记录）` : "占位符预览模式：不加载数据库字段值，仅显示设计期默认文本",
  };
}

/** #443 打印作业状态实时监控（当前页/总页、百分比、状态） */
export type JobRunStatus = "queued" | "spooling" | "printing" | "paused" | "completed" | "failed" | "cancelled";
export interface LiveJobState { id: string; printerName: string; currentPage: number; totalPages: number; status: JobRunStatus; startedAtMs: number; elapsedMs: number; error?: string }

export function computeLiveJobProgress(job: LiveJobState): { percent: number; statusLabel: string; etaSeconds: number | null; tone: "neutral" | "ok" | "warn" | "danger" } {
  const pct = job.status === "completed" ? 100 : job.totalPages <= 0 ? 0 : Math.min(100, Math.round(job.currentPage / job.totalPages * 100));
  const labels: Record<JobRunStatus, string> = {
    queued: "排队等待中", spooling: "正在生成/发送打印指令", printing: "正在打印", paused: "已暂停（等待操作员恢复）", completed: "已完成", failed: "打印失败", cancelled: "已取消",
  };
  const tone = job.status === "failed" || job.status === "cancelled" ? "danger" : job.status === "paused" ? "warn" : job.status === "completed" ? "ok" : "neutral";
  const etaSeconds = job.status === "printing" && job.currentPage > 0 && job.totalPages > job.currentPage
    ? Math.round((job.elapsedMs / job.currentPage) * (job.totalPages - job.currentPage) / 1000)
    : null;
  return { percent: pct, statusLabel: labels[job.status] + (job.error ? `：${job.error}` : ""), etaSeconds, tone };
}

/** #444 打印机队列状态角标 */
export interface PrinterQueueSummary { printerName: string; runningJobs: number; waitingJobs: number; failedJobs: number; paused: boolean }
export function computePrinterQueueBadge(q: PrinterQueueSummary): { text: string; tone: "ok" | "warn" | "danger" | "neutral"; show: boolean; tooltip: string } {
  if (q.failedJobs > 0) return { text: `${q.failedJobs} 错`, tone: "danger", show: true, tooltip: `${q.printerName}：${q.failedJobs} 个失败任务需处理` };
  if (q.paused) return { text: "暂停", tone: "warn", show: true, tooltip: `${q.printerName}：打印队列已暂停` };
  const active = q.runningJobs + q.waitingJobs;
  if (active > 0) return { text: String(active), tone: "ok", show: true, tooltip: `${q.printerName}：正在打印 ${q.runningJobs}，排队 ${q.waitingJobs}` };
  return { text: "", tone: "neutral", show: false, tooltip: `${q.printerName}：空闲` };
}

/** #450 多进程并行渲染加速：任务分片 + Amdahl 加速比估算 */
export function planParallelRenderChunks(totalLabels: number, workerCount: number): { workerIndex: number; startIndex: number; endIndexExclusive: number; count: number }[] {
  const total = Math.max(0, Math.floor(totalLabels));
  const w = Math.max(1, Math.min(64, Math.floor(workerCount)));
  if (total === 0) return [];
  const actualWorkers = Math.min(w, total);
  const per = Math.floor(total / actualWorkers);
  const rem = total % actualWorkers;
  const chunks: { workerIndex: number; startIndex: number; endIndexExclusive: number; count: number }[] = [];
  let cursor = 0;
  for (let i = 0; i < actualWorkers; i++) {
    const count = per + (i < rem ? 1 : 0);
    chunks.push({ workerIndex: i, startIndex: cursor, endIndexExclusive: cursor + count, count });
    cursor += count;
  }
  return chunks;
}

export function estimateParallelRenderGain(workerCount: number, serialShare = 0.12): { speedup: number; estimatedTimeRatioPct: number } {
  const p = Math.max(1, workerCount);
  const s = Math.min(0.95, Math.max(0.01, serialShare));
  const speedup = 1 / (s + (1 - s) / p);
  const ratioPct = 100 / speedup;
  return { speedup: Math.round(speedup * 100) / 100, estimatedTimeRatioPct: Math.round(ratioPct * 10) / 10 };
}
/** #452 防重复发送断点重传（记录已确认作业边界） */
export interface SendCheckpoint {
  batchId: string;
  dataFingerprint: string; // 内容哈希，内容变动后拒绝盲续传防止串单
  totalItems: number;
  confirmedBoundary: number; // 连续已确认前缀下标（exclusive），断点从此索引续传
  sentUnconfirmedIds: number[];
  updatedAtIso: string;
}

export function createSendCheckpoint(batchId: string, batchContentText: string, totalItems: number): SendCheckpoint {
  return { batchId, dataFingerprint: sha256Hex(batchContentText).slice(0, 24), totalItems: Math.max(0, totalItems), confirmedBoundary: 0, sentUnconfirmedIds: [], updatedAtIso: new Date().toISOString() };
}

export function recordConfirmedBatchItems(cp: SendCheckpoint, indices: readonly number[], nowIso = new Date().toISOString()): SendCheckpoint {
  const inRange = (i: number) => Number.isInteger(i) && i >= 0 && i < cp.totalItems;
  const set = new Set<number>(indices.filter(inRange));
  // 允许索引集合推进到连续无空洞的前缀
  const allConfirmed = new Set<number>();
  for (let i = 0; i < cp.confirmedBoundary; i++) allConfirmed.add(i);
  // 乱序到达的确认（例如先收到第 3 张的 ACK）必须保留下来，否则前缀推进时会被丢掉并导致重复补打。
  for (const i of cp.sentUnconfirmedIds) if (inRange(i)) allConfirmed.add(i);
  set.forEach((i) => allConfirmed.add(i));
  let boundary = cp.confirmedBoundary;
  while (allConfirmed.has(boundary) && boundary < cp.totalItems) boundary++;
  const pending = Array.from(allConfirmed).filter((i) => i >= boundary).sort((a, b) => a - b);
  return { ...cp, confirmedBoundary: boundary, sentUnconfirmedIds: pending, updatedAtIso: nowIso };
}

export function planCheckpointResume(cp: SendCheckpoint, currentBatchContentText: string): {
  canResume: boolean; resumeFromIndex: number; remainingCount: number; reason: string;
} {
  const fp = sha256Hex(currentBatchContentText).slice(0, 24);
  if (cp.confirmedBoundary >= cp.totalItems) return { canResume: false, resumeFromIndex: cp.confirmedBoundary, remainingCount: 0, reason: "该批次已全部确认送达，无需重传（防止重复打印）" };
  if (fp !== cp.dataFingerprint) return { canResume: false, resumeFromIndex: 0, remainingCount: cp.totalItems, reason: "当前模板/数据内容与上次断点时不一致，安全策略要求从头重打以保障一致性" };
  const remaining = cp.totalItems - cp.confirmedBoundary;
  return { canResume: true, resumeFromIndex: cp.confirmedBoundary, remainingCount: remaining, reason: `断点续传：跳过已确认送达的 ${cp.confirmedBoundary} 张标签，仅从第 ${cp.confirmedBoundary + 1} 张续传剩余 ${remaining} 张` };
}

/** #453 数据库连接池与缓存：纯内存 LRU + TTL 结果缓存与连接复用决策 */
export class QueryResultCache {
  private maxEntries: number;
  private ttlMs: number;
  private map = new Map<string, { value: DataRow[]; expiresAt: number }>();
  public hits = 0;
  public misses = 0;

  constructor(maxEntries = 64, ttlMs = 30000) {
    this.maxEntries = Math.max(1, maxEntries);
    this.ttlMs = Math.max(100, ttlMs);
  }

  get(key: string, nowMs: number): DataRow[] | null {
    const hit = this.map.get(key);
    if (!hit) { this.misses++; return null; }
    if (hit.expiresAt <= nowMs) { this.map.delete(key); this.misses++; return null; }
    // LRU 提升热度：删后重插到末尾
    this.map.delete(key);
    this.map.set(key, hit);
    this.hits++;
    return hit.value.map((r) => ({ ...r }));
  }

  set(key: string, value: readonly DataRow[], nowMs: number): void {
    this.map.delete(key);
    this.map.set(key, { value: value.map((r) => ({ ...r })), expiresAt: nowMs + this.ttlMs });
    while (this.map.size > this.maxEntries) {
      const oldest = this.map.keys().next().value;
      if (oldest === undefined) break;
      this.map.delete(oldest);
    }
  }

  clear(): void { this.map.clear(); }
  get size(): number { return this.map.size; }
}

export interface DbPoolConfig { maxConnections: number; idleTimeoutSeconds: number; resultCacheTtlMs: number; enableQueryCache: boolean }
export function planPoolAcquire(idleCount: number, inUseCount: number, maxConnections: number): { action: "reuseIdle" | "openNew" | "waitQueue"; waitEstimatedNote: string } {
  if (idleCount > 0) return { action: "reuseIdle", waitEstimatedNote: `复用池中空闲连接（当前空闲 ${idleCount} / 使用中 ${inUseCount}）` };
  if (inUseCount < maxConnections) return { action: "openNew", waitEstimatedNote: `连接池未满（${inUseCount}/${maxConnections}），新建物理连接并纳入池管理` };
  return { action: "waitQueue", waitEstimatedNote: `连接池已满（${inUseCount}/${maxConnections}），请求进入 FIFO 等待队列避免打爆数据库` };
}

/** #455 集中驱动部署与安装包定制 */
export interface CustomInstallerSpec {
  companyName: string; appDisplayName: string; defaultPrinterName: string;
  bundledDriverModel: string; silentInstall: boolean; preloadTemplates: boolean; createDesktopShortcut: boolean;
}
export function buildCustomInstallerDeployment(spec: CustomInstallerSpec): { configJson: string; silentCommandLine: string; powershellDeployScript: string; notes: string } {
  const cfg = {
    branding: { companyName: spec.companyName, appName: spec.appDisplayName, customSkin: true },
    defaultPrinter: spec.defaultPrinterName,
    preloadedPrinterDriver: spec.bundledDriverModel,
    preloadTemplates: spec.preloadTemplates,
    shortcuts: { desktop: spec.createDesktopShortcut },
    generatedBy: "LWLabel 企业安装包定制向导",
  };
  const silentFlag = spec.silentInstall ? " /S" : "";
  const silentCommandLine = `"LWLabel_1.0.x_x64-setup.exe"${silentFlag}`;
  const ps = [
    `# LWLabel 企业批量静默部署脚本（需在域管理员/Intune/SCCM 软件包上下文中运行）`,
    `$ErrorActionPreference = "Stop"`,
    `$exe = Join-Path $PSScriptRoot "LWLabel_1.0.x_x64-setup.exe"`,
    spec.silentInstall
      ? `$proc = Start-Process -FilePath $exe -ArgumentList '/S' -Wait -PassThru`
      : `$proc = Start-Process -FilePath $exe -Wait -PassThru`,
    `if ($proc.ExitCode -ne 0) { throw "LWLabel 安装失败，退出码 $($proc.ExitCode)" }`,
  ];
  if (spec.bundledDriverModel) ps.push(`# 若随包附带签名的打印机 INF 驱动，可使用：pnputil /add-driver "drivers\\*.inf" /install`);
  ps.push(`Write-Host "部署完成：${spec.appDisplayName}"`);
  return { configJson: JSON.stringify(cfg, null, 2), silentCommandLine, powershellDeployScript: ps.join("\r\n"), notes: "定制参数 JSON 将嵌入安装包默认配置（品牌名、默认打印机、预装驱动与模板）" };
}

/** #456 驱动配置文件导出 / 导入（.dat） */
export interface DriverConfigProfile {
  modelName: string;
  commandLanguage: "ZPL" | "TSPL" | "EPL" | "DPL";
  dpi: number;
  speedIps: number;
  darkness: number;
  tearOffsetDots: number;
  labelTopOffset: number;
  mediaType: "directThermal" | "thermalTransfer";
  customCommands: string;
}

const B64_ALPHABET = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
function encodeBase64Utf8(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const b0 = bytes[i] ?? 0, b1 = bytes[i + 1] ?? 0, b2 = bytes[i + 2] ?? 0;
    const tri = (b0 << 16) | (b1 << 8) | b2;
    out += B64_ALPHABET.charAt((tri >>> 18) & 63) + B64_ALPHABET.charAt((tri >>> 12) & 63)
      + (i + 1 < bytes.length ? B64_ALPHABET.charAt((tri >>> 6) & 63) : "=")
      + (i + 2 < bytes.length ? B64_ALPHABET.charAt(tri & 63) : "=");
  }
  return out;
}
function decodeBase64Utf8(b64: string): string {
  const clean = b64.replace(/\s+/g, "");
  const bytes: number[] = [];
  for (let i = 0; i < clean.length; i += 4) {
    const ch0 = clean.charAt(i), ch1 = clean.charAt(i + 1), ch2 = clean.charAt(i + 2), ch3 = clean.charAt(i + 3);
    // indexOf("") returns 0, so missing trailing characters must be rejected explicitly.
    if (!ch1) throw new Error("Invalid base64 character");
    const c0 = B64_ALPHABET.indexOf(ch0);
    const c1 = B64_ALPHABET.indexOf(ch1);
    const c2 = ch2 === "=" ? 0 : ch2 === "" ? -1 : B64_ALPHABET.indexOf(ch2);
    const c3 = ch3 === "=" ? 0 : ch3 === "" ? -1 : B64_ALPHABET.indexOf(ch3);
    if (c0 < 0 || c1 < 0 || c2 < 0 || c3 < 0) throw new Error("Invalid base64 character");
    const tri = (c0 << 18) | (c1 << 12) | (c2 << 6) | c3;
    bytes.push((tri >>> 16) & 0xff);
    if (clean.charAt(i + 2) !== "=") bytes.push((tri >>> 8) & 0xff);
    if (clean.charAt(i + 3) !== "=") bytes.push(tri & 0xff);
  }
  return new TextDecoder("utf-8", { fatal: true }).decode(new Uint8Array(bytes));
}

export function exportDriverProfileDat(profile: DriverConfigProfile): string {
  const b64 = encodeBase64Utf8(JSON.stringify(profile));
  return `LWDRVCFG1\r\n# model=${profile.modelName} lang=${profile.commandLanguage} dpi=${profile.dpi}\r\n${b64}\r\nCHECKSUM:${sha256Hex(b64).slice(0, 32)}`;
}

export function importDriverProfileDat(datText: string): { ok: boolean; profile?: DriverConfigProfile; error?: string } {
  const lines = datText.replace(/\r\n/g, "\n").split("\n").map((l) => l.trim()).filter((l) => l && !l.startsWith("#"));
  if (lines.length !== 3 || lines[0] !== "LWDRVCFG1") return { ok: false, error: "文件头无效：不是 LWLabel 驱动配置 .dat 文件" };
  const b64 = lines[1] ?? "", trailer = lines[2] ?? "";
  if (trailer !== `CHECKSUM:${sha256Hex(b64).slice(0, 32)}`) return { ok: false, error: "校验和不匹配：.dat 配置文件已损坏或被修改，拒绝导入" };
  try {
    const p = JSON.parse(decodeBase64Utf8(b64)) as DriverConfigProfile;
    if (!p.modelName || !p.commandLanguage || !(p.dpi > 0)) return { ok: false, error: "配置内容缺少型号或 DPI 字段" };
    return { ok: true, profile: p };
  } catch {
    return { ok: false, error: "配置内容 Base64/JSON 解码失败" };
  }
}
/** #457 组策略 GPO 企业静默分发 */
export interface GpoBundleOptions { uncSharePath: string; versionTag: string; useMachineStartupScript: boolean; installToAllUsers: boolean }
export function buildGpoDeploymentFiles(opts: GpoBundleOptions): { startupPs1: string; registryReg: string; readmeSteps: string[]; policyNote: string } {
  const unc = opts.uncSharePath.replace(/[\\/]+$/, "");
  const ps1 = [
    `$ver = "${opts.versionTag}"`,
    `$marker = "HKLM:\\SOFTWARE\\LWLabel\\DeployedVersion"`,
    `$installed = (Get-ItemProperty -Path $marker -ErrorAction SilentlyContinue).Version`,
    `if ($installed -ne $ver) {`,
    `  $setup = Join-Path "${unc}" "LWLabel_${opts.versionTag}_x64-setup.exe"`,
    `  $proc = Start-Process -FilePath $setup -ArgumentList '/S' -Wait -PassThru`,
    `  if ($proc.ExitCode -ne 0) { throw "LWLabel 安装失败，退出码 $($proc.ExitCode)" }`,
    `  New-Item -Path $marker -Force | Out-Null`,
    `  Set-ItemProperty -Path $marker -Name Version -Value $ver`,
    `}`,
  ].join("\r\n");
  const reg = `Windows Registry Editor Version 5.00\r\n\r\n[HKEY_LOCAL_MACHINE\\SOFTWARE\\LWLabel]\r\n"PolicySilentDeploy"=dword:00000001\r\n"DefaultPrinterMode"="EnterpriseManaged"\r\n`;
  return {
    startupPs1: ps1,
    registryReg: reg,
    readmeSteps: [
      `1. 将签名安装包 LWLabel_${opts.versionTag}_x64-setup.exe 与启动脚本放入域共享目录 ${unc}，并为 Domain Computers 组授予“读取和执行”权限。`,
      "2. 打开组策略管理控制台 (gpmc.msc)，新建 GPO “LWLabel 企业部署”，链接到目标计算机组织单位 (OU)。",
      opts.useMachineStartupScript
        ? "3. 编辑 GPO → 计算机配置 → 策略 → Windows 设置 → 脚本(启动/关机) → 启动 → PowerShell 脚本，添加该脚本。"
        : "3. 或使用 SCCM/MECM 应用程序包部署，将部署类型设置为系统上下文静默安装。",
      "4. 客户端在下次域刷新（gpupdate /force 或重启）时按版本标记自动检测并静默升级（避免重复弹窗）。",
    ],
    policyNote: "脚本带注册表版本标记去重：已部署同版本客户端直接跳过，不会每次开机重复安装。",
  };
}

/** #458 安装组件按需裁剪（设计器 / Print Engine Runtime / Print Station） */
export interface InstallComponentFlags { designer: boolean; printEngineRuntime: boolean; printStation: boolean; aiLayoutModule: boolean; bundledFontPack: boolean }
export const COMPONENT_SIZE_MB: Record<keyof InstallComponentFlags, number> = {
  designer: 85, printEngineRuntime: 32, printStation: 38, aiLayoutModule: 64, bundledFontPack: 96,
};

export function normalizeComponentSelection(sel: InstallComponentFlags): { normalized: InstallComponentFlags; selectedCount: number; estimatedDownloadMb: number; buildFeaturesFlags: string[]; notes: string[] } {
  const next = { ...sel };
  const notes: string[] = [];
  if (next.printStation && !next.printEngineRuntime) {
    next.printEngineRuntime = true;
    notes.push("已自动勾选 Print Engine Runtime：打印站（Print Station）运行依赖打印引擎");
  }
  if (!next.designer && !next.printEngineRuntime && !next.printStation) {
    next.printEngineRuntime = true;
    notes.push("三个核心模块均未选，已保底启用 Print Engine Runtime（否则安装包无任何可用功能）");
  }
  const sizeMb = (Object.keys(COMPONENT_SIZE_MB) as (keyof InstallComponentFlags)[]).reduce((acc, k) => acc + (next[k] ? COMPONENT_SIZE_MB[k] : 0), 0) + 26; // +26MB 基础 Tauri/WebView 壳
  const flags: string[] = [];
  if (next.designer) flags.push("--features designer");
  if (next.printEngineRuntime) flags.push("--features runtime");
  if (next.printStation) flags.push("--features print-station");
  if (next.aiLayoutModule) flags.push("--features ai-layout");
  return { normalized: next, selectedCount: [next.designer, next.printEngineRuntime, next.printStation].filter(Boolean).length, estimatedDownloadMb: sizeMb, buildFeaturesFlags: flags, notes };
}

/** #461 系统数据库备份与还原向导 */
export interface BackupItem { category: string; name: string; content: string }
export interface BackupManifest {
  schema: "lwlabel-backup-v1";
  createdAtIso: string;
  mode: "full" | "incremental";
  entries: { category: string; name: string; sha256: string; bytes: number }[];
}
export function createSystemBackupBundle(items: readonly BackupItem[], mode: "full" | "incremental"): { manifest: BackupManifest; json: string; itemCount: number } {
  const entries = items.map((it) => ({ category: it.category, name: it.name, sha256: sha256Hex(it.content), bytes: new TextEncoder().encode(it.content).length }));
  const manifest: BackupManifest = { schema: "lwlabel-backup-v1", createdAtIso: new Date().toISOString(), mode, entries };
  const payload = { manifest, data: items.map((it) => ({ category: it.category, name: it.name, content: it.content })) };
  return { manifest, json: JSON.stringify(payload), itemCount: items.length };
}
export function planSystemRestore(backupJson: string, strategy: "merge" | "overwrite", currentKeys: readonly string[]): { ok: boolean; steps: string[]; warnings: string[]; error?: string } {
  try {
    const parsed = JSON.parse(backupJson) as { manifest?: BackupManifest; data?: BackupItem[] };
    if (parsed.manifest?.schema !== "lwlabel-backup-v1" || !Array.isArray(parsed.data)) return { ok: false, steps: [], warnings: [], error: "备份文件格式无效或版本不受支持" };
    // 校验每个条目的哈希完整性
    for (const it of parsed.data) {
      const exp = parsed.manifest.entries.find((e) => e.name === it.name && e.category === it.category);
      if (!exp || exp.sha256 !== sha256Hex(it.content)) return { ok: false, steps: [], warnings: [], error: `备份内条目 ${it.category}/${it.name} 完整性校验失败，禁止还原以防损坏现有数据库` };
    }
    const curSet = new Set(currentKeys);
    const collisions = parsed.data.filter((d) => curSet.has(`${d.category}:${d.name}`)).length;
    const steps = [
      "第 1 步：自动为当前系统数据库生成本次还原前的安全快照（可一键回滚）",
      "第 2 步：停写新任务并加载备份清单（逐条通过 SHA-256 校验）",
      strategy === "overwrite"
        ? "第 3 步：覆盖模式——先清空同名冲突项再全量写入备份版本"
        : "第 3 步：合并模式——保留现有同名项，仅补充备份中新增的条目",
      "第 4 步：重建全文索引与数据源缓存，重启打印引擎服务并输出还原报告",
    ];
    return { ok: true, steps, warnings: [`同名冲突条目 ${collisions} 项（策略：${strategy === "overwrite" ? "备份覆盖现有" : "保留现有跳过"}）`] };
  } catch {
    return { ok: false, steps: [], warnings: [], error: "备份文件 JSON 解析失败" };
  }
}

/** #462 系统日志分级与诊断模式 */
export type LogSeverity = "debug" | "info" | "warn" | "error" | "fatal";
export interface AppLogRecord { timeIso: string; level: LogSeverity; category: string; message: string; durationMs?: number }
const LEVEL_WEIGHT: Record<LogSeverity, number> = { debug: 10, info: 20, warn: 30, error: 40, fatal: 50 };

export class DiagnosticLogBuffer {
  private capacity: number;
  private items: AppLogRecord[] = [];
  private level: LogSeverity = "info";
  public diagnosticMode = false;

  constructor(capacity = 2000, minLevel: LogSeverity = "info") { this.capacity = Math.max(50, capacity); this.level = minLevel; }

  push(r: AppLogRecord): boolean {
    if (LEVEL_WEIGHT[r.level] < LEVEL_WEIGHT[this.level]) return false;
    this.items.push(r);
    if (this.items.length > this.capacity) this.items.splice(0, this.items.length - this.capacity);
    return true;
  }

  setDiagnosticMode(on: boolean): void { this.diagnosticMode = on; this.level = on ? "debug" : "info"; }
  query(filter: { category?: string; keyword?: string; minLevel?: LogSeverity }): AppLogRecord[] {
    const minW = filter.minLevel ? LEVEL_WEIGHT[filter.minLevel] : 0;
    return this.items.filter((x) => LEVEL_WEIGHT[x.level] >= minW
      && (!filter.category || x.category === filter.category)
      && (!filter.keyword || x.message.toLowerCase().includes(filter.keyword.toLowerCase())));
  }
  exportText(): string { return this.items.map((x) => `${x.timeIso} [${x.level.toUpperCase()}] [${x.category}] ${x.message}${x.durationMs !== undefined ? ` (${x.durationMs}ms)` : ""}`).join("\r\n"); }
}

/** #463 远程诊断包收集（真实可解压的 ZIP 文件，CRC-32 + STORE 存储格式） */
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = (c & 1) ? (0xedb88320 ^ (c >>> 1)) : (c >>> 1);
    t[n] = c >>> 0;
  }
  return t;
})();

function crc32(data: Uint8Array): number {
  let crc = 0xffffffff;
  for (const byte of data) crc = (CRC_TABLE[(crc ^ byte) & 0xff] ?? 0) ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

export function createZipArchive(files: readonly { name: string; content: string }[]): Uint8Array {
  const enc = new TextEncoder();
  const chunks: Uint8Array[] = [];
  const central: Uint8Array[] = [];
  let offset = 0;
  const u16 = (v: number) => new Uint8Array([v & 0xff, (v >>> 8) & 0xff]);
  const u32 = (v: number) => new Uint8Array([v & 0xff, (v >>> 8) & 0xff, (v >>> 16) & 0xff, (v >>> 24) & 0xff]);

  for (const f of files) {
    const nameBytes = enc.encode(f.name);
    const dataBytes = enc.encode(f.content);
    const crc = crc32(dataBytes);
    const local = new Uint8Array(30 + nameBytes.length);
    local.set(u32(0x04034b50), 0); local.set(u16(20), 4); local.set(u16(0x0800), 6); local.set(u16(0), 8);
    local.set(u16(0x5021), 10); local.set(u16(0x0020), 12); local.set(u32(crc), 14);
    local.set(u32(dataBytes.length), 18); local.set(u32(dataBytes.length), 22);
    local.set(u16(nameBytes.length), 26); local.set(u16(0), 28);
    local.set(nameBytes, 30);
    chunks.push(local, dataBytes);

    const cd = new Uint8Array(46 + nameBytes.length);
    cd.set(u32(0x02014b50), 0); cd.set(u16(20), 4); cd.set(u16(20), 6); cd.set(u16(0x0800), 8); cd.set(u16(0), 10);
    cd.set(u16(0x5021), 12); cd.set(u16(0x0020), 14); cd.set(u32(crc), 16);
    cd.set(u32(dataBytes.length), 20); cd.set(u32(dataBytes.length), 24);
    cd.set(u16(nameBytes.length), 28); cd.set(u16(0), 30); cd.set(u16(0), 32); cd.set(u16(0), 34); cd.set(u16(0), 36);
    cd.set(u32(0), 38); cd.set(u32(offset), 42); cd.set(nameBytes, 46);
    central.push(cd);
    offset += local.length + dataBytes.length;
  }
  const cdSize = central.reduce((s, c) => s + c.length, 0);
  const eocd = new Uint8Array(22);
  eocd.set(u32(0x06054b50), 0); eocd.set(u16(0), 4); eocd.set(u16(0), 6);
  eocd.set(u16(files.length), 8); eocd.set(u16(files.length), 10);
  eocd.set(u32(cdSize), 12); eocd.set(u32(offset), 16); eocd.set(u16(0), 20);

  const out = new Uint8Array(offset + cdSize + 22);
  let p = 0;
  for (const c of chunks) { out.set(c, p); p += c.length; }
  for (const c of central) { out.set(c, p); p += c.length; }
  out.set(eocd, p);
  return out;
}

export function buildRemoteDiagnosticBundle(input: { appVersion: string; osInfo: string; printers: string[]; configSummary: Record<string, string>; logs: AppLogRecord[]; recentJobSummary: string }): {
  files: { name: string; content: string }[]; zipBytes: Uint8Array; sensitiveMaskedCount: number;
} {
  const cfgEntries = Object.entries(input.configSummary).map(([k, v]) => {
    if (/password|token|secret|pwd/i.test(k)) return [k, "********"] as const;
    return [k, v] as const;
  });
  let maskedCount = 0;
  for (const [k] of Object.entries(input.configSummary)) if (/password|token|secret|pwd/i.test(k)) maskedCount++;
  const files = [
    { name: "system-info.json", content: JSON.stringify({ appVersion: input.appVersion, os: input.osInfo, collectedAt: new Date().toISOString() }, null, 2) },
    { name: "printers.txt", content: input.printers.join("\r\n") },
    { name: "config-sanitized.json", content: JSON.stringify(Object.fromEntries(cfgEntries), null, 2) },
    { name: "application.log", content: input.logs.slice(-500).map((l) => `${l.timeIso} [${l.level.toUpperCase()}] [${l.category}] ${l.message}`).join("\r\n") },
    { name: "print-jobs.txt", content: input.recentJobSummary },
  ];
  return { files, zipBytes: createZipArchive(files), sensitiveMaskedCount: maskedCount };
}

/** #464 打印引擎运行沙箱隔离（崩溃域隔离、超时看门狗、熔断重启策略） */
export interface SandboxPolicy { maxConcurrentJobs: number; jobTimeoutMs: number; memoryCapMb: number; maxRestartsInWindow: number; circuitCooldownMs: number }
export interface SandboxState { activeJobs: number; recentCrashesMs: number[]; circuitOpenUntilMs: number; crashedWorkerPid: number | null }

export function evaluateSandboxAdmission(state: SandboxState, policy: SandboxPolicy, nowMs: number): { admitted: boolean; reason: string } {
  if (state.circuitOpenUntilMs > nowMs) {
    return { admitted: false, reason: `沙箱熔断保护开启中：最近频繁崩溃，还需冷却 ${Math.ceil((state.circuitOpenUntilMs - nowMs) / 1000)} 秒后才允许提交新任务，防止连环卡死主程序` };
  }
  if (state.activeJobs >= policy.maxConcurrentJobs) {
    return { admitted: false, reason: `沙箱并发槽已满（${state.activeJobs}/${policy.maxConcurrentJobs}），请稍后重试` };
  }
  return { admitted: true, reason: "沙箱资源与熔断器正常，可进入独立渲染工作进程执行" };
}

export function reduceSandboxWatchdog(state: SandboxState, event: "jobStart" | "jobFinish" | "jobTimeout" | "workerCrash", policy: SandboxPolicy, nowMs: number): SandboxState {
  if (event === "jobStart") return { ...state, activeJobs: state.activeJobs + 1 };
  if (event === "jobFinish") return { ...state, activeJobs: Math.max(0, state.activeJobs - 1) };
  // jobTimeout 或 workerCrash 均视为沙箱隔离捕获异常：不波及主进程，杀掉子进程并在受控窗口内重启
  const windowStart = nowMs - 5 * 60 * 1000;
  const recent = [...state.recentCrashesMs.filter((t) => t > windowStart), nowMs];
  const nextJobs = Math.max(0, state.activeJobs - 1);
  if (recent.length > policy.maxRestartsInWindow) {
    return { activeJobs: nextJobs, recentCrashesMs: recent, circuitOpenUntilMs: nowMs + policy.circuitCooldownMs, crashedWorkerPid: null };
  }
  return { ...state, activeJobs: nextJobs, recentCrashesMs: recent };
}

/** #465 文档属性与元数据记录 */
export interface DocMetadata {
  title: string; subject: string; author: string; company: string; department: string; keywords: string; category: string; comments: string;
  createdAtIso: string; modifiedAtIso: string; revisionNumber: number; customProperties: Record<string, string>;
}
export function createDocMetadata(partial: Partial<DocMetadata>, nowIso = new Date().toISOString()): DocMetadata {
  return {
    title: partial.title ?? "", subject: partial.subject ?? "", author: partial.author ?? "", company: partial.company ?? "", department: partial.department ?? "",
    keywords: partial.keywords ?? "", category: partial.category ?? "", comments: partial.comments ?? "",
    createdAtIso: partial.createdAtIso ?? nowIso, modifiedAtIso: nowIso, revisionNumber: Math.max(1, partial.revisionNumber ?? 1), customProperties: { ...(partial.customProperties ?? {}) },
  };
}
export function touchDocMetadata(meta: DocMetadata, nowIso = new Date().toISOString()): DocMetadata {
  return { ...meta, modifiedAtIso: nowIso, revisionNumber: meta.revisionNumber + 1 };
}
export function searchMetadataMatches(meta: DocMetadata, query: string): boolean {
  const q = query.trim().toLowerCase();
  if (!q) return true;
  const hay = [meta.title, meta.subject, meta.author, meta.company, meta.department, meta.keywords, meta.category, meta.comments, ...Object.values(meta.customProperties)].join(" ").toLowerCase();
  return hay.includes(q);
}

/** #466 默认模板与模板克隆（Clone）：深拷贝 JSON 并为对象重发新 ID 防止跨模板 ID 冲突 */
export function cloneTemplateContent(templateJson: string, newName: string): { ok: boolean; json: string; newObjectIds: number; error?: string } {
  try {
    const parsed = JSON.parse(templateJson) as Record<string, unknown>;
    if (!parsed || typeof parsed !== "object") return { ok: false, json: "", newObjectIds: 0, error: "模板内容不是合法对象 JSON" };
    const objects = Array.isArray(parsed["objects"]) ? parsed["objects"] as Record<string, unknown>[] : [];
    const idMap = new Map<string, string>();
    const freshByObject = new WeakMap<Record<string, unknown>, string>();
    let seed = 0;
    const collectIds = (node: Record<string, unknown>) => {
      seed++;
      const fresh = `obj_${Date.now().toString(36)}_${seed}_${Math.floor(Math.random() * 1e6).toString(36)}`;
      freshByObject.set(node, fresh);
      const oldId = typeof node["id"] === "string" ? node["id"] : "";
      if (oldId) idMap.set(oldId, fresh);
      const children = node["children"];
      if (Array.isArray(children)) {
        for (const child of children) if (child && typeof child === "object") collectIds(child as Record<string, unknown>);
      }
    };
    for (const o of objects) collectIds(o);

    const objectRefKeys = new Set(["groupId", "parentId", "linkedObjectId", "sourceObjectId", "baseObjectId", "targetObjectId"]);
    const objectRefArrayKeys = new Set(["objectIds", "groupIds", "linkedObjectIds"]);
    const cloneNode = (node: Record<string, unknown>): Record<string, unknown> => {
      const out: Record<string, unknown> = {};
      for (const [key, value] of Object.entries(node)) {
        if (key === "id") out[key] = freshByObject.get(node) ?? value;
        else if (key === "children" && Array.isArray(value)) {
          out[key] = value.map((child) => child && typeof child === "object" ? cloneNode(child as Record<string, unknown>) : child);
        } else if (objectRefKeys.has(key) && typeof value === "string") out[key] = idMap.get(value) ?? value;
        else if (objectRefArrayKeys.has(key) && Array.isArray(value)) {
          out[key] = value.map((v) => typeof v === "string" ? (idMap.get(v) ?? v) : v);
        } else out[key] = value;
      }
      return out;
    };
    parsed["objects"] = objects.map(cloneNode);
    parsed["name"] = newName;
    parsed["clonedAt"] = new Date().toISOString();
    return { ok: true, json: JSON.stringify(parsed), newObjectIds: seed };
  } catch (e) {
    return { ok: false, json: "", newObjectIds: 0, error: e instanceof Error ? e.message : String(e) };
  }
}

export interface NamedTemplateEntry { id: string; name: string; isDefault: boolean }
export function markDefaultTemplate(list: readonly NamedTemplateEntry[], targetId: string): NamedTemplateEntry[] {
  return list.map((t) => ({ ...t, isDefault: t.id === targetId }));
}
export function resolveStartupTemplate(list: readonly NamedTemplateEntry[]): NamedTemplateEntry | undefined {
  return list.find((t) => t.isDefault) ?? list[0];
}
