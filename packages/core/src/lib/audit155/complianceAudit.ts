/** 审计、电子签名与合规（#422/#424/#428/#432/#433/#437）——纯函数策略与防篡改哈希链。 */
import { sha256Hex, saltedPasswordHash } from "./sha256";

export type AuditRow = Record<string, string | number>;

/** #422 每条打印记录完整留痕：毫秒级时间、操作人、机器/IP、文档与版本、打印机、份数、耗时、结果与错误，带链式哈希防篡改。 */
export interface PrintAuditTrailInput {
  timestampIso?: string;
  userAccount: string;
  clientMachine: string;
  clientIp: string;
  documentName: string;
  documentVersion: string;
  printerName: string;
  copies: number;
  durationMs: number;
  result: "success" | "failed" | "cancelled";
  errorReason?: string;
  serialNumbers?: string[];
}

export interface PrintAuditTrailEntry extends PrintAuditTrailInput {
  seq: number;
  timestampIso: string;
  prevHash: string;
  entryHash: string;
}

function computeAuditEntryHash(input: PrintAuditTrailInput, seq: number, timestampIso: string, prevHash: string): string {
  const canonical = JSON.stringify({
    seq, timestampIso, prevHash,
    u: input.userAccount, m: input.clientMachine, ip: input.clientIp,
    doc: input.documentName, v: input.documentVersion, p: input.printerName,
    c: input.copies, d: input.durationMs, r: input.result, e: input.errorReason ?? "", s: input.serialNumbers ?? [],
  });
  return sha256Hex(canonical);
}

export function appendAuditTrailEntry(chain: readonly PrintAuditTrailEntry[], input: PrintAuditTrailInput): PrintAuditTrailEntry {
  const last = chain[chain.length - 1];
  const prevHash = last ? last.entryHash : "GENESIS";
  const seq = last ? last.seq + 1 : 1;
  const timestampIso = input.timestampIso ?? new Date().toISOString();
  return { ...input, timestampIso, seq, prevHash, entryHash: computeAuditEntryHash(input, seq, timestampIso, prevHash) };
}

export function verifyAuditTrailChain(chain: readonly PrintAuditTrailEntry[]): { ok: boolean; brokenSeq?: number } {
  for (let i = 0; i < chain.length; i++) {
    const cur = chain[i];
    if (!cur || !Number.isInteger(cur.seq) || cur.seq < 1) return { ok: false, brokenSeq: cur?.seq };
    const previous = i > 0 ? chain[i - 1] : undefined;
    // 本地日志达到容量后只保留尾部：首条允许是非 1 的连续序号，并以其保存的 prevHash 作为截断锚点。
    // 后续条目仍必须序号连续、prevHash 相连；任何当前条目内容或哈希被改动都会被发现。
    if (i === 0) {
      if (cur.seq === 1 && cur.prevHash !== "GENESIS") return { ok: false, brokenSeq: cur.seq };
      if (cur.seq > 1 && (!cur.prevHash || cur.prevHash === "GENESIS")) return { ok: false, brokenSeq: cur.seq };
    } else if (!previous || cur.prevHash !== previous.entryHash || cur.seq !== previous.seq + 1) {
      return { ok: false, brokenSeq: cur.seq };
    }
    if (computeAuditEntryHash(cur, cur.seq, cur.timestampIso, cur.prevHash) !== cur.entryHash) return { ok: false, brokenSeq: cur.seq };
  }
  return { ok: true };
}

const AUDIT_TRAIL_KEY = "lwlabel.printAuditTrail.v1";
export function loadPrintAuditTrail(): PrintAuditTrailEntry[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const parsed: unknown = JSON.parse(localStorage.getItem(AUDIT_TRAIL_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as PrintAuditTrailEntry[]) : [];
  } catch {
    return [];
  }
}
export function appendLocalAuditTrail(input: PrintAuditTrailInput): PrintAuditTrailEntry {
  const chain = loadPrintAuditTrail();
  const entry = appendAuditTrailEntry(chain, input);
  const next = [...chain, entry].slice(-20000);
  if (typeof localStorage !== "undefined") {
    try { localStorage.setItem(AUDIT_TRAIL_KEY, JSON.stringify(next)); } catch { /* quota */ }
  }
  return entry;
}

