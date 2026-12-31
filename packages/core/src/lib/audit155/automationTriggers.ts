/** 工业标签软件功能对标 审计第 5 波：自动化、集成与外部触发（#365–#394 共 22 项，纯 TS 可单测实现）。 */

// ---------------- 通用 XML 解析器（无 DOM 依赖，支持属性/实体/嵌套/自闭合） ----------------
export interface XmlNode { tag: string; attrs: Record<string, string>; children: XmlNode[]; text: string }

export function decodeXmlEntities(s: string): string {
  return s.replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'")
    .replace(/&#(\d+);/g, (_, n: string) => String.fromCodePoint(Number(n)))
    .replace(/&#x([0-9a-fA-F]+);/g, (_, h: string) => String.fromCodePoint(Number.parseInt(h, 16)))
    .replace(/&amp;/g, "&");
}

export function parseXmlDocument(xml: string): XmlNode {
  const clean = xml.replace(/<\?xml[\s\S]*?\?>/g, "").replace(/<!--[\s\S]*?-->/g, "").trim();
  let pos = 0;
  function parseNode(): XmlNode {
    while (pos < clean.length && /\s/.test(clean[pos] ?? "")) pos++;
    if (clean[pos] !== "<") throw new Error(`位置 ${pos} 期望 '<' 标签开始`);
    pos++;
    const nameMatch = /^([A-Za-z_][\w:.-]*)/.exec(clean.slice(pos));
    if (!nameMatch) throw new Error(`无效 XML 标签名，位置 ${pos}`);
    const tag = nameMatch[1] ?? "";
    pos += tag.length;
    const attrs: Record<string, string> = {};
    while (pos < clean.length) {
      while (pos < clean.length && /\s/.test(clean[pos] ?? "")) pos++;
      if (clean.startsWith("/>", pos)) { pos += 2; return { tag, attrs, children: [], text: "" }; }
      if (clean[pos] === ">") { pos++; break; }
      const m = /^([A-Za-z_][\w:.-]*)\s*=\s*("([^"]*)"|'([^']*)')/.exec(clean.slice(pos));
      if (!m) throw new Error(`标签 <${tag}> 属性解析失败，位置 ${pos}`);
      const ak = m[1] ?? ""; if (!ak) throw new Error("属性名为空"); attrs[ak] = decodeXmlEntities(m[3] !== undefined ? m[3] : (m[4] ?? ""));
      pos += m[0].length;
    }
    const children: XmlNode[] = [];
    let text = "";
    while (pos < clean.length) {
      if (clean.startsWith(`</${tag}>`, pos)) { pos += tag.length + 3; return { tag, attrs, children, text: text.trim() }; }
      if (clean[pos] === "<") { children.push(parseNode()); continue; }
      const nextLt = clean.indexOf("<", pos);
      const end = nextLt === -1 ? clean.length : nextLt;
      text += clean.slice(pos, end);
      pos = end;
    }
    throw new Error(`标签 <${tag}> 未闭合`);
  }
  return parseNode();
}

export function findXmlChildren(node: XmlNode, tag: string): XmlNode[] {
  const out: XmlNode[] = [];
  if (node.tag === tag) out.push(node);
  for (const c of node.children) out.push(...findXmlChildren(c, tag));
  return out;
}

export function findFirstXml(node: XmlNode, tag: string): XmlNode | undefined {
  if (node.tag === tag) return node;
  for (const c of node.children) { const r = findFirstXml(c, tag); if (r) return r; }
  return undefined;
}

// ---------------- #365 ActiveX Automation COM 接口描述与调用分发 ----------------
export interface ComMethodDescriptor { name: string; signature: string; description: string; mutating: boolean }
export const COM_AUTOMATION_METHODS: readonly ComMethodDescriptor[] = [
  { name: "Formats.Open", signature: "Formats.Open(FileName, ReadOnly)", description: "打开 .lw 标签文档并返回格式句柄", mutating: false },
  { name: "Format.NamedSubStrings", signature: "Format.NamedSubStrings(Name).Value", description: "读写指定命名子串变量值", mutating: true },
  { name: "Format.Printer", signature: "Format.Printer = PrinterName", description: "设置目标打印机名称", mutating: true },
  { name: "Format.PrintQuantity", signature: "Format.PrintQuantity = Copies", description: "设置打印份数 (1–100000)", mutating: true },
  { name: "Format.Print", signature: "Format.Print()", description: "按当前打印机与份数下发打印作业", mutating: true },
  { name: "Format.PrintCancel", signature: "Format.PrintCancel(JobId)", description: "取消正在排队的指定打印作业", mutating: true },
  { name: "Format.QueryPrompts", signature: "Format.QueryPrompts(PromptName).Value", description: "设置打印表单的提示输入值", mutating: true },
  { name: "Application.Quit", signature: "Application.Quit()", description: "退出 Automation 会话并释放句柄", mutating: false },
];

export interface AutomationSession { openFiles: Record<string, boolean>; variables: Record<string, string>; printerName: string; copies: number; printedLog: { printer: string; copies: number; variableSnapshot: Record<string, string> }[] }
export function createAutomationSession(): AutomationSession {
  return { openFiles: {}, variables: {}, printerName: "Default", copies: 1, printedLog: [] };
}

export function invokeComAutomation(s: AutomationSession, methodName: string, args: (string | number | boolean)[]): { ok: boolean; result?: unknown; session: AutomationSession; error?: string } {
  const next: AutomationSession = { ...s, openFiles: { ...s.openFiles }, variables: { ...s.variables }, printedLog: [...s.printedLog] };
  switch (methodName) {
    case "Formats.Open": {
      const file = String(args[0] ?? "").trim();
      if (!file || !/\.(lw|lbl|btw)$/i.test(file)) return { ok: false, session: next, error: "仅允许打开 .lw/.lbl/.btw 标签文档" };
      next.openFiles[file] = args[1] !== false;
      return { ok: true, result: { handle: Object.keys(next.openFiles).length, file, readOnly: next.openFiles[file] }, session: next };
    }
    case "Format.NamedSubStrings": {
      const name = String(args[0] ?? "").trim();
      if (!name) return { ok: false, session: next, error: "NamedSubStrings 名称不能为空" };
      if (args.length >= 2) next.variables[name] = String(args[1]);
      return { ok: true, result: next.variables[name] ?? "", session: next };
    }
    case "Format.Printer": {
      const p = String(args[0] ?? "").trim();
      if (!p) return { ok: false, session: next, error: "打印机名称不能为空" };
      next.printerName = p;
      return { ok: true, result: p, session: next };
    }
    case "Format.PrintQuantity": {
      const q = Number(args[0]);
      if (!Number.isInteger(q) || q < 1 || q > 100000) return { ok: false, session: next, error: "打印份数必须为 1–100000 的整数" };
      next.copies = q;
      return { ok: true, result: q, session: next };
    }
    case "Format.Print": {
      next.printedLog.push({ printer: next.printerName, copies: next.copies, variableSnapshot: { ...next.variables } });
      return { ok: true, result: { queuedJobId: next.printedLog.length, printer: next.printerName, copies: next.copies }, session: next };
    }
    case "Format.PrintCancel": {
      const id = Number(args[0]);
      if (id < 1 || id > next.printedLog.length) return { ok: false, session: next, error: "指定的 JobId 不在当前会话作业队列中" };
      return { ok: true, result: { cancelledJobId: id }, session: next };
    }
    case "Format.QueryPrompts": {
      const q = String(args[0] ?? "").trim();
      if (args.length >= 2) next.variables[`prompt:${q}`] = String(args[1]);
      return { ok: true, result: next.variables[`prompt:${q}`] ?? "", session: next };
    }
    case "Application.Quit":
      return { ok: true, result: "session-closed", session: createAutomationSession() };
    default:
      return { ok: false, session: next, error: `不支持的 COM 方法 ${methodName}（已按白名单拦截）` };
  }
}

// ---------------- #366–#367 脚本化设置命名子串、打印机与份数 ----------------
export interface ScriptPrintContext { printerName: string; copies: number; namedSubStrings: Record<string, string>; trace: string[] }
export function runPrintFormatScript(script: string, initial?: Partial<ScriptPrintContext>): { ok: boolean; ctx: ScriptPrintContext; errors: string[] } {
  const ctx: ScriptPrintContext = { printerName: initial?.printerName ?? "默认打印机", copies: initial?.copies ?? 1, namedSubStrings: { ...(initial?.namedSubStrings ?? {}) }, trace: [] };
  const errors: string[] = [];
  const statements = script.split(/[;\r\n]+/).map((s) => s.trim()).filter(Boolean);
  for (const st of statements) {
    const unEscape = (raw: string) => raw.trim().replace(/^["']|["']$/g, "");
    const nsSet = /^Format\.NamedSubStrings\(\s*["']([^"']+)["']\s*\)\.Value\s*=\s*(.+)$/i.exec(st);
    if (nsSet) { const nk = nsSet[1] ?? ""; ctx.namedSubStrings[nk] = unEscape(nsSet[2] ?? ""); ctx.trace.push(`设置变量 ${nk}=${ctx.namedSubStrings[nk] ?? ""}`); continue; }
    const nsGet = /^(.+?)\s*=\s*Format\.NamedSubStrings\(\s*["']([^"']+)["']\s*\)\.Value$/i.exec(st);
    if (nsGet) { const ng = nsGet[2] ?? ""; ctx.trace.push(`读取变量 ${ng} 当前值=${ctx.namedSubStrings[ng] ?? ""}`); continue; }
    const pr = /^Format\.Printer\s*=\s*(.+)$/i.exec(st);
    if (pr) { const p = unEscape(pr[1] ?? ""); if (!p) errors.push("Printer 不能为空"); else { ctx.printerName = p; ctx.trace.push(`打印机切换为 ${p}`); } continue; }
    const pq = /^Format\.(PrintQuantity|Copies)\s*=\s*(\d+)$/i.exec(st);
    if (pq) { const q = Number(pq[2]); if (q < 1 || q > 100000) errors.push(`非法打印份数 ${q}`); else { ctx.copies = q; ctx.trace.push(`打印份数=${q}`); } continue; }
    if (/^Format\.Print\(\)$/i.test(st)) { ctx.trace.push(`执行 Print() → ${ctx.printerName} × ${ctx.copies}`); continue; }
    errors.push(`未识别的脚本语句：${st}`);
  }
  return { ok: errors.length === 0, ctx, errors };
}

// ---------------- #369–#372 BTXML 协议解析与打印作业 / 命名数据源 / SQL 覆盖 ----------------
export interface BtxmlJobSpec {
  jobName: string;
  formatRef: string;
  printerName?: string;
  quantity: number;
  namedSubStrings: Record<string, string>;
  databaseOverride?: { connectionString?: string; sqlQuery?: string; warning?: string };
}

export interface BtxmlParseResult { ok: boolean; jobs: BtxmlJobSpec[]; errors: string[] }

function isReadOnlySelect(sql: string): boolean {
  const clean = sql.replace(/--[^\n]*/g, " ").replace(/\/\*[\s\S]*?\*\//g, "").trim().toUpperCase();
  if (!clean.startsWith("SELECT")) return false;
  return !/\b(INSERT|UPDATE|DELETE|DROP|ALTER|TRUNCATE|EXEC|EXECUTE|MERGE|CREATE)\b/.test(clean);
}

export function parseBtxmlScript(xmlText: string): BtxmlParseResult {
  const jobs: BtxmlJobSpec[] = [];
  const errors: string[] = [];
  let root: XmlNode;
  try { root = parseXmlDocument(xmlText); } catch (e) { return { ok: false, jobs: [], errors: [e instanceof Error ? e.message : String(e)] }; }
  const printNodes = [...findXmlChildren(root, "PrintJob"), ...root.children.flatMap((c) => c.tag === "Command" && (c.attrs.Name === "Print" || c.tag.toLowerCase() === "printjob") ? [c] : (c.tag === "PrintJob" ? [] : []))];
  const printCmds = root.children.filter((c) => c.tag === "Command" && (c.attrs.Name ?? "").toLowerCase() === "print");
  const candidates = [...printNodes.filter((n) => n.tag === "PrintJob"), ...printCmds, ...findXmlChildren(root, "Print").filter((n) => findFirstXml(n, "Format") !== undefined)];
  const seen = new Set<XmlNode>();
  for (const node of candidates) {
    if (seen.has(node)) continue;
    seen.add(node);
    const jobName = node.attrs.Name ?? node.attrs.JobName ?? `Job-${jobs.length + 1}`;
    const fmtNode = findFirstXml(node, "Format");
    const formatRef = fmtNode?.attrs.RefName ?? fmtNode?.attrs.FileName ?? fmtNode?.text ?? "";
    if (!formatRef) { errors.push(`作业「${jobName}」缺少 Format RefName`); continue; }
    const qtyNode = findFirstXml(node, "PrintQuantity") ?? findFirstXml(node, "Quantity");
    const rawQty = qtyNode ? (qtyNode.attrs.Value ?? qtyNode.text) : (node.attrs.PrintQuantity ?? "1");
    const quantity = Number(rawQty);
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > 100000) { errors.push(`作业「${jobName}」打印份数无效：${rawQty}`); continue; }
    const prNode = findFirstXml(node, "Printer");
    const printerName = prNode ? (prNode.attrs.Name ?? prNode.text) : undefined;
    const namedSubStrings: Record<string, string> = {};
    for (const ss of [...findXmlChildren(node, "SubString"), ...findXmlChildren(node, "NamedSubString")]) {
      const n = ss.attrs.Name;
      const v = ss.attrs.Value !== undefined ? ss.attrs.Value : ss.text;
      if (n) namedSubStrings[n] = v;
    }
    const dbNode = findFirstXml(node, "Database");
    let databaseOverride: BtxmlJobSpec["databaseOverride"];
    if (dbNode) {
      const sqlTxt = findFirstXml(dbNode, "SQLStatement") ?? findFirstXml(dbNode, "SQL");
      const csTxt = findFirstXml(dbNode, "ConnectionString");
      const sqlQ = sqlTxt?.text || undefined;
      let warn: string | undefined;
      if (sqlQ && !isReadOnlySelect(sqlQ)) { errors.push(`作业「${jobName}」BTXML SQL 覆盖被拒绝：仅允许只读 SELECT`); continue; }
      if (sqlQ) warn = "已启用外部 SQL 覆盖，将替代模板原查询语句";
      databaseOverride = { connectionString: csTxt?.text || undefined, sqlQuery: sqlQ, warning: warn };
    }
    jobs.push({ jobName, formatRef, printerName: printerName || undefined, quantity, namedSubStrings, databaseOverride });
  }
  if (candidates.length === 0) errors.push("未在 XMLScript 中找到 PrintJob / Print 命令节点");
  return { ok: errors.length === 0, jobs, errors };
}

// ---------------- #374 命名子程序 Named Subroutines ----------------
export interface SubroutineRegistry { routines: Record<string, string[]> }
export function runNamedSubroutine(reg: SubroutineRegistry, name: string, args: Record<string, string>, variables: Record<string, string>, depth = 0): { ok: boolean; variables: Record<string, string>; returned?: string; error?: string } {
  if (depth > 8) return { ok: false, variables, error: `子程序 ${name} 嵌套调用超过 8 层限制（疑似死递归）` };
  const lines = reg.routines[name];
  if (!lines) return { ok: false, variables, error: `未定义子程序「${name}」` };
  const localVars = { ...variables, ...args };
  let returned: string | undefined;
  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) continue;
    const expand = (s: string) => s.replace(/\$arg_(\w+)/g, (_, k: string) => localVars[k] ?? "").replace(/\{\{(\w+)\}\}/g, (_, k: string) => localVars[k] ?? "");
    const ret = /^Return\s+(.+)$/i.exec(line);
    if (ret) { returned = expand(ret[1] ?? ""); break; }
    const call = /^Call\s+(\w+)\s*(?:with\s+(.+))?$/i.exec(line);
    if (call) {
      const passVars: Record<string, string> = {};
      for (const pair of (call[2] ?? "").split(",").map((s) => s.trim()).filter(Boolean)) {
        const [k, v] = pair.split("=").map((s) => s.trim());
        if (k) passVars[k] = expand(v ?? "");
      }
      const sub = runNamedSubroutine(reg, call[1] ?? "", passVars, localVars, depth + 1);
      if (!sub.ok) return { ok: false, variables, error: sub.error };
      // 子程序内的新变量、被修改的 caller 变量以及 with 传入参数的结果全部回写到当前作用域。
      Object.assign(localVars, sub.variables);
      continue;
    }
    const assign = /^Set\s+([A-Za-z_]\w*)\s*=\s*(.+)$/i.exec(line);
    if (assign) { localVars[assign[1] ?? ""] = expand(assign[2] ?? ""); continue; }
    return { ok: false, variables, error: `子程序语句不支持：${line}` };
  }
  return { ok: true, variables: { ...localVars }, returned };
}

// ---------------- #377 TCP/IP 网络端口监听（分包粘包重组 + 帧解析） ----------------
export interface TcpFramingOptions { mode: "newline" | "delimiter" | "lengthPrefix"; delimiter?: string; maxFrameBytes: number }
export interface TcpBufferState { pendingText: string; totalBytesIn: number; rejectedOversize: number }

function utf8ByteLength(text: string): number {
  return new TextEncoder().encode(text).length;
}

function takeUtf8BytePrefix(text: string, byteLength: number): { head: string; tail: string } | "incomplete" | "invalid" {
  if (byteLength === 0) return { head: "", tail: text };
  let bytes = 0;
  let index = 0;
  for (const char of text) {
    const size = utf8ByteLength(char);
    if (bytes + size > byteLength) return "invalid"; // 长度落在多字节字符内部，协议帧无效
    bytes += size;
    index += char.length;
    if (bytes === byteLength) return { head: text.slice(0, index), tail: text.slice(index) };
  }
  return "incomplete";
}

export function pushTcpChunk(state: TcpBufferState, chunk: string, opts: TcpFramingOptions): { state: TcpBufferState; frames: string[] } {
  const pending = state.pendingText + chunk;
  const frames: string[] = [];
  let rest = pending;
  let rejected = state.rejectedOversize;
  const maxFrameBytes = Math.max(0, Math.floor(opts.maxFrameBytes));
  if (opts.mode === "newline" || opts.mode === "delimiter") {
    const delim = opts.mode === "newline" ? "\n" : (opts.delimiter || "|");
    for (;;) {
      const idx = rest.indexOf(delim);
      if (idx === -1) break;
      const rawFrame = rest.slice(0, idx).replace(/\r$/, "");
      rest = rest.slice(idx + delim.length);
      if (rawFrame.trim()) {
        if (utf8ByteLength(rawFrame) > maxFrameBytes) rejected++;
        else frames.push(rawFrame.trim());
      }
    }
  } else {
    // <LEN>十进制 UTF-8 字节数</LEN>payload；长度前缀按字节解释，不按 UTF-16 字符下标解释。
    for (;;) {
      // 帧头自身也可能被 TCP 拆包（例如先到 "<LE"，再到 "N>..."），半帧头必须留待下一轮。
      if (!rest.startsWith("<LEN>")) {
        if (rest && "<LEN>".startsWith(rest)) break;
        rest = "";
        break;
      }
      const closeIdx = rest.indexOf("</LEN>");
      if (closeIdx === -1) break;
      const len = Number(rest.slice(5, closeIdx));
      if (!Number.isInteger(len) || len < 0 || len > maxFrameBytes) { rejected++; rest = rest.slice(closeIdx + 6); continue; }
      const payload = rest.slice(closeIdx + 6);
      const taken = takeUtf8BytePrefix(payload, len);
      if (taken === "incomplete") break; // 半包，等待下次到达
      if (taken === "invalid") { rejected++; rest = payload; continue; }
      frames.push(taken.head);
      rest = taken.tail;
    }
  }
  // 长度前缀模式下的待处理区还包含帧头，不能拿帧头字节数误判载荷超限。
  if (opts.mode !== "lengthPrefix" && utf8ByteLength(rest) > maxFrameBytes) { rejected++; rest = ""; }
  return { state: { pendingText: rest, totalBytesIn: state.totalBytesIn + utf8ByteLength(chunk), rejectedOversize: rejected }, frames };
}

export function formatTcpTriggerAck(ok: boolean, detail: string): string {
  return ok ? `<ACK>OK:${detail}</ACK>` : `<NACK>ERR:${detail}</NACK>`;
}

// ---------------- #379 邮件触发 Email Integration（MIME 头 + Base64 CSV 附件提取） ----------------
export interface ParsedEmailAttachment { filename: string; contentType: string; base64Data: string }
export interface ParsedEmailMessage { subject: string; from: string; bodyText: string; attachments: ParsedEmailAttachment[] }

export function parseRawEmailMessage(raw: string): ParsedEmailMessage {
  const norm = raw.replace(/\r?\n/g, "\r\n");
  const sep = norm.indexOf("\r\n\r\n");
  const head = sep >= 0 ? norm.slice(0, sep) : norm;
  const body = sep >= 0 ? norm.slice(sep + 4) : "";
  const unfold = head.replace(/\r\n[ \t]+/g, " ");
  const headerVal = (name: string) => new RegExp(`^${name}:\\s*(.+)$`, "im").exec(unfold)?.[1]?.trim() ?? "";
  const subject = decodeQuotedPrintableUtf8(headerVal("Subject"));
  const from = headerVal("From");
  const ct = headerVal("Content-Type");
  const boundary = /boundary="?([^";]+)"?/i.exec(ct)?.[1];
  if (!boundary) return { subject, from, bodyText: body, attachments: [] };
  const parts = body.split(`--${boundary}`).slice(1, -1);
  const attachments: ParsedEmailAttachment[] = [];
  const textParts: string[] = [];
  for (const p of parts) {
    const ps = p.replace(/^\r\n/, "");
    const idx = ps.indexOf("\r\n\r\n");
    if (idx < 0) continue;
    const ph = ps.slice(0, idx).replace(/\r\n[ \t]+/g, " ");
    const pb = ps.slice(idx + 4).replace(/\r\n$/, "");
    const fn = /filename="?([^"\r\n;]+)"?/i.exec(ph)?.[1];
    if (fn) {
      const enc = /Content-Transfer-Encoding:\s*base64/i.test(ph) ? pb.replace(/\s+/g, "") : encodeTextToBase64Utf8(decodeQuotedPrintableUtf8(pb));
      attachments.push({ filename: decodeQuotedPrintableUtf8(fn), contentType: /Content-Type:\s*([^;\r\n]+)/i.exec(ph)?.[1]?.trim() ?? "application/octet-stream", base64Data: enc });
    } else textParts.push(pb);
  }
  return { subject, from, bodyText: textParts.join("\n"), attachments };
}

