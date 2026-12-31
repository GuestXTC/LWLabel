/** 数据源与数据库连接扩展（#216/#217/#220/#221/#222/#223/#224/#225/#226/#227/#229/#230/#232/#235/#237/#240）。 */

export type Row = Record<string, string>;

/** #217 文本定长字段解析：按起始位置（1-based）与长度切分定长记录。 */
export interface FixedWidthFieldSpec { name: string; start: number; length: number; trim?: boolean }
export function parseFixedWidthText(
  text: string,
  specs: readonly FixedWidthFieldSpec[],
  opts: { skipHeader?: boolean; skipEmptyLines?: boolean } = {},
): Row[] {
  const skipEmpty = opts.skipEmptyLines ?? true;
  const rawLines = text.split(/\r?\n/);
  const lines = skipEmpty ? rawLines.filter((l) => l.trim().length > 0) : rawLines;
  const bodyLines = opts.skipHeader ? lines.slice(1) : lines;
  return bodyLines.map((line) => {
    const row: Row = {};
    for (const sp of specs) {
      const from = Math.max(0, sp.start - 1);
      const seg = line.slice(from, from + Math.max(0, sp.length));
      row[sp.name] = (sp.trim ?? true) ? seg.trim() : seg;
    }
    return row;
  });
}

/** #220 字段手动重命名别名：同时支持映射显示名与重命名记录键。 */
export function renameFieldsWithAliases(rows: readonly Row[], aliases: Readonly<Record<string, string>>): Row[] {
  return rows.map((r) => {
    const out: Row = {};
    for (const [k, v] of Object.entries(r)) {
      const alias = (aliases[k] ?? "").trim();
      out[alias || k] = v;
    }
    return out;
  });
}

export function fieldDisplayNames(headers: readonly string[], aliases: Readonly<Record<string, string>>): string[] {
  return headers.map((h) => (aliases[h] ?? "").trim() || h);
}

/** #221 字段数不匹配容错策略：padEmpty 补齐、truncate 截断、skipRow 丢弃、keepExtra 保留多余列、error 报错。 */
export type MismatchPolicy = "padEmpty" | "truncate" | "skipRow" | "keepExtra" | "error";
export function applyMismatchPolicy(
  rows: readonly Row[],
  expectedFields: readonly string[],
  policy: MismatchPolicy,
): { rows: Row[]; warnings: string[]; droppedCount: number } {
  const expected = new Set(expectedFields);
  const out: Row[] = [];
  const warnings: string[] = [];
  let droppedCount = 0;
  rows.forEach((r, idx) => {
    const keys = Object.keys(r);
    const missing = expectedFields.filter((f) => !(f in r));
    const extra = keys.filter((k) => !expected.has(k));
    if (missing.length === 0 && extra.length === 0) { out.push({ ...r }); return; }
    const desc = `第 ${idx + 1} 行字段不匹配（缺 ${missing.length} 列 / 多 ${extra.length} 列）`;
    if (policy === "error") {
      warnings.push(`${desc}：已按 error 策略中止`);
      out.push({ ...r, __mismatchError: desc });
      return;
    }
    if (policy === "skipRow") {
      droppedCount++;
      warnings.push(`${desc}：已跳过该行`);
      return;
    }
    const next: Row = { ...r };
    for (const f of missing) next[f] = policy === "padEmpty" || policy === "keepExtra" ? "" : (r[f] ?? "");
    if (policy === "truncate" || policy === "padEmpty") {
      for (const k of extra) { Reflect.deleteProperty(next, k); }
    }
    warnings.push(`${desc}：已按 ${policy} 处理`);
    out.push(next);
  });
  return { rows: out, warnings, droppedCount };
}