export function auditEntriesToRows(entries: readonly PrintAuditTrailEntry[]): AuditRow[] {
  return entries.map((e) => ({
    seq: e.seq, timestamp: e.timestampIso, user: e.userAccount, machine: e.clientMachine, ip: e.clientIp,
    document: e.documentName, version: e.documentVersion, printer: e.printerName,
    copies: e.copies, duration_ms: e.durationMs, result: e.result, error: e.errorReason ?? "",
    hash: e.entryHash.slice(0, 16),
  }));
}

/** #424 序列号防重审计追踪：全局序列号索引、历史打印次数查询与重复标红报警。 */
export interface SerialTrackingRecord { serial: string; printedAt: string; userAccount: string; documentName: string; printerName: string; reprintReason?: string }

export function buildSerialTrackingIndex(records: readonly SerialTrackingRecord[]): Map<string, SerialTrackingRecord[]> {
  const map = new Map<string, SerialTrackingRecord[]>();
  for (const r of records) {
    const key = r.serial.trim().toUpperCase();
    if (!key) continue;
    const arr = map.get(key) ?? [];
    arr.push(r);
    map.set(key, arr);
  }
  return map;
}

export function checkSerialReprintAlerts(
  candidateSerials: readonly string[],
  index: ReadonlyMap<string, readonly SerialTrackingRecord[]>,
): { totalChecked: number; safeCount: number; duplicateAlerts: { serial: string; priorCount: number; lastPrintedAt: string; lastDoc: string; severity: "warn" | "critical" }[] } {
  const alerts: { serial: string; priorCount: number; lastPrintedAt: string; lastDoc: string; severity: "warn" | "critical" }[] = [];
  const intraBatchCount = new Map<string, number>();
  let safeCount = 0;
  for (const raw of candidateSerials) {
    const s = raw.trim().toUpperCase();
    if (!s) continue;
    const curCount = intraBatchCount.get(s) ?? 0;
    intraBatchCount.set(s, curCount + 1);
    const prior = index.get(s) ?? [];
    if (prior.length > 0 || curCount > 0) {
      const last = prior[prior.length - 1];
      alerts.push({
        serial: s,
        priorCount: prior.length,
        lastPrintedAt: last?.printedAt ?? "（本批次内重复）",
        lastDoc: last?.documentName ?? "本批次重复输入",
        severity: prior.length >= 1 || curCount > 0 ? "critical" : "warn",
      });
    } else safeCount++;
  }
  return { totalChecked: candidateSerials.filter((x) => x.trim()).length, safeCount, duplicateAlerts: alerts };
}

/** #428 双人签名 / 多人审批链：强制顺序签名、双人复核禁止同一人签两步、签名哈希与意见留痕。 */
export interface SignatureStep {
  order: number;
  roleLabel: string; // 如 “操作员签名 / 复核员签名 / 质量经理批准”
  signerAccount?: string;
  signedAt?: string;
  comment?: string;
  status: "pending" | "signed" | "rejected";
  signatureHash?: string;
}
export interface ApprovalChainState {
  id: string;
  actionTitle: string; // 被审批的高风险操作说明
  documentDigest: string; // 被审批内容摘要哈希（防止签名后偷改模板）
  rejectMode: "terminate" | "returnFirst";
  steps: SignatureStep[];
  /** Immutable decisions from earlier return-to-first rounds as well as the current one. */
  auditTrail?: SignatureStep[];
  status: "draft" | "inProgress" | "approved" | "rejected";
}