function decodeQuotedPrintableUtf8(s: string): string {
  if (!s.includes("=?")) return s;
  return s.replace(/=\?utf-8\?B\?([^?]+)\?=/gi, (_, b64: string) => {
    const bytes = decodeBase64Bytes(b64);
    return new TextDecoder().decode(bytes);
  });
}

export function decodeBase64Bytes(b64: string): Uint8Array {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  const clean = b64.replace(/\s+/g, "").replace(/=+$/, "");
  const out: number[] = [];
  let buf = 0, bits = 0;
  for (const ch of clean) {
    const v = alphabet.indexOf(ch);
    if (v < 0) continue;
    buf = (buf << 6) | v; bits += 6;
    if (bits >= 8) { bits -= 8; out.push((buf >> bits) & 0xff); }
  }
  return new Uint8Array(out);
}

export function encodeTextToBase64Utf8(text: string): string {
  return encodeBytesToBase64(new TextEncoder().encode(text));
}

export function encodeBytesToBase64(bytes: Uint8Array): string {
  const alphabet = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";
  let out = "";
  for (let i = 0; i < bytes.length; i += 3) {
    const a = bytes[i] ?? 0, b = bytes[i + 1] ?? 0, c = bytes[i + 2] ?? 0;
    const n = (a << 16) | (b << 8) | c;
    out += (alphabet[(n >> 18) & 63] ?? "") + (alphabet[(n >> 12) & 63] ?? "") + ((i + 1 < bytes.length) ? (alphabet[(n >> 6) & 63] ?? "") : "=") + ((i + 2 < bytes.length) ? (alphabet[n & 63] ?? "") : "=");
  }
  return out;
}