/** #222 一个模板绑定多个不同文本文件：主文件 + 多查找/副表按键关联或纵向拼接，保留来源追踪列。 */
export interface BoundTextFile { id: string; name: string; rows: readonly Row[]; role: "main" | "lookup" | "append"; keyField?: string }
export function bindMultipleTextFiles(files: readonly BoundTextFile[], joinKeyFallback?: string): Row[] {
  const main = files.find((f) => f.role === "main") ?? files[0];
  if (!main) return [];
  let result: Row[] = main.rows.map((r) => ({ ...r, __sourceFile: main.name }));
  const lookups = files.filter((f) => f.role === "lookup");
  for (const lk of lookups) {
    const key = lk.keyField ?? joinKeyFallback ?? Object.keys(result[0] ?? {})[0] ?? "id";
    const index = new Map<string, Row>();
    for (const r of lk.rows) {
      const k = r[key] ?? "";
      if (k !== "" && !index.has(k)) index.set(k, r);
    }
    result = result.map((row) => {
      const match = index.get(row[key] ?? "");
      const merged: Row = { ...row };
      if (match) {
        for (const [k, v] of Object.entries(match)) {
          if (k === key) continue;
          const target = k in merged ? `${k}_${lk.name.replace(/\.[^.]+$/, "")}` : k;
          merged[target] = v;
        }
      }
      return merged;
    });
  }
  for (const ap of files.filter((f) => f.role === "append")) {
    for (const r of ap.rows) result.push({ ...r, __sourceFile: ap.name });
  }
  return result;
}

/** #223 文件打印后删除/移动原文件选项：生成受约束的文件后处理计划（由本地桥接器执行，支持 Dry-Run）。 */
export interface PostPrintFilePlan {
  mode: "keep" | "move" | "delete";
  sourcePath: string;
  targetPath?: string;
  safetyNote: string;
}
export function planPostPrintFileAction(sourcePath: string, mode: "keep" | "move" | "delete", archiveDir?: string, now = new Date()): PostPrintFilePlan {
  const cleanSrc = sourcePath.trim();
  if (!cleanSrc) return { mode: "keep", sourcePath: "", safetyNote: "未指定源文件，保持不动" };
  if (mode === "keep") return { mode, sourcePath: cleanSrc, safetyNote: "保留原文件（默认安全选项）" };
  if (mode === "move") {
    const dir = (archiveDir ?? "").trim().replace(/[\\/]+$/, "");
    if (!dir) return { mode: "keep", sourcePath: cleanSrc, safetyNote: "未配置归档目录，已回退为保留原文件以防误移动" };
    const fileName = cleanSrc.split(/[\\/]/).pop() ?? "data.txt";
    const stamp = now.toISOString().replace(/[:.]/g, "-").slice(0, 19);
    return { mode, sourcePath: cleanSrc, targetPath: `${dir}/${stamp}_${fileName}`, safetyNote: "打印成功后移动到归档目录（重名加时间戳防覆盖）" };
  }
  return { mode, sourcePath: cleanSrc, safetyNote: "打印成功后删除原文件（建议仅对已确认无重试需求的文件使用）" };
}