export function createApprovalChain(actionTitle: string, documentContent: string, roleLabels: readonly string[], rejectMode: "terminate" | "returnFirst" = "returnFirst"): ApprovalChainState {
  const cleanRoles = roleLabels.map((r) => r.trim()).filter(Boolean);
  const roles = cleanRoles.length >= 2 ? cleanRoles : ["经办人签名", "复核人签名"];
  return {
    id: `ap_${Date.now().toString(36)}`,
    actionTitle,
    documentDigest: sha256Hex(documentContent),
    rejectMode,
    steps: roles.map((roleLabel, i) => ({ order: i + 1, roleLabel, status: "pending" })),
    auditTrail: [],
    status: "inProgress",
  };
}

export function signApprovalStep(
  chain: ApprovalChainState,
  stepOrder: number,
  signerAccount: string,
  decision: "approve" | "reject",
  comment: string,
  nowIso = new Date().toISOString(),
): { ok: boolean; chain: ApprovalChainState; error?: string } {
  const acc = signerAccount.trim();
  if (!acc) return { ok: false, chain, error: "必须填写签名人账号" };
  if (chain.status !== "inProgress") return { ok: false, chain, error: `审批链已结束（状态 ${chain.status}），不能继续签名` };
  const currentStep = chain.steps.find((s) => s.status === "pending");
  if (!currentStep || currentStep.order !== stepOrder) {
    return { ok: false, chain, error: currentStep ? `必须按顺序签名，当前等待第 ${currentStep.order} 步（${currentStep.roleLabel}）` : "无待签名步骤" };
  }
  if (decision === "approve") {
    // 双人复核原则：同一账号不能在审批链中重复担任签名者
    const priorSigners = chain.steps.filter((s) => s.status === "signed").map((s) => (s.signerAccount ?? "").toLowerCase());
    if (priorSigners.includes(acc.toLowerCase())) {
      return { ok: false, chain, error: `双人复核限制：账号“${acc}”已在前面步骤签过名，下一步必须由另一名独立复核人签名` };
    }
  }
  const signatureHash = sha256Hex(`${chain.documentDigest}|${stepOrder}|${acc}|${nowIso}|${decision}|${comment}`);
  const nextSteps = chain.steps.map((s) => s.order === stepOrder ? { ...s, signerAccount: acc, signedAt: nowIso, comment, status: decision === "approve" ? ("signed" as const) : ("rejected" as const), signatureHash } : s);
  const decidedStep = nextSteps.find((s) => s.order === stepOrder);
  const auditTrail = [...(chain.auditTrail ?? []), ...(decidedStep ? [decidedStep] : [])];
  let nextStatus: ApprovalChainState["status"] = "inProgress";
  if (decision === "reject") {
    if (chain.rejectMode === "returnFirst") {
      return { ok: true, chain: { ...chain, steps: rolesResetSteps(chain), auditTrail, status: "inProgress" } };
    }
    nextStatus = "rejected";
  } else if (nextSteps.every((s) => s.status === "signed")) {
    nextStatus = "approved";
  }
  return { ok: true, chain: { ...chain, steps: nextSteps, auditTrail, status: nextStatus } };
}

function rolesResetSteps(chain: ApprovalChainState): SignatureStep[] {
  return chain.steps.map((s, i) => ({ order: i + 1, roleLabel: s.roleLabel, status: "pending" }));
}

/** #432 合规密码策略：复杂度、最小长度、定期过期、历史密码不可复用。 */
export interface PasswordPolicyConfig {
  minLength: number;             // 如 8
  requireUpper: boolean;         // 大写字母
  requireLower: boolean;         // 小写字母
  requireDigit: boolean;         // 数字
  requireSpecial: boolean;       // 特殊字符 !@#$...
  maxAgeDays: number;            // 强制过期天数（如 90；0 表示不过期）
  historyCount: number;          // 历史密码不可重复次数（如最近 5 次）
}
export interface PasswordHistoryEntry { salt: string; hash: string; createdAtMs: number }