export interface EmailTriggerRule { subjectContains: string; senderAllowlist: string[]; csvAttachmentOnly: boolean }
export function evaluateEmailTrigger(msg: ParsedEmailMessage, rule: EmailTriggerRule): { matched: boolean; reason: string; csvTexts: string[]; senderOk: boolean } {
  const senderOk = rule.senderAllowlist.length === 0 || rule.senderAllowlist.some((s) => msg.from.toLowerCase().includes(s.toLowerCase()));
  const subjOk = !rule.subjectContains || msg.subject.toLowerCase().includes(rule.subjectContains.toLowerCase());
  const csvs: string[] = [];
  for (const a of msg.attachments) {
    if (rule.csvAttachmentOnly && !a.filename.toLowerCase().endsWith(".csv")) continue;
    if (a.filename.toLowerCase().endsWith(".csv")) csvs.push(new TextDecoder().decode(decodeBase64Bytes(a.base64Data)));
  }
  if (!senderOk) return { matched: false, reason: `发件人 ${msg.from} 不在白名单中`, csvTexts: [], senderOk };
  if (!subjOk) return { matched: false, reason: `邮件主题「${msg.subject}」未匹配关键字`, csvTexts: [], senderOk };
  if (csvs.length === 0) return { matched: false, reason: "邮件中没有符合条件的 CSV 附件", csvTexts: [], senderOk };
  return { matched: true, reason: `匹配成功，提取 ${csvs.length} 个 CSV 附件`, csvTexts: csvs, senderOk };
}