/** #224 ODBC / OLE DB / Oracle / Access 连接串构建器（参数化转义单引号与分号）。 */
export interface DbConnectionParams {
  server?: string; port?: number; database?: string; user?: string; password?: string;
  filePath?: string; oracleService?: string; odbcDriver?: string; useTrusted?: boolean; encrypt?: boolean;
}
function stripConnControl(v: string): string {
  // NUL is never valid inside a driver connection string; keep all other password characters intact.
  const NUL = String.fromCharCode(0);
  return v.split(NUL).join("");
}
/** 仅 ODBC 驱动使用 {} 括号语法：含分号、大括号或首尾空白时整体包 {}，内部 } 双写。 */
function escapeOdbcValue(v: string): string {
  const clean = stripConnControl(v);
  if (/[;{}]/.test(clean) || /^\s|\s$/.test(clean)) return `{${clean.replace(/\}/g, "}}")}}`;
  return clean;
}
/** ADO.NET（SqlClient / MySqlConnector）与 OLE DB 使用双引号包裹，内部双引号双写。 */
function escapeQuotedConnValue(v: string): string {
  const clean = stripConnControl(v);
  if (/[\s;"'{}=]/.test(clean) || clean === "") return `"${clean.replace(/"/g, '""')}"`;
  return clean;
}
/** 仅用于 Oracle TNS 描述符内部的 HOST / SERVICE_NAME，不用于连接串 User Id / Password。 */
function escapeTnsValue(v: string): string {
  return stripConnControl(v).replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)").replace(/;/g, "\\;").replace(/=/g, "\\=");
}
function validPort(port: number | undefined, fallback: number): number {
  const value = port ?? fallback;
  if (!Number.isInteger(value) || value < 1 || value > 65535) {
    throw new Error(`数据库端口无效：${String(value)}`);
  }
  return value;
}
export function buildDbConnectionString(kind: "odbc" | "oledb" | "oracle" | "access" | "mssql" | "mysql", p: DbConnectionParams): string {
  const server = p.server ?? "127.0.0.1";
  if (kind === "oracle") {
    const port = validPort(p.port, 1521);
    const svc = p.oracleService ?? p.database ?? "ORCL";
    return `Data Source=(DESCRIPTION=(ADDRESS=(PROTOCOL=TCP)(HOST=${escapeTnsValue(server)})(PORT=${port}))(CONNECT_DATA=(SERVICE_NAME=${escapeTnsValue(svc)})));User Id=${escapeQuotedConnValue(p.user ?? "")};Password=${escapeQuotedConnValue(p.password ?? "")};`;
  }
  if (kind === "access") {
    return `Provider=Microsoft.ACE.OLEDB.12.0;Data Source=${escapeQuotedConnValue(p.filePath ?? "")};Persist Security Info=False;${p.password ? `Jet OLEDB:Database Password=${escapeQuotedConnValue(p.password)};` : ""}`;
  }
  if (kind === "oledb") {
    const port = p.port === undefined ? "" : `,${validPort(p.port, 1433)}`;
    return `Provider=SQLNCLI11;Data Source=${escapeQuotedConnValue(`${server}${port}`)};Initial Catalog=${escapeQuotedConnValue(p.database ?? "")};${p.useTrusted ? "Integrated Security=SSPI;" : `User ID=${escapeQuotedConnValue(p.user ?? "")};Password=${escapeQuotedConnValue(p.password ?? "")};`}`;
  }
  if (kind === "odbc") {
    const safeDriver = stripConnControl(p.odbcDriver ?? "ODBC Driver 17 for SQL Server").replace(/[{}]/g, "");
    const port = p.port === undefined ? "" : `,${validPort(p.port, 1433)}`;
    return `Driver={${safeDriver}};Server=${escapeOdbcValue(`${server}${port}`)};Database=${escapeOdbcValue(p.database ?? "")};${p.useTrusted ? "Trusted_Connection=yes;" : `UID=${escapeOdbcValue(p.user ?? "")};PWD=${escapeOdbcValue(p.password ?? "")};`}`;
  }
  if (kind === "mysql") {
    return `Server=${escapeQuotedConnValue(server)};Port=${validPort(p.port, 3306)};Database=${escapeQuotedConnValue(p.database ?? "")};Uid=${escapeQuotedConnValue(p.user ?? "")};Pwd=${escapeQuotedConnValue(p.password ?? "")};`;
  }
  const port = p.port === undefined ? "" : `,${validPort(p.port, 1433)}`;
  return `Server=${escapeQuotedConnValue(`${server}${port}`)};Database=${escapeQuotedConnValue(p.database ?? "")};${p.useTrusted ? "Integrated Security=True;" : `User Id=${escapeQuotedConnValue(p.user ?? "")};Password=${escapeQuotedConnValue(p.password ?? "")};`}TrustServerCertificate=True;${p.encrypt ? "Encrypt=True;" : ""}`;
}

/** #225 Excel 命名区域（Named range）数据源：解析 A1 地址与区域坐标并按单元矩阵切片。 */
export function parseA1Cell(address: string): { row: number; col: number } | null {
  const m = /^\$?([A-Za-z]{1,3})\$?(\d+)$/.exec(address.trim());
  if (!m) return null;
  const letters = (m[1] ?? "").toUpperCase();
  const rowNum = Number(m[2] ?? "0");
  let col = 0;
  for (let i = 0; i < letters.length; i++) col = col * 26 + (letters.charCodeAt(i) - 64);
  if (col <= 0 || rowNum <= 0) return null;
  return { row: rowNum - 1, col: col - 1 };
}

export function sliceNamedRange(
  grid: readonly (readonly string[])[],
  rangeRef: string,
): Row[] {
  // rangeRef like Sheet1!$B$2:$D$10 or B2:D10
  const bang = rangeRef.lastIndexOf("!");
  const ref = bang >= 0 ? rangeRef.slice(bang + 1) : rangeRef;
  const parts = ref.split(":");
  const tl = parseA1Cell(parts[0] ?? "");
  const br = parseA1Cell(parts[1] ?? parts[0] ?? "");
  if (!tl || !br) return [];
  const r1 = Math.min(tl.row, br.row), r2 = Math.max(tl.row, br.row);
  const c1 = Math.min(tl.col, br.col), c2 = Math.max(tl.col, br.col);
  if (r2 < r1) return [];
  const headers: string[] = [];
  for (let c = c1; c <= c2; c++) headers.push(String(grid[r1]?.[c] ?? `列${c - c1 + 1}`).trim() || `列${c - c1 + 1}`);
  const out: Row[] = [];
  for (let r = r1 + 1; r <= r2; r++) {
    const rowArr = grid[r];
    if (!rowArr) continue;
    const row: Row = {};
    headers.forEach((h, idx) => { row[h] = String(rowArr[c1 + idx] ?? "").trim(); });
    if (Object.values(row).some((v) => v !== "")) out.push(row);
  }
  return out;
}

/** #226 多表/多连接 Join 关联：复合键 Inner / Left / Right(Full) / Cross 关联，自动为冲突字段加右表前缀。 */
export function joinTables(
  left: readonly Row[],
  right: readonly Row[],
  leftKeys: readonly string[],
  rightKeys: readonly string[],
  opts: { type?: "inner" | "left" | "right" | "full" | "cross"; rightPrefix?: string; columns?: readonly string[] } = {},
): Row[] {
  const type = opts.type ?? "inner";
  const prefix = opts.rightPrefix ?? "右表_";
  if (type === "cross") {
    const out: Row[] = [];
    for (const l of left) for (const r of right) out.push(mergeJoinRow(l, r, right, prefix, opts.columns));
    return out;
  }
  const keyOf = (row: Row, keys: readonly string[]) => keys.map((k) => row[k] ?? "").join(String.fromCharCode(31));
  const idx = new Map<string, number[]>();
  right.forEach((r, i) => {
    const k = keyOf(r, rightKeys);
    if (k.split(String.fromCharCode(31)).join("") === "") return;
    const arr = idx.get(k) ?? [];
    arr.push(i);
    idx.set(k, arr);
  });
  const matchedRight = new Set<number>();
  const out: Row[] = [];
  for (const l of left) {
    const matches = idx.get(keyOf(l, leftKeys)) ?? [];
    if (matches.length === 0) {
      if (type === "left" || type === "full") out.push(mergeJoinRow(l, undefined, right, prefix, opts.columns));
    } else {
      for (const ri of matches) {
        const rr = right[ri];
        if (!rr) continue;
        matchedRight.add(ri);
        out.push(mergeJoinRow(l, rr, right, prefix, opts.columns));
      }
    }
  }
  if (type === "right" || type === "full") {
    right.forEach((rr, ri) => {
      if (!matchedRight.has(ri)) out.push(mergeJoinRow(undefined, rr, right, prefix, opts.columns));
    });
  }
  return out;
}

function mergeJoinRow(l: Row | undefined, r: Row | undefined, rightAll: readonly Row[], prefix: string, columns?: readonly string[]): Row {
  const sampleR: Row = r ?? rightAll[0] ?? {};
  const out: Row = l ? { ...l } : {};
  const allowed = columns && columns.length > 0 ? new Set(columns) : null;
  for (const [k, v] of Object.entries(r ?? {})) {
    if (allowed && !allowed.has(k) && !(l && k in l)) continue;
    if (l && Object.prototype.hasOwnProperty.call(l, k) && l[k] !== undefined) out[prefix + k] = v;
    else out[k] = v;
  }
  void sampleR;
  return out;
}

/** #227 查询构建器 > / Between / IN / OR 支持：支持嵌套 AND/OR 条件组。 */
export type CompareOp = "=" | "!=" | ">" | ">=" | "<" | "<=" | "contains" | "startsWith" | "like" | "between" | "in" | "notIn" | "isNull" | "isNotNull";
export interface QueryCondition { field: string; op: CompareOp; value?: string | number; value2?: string | number; list?: (string | number)[] }
export interface QueryGroup { join: "AND" | "OR"; conditions: (QueryCondition | QueryGroup)[] }

function toComparable(v: string): number | string {
  const n = Number(v);
  if (v.trim() !== "" && Number.isFinite(n)) return n;
  return v;
}
function compareVal(a: string, b: string | number): number {
  const ca = toComparable(a), cb = toComparable(String(b));
  if (typeof ca === "number" && typeof cb === "number") return ca === cb ? 0 : ca < cb ? -1 : 1;
  return String(a).localeCompare(String(b), "zh-CN");
}

export function evaluateCondition(row: Row, c: QueryCondition): boolean {
  const raw = row[c.field] ?? "";
  switch (c.op) {
    case "isNull": return raw === "";
    case "isNotNull": return raw !== "";
    case "=": return compareVal(raw, c.value ?? "") === 0;
    case "!=": return compareVal(raw, c.value ?? "") !== 0;
    case ">": return compareVal(raw, c.value ?? "") > 0;
    case ">=": return compareVal(raw, c.value ?? "") >= 0;
    case "<": return compareVal(raw, c.value ?? "") < 0;
    case "<=": return compareVal(raw, c.value ?? "") <= 0;
    case "contains": return raw.toLowerCase().includes(String(c.value ?? "").toLowerCase());
    case "startsWith": return raw.toLowerCase().startsWith(String(c.value ?? "").toLowerCase());
    case "like": {
      const pattern = String(c.value ?? "").replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/%/g, ".*").replace(/_/g, ".");
      return new RegExp(`^${pattern}$`, "i").test(raw);
    }
    case "between": return compareVal(raw, c.value ?? "") >= 0 && compareVal(raw, c.value2 ?? "") <= 0;
    case "in": return (c.list ?? []).some((x) => compareVal(raw, x) === 0);
    case "notIn": return !(c.list ?? []).some((x) => compareVal(raw, x) === 0);
  }
}

export function evaluateQueryGroup(row: Row, group: QueryGroup): boolean {
  const results = group.conditions.map((item) => "join" in item ? evaluateQueryGroup(row, item) : evaluateCondition(row, item));
  if (results.length === 0) return true;
  return group.join === "OR" ? results.some(Boolean) : results.every(Boolean);
}

export function groupToSqlWhere(group: QueryGroup): string {
  const parts = group.conditions.map((item) => {
    if ("join" in item) return `(${groupToSqlWhere(item)})`;
    const col = `[${item.field.replace(/\[/g, "").replace(/\]/g, "")}]`;
    const val = item.value !== undefined ? `'${String(item.value).replace(/'/g, "''")}'` : "''";
    switch (item.op) {
      case "contains": return `${col} LIKE '%${String(item.value ?? "").replace(/'/g, "''")}%'`;
      case "between": return `${col} BETWEEN ${val} AND '${String(item.value2 ?? "").replace(/'/g, "''")}'`;
      case "in": return `${col} IN (${(item.list ?? []).map((x) => `'${String(x).replace(/'/g, "''")}'`).join(",")})`;
      case "notIn": return `${col} NOT IN (${(item.list ?? []).map((x) => `'${String(x).replace(/'/g, "''")}'`).join(",")})`;
      case "isNull": return `${col} IS NULL`;
      case "isNotNull": return `${col} IS NOT NULL`;
      case "like": return `${col} LIKE ${val}`;
      case "startsWith": return `${col} LIKE '${String(item.value ?? "").replace(/'/g, "''")}%'`;
      case "!=": return `${col} <> ${val}`;
      default: return `${col} ${item.op} ${val}`;
    }
  });
  return parts.length ? parts.join(` ${group.join} `) : "1=1";
}