export const DEFAULT_PASSWORD_POLICY: PasswordPolicyConfig = {
  minLength: 8, requireUpper: true, requireLower: true, requireDigit: true, requireSpecial: true, maxAgeDays: 90, historyCount: 5,
};

export function validatePasswordAgainstPolicy(
  password: string,
  policy: PasswordPolicyConfig,
  history: readonly PasswordHistoryEntry[],
  nowMs: number,
  currentPasswordCreatedAtMs?: number,
): { ok: boolean; violations: string[]; strengthScore: number } {
  const violations: string[] = [];
  if (password.length < policy.minLength) violations.push(`密码长度至少 ${policy.minLength} 位（当前 ${password.length} 位）`);
  if (policy.requireUpper && !/[A-Z]/.test(password)) violations.push("必须包含至少 1 个大写字母 (A-Z)");
  if (policy.requireLower && !/[a-z]/.test(password)) violations.push("必须包含至少 1 个小写字母 (a-z)");
  if (policy.requireDigit && !/[0-9]/.test(password)) violations.push("必须包含至少 1 个数字 (0-9)");
  if (policy.requireSpecial && !/[^A-Za-z0-9]/.test(password)) violations.push("必须包含至少 1 个特殊字符（如 !@#$%^&*）");

  // 历史密码不可重复：用每条历史记录的 salt 哈希本次输入比对
  for (let i = 0; i < Math.min(history.length, policy.historyCount); i++) {
    const h = history[i];
    if (!h) continue;
    if (saltedPasswordHash(password, h.salt) === h.hash) {
      violations.push(`不得使用最近 ${Math.min(history.length, policy.historyCount)} 次以内使用过的旧密码（匹配历史第 ${i + 1} 次）`);
      break;
    }
  }
  if (policy.maxAgeDays > 0 && currentPasswordCreatedAtMs !== undefined) {
    const ageDays = (nowMs - currentPasswordCreatedAtMs) / (24 * 3600 * 1000);
    if (ageDays >= policy.maxAgeDays) violations.push(`密码已使用 ${Math.floor(ageDays)} 天，超过 ${policy.maxAgeDays} 天强制过期期限，请立即更换`);
  }
  let classes = 0;
  if (/[a-z]/.test(password)) classes++;
  if (/[A-Z]/.test(password)) classes++;
  if (/[0-9]/.test(password)) classes++;
  if (/[^A-Za-z0-9]/.test(password)) classes++;
  const strengthScore = Math.min(100, Math.round((password.length / Math.max(12, policy.minLength)) * 55 + classes * 11));
  return { ok: violations.length === 0, violations, strengthScore };
}

export function makePasswordHistoryEntry(password: string, nowMs = Date.now()): PasswordHistoryEntry & { salt: string } {
  const salt = sha256Hex(`salt:${nowMs}:${Math.random().toString(36)}`).slice(0, 16);
  return { salt, hash: saltedPasswordHash(password, salt), createdAtMs: nowMs };
}

/** #433 账户锁定策略：连续输错 N 次锁定 M 分钟（Part 11），支持倒计时与管理员解锁。 */
export interface AccountLockState {
  failedCount: number;
  lockedUntilMs: number; // 0 = 未锁定
  totalFailuresRecorded: number;
}
export interface AccountLockPolicy { maxFailedAttempts: number; lockDurationMinutes: number }
export const DEFAULT_LOCK_POLICY: AccountLockPolicy = { maxFailedAttempts: 5, lockDurationMinutes: 15 };