// ---------------- #380 FTP/SFTP 文件拉取与去重 ----------------
export interface RemoteFileEntry { name: string; sizeBytes: number; mtimeIso: string; isDirectory: boolean }
export function planFtpFilePull(remoteFiles: readonly RemoteFileEntry[], alreadyProcessed: readonly string[], filterRegex: string, maxPerPoll: number): { toDownload: RemoteFileEntry[]; skippedExisting: number; regexError?: string } {
  let re: RegExp;
  try { re = new RegExp(filterRegex || "\\.csv$", "i"); } catch { return { toDownload: [], skippedExisting: 0, regexError: "文件名过滤正则表达式无效" }; }
  const limit = Math.max(0, Math.floor(maxPerPoll));
  if (limit === 0) return { toDownload: [], skippedExisting: 0 };
  const done = new Set(alreadyProcessed);
  // 文件名与大小相同不代表内容未改；mtime 必须参与去重，否则覆盖更新的 CSV 会被永久跳过。
  const seenKey = (f: RemoteFileEntry) => `${f.name}@${f.sizeBytes}@${f.mtimeIso || "unknown"}`;
  const picked: RemoteFileEntry[] = [];
  let skipped = 0;
  for (const f of remoteFiles) {
    if (f.isDirectory || !re.test(f.name)) continue;
    if (done.has(seenKey(f)) || picked.some((p) => seenKey(p) === seenKey(f))) { skipped++; continue; }
    picked.push(f);
    if (picked.length >= limit) break;
  }
  return { toDownload: picked, skippedExisting: skipped };
}