/** #229 字段刷新差异对比与一键重映射：计算新增/删除/保留字段，并提供相似度自动重映射建议。 */
export function levenshtein(a: string, b: string): number {
  const m = a.length, n = b.length;
  if (m === 0) return n;
  if (n === 0) return m;
  let prev: number[] = Array.from({ length: n + 1 }, (_, i) => i);
  for (let i = 1; i <= m; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= n; j++) {
      const cost = a.charCodeAt(i - 1) === b.charCodeAt(j - 1) ? 0 : 1;
      cur[j] = Math.min((cur[j - 1] ?? 0) + 1, (prev[j] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = cur;
  }
  return prev[n] ?? n;
}

export function diffAndRemapFields(
  oldFields: readonly string[],
  newFields: readonly string[],
  bindings: Readonly<Record<string, string>>,
): {
  added: string[]; removed: string[]; unchanged: string[];
  remapped: Record<string, string>;
  suggestions: { oldField: string; suggestedNew: string; score: number }[];
} {
  const oldSet = new Set(oldFields), newSet = new Set(newFields);
  const added = newFields.filter((f) => !oldSet.has(f));
  const removed = oldFields.filter((f) => !newSet.has(f));
  const unchanged = newFields.filter((f) => oldSet.has(f));
  const remapped: Record<string, string> = {};
  const suggestions: { oldField: string; suggestedNew: string; score: number }[] = [];
  for (const [oldObjId, boundField] of Object.entries(bindings)) {
    if (newSet.has(boundField)) { remapped[oldObjId] = boundField; continue; }
    let best: string | null = null;
    let bestScore = 0;
    for (const nf of newFields) {
      const dist = levenshtein(boundField.toLowerCase(), nf.toLowerCase());
      const maxLen = Math.max(1, boundField.length, nf.length);
      const score = 1 - dist / maxLen;
      if (score > bestScore) { bestScore = score; best = nf; }
    }
    if (best !== null && bestScore >= 0.6) {
      remapped[oldObjId] = best;
      suggestions.push({ oldField: boundField, suggestedNew: best, score: Math.round(bestScore * 100) / 100 });
    }
  }
  return { added, removed, unchanged, remapped, suggestions };
}

/** #230 查询结果子集固化嵌入 .lw 文档：带版本与行数校验的紧凑 JSON 块。 */
export interface EmbeddedDataSnapshot {
  schema: "lwlabel.embeddedRows";
  version: 1;
  createdAt: string;
  sourceDescription: string;
  columns: string[];
  rows: Row[];
  truncated: boolean;
}
export function createEmbeddedSnapshot(
  rows: readonly Row[],
  opts: { sourceDescription?: string; maxRows?: number; selectedIndices?: readonly number[] } = {},
): { json: string; rowCount: number; truncated: boolean; approxBytes: number } {
  const maxRows = opts.maxRows ?? 5000;
  const picked = opts.selectedIndices
    ? opts.selectedIndices.map((i) => rows[i]).filter((r): r is Row => r !== undefined)
    : rows;
  const slice = picked.slice(0, maxRows);
  const truncated = picked.length > slice.length;
  const columns = Array.from(new Set(slice.flatMap((r) => Object.keys(r))));
  const snap: EmbeddedDataSnapshot = {
    schema: "lwlabel.embeddedRows",
    version: 1,
    createdAt: new Date().toISOString(),
    sourceDescription: opts.sourceDescription ?? "嵌入查询结果快照",
    columns,
    rows: slice,
    truncated,
  };
  const json = JSON.stringify(snap);
  return { json, rowCount: slice.length, truncated, approxBytes: new TextEncoder().encode(json).length };
}
export function parseEmbeddedSnapshot(json: string): EmbeddedDataSnapshot | null {
  try {
    const obj = JSON.parse(json) as Partial<EmbeddedDataSnapshot>;
    if (obj?.schema !== "lwlabel.embeddedRows" || !Array.isArray(obj.rows)) return null;
    return obj as EmbeddedDataSnapshot;
  } catch {
    return null;
  }
}

/** #232 跨模板全局命名数据源中央库（localStorage 持久化接口，可在任意模板按名称引用）。 */
export interface GlobalNamedDataSource {
  id: string;
  name: string;
  kind: "text" | "sql" | "xml" | "json" | "fixed" | "manual";
  connectionString?: string;
  sqlOrPath?: string;
  fields: string[];
  sampleRows: Row[];
  updatedAt: string;
}
const GLOBAL_DS_KEY = "lwlabel.globalNamedDataSources.v1";

export function loadGlobalNamedDataSources(): GlobalNamedDataSource[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const parsed: unknown = JSON.parse(localStorage.getItem(GLOBAL_DS_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as GlobalNamedDataSource[]) : [];
  } catch {
    return [];
  }
}
export function upsertGlobalNamedDataSource(item: Omit<GlobalNamedDataSource, "id" | "updatedAt"> & { id?: string }): GlobalNamedDataSource {
  const list = loadGlobalNamedDataSources();
  const existing = item.id ? list.find((x) => x.id === item.id) : list.find((x) => x.name === item.name);
  const entry: GlobalNamedDataSource = {
    ...item,
    id: existing?.id ?? item.id ?? `gds_${Date.now()}`,
    updatedAt: new Date().toISOString(),
  };
  const next = existing ? list.map((x) => (x.id === existing.id ? entry : x)) : [...list, entry];
  if (typeof localStorage !== "undefined") localStorage.setItem(GLOBAL_DS_KEY, JSON.stringify(next));
  return entry;
}
export function removeGlobalNamedDataSource(id: string): void {
  const next = loadGlobalNamedDataSources().filter((x) => x.id !== id);
  if (typeof localStorage !== "undefined") localStorage.setItem(GLOBAL_DS_KEY, JSON.stringify(next));
}

/** #235 普通 XML 文件 XPath 数据源：内置安全 XML 解析器 + XPath 子集（//tag、/a/b、@attr、子元素文本谓词）。 */
interface XmlNode { tag: string; attrs: Record<string, string>; children: XmlNode[]; text: string }

function parseXmlNodes(xml: string): XmlNode[] {
  const clean = xml.replace(/<!--[\s\S]*?-->/g, "").replace(/<\?[\s\S]*?\?>/g, "").replace(/<!\[CDATA\[([\s\S]*?)\]\]>/g, "$1");
  const root: XmlNode = { tag: "#root", attrs: {}, children: [], text: "" };
  const stack: XmlNode[] = [root];
  const tagRe = /<(\/)?([A-Za-z_][\w.:-]*)((?:\s+[^<>]*?)?)(\/?)>/g;
  let m: RegExpExecArray | null;
  let lastIdx = 0;
  while ((m = tagRe.exec(clean)) !== null) {
    const between = clean.slice(lastIdx, m.index).trim();
    if (between) { const top = stack[stack.length - 1]; if (top) top.text += (top.text ? " " : "") + between; }
    lastIdx = tagRe.lastIndex;
    const closing = m[1] === "/";
    const name = m[2] ?? "";
    if (closing) {
      if (stack.length > 1) stack.pop();
      continue;
    }
    const attrsRaw = m[3] ?? "";
    const attrs: Record<string, string> = {};
    const attrRe = /([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/g;
    let am: RegExpExecArray | null;
    while ((am = attrRe.exec(attrsRaw)) !== null) attrs[am[1] ?? ""] = am[2] ?? am[3] ?? "";
    const node: XmlNode = { tag: name, attrs, children: [], text: "" };
    const top = stack[stack.length - 1];
    if (top) top.children.push(node);
    if (m[4] !== "/") stack.push(node);
  }
  return root.children;
}

function descendantsByTag(nodes: readonly XmlNode[], tag: string, includeSelfDesc: boolean): XmlNode[] {
  const out: XmlNode[] = [];
  const walk = (ns: readonly XmlNode[]) => {
    for (const n of ns) {
      if (tag === "*" || n.tag === tag) out.push(n);
      walk(n.children);
    }
  };
  if (includeSelfDesc) walk(nodes); else nodes.forEach((n) => walk(n.children));
  return out;
}

function matchesPredicate(n: XmlNode, pred: string | undefined): boolean {
  if (!pred || !pred.trim()) return true;
  const p = pred.trim();
  if (/^\d+$/.test(p)) return false; // handled at index level
  const eq = /^@?([\w.-]+)\s*=\s*["']([^"']*)["']$/.exec(p);
  if (eq) {
    const key = eq[1] ?? "", val = eq[2] ?? "";
    if (p.startsWith("@")) return n.attrs[key] === val;
    const child = n.children.find((c) => c.tag === key);
    return (child ? child.text : "") === val;
  }
  const attrOnly = /^@([\w.-]+)$/.exec(p);
  if (attrOnly) return attrOnly[1] !== undefined && attrOnly[1] in n.attrs;
  return true;
}

/** 支持 //Tag/SubTag[@id="1"]、/root/item/Name、//Item[@sku="X"]/Price 等常用 XPath 子集，返回匹配节点的字段提取结果。 */
export function queryXmlByXPath(xml: string, xpath: string): { nodesText: string[]; rows: Row[] } {
  const roots = parseXmlNodes(xml);
  const steps = xpath.trim().split(/(\/\/|\/)/).filter((s) => s !== "");
  let current: XmlNode[] = [ { tag: "#root", attrs: {}, children: roots, text: "" } ];
  let i = 0;
  while (i < steps.length) {
    const sep = steps[i] ?? "";
    if (sep !== "/" && sep !== "//") { i++; continue; }
    const seg = steps[i + 1] ?? "";
    i += 2;
    if (!seg) continue;
    const m = /^([^[]+)(?:\[(.*)\])?$/.exec(seg.trim());
    const tag = (m?.[1] ?? "*").trim();
    const pred = m?.[2];
    const next: XmlNode[] = [];
    for (const base of current) {
      const candidates = sep === "//" ? descendantsByTag([base], tag, false) : base.children.filter((c) => tag === "*" || c.tag === tag);
      const matching = candidates.filter((n) => matchesPredicate(n, pred));
      if (pred && /^\d+$/.test(pred.trim())) {
        const nth = Number(pred.trim());
        const picked = candidates[nth - 1];
        if (picked) next.push(picked);
      } else next.push(...matching);
    }
    current = next;
  }
  const texts = current.map((n) => n.text || n.attrs["value"] || "");
  const rows = current.map((n) => {
    const row: Row = { ...n.attrs, __text: n.text };
    for (const ch of n.children) row[ch.tag] = ch.text || ch.attrs["value"] || "";
    return row;
  });
  return { nodesText: texts, rows };
}

/** #237 内置记录总数 N 与当前序号 i 字段：注入可绑定变量字段。 */
export function withRecordIndexFields(rows: readonly Row[], opts: { totalName?: string; indexName?: string; startAt?: number } = {}): Row[] {
  const totalName = opts.totalName ?? "N";
  const indexName = opts.indexName ?? "i";
  const startAt = opts.startAt ?? 1;
  const total = rows.length;
  return rows.map((r, idx) => ({ ...r, [totalName]: String(total), [indexName]: String(startAt + idx) }));
}

/** #216 打印机硬件时钟/计数器数据源：解析 ~HI / SGD 时钟与计数器回传文本为可绑定数据行。 */
export function parsePrinterClockCounterData(
  rawResponse: string,
  opts: { clockField?: string; counterField?: string; fallbackNow?: Date } = {},
): Row[] {
  const clockField = opts.clockField ?? "打印机时钟";
  const counterField = opts.counterField ?? "打印头计数器";
  const row: Row = {};
  const lines = rawResponse.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);
  for (const ln of lines) {
    // 时钟格式 hh:mm:ss 或 mm:dd:yy 或 yy/mm/dd（去除 SGD 回显引号与键名前缀）
    if (!(clockField in row) && /\d{1,2}:\d{2}(:\d{2})?/.test(ln) && /\d{1,2}[/:-]\d{1,2}[/:-]\d{2,4}/.test(ln)) {
      const m = /(\d{1,4}[/:-]\d{1,2}[/:-]\d{1,4}\s+\d{1,2}:\d{2}(?::\d{2})?|\d{1,2}:\d{2}:\d{2})/.exec(ln);
      row[clockField] = m ? (m[1] ?? ln) : ln.replace(/^"|"$/g, "");
    }
    if (!(counterField in row) && /\b(odometer|counter|count|mileage)\b/i.test(ln)) {
      const m = /[:=]\s*"?(\d+)"?/.exec(ln) ?? /\b(\d{4,})\b/.exec(ln);
      if (m) row[counterField] = m[1] ?? "";
    }
  }
  if (!(clockField in row) && opts.fallbackNow) row[clockField] = opts.fallbackNow.toISOString();
  return Object.keys(row).length > 0 ? [row] : [];
}