export function reduceAccountLock(
  state: AccountLockState,
  action: { type: "loginFail" | "loginSuccess" | "unlock" },
  policy: AccountLockPolicy,
  nowMs: number,
): { state: AccountLockState; locked: boolean; remainingSeconds: number; message: string } {
  if (action.type === "unlock") {
    const next: AccountLockState = { failedCount: 0, lockedUntilMs: 0, totalFailuresRecorded: state.totalFailuresRecorded };
    return { state: next, locked: false, remainingSeconds: 0, message: "管理员已解除账户锁定" };
  }
  if (state.lockedUntilMs > nowMs) {
    const rem = Math.ceil((state.lockedUntilMs - nowMs) / 1000);
    return { state, locked: true, remainingSeconds: rem, message: `账户处于锁定状态，请 ${Math.ceil(rem / 60)} 分 ${rem % 60} 秒后再试` };
  }
  if (action.type === "loginSuccess") {
    const next: AccountLockState = { failedCount: 0, lockedUntilMs: 0, totalFailuresRecorded: state.totalFailuresRecorded };
    return { state: next, locked: false, remainingSeconds: 0, message: "登录成功，失败计数已清零" };
  }
  // 上一次锁定期已结束：从新的失败周期开始计数，避免每次到期后仅错一次就立刻再次锁定。
  const baseFailedCount = state.lockedUntilMs > 0 ? 0 : state.failedCount;
  const fc = baseFailedCount + 1;
  if (fc >= policy.maxFailedAttempts) {
    const next: AccountLockState = { failedCount: fc, lockedUntilMs: nowMs + policy.lockDurationMinutes * 60 * 1000, totalFailuresRecorded: state.totalFailuresRecorded + 1 };
    return { state: next, locked: true, remainingSeconds: policy.lockDurationMinutes * 60, message: `连续输错 ${fc} 次密码，账户已锁定 ${policy.lockDurationMinutes} 分钟` };
  }
  const next: AccountLockState = { ...state, failedCount: fc, lockedUntilMs: 0 };
  return { state: next, locked: false, remainingSeconds: 0, message: `密码错误（第 ${fc}/${policy.maxFailedAttempts} 次），再错 ${policy.maxFailedAttempts - fc} 次将锁定账户` };
}
/** #437 审计报表自定义：内置安全只读 SELECT 查询引擎（不执行任意代码，仅针对审计内存表查询）。 */
export interface SqlQueryResult { ok: boolean; columns: string[]; rows: AuditRow[]; error?: string; executionMs: number }