export function buildFtpSftpConnectionPlan(cfg: { protocol: "ftp" | "sftp" | "ftps"; host: string; port?: number; username: string; remoteDir: string }): { port: number; protocolLabel: string; maskedSummary: string; warning?: string } {
  const port = cfg.port ?? (cfg.protocol === "sftp" ? 22 : cfg.protocol === "ftps" ? 990 : 21);
  return { port, protocolLabel: cfg.protocol.toUpperCase(), maskedSummary: `${cfg.protocol.toUpperCase()}://${cfg.username}@${cfg.host}:${port}${cfg.remoteDir}`, warning: cfg.protocol === "ftp" ? "明文 FTP 不加密凭证与文件，公网建议改用 SFTP 或 FTPS" : undefined };
}

// ---------------- #381 数据库轮询触发（Pending → Printed 安全 SQL 生成） ----------------
export function buildSafePollSql(tableName: string, statusField: string, pkField: string, pendingValue: string, batchLimit: number): { ok: boolean; selectSql: string; markPrintedSql?: string; error?: string } {
  const identOk = (s: string) => /^[A-Za-z_][\w.]*$/.test(s);
  if (!identOk(tableName) || !identOk(statusField) || !identOk(pkField)) return { ok: false, selectSql: "", error: "表名或字段名包含非法字符，拒绝拼接 SQL" };
  const esc = (v: string) => v.replace(/'/g, "''");
  const selectSql = `SELECT * FROM ${tableName} WHERE ${statusField} = '${esc(pendingValue)}' ORDER BY ${pkField} ASC LIMIT ${Math.max(1, Math.min(10000, Math.floor(batchLimit)))}`;
  const updateTpl = `UPDATE ${tableName} SET ${statusField} = 'Printed' WHERE ${pkField} = {PK}`;
  return { ok: true, selectSql, markPrintedSql: `${updateTpl}（按主键逐行参数化执行）` };
}

// ---------------- #383 Integration Builder 图形化编排模型与 DAG 校验 ----------------
export type IntegrationNodeKind = "trigger_tcp" | "trigger_file" | "trigger_db" | "trigger_email" | "trigger_timer" | "transform" | "ifElse" | "forEach" | "subroutine" | "print" | "log";
export interface IntegrationNode { id: string; kind: IntegrationNodeKind; label: string; config: Record<string, string> }
export interface IntegrationEdge { from: string; to: string; branch?: "then" | "else" | "next" }
export interface IntegrationGraph { nodes: IntegrationNode[]; edges: IntegrationEdge[] }

export function validateIntegrationGraph(graph: IntegrationGraph): { valid: boolean; errors: string[]; topologicalOrder: string[] } {
  const errors: string[] = [];
  const ids = new Set(graph.nodes.map((n) => n.id));
  if (ids.size !== graph.nodes.length) errors.push("流程节点 ID 存在重复");
  const triggers = graph.nodes.filter((n) => n.kind.startsWith("trigger_"));
  if (triggers.length !== 1) errors.push(`集成流程必须恰好有 1 个触发器节点（当前 ${triggers.length} 个）`);
  if (!graph.nodes.some((n) => n.kind === "print")) errors.push("流程缺少「打印 Print」动作节点");
  const adj = new Map<string, string[]>();
  for (const n of graph.nodes) adj.set(n.id, []);
  for (const e of graph.edges) {
    if (!ids.has(e.from) || !ids.has(e.to)) { errors.push(`连线 ${e.from}→${e.to} 引用了不存在的节点`); continue; }
    adj.get(e.from)?.push(e.to);
  }
  const order: string[] = [];
  const state = new Map<string, number>(); // 1 visiting, 2 done
  const visit = (u: string): boolean => {
    state.set(u, 1);
    for (const v of adj.get(u) ?? []) {
      const st = state.get(v) ?? 0;
      if (st === 1) return false;
      if (st === 0 && !visit(v)) return false;
    }
    state.set(u, 2);
    order.unshift(u);
    return true;
  };
  for (const n of graph.nodes) if ((state.get(n.id) ?? 0) === 0) { if (!visit(n.id)) { errors.push("流程图中存在循环依赖（闭环连线）"); break; } }
  // Reachability from trigger
  if (triggers[0]) {
    const seen = new Set<string>([triggers[0].id]);
    const queue = [triggers[0].id];
    while (queue.length > 0) {
      const cur = queue.shift() as string;
      for (const nx of adj.get(cur) ?? []) if (!seen.has(nx)) { seen.add(nx); queue.push(nx); }
    }
    for (const n of graph.nodes) if (!seen.has(n.id)) errors.push(`节点「${n.label}」不可达（未连接到触发器路径上）`);
  }
  return { valid: errors.length === 0, errors, topologicalOrder: order };
}

// ---------------- #384 消息协议桥接（JMS / IBM MQ / RabbitMQ / MQTT） ----------------
export function buildMessageBusBridgeConfig(bus: "jms" | "ibmmq" | "rabbitmq" | "mqtt", host: string, port: number, queueOrTopic: string, payloadMode: "text" | "base64" | "jsonField"): { ok: boolean; summary: string; config: Record<string, unknown>; error?: string } {
  if (!host.trim() || !queueOrTopic.trim()) return { ok: false, summary: "", config: {}, error: "消息队列服务器与队列/主题名称不能为空" };
  const defaultPort = bus === "ibmmq" ? 1414 : bus === "rabbitmq" ? 5672 : bus === "mqtt" ? 1883 : 61616;
  return {
    ok: true,
    summary: `${bus.toUpperCase()} 桥接已就绪：连接 ${host}:${port || defaultPort}，监听队列/主题 ${queueOrTopic}，消息体按 ${payloadMode} 模式提取`,
    config: { bus, host, port: port || defaultPort, destination: queueOrTopic, payloadMode, tlsRecommended: true, retryBackoffMs: 2000 },
  };
}

export function extractMessageBusPayload(messageText: string, mode: "text" | "base64" | "jsonField", jsonField?: string): { ok: boolean; payload: string; error?: string } {
  if (mode === "text") return { ok: true, payload: messageText };
  if (mode === "base64") {
    try { return { ok: true, payload: new TextDecoder().decode(decodeBase64Bytes(messageText)) }; } catch { return { ok: false, payload: "", error: "Base64 解码失败" }; }
  }
  try {
    const obj = JSON.parse(messageText) as Record<string, unknown>;
    const val = jsonField ? obj[jsonField] : obj.data;
    if (val === undefined || val === null) return { ok: false, payload: "", error: `JSON 中未找到字段 ${jsonField ?? "data"}` };
    return { ok: true, payload: typeof val === "string" ? val : JSON.stringify(val) };
  } catch { return { ok: false, payload: "", error: "消息体不是合法 JSON" }; }
}

// ---------------- #385 集成 If / Else If / Else 安全条件求值 ----------------
type CondToken = { type: "num"; value: number } | { type: "str"; value: string } | { type: "ident"; value: string } | { type: "op"; value: string } | { type: "paren"; value: "(" | ")" };
function tokenizeCondition(expr: string): CondToken[] | null {
  const tokens: CondToken[] = [];
  const re = /\s*(>=|<=|==|!=|>|<|\(|\)|\bAND\b|\bOR\b|\bcontains\b|\bstartsWith\b|&&|\|\||"[^"]*"|'[^']*'|-?\d+(?:\.\d+)?|[A-Za-z_][\w.]*)/gi;
  let pos = 0, m: RegExpExecArray | null;
  while ((m = re.exec(expr)) !== null) {
    if (expr.slice(pos, m.index).trim()) return null;
    pos = m.index + m[0].length;
    const t = (m[1] ?? "").trim();
    if (t === "(" || t === ")") tokens.push({ type: "paren", value: t });
    else if (/^(AND|OR)$/i.test(t) || t === "&&" || t === "||") tokens.push({ type: "op", value: (t.toUpperCase() === "AND" || t === "&&") ? "AND" : "OR" });
    else if (t === "contains" || t === "startsWith") tokens.push({ type: "op", value: t });
    else if (t === ">=" || t === "<=" || t === "==" || t === "!=" || t === ">" || t === "<") tokens.push({ type: "op", value: t });
    else if (t.startsWith('"') || t.startsWith("'")) tokens.push({ type: "str", value: t.slice(1, -1) });
    else if (/^-?\d/.test(t)) tokens.push({ type: "num", value: Number(t) });
    else tokens.push({ type: "ident", value: t });
  }
  if (expr.slice(pos).trim()) return null;
  return tokens;
}

export function evalIntegrationCondition(expr: string, vars: Record<string, string | number>): { ok: boolean; value: boolean; error?: string } {
  const tokens = tokenizeCondition(expr);
  if (!tokens) return { ok: false, value: false, error: "条件表达式包含无法识别的字符" };
  let idx = 0;
  const peek = () => tokens[idx];
  const eat = () => tokens[idx++];
  const evalOr = (): boolean | null => {
    let left = evalAnd();
    if (left === null) return null;
    while (peek()?.type === "op" && (peek() as { type: "op"; value: string }).value === "OR") { eat(); const r = evalAnd(); if (r === null) return null; left = left || r; }
    return left;
  };
  const evalAnd = (): boolean | null => {
    let left = evalRel();
    if (left === null) return null;
    while (peek()?.type === "op" && (peek() as { type: "op"; value: string }).value === "AND") { eat(); const r = evalRel(); if (r === null) return null; left = left && r; }
    return left;
  };
  const operand = (): string | number | null => {
    const t = eat();
    if (!t) return null;
    if (t.type === "num" || t.type === "str") return t.value;
    if (t.type === "ident") return vars[t.value] ?? "";
    return null;
  };
  const evalRel = (): boolean | null => {
    const t = peek();
    if (!t) return null;
    if (t.type === "paren" && t.value === "(") { eat(); const v = evalOr(); const close = eat(); return close?.type === "paren" && close.value === ")" ? v : null; }
    const l = operand();
    if (l === null) return null;
    const opTok = peek();
    if (opTok?.type !== "op" || opTok.value === "AND" || opTok.value === "OR") return Boolean(l);
    eat();
    const r = operand();
    if (r === null) return null;
    if (opTok.value === "contains") return String(l).includes(String(r));
    if (opTok.value === "startsWith") return String(l).startsWith(String(r));
    const operandsEqual = () => {
      if (String(l) === String(r)) return true;
      const ls = String(l).trim(), rs = String(r).trim();
      if (!ls || !rs) return false; // 空字符串不是数字 0
      const lnum = Number(ls), rnum = Number(rs);
      return Number.isFinite(lnum) && Number.isFinite(rnum) && lnum === rnum;
    };
    if (opTok.value === "==") return operandsEqual();
    if (opTok.value === "!=") return !operandsEqual();
    // Same rule as ==/!=: a missing variable or empty string is not numeric zero,
    // otherwise `qty >= 0` would pass for a row without qty.
    const ls = String(l).trim(), rs = String(r).trim();
    if (!ls || !rs) return null;
    const ln = Number(ls), rn = Number(rs);
    if (!Number.isFinite(ln) || !Number.isFinite(rn)) return null;
    if (opTok.value === ">") return ln > rn;
    if (opTok.value === ">=") return ln >= rn;
    if (opTok.value === "<") return ln < rn;
    if (opTok.value === "<=") return ln <= rn;
    return null;
  };
  const res = evalOr();
  if (res === null || idx !== tokens.length) return { ok: false, value: false, error: "条件表达式语法不完整（请使用 变量 运算符 常量 格式）" };
  return { ok: true, value: res };
}

export function resolveIfElseBranch(branches: { id: string; condition: string; isElse?: boolean }[], vars: Record<string, string | number>): { ok: boolean; branchId?: string; error?: string } {
  for (const b of branches) {
    if (b.isElse || b.condition.trim() === "true") return { ok: true, branchId: b.id };
    const r = evalIntegrationCondition(b.condition, vars);
    if (!r.ok) return { ok: false, error: `分支 ${b.id} 条件错误：${r.error}` };
    if (r.value) return { ok: true, branchId: b.id };
  }
  return { ok: false, error: "所有 If/ElseIf 条件均不满足且未配置默认 Else 分支" };
}

// ---------------- #386 For Each 循环遍历 XML <Item> 或 JSON 数组 ----------------
export function runForEachItems(sourceText: string, mode: "xmlItems" | "jsonArray", maxIterations: number, onItem: (itemVars: Record<string, string>, index: number) => void): { ok: boolean; processed: number; truncated: boolean; error?: string } {
  let items: Record<string, string>[];
  try {
    if (mode === "xmlItems") {
      const root = parseXmlDocument(sourceText);
      const itemNodes = findXmlChildren(root, "Item");
      items = itemNodes.map((n) => {
        const out: Record<string, string> = {};
        for (const c of n.children) out[c.tag] = c.text;
        if (n.text && n.children.length === 0) out["Item"] = n.text;
        for (const [k, v] of Object.entries(n.attrs)) out[k] = v;
        return out;
      });
    } else {
      const parsed: unknown = JSON.parse(sourceText);
      if (!Array.isArray(parsed)) return { ok: false, processed: 0, truncated: false, error: "JSON 根节点不是数组" };
      items = parsed.map((x) => (typeof x === "object" && x !== null ? Object.fromEntries(Object.entries(x as Record<string, unknown>).map(([k, v]) => [k, String(v ?? "")])) : { value: String(x) }));
    }
  } catch (e) { return { ok: false, processed: 0, truncated: false, error: e instanceof Error ? e.message : String(e) }; }
  const cap = Math.max(1, Math.min(50000, maxIterations));
  const truncated = items.length > cap;
  const target = items.slice(0, cap);
  target.forEach((it, i) => onItem(it, i));
  return { ok: true, processed: target.length, truncated };
}

// ---------------- #387 集成数据转换动作（XSLT 风格模板映射 / 正则提取 / 字符串格式化） ----------------
export function applyXsltStyleTransform(sourceXml: string, transformTemplate: string, forEachSelect = "Item"): { ok: boolean; output: string; transformedCount: number; error?: string } {
  try {
    const root = parseXmlDocument(sourceXml);
    const items = findXmlChildren(root, forEachSelect);
    const renderTemplate = (node: XmlNode, tpl: string): string => tpl.replace(/\{([\w:./-]+)\}/g, (_, path: string) => {
      const cleanPath = path.replace(/^@\w+/, "").replace(/^\//, "");
      if (path.startsWith("@")) return node.attrs[path.slice(1)] ?? "";
      const key = cleanPath.split("/").pop() ?? cleanPath;
      return findFirstXml(node, key)?.text ?? "";
    });
    const blocks = transformTemplate.match(/<xsl:for-each[^>]*>[\s\S]*?<\/xsl:for-each>/gi);
    let out = transformTemplate;
    if (blocks && blocks.length > 0) {
      for (const b of blocks) {
        const inner = b.replace(/^<xsl:for-each[^>]*>/i, "").replace(/<\/xsl:for-each>$/i, "");
        const rendered = items.map((n) => renderTemplate(n, inner)).join("\n");
        out = out.replace(b, () => rendered);
      }
    } else if (items.length > 0) {
      out = items.map((n) => renderTemplate(n, transformTemplate)).join("\n");
    } else {
      out = renderTemplate(root, transformTemplate);
    }
    return { ok: true, output: out, transformedCount: items.length };
  } catch (e) { return { ok: false, output: "", transformedCount: 0, error: e instanceof Error ? e.message : String(e) }; }
}

export function runStringTransformOps(input: string, ops: { trim?: boolean; upper?: boolean; lower?: boolean; padLeftTo?: number; padChar?: string; regexExtract?: string; regexReplacePattern?: string; regexReplaceWith?: string }): { ok: boolean; output: string; error?: string } {
  let s = input;
  if (ops.trim) s = s.trim();
  if (ops.upper) s = s.toUpperCase();
  if (ops.lower) s = s.toLowerCase();
  if (ops.padLeftTo && ops.padLeftTo > s.length) s = s.padStart(ops.padLeftTo, ops.padChar || "0");
  try {
    if (ops.regexExtract) { const m = new RegExp(ops.regexExtract).exec(s); s = m ? (m[1] ?? m[0]) : ""; }
    if (ops.regexReplacePattern) s = s.replace(new RegExp(ops.regexReplacePattern, "g"), ops.regexReplaceWith ?? "");
  } catch { return { ok: false, output: input, error: "正则表达式语法错误" }; }
  return { ok: true, output: s };
}

// ---------------- #389 集成流程日志与一键重投递 Resubmit ----------------
export interface IntegrationStepRecord { stepIndex: number; nodeLabel: string; action: string; durationMs: number; status: "ok" | "failed"; detail: string }
export interface IntegrationRunRecord { runId: string; triggerSummary: string; rawPayload: string; startedIso: string; finishedIso?: string; status: "running" | "success" | "failed"; attempt: number; steps: IntegrationStepRecord[]; vars: Record<string, string> }
export function startIntegrationRun(runId: string, triggerSummary: string, rawPayload: string, isoNow: string): IntegrationRunRecord {
  return { runId, triggerSummary, rawPayload, startedIso: isoNow, status: "running", attempt: 1, steps: [], vars: {} };
}
export function recordIntegrationStep(run: IntegrationRunRecord, label: string, action: string, durationMs: number, ok: boolean, detail: string): IntegrationRunRecord {
  return { ...run, status: ok ? run.status : "failed", steps: [...run.steps, { stepIndex: run.steps.length + 1, nodeLabel: label, action, durationMs: Math.max(0, Math.round(durationMs)), status: ok ? "ok" : "failed", detail }] };
}
export function finishIntegrationRun(run: IntegrationRunRecord, isoNow: string): IntegrationRunRecord {
  const failed = run.status === "failed" || run.steps.some((s) => s.status === "failed");
  return { ...run, finishedIso: isoNow, status: failed ? "failed" : "success" };
}
export function resubmitIntegrationRun(run: IntegrationRunRecord, isoNow: string): IntegrationRunRecord {
  return { ...run, attempt: run.attempt + 1, status: "running", startedIso: isoNow, finishedIso: undefined, steps: [], vars: {} };
}

// ---------------- #390 Web Print Server 门户 API + #391 网页权限隔离 ----------------
export interface PortalTemplateInfo { id: string; name: string; department: string; allowedPrinters: string[]; fields: { name: string; defaultValue: string; maxLength: number }[] }
export interface PortalUserContext { username: string; department: string; roles: string[]; allowedPrintersByDept?: Record<string, string[]> }
export interface PortalPrintJobRecord { id: string; username: string; templateId: string; printer: string; copies: number; status: "queued" | "printing" | "done"; values: Record<string, string> }
export interface PortalState { templates: PortalTemplateInfo[]; jobs: PortalJobListEntry[] }
export type PortalJobListEntry = PortalPrintJobRecord;

export function canUserAccessTemplate(user: PortalUserContext, tpl: PortalTemplateInfo, action: "view" | "print"): boolean {
  const isAdmin = user.roles.includes("admin");
  const deptMatch = isAdmin || user.department === tpl.department || user.roles.includes(`dept:${tpl.department}`);
  return deptMatch && (action === "view" ? true : user.roles.includes("printer") || user.roles.includes("operator") || isAdmin);
}

export function filterTemplatesForUser(user: PortalUserContext, templates: readonly PortalTemplateInfo[]): PortalTemplateInfo[] {
  return templates.filter((t) => canUserAccessTemplate(user, t, "view"));
}

export function handleWebPortalPrintRequest(user: PortalUserContext, state: PortalState, body: { templateId: string; printer: string; copies: number; values: Record<string, string> }, makeJobId: () => string): { status: number; body: Record<string, unknown>; state: PortalState } {
  const tpl = state.templates.find((t) => t.id === body.templateId);
  if (!tpl) return { status: 404, body: { error: "模板不存在" }, state };
  if (!canUserAccessTemplate(user, tpl, "print")) return { status: 403, body: { error: `用户 ${user.username}（部门 ${user.department}）无权打印模板「${tpl.name}」` }, state };
  const allowedPrinters = tpl.allowedPrinters;
  if (!allowedPrinters.includes(body.printer)) return { status: 403, body: { error: `模板未授权使用打印机「${body.printer}」` }, state };
  if (!Number.isInteger(body.copies) || body.copies < 1 || body.copies > 5000) return { status: 400, body: { error: "网页单次打印份数须在 1–5000 之间" }, state };
  const cleanValues: Record<string, string> = {};
  for (const f of tpl.fields) {
    const raw = String(body.values[f.name] ?? f.defaultValue ?? "");
    cleanValues[f.name] = raw.slice(0, f.maxLength);
  }
  const job: PortalPrintJobRecord = { id: makeJobId(), username: user.username, templateId: tpl.id, printer: body.printer, copies: body.copies, status: "queued", values: cleanValues };
  return { status: 202, body: { accepted: true, jobId: job.id, printer: job.printer, copies: job.copies }, state: { ...state, jobs: [job, ...state.jobs] } };
}

// ---------------- #393 Printer Maestro 网络打印机监控台 ----------------
export interface FleetPrinterTelemetry { id: string; name: string; ipAddress: string; model: string; firmwareVersion: string; online: boolean; statusCode: "READY" | "PRINTING" | "MEDIA_LOW" | "RIBBON_OUT" | "MEDIA_OUT" | "HEAD_OPEN" | "OFFLINE"; ribbonRemainingPct: number; mediaRemainingPct: number; printheadTempC: number; queuedJobs: number }
export function derivePrinterHealth(p: FleetPrinterTelemetry): { level: "ok" | "warn" | "error" | "offline"; healthPct: number; alertMessage: string; lampColor: string } {
  if (!p.online || p.statusCode === "OFFLINE") return { level: "offline", healthPct: 0, alertMessage: "网络离线 / 无法通讯", lampColor: "#6b7280" };
  if (p.statusCode === "RIBBON_OUT") return { level: "error", healthPct: 40, alertMessage: "碳带耗尽 — 请立即更换碳带", lampColor: "#ef4444" };
  if (p.statusCode === "MEDIA_OUT") return { level: "error", healthPct: 35, alertMessage: "标签纸用尽 / 缺纸", lampColor: "#ef4444" };
  if (p.statusCode === "HEAD_OPEN") return { level: "error", healthPct: 20, alertMessage: "打印头未闭合 — 请检查机盖锁扣", lampColor: "#ef4444" };
  if (p.statusCode === "MEDIA_LOW" || p.ribbonRemainingPct < 15 || p.mediaRemainingPct < 15) return { level: "warn", healthPct: 80, alertMessage: `耗材余量偏低（碳带 ${p.ribbonRemainingPct}% / 纸卷 ${p.mediaRemainingPct}%）`, lampColor: "#f59e0b" };
  return { level: "ok", healthPct: 100, alertMessage: p.statusCode === "PRINTING" ? "正在连续打印中" : "就绪正常", lampColor: "#10b981" };
}

export function summarizePrinterFleet(printers: readonly FleetPrinterTelemetry[]): { total: number; online: number; warning: number; error: number; offline: number; avgRibbonPct: number; firmwareVersions: Record<string, number> } {
  let online = 0, warn = 0, err = 0, off = 0, ribbonSum = 0;
  const fw: Record<string, number> = {};
  for (const p of printers) {
    const h = derivePrinterHealth(p);
    if (h.level === "offline") off++;
    else { online++; ribbonSum += p.ribbonRemainingPct; if (h.level === "warn") warn++; if (h.level === "error") err++; }
    fw[p.firmwareVersion] = (fw[p.firmwareVersion] ?? 0) + 1;
  }
  return { total: printers.length, online, warning: warn, error: err, offline: off, avgRibbonPct: online > 0 ? Math.round(ribbonSum / online) : 0, firmwareVersions: fw };
}

// ---------------- #394 远程打印机管理（远程暂停/恢复/清队列/大任务查看/分发配置） ----------------
export function buildRemotePrinterActionCommand(action: "pause" | "resume" | "purgeQueue" | "restart" | "printTestLabel", protocol: "ZPL" | "TSPL", confirmedPurge: boolean): { ok: boolean; commands: string; operatorNote: string; error?: string } {
  const zpl: Record<string, string> = { pause: "~PP", resume: "~PH", restart: "~JR", purgeQueue: "~JA", printTestLabel: "~PL" };
  const tspl: Record<string, string> = { pause: "PAUSE", resume: "RESUME", restart: "~!T", purgeQueue: "CLEAR", printTestLabel: "SELFTEST" };
  if (action === "purgeQueue" && !confirmedPurge) return { ok: false, commands: "", operatorNote: "", error: "清空队列属于高危操作，需操作员二次确认 (confirmedPurge=true)" };
  const tbl = protocol === "ZPL" ? zpl : tspl; const cmd = tbl[action] ?? ""; return { ok: true, commands: cmd, operatorNote: `将向目标打印机下发 ${protocol} 指令：${cmd}` };
}

export function filterQueueLargeJobs(jobs: readonly { id: string; name: string; pages: number; owner: string; status: string }[], minPages: number): { id: string; name: string; pages: number; owner: string; status: string }[] {
  return jobs.filter((j) => j.pages >= minPages).sort((a, b) => b.pages - a.pages);
}