export function runSqlAuditQuery(table: readonly AuditRow[], sql: string): SqlQueryResult {
  const t0 = Date.now();
  try {
    const cleaned = sql.replace(/;+\s*$/, "").trim();
    if (!/^\s*select\b/i.test(cleaned)) return { ok: false, columns: [], rows: [], error: "只允许执行 SELECT 只读查询", executionMs: Date.now() - t0 };

    // 词法扫描：字符串字面量内支持 '' 转义；字符串外拆出括号/逗号/比较运算符；
    // 字符串外的分号或注释一律拦截（防止多语句与注释绕过只读检查）。
    const tokens: string[] = [];
    let i = 0;
    while (i < cleaned.length) {
      const ch = cleaned.charAt(i);
      if (/\s/.test(ch)) { i++; continue; }
      if (ch === "'") {
        let j = i + 1;
        let closed = false;
        while (j < cleaned.length) {
          if (cleaned.charAt(j) === "'") {
            if (cleaned.charAt(j + 1) === "'") { j += 2; continue; }
            j++; closed = true; break;
          }
          j++;
        }
        if (!closed) return { ok: false, columns: [], rows: [], error: "SQL 字符串字面量未闭合", executionMs: Date.now() - t0 };
        tokens.push(cleaned.slice(i, j));
        i = j;
        continue;
      }
      if (ch === ";" || cleaned.startsWith("--", i) || cleaned.startsWith("/*", i)) {
        return { ok: false, columns: [], rows: [], error: "SQL 包含分号或注释，已拦截以保护审计数据", executionMs: Date.now() - t0 };
      }
      if (ch === "(" || ch === ")" || ch === ",") { tokens.push(ch); i++; continue; }
      const two = cleaned.slice(i, i + 2);
      if (["!=", "<>", ">=", "<=", "=="].includes(two)) { tokens.push(two); i += 2; continue; }
      if (ch === "=" || ch === ">" || ch === "<") { tokens.push(ch); i++; continue; }
      let j = i;
      while (j < cleaned.length) {
        const c = cleaned.charAt(j);
        if (/\s/.test(c) || c === "'" || c === "(" || c === ")" || c === "," || c === ";" || c === "=" || c === ">" || c === "<" || c === "!" || cleaned.startsWith("--", j) || cleaned.startsWith("/*", j)) break;
        j++;
      }
      if (j === i) return { ok: false, columns: [], rows: [], error: `SQL 无法识别的字符 ${ch}`, executionMs: Date.now() - t0 };
      tokens.push(cleaned.slice(i, j));
      i = j;
    }

    // 只读关键字检查只针对字符串字面量之外的 token，避免把 'delete' 这类数据值误判为 SQL 关键字。
    const forbidden = new Set(["INSERT", "UPDATE", "DELETE", "DROP", "ALTER", "CREATE", "ATTACH", "DETACH", "PRAGMA", "EXEC", "EXECUTE", "MERGE", "TRUNCATE", "GRANT", "REVOKE", "REPLACE", "VACUUM", "REINDEX", "CALL", "LOAD_EXTENSION"]);
    if (tokens.some((t) => !t.startsWith("'") && forbidden.has(t.toUpperCase()))) {
      return { ok: false, columns: [], rows: [], error: "SQL 包含非只读关键字，已拦截以保护审计数据", executionMs: Date.now() - t0 };
    }

    const upper = tokens.map((t) => t.toUpperCase());
    const findKw = (kw: string, from = 0) => upper.findIndex((t, idx) => idx >= from && t === kw);
    const fromIdx = findKw("FROM");
    const selectItems = tokens.slice(1, fromIdx >= 0 ? fromIdx : tokens.length);
    const whereIdx = findKw("WHERE");
    const groupIdx = findKw("GROUP");
    const orderIdx = findKw("ORDER");
    const limitIdx = findKw("LIMIT");
    const boundary = (candidates: number[], fallback: number) => {
      const valid = candidates.filter((n) => n > 0);
      return valid.length > 0 ? Math.min(...valid) : fallback;
    };
    const groupByKw = groupIdx >= 0 ? findKw("BY", groupIdx) + 1 : -1;

    const endOfWhere = boundary([groupByKw > 0 ? groupByKw - 1 : groupIdx, orderIdx, limitIdx], tokens.length);
    const whereTokens = whereIdx > 0 ? tokens.slice(whereIdx + 1, endOfWhere) : [];

    // WHERE 求值：支持括号、AND/OR、NOT、= != <> > >= < <=、LIKE、BETWEEN a AND b、IN (...)、IS [NOT] NULL
    const evaluateWhere = (row: AuditRow): boolean => {
      let pos = 0;
      const peek = () => (tokensSafe(whereTokens[pos])).toUpperCase();
      const eat = () => { const t = whereTokens[pos] ?? ""; pos++; return t; };

      const parsePrimary = (): boolean => {
        if (peek() === "NOT") { eat(); return !parsePrimary(); }
        if (peek() === "(") {
          eat();
          const r = parseOr();
          if (peek() === ")") eat();
          return r;
        }
        const col = unquote(eat());
        const val = String(row[col] ?? "");
        const next = eat();
        const opU = next.toUpperCase();
        if (opU === "IS") {
          let neg = false;
          if (peek() === "NOT") { eat(); neg = true; }
          if (peek() === "NULL") eat();
          const empty = val === "" || val === undefined;
          return neg ? !empty : empty;
        }
        if (opU === "IN") {
          if (peek() === "(") eat();
          const list: string[] = [];
          while (pos < whereTokens.length && peek() !== ")") {
            const item = eat();
            if (item !== ",") list.push(unquote(item));
          }
          if (peek() === ")") eat();
          return list.some((x) => sqlEq(val, x));
        }
        if (opU === "BETWEEN") {
          const a = unquote(eat());
          if (peek() === "AND") eat();
          const b = unquote(eat());
          return sqlCompare(val, a) >= 0 && sqlCompare(val, b) <= 0;
        }
        if (opU === "LIKE") {
          const pat = unquote(eat());
          const regex = new RegExp("^" + pat.split("").map((c) => c === "%" ? ".*" : c === "_" ? "." : escapeRegex(c)).join("") + "$", "i");
          return regex.test(val);
        }
        const rhs = unquote(eat());
        switch (next) {
          case "=": case "==": return sqlEq(val, rhs);
          case "!=": case "<>": return !sqlEq(val, rhs);
          case ">": return sqlCompare(val, rhs) > 0;
          case ">=": return sqlCompare(val, rhs) >= 0;
          case "<": return sqlCompare(val, rhs) < 0;
          case "<=": return sqlCompare(val, rhs) <= 0;
          default: return false;
        }
      };
      const parseAnd = (): boolean => {
        let left = parsePrimary();
        while (peek() === "AND") { eat(); const r = parsePrimary(); left = left && r; }
        return left;
      };
      const parseOr = (): boolean => {
        let left = parseAnd();
        while (peek() === "OR") { eat(); const r = parseAnd(); left = left || r; }
        return left;
      };
      if (whereTokens.length === 0) return true;
      try { return parseOr(); } catch { return false; }
    };

    const filtered = table.filter(evaluateWhere);

    // Aggregation or projection
    const cols: string[] = [];
    let outRows: AuditRow[] = [];
    const selectUpper = selectItems.map((s) => s.toUpperCase());
    const countIdx = selectUpper.findIndex((s) => s === "COUNT");
    const groupCol = groupByKw >= 0 && groupByKw < tokens.length ? unquote(tokens[groupByKw] ?? "") : "";

    if (countIdx >= 0) {
      if (groupCol) {
        const buckets = new Map<string, number>();
        for (const r of filtered) { const k = String(r[groupCol] ?? ""); buckets.set(k, (buckets.get(k) ?? 0) + 1); }
        cols.push(groupCol, "count");
        outRows = Array.from(buckets.entries()).map(([k, c]) => ({ [groupCol]: k, count: c }));
      } else {
        cols.push("count");
        outRows = [{ count: filtered.length }];
      }
    } else {
      // project simple field list or *
      if (selectItems.length === 1 && selectItems[0] === "*") {
        cols.push(...Array.from(new Set(filtered.flatMap((r) => Object.keys(r)))));
      } else {
        for (let k = 0; k < selectItems.length; k++) {
          const tok = selectItems[k] ?? "";
          if (tok === "," || tok.toUpperCase() === "AS") continue;
          if (k > 0 && (selectItems[k - 1] ?? "").toUpperCase() === "AS") continue;
          cols.push(unquote(tok));
        }
      }
      outRows = filtered.map((r) => {
        const o: AuditRow = {};
        for (const c of cols) o[c] = r[c] ?? "";
        return o;
      });
    }

    if (orderIdx >= 0) {
      const ordCol = unquote(tokens[orderIdx + 2] ?? ""); // ORDER BY col
      const dir = (tokens[orderIdx + 3] ?? "").toUpperCase() === "DESC" ? -1 : 1;
      outRows = [...outRows].sort((a, b) => sqlCompare(String(a[ordCol] ?? ""), String(b[ordCol] ?? "")) * dir);
    }
    if (limitIdx >= 0) {
      const n = Number(tokens[limitIdx + 1] ?? "0");
      if (Number.isFinite(n) && n >= 0) outRows = outRows.slice(0, Math.floor(n));
    }
    if (groupCol && countIdx < 0) {
      // distinct on group column
      const seen = new Set<string>();
      outRows = outRows.filter((r) => { const k = String(r[groupCol] ?? ""); if (seen.has(k)) return false; seen.add(k); return true; });
    }
    return { ok: true, columns: cols, rows: outRows, executionMs: Date.now() - t0 };
  } catch (e) {
    return { ok: false, columns: [], rows: [], error: e instanceof Error ? e.message : String(e), executionMs: Date.now() - t0 };
  }
}

function tokensSafe(s: string | undefined): string { return s ?? ""; }
function unquote(s: string): string { return s.length >= 2 && s.startsWith("'") && s.endsWith("'") ? s.slice(1, -1).replace(/''/g, "'") : s; }
function escapeRegex(c: string): string { return /[.*+?^${}()|[\]\\]/.test(c) ? "\\" + c : c; }
function sqlEq(a: string, b: string): boolean {
  const na = Number(a), nb = Number(b);
  if (a.trim() !== "" && b.trim() !== "" && Number.isFinite(na) && Number.isFinite(nb)) return na === nb;
  return a.toLowerCase() === b.toLowerCase();
}
function sqlCompare(a: string, b: string): number {
  const na = Number(a), nb = Number(b);
  if (a.trim() !== "" && b.trim() !== "" && Number.isFinite(na) && Number.isFinite(nb)) return na === nb ? 0 : na < nb ? -1 : 1;
  return a.localeCompare(b, "zh-CN");
}

export interface SavedAuditReportView {
  id: string;
  name: string;
  sql: string;
  description?: string;
  builtin?: boolean;
  createdAt: string;
}

export const BUILTIN_AUDIT_REPORTS: readonly SavedAuditReportView[] = [
  { id: "rep_failures", name: "失败打印任务清单", sql: "SELECT timestamp, user, printer, document, error FROM audit WHERE result = 'failed' ORDER BY timestamp DESC LIMIT 100", description: "列出所有打印失败任务及错误原因", builtin: true, createdAt: "2026-01-01T00:00:00Z" },
  { id: "rep_user_summary", name: "按操作人统计打印份数与次数", sql: "SELECT user, COUNT(*) AS count FROM audit GROUP BY user", description: "按账号统计操作频次", builtin: true, createdAt: "2026-01-01T00:00:00Z" },
  { id: "rep_copies_gt5", name: "大份数打印审计 (份数≥10)", sql: "SELECT timestamp, user, printer, document, copies FROM audit WHERE copies >= 10 ORDER BY copies DESC", description: "防过量补标与超范围打印排查", builtin: true, createdAt: "2026-01-01T00:00:00Z" },
];

const AUDIT_REPORTS_KEY = "lwlabel.customAuditReports.v1";
export function loadCustomAuditReports(): SavedAuditReportView[] {
  try {
    if (typeof localStorage === "undefined") return [];
    const parsed: unknown = JSON.parse(localStorage.getItem(AUDIT_REPORTS_KEY) ?? "[]");
    return Array.isArray(parsed) ? (parsed as SavedAuditReportView[]) : [];
  } catch { return []; }
}
export function saveCustomAuditReport(view: Omit<SavedAuditReportView, "id" | "createdAt"> & { id?: string }): SavedAuditReportView {
  const list = loadCustomAuditReports();
  const entry: SavedAuditReportView = { ...view, id: view.id ?? `rep_${Date.now()}`, createdAt: new Date().toISOString() };
  const next = list.some((x) => x.id === entry.id) ? list.map((x) => x.id === entry.id ? entry : x) : [...list, entry];
  if (typeof localStorage !== "undefined") localStorage.setItem(AUDIT_REPORTS_KEY, JSON.stringify(next));
  return entry;
}
export function deleteCustomAuditReport(id: string): void {
  if (typeof localStorage !== "undefined") localStorage.setItem(AUDIT_REPORTS_KEY, JSON.stringify(loadCustomAuditReports().filter((x) => x.id !== id)));
}
