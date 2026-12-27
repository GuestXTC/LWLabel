/**
 * Sandboxed, dependency-free script engine for LWLabel data transforms and
 * document hooks (onRecord / onProcess / onPostPrint).
 *
 * It is a small JavaScript subset interpreter written in TypeScript: no
 * `eval`, no `new Function`, no host globals, no network or file access.
 * Common VB/VBScript forms are preprocessed into the same AST so migrating
 * from BarTender-style scripts does not need a rewrite.
 */

export const SCRIPT_DEFAULT_TIMEOUT_MS = 150;
export const SCRIPT_DEFAULT_MAX_STEPS = 20_000;

export type ScriptHookName = "onRecord" | "onProcess" | "onPostPrint";

export interface ScriptErrorInfo {
  message: string;
  line: number;
  column: number;
}

export interface ScriptRunEnv {
  record?: Record<string, string>;
  variables?: Record<string, string>;
  /** Transform-pipeline input value (`value` variable in the script). */
  value?: string;
  index?: number;
  copies?: number;
  printer?: string;
  template?: string;
  now?: string;
}

export interface ScriptRunOptions {
  /** Event name exposed as `event`; when `handler` is also set, the engine
   *  calls a top-level function with that name if the script defines one. */
  event?: ScriptHookName | string;
  /** Call a top-level function after executing top-level statements. */
  handler?: string;
  timeoutMs?: number;
  maxSteps?: number;
}

export interface ScriptRunResult {
  ok: boolean;
  /** Value returned by the script (or the handler function), if any. */
  output?: unknown;
  /** Final mutated record (string-valued), when env.record was provided. */
  record?: Record<string, string>;
  /** Final mutated variables (string-valued), when env.variables was provided. */
  variables?: Record<string, string>;
  /** Final transform-pipeline value, when env.value was provided. */
  value?: string;
  logs: string[];
  error?: ScriptErrorInfo;
  elapsedMs: number;
  /** True when VB syntax was detected and preprocessed. */
  vbMode: boolean;
}

/* eslint-disable @typescript-eslint/no-non-null-assertion -- lexer/parser/interpreter bounds are guarded locally; assertions mark invariants on hot paths */
class ScriptError extends Error {
  readonly line: number;
  readonly column: number;
  constructor(message: string, line: number, column: number) {
    super(message);
    this.name = "ScriptError";
    this.line = line;
    this.column = column;
  }
}

class BreakSignal {
  readonly kind = "break" as const;
}
class ContinueSignal {
  readonly kind = "continue" as const;
}
class ReturnSignal {
  readonly value: unknown;
  constructor(value: unknown) {
    this.value = value;
  }
}

// ---------------------------------------------------------------------------
// Tokens & lexer
// ---------------------------------------------------------------------------

type TokenType = "num" | "str" | "regex" | "ident" | "op" | "eof";

interface Token {
  type: TokenType;
  value: string;
  num?: number;
  pattern?: string;
  flags?: string;
  line: number;
  col: number;
}

const PUNCT2 = new Set(["==", "!=", "<=", ">=", "&&", "||", "+=", "-=", "*=", "/=", "%=", "++", "--", "**", "===", "!==", "=>"]);

function canStartRegex(prev: Token | null): boolean {
  if (!prev) return true;
  if (prev.type === "op") return !([")", "]", "++", "--"].includes(prev.value));
  if (prev.type === "ident") {
    const kw = prev.value.toLowerCase();
    return ["return", "typeof", "case", "in", "of"].includes(kw);
  }
  return false;
}

function lex(src: string, vbMode: boolean): Token[] {
  const tokens: Token[] = [];
  let i = 0;
  let line = 1;
  let col = 1;
  const n = src.length;
  let prev: Token | null = null;
  const push = (tok: Token) => {
    tokens.push(tok);
    prev = tok;
  };
  const advance = (count = 1) => {
    for (let k = 0; k < count; k++) {
      if (src[i] === "\n") {
        line++;
        col = 1;
      } else {
        col++;
      }
      i++;
    }
  };
  while (i < n) {
    const ch = src[i]!;
    if (ch === " " || ch === "\t" || ch === "\r" || ch === "\n") {
      advance();
      continue;
    }
    if (ch === "/" && src[i + 1] === "/") {
      while (i < n && src[i] !== "\n") advance();
      continue;
    }
    if (ch === "/" && src[i + 1] === "*") {
      advance(2);
      while (i < n && !(src[i] === "*" && src[i + 1] === "/")) advance();
      if (i < n) advance(2);
      continue;
    }
    const startLine = line;
    const startCol = col;
    if (ch === "/" && canStartRegex(prev)) {
      advance();
      let pattern = "";
      let inClass = false;
      let closed = false;
      while (i < n) {
        const c = src[i]!;
        if (c === "\n") throw new ScriptError("正则表达式未闭合", startLine, startCol);
        if (c === "\\") {
          pattern += c;
          advance();
          if (i < n) {
            pattern += src[i];
            advance();
          }
          continue;
        }
        if (c === "[") inClass = true;
        else if (c === "]") inClass = false;
        else if (c === "/" && !inClass) {
          advance();
          closed = true;
          break;
        }
        pattern += c;
        advance();
      }
      if (!closed) throw new ScriptError("正则表达式未闭合", startLine, startCol);
      let flags = "";
      while (i < n && /[a-z]/i.test(src[i]!)) {
        flags += src[i];
        advance();
      }
      if (!/^[gimsuy]*$/.test(flags) || new Set(flags).size !== flags.length) {
        throw new ScriptError(`无效的正则标志: ${flags}`, startLine, startCol);
      }
      try {
        new RegExp(pattern, flags);
      } catch (err) {
        throw new ScriptError(`正则表达式无效：${err instanceof Error ? err.message : String(err)}`, startLine, startCol);
      }
      push({ type: "regex", value: `/${pattern}/${flags}`, pattern, flags, line: startLine, col: startCol });
      continue;
    }
    if (ch === '"' || ch === "'" || ch === "`") {
      const quote = ch;
      advance();
      let value = "";
      let closed = false;
      while (i < n) {
        const c = src[i]!;
        if (c === quote) {
          // VB doubles a quote inside a double-quoted string: "".
          if (vbMode && quote === '"' && src[i + 1] === '"') {
            value += '"';
            advance(2);
            continue;
          }
          advance();
          closed = true;
          break;
        }
        if (c === "\\" && !(vbMode && quote === '"')) {
          advance();
          if (i >= n) break;
          const esc = src[i]!;
          const map: Record<string, string> = { n: "\n", r: "\r", t: "\t", b: "\b", f: "\f", v: "\v", "0": "\0", "\\": "\\", '"': '"', "'": "'", "`": "`" };
          if (esc === "u" && /^[0-9a-fA-F]{4}$/.test(src.slice(i + 1, i + 5))) {
            value += String.fromCharCode(parseInt(src.slice(i + 1, i + 5), 16));
            advance(5);
          } else if (esc === "x" && /^[0-9a-fA-F]{2}$/.test(src.slice(i + 1, i + 3))) {
            value += String.fromCharCode(parseInt(src.slice(i + 1, i + 3), 16));
            advance(3);
          } else if (esc === "\n") {
            advance();
          } else {
            value += map[esc] ?? esc;
            advance();
          }
          continue;
        }
        if (c === "\n" && quote !== "`") {
          throw new ScriptError("字符串未闭合", startLine, startCol);
        }
        value += c;
        advance();
      }
      if (!closed) throw new ScriptError("字符串未闭合", startLine, startCol);
      push({ type: "str", value, line: startLine, col: startCol });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "." && /[0-9]/.test(src[i + 1] ?? ""))) {
      let raw = "";
      if (ch === "0" && (src[i + 1] === "x" || src[i + 1] === "X")) {
        raw = src.slice(i, i + 2);
        advance(2);
        while (i < n && /[0-9a-fA-F_]/.test(src[i]!)) {
          raw += src[i];
          advance();
        }
        const num = Number(raw.replace(/_/g, ""));
        push({ type: "num", value: raw, num, line: startLine, col: startCol });
        continue;
      }
      while (i < n && /[0-9_]/.test(src[i]!)) {
        raw += src[i];
        advance();
      }
      if (src[i] === "." && /[0-9]/.test(src[i + 1] ?? "")) {
        raw += ".";
        advance();
        while (i < n && /[0-9_]/.test(src[i]!)) {
          raw += src[i];
          advance();
        }
      }
      if (src[i] === "e" || src[i] === "E") {
        let j = i + 1;
        if (src[j] === "+" || src[j] === "-") j++;
        if (/[0-9]/.test(src[j] ?? "")) {
          while (i < j) {
            raw += src[i];
            advance();
          }
          while (i < n && /[0-9]/.test(src[i]!)) {
            raw += src[i];
            advance();
          }
        }
      }
      const num = Number(raw.replace(/_/g, ""));
      if (!Number.isFinite(num)) throw new ScriptError(`无效的数字: ${raw}`, startLine, startCol);
      push({ type: "num", value: raw, num, line: startLine, col: startCol });
      continue;
    }
    if (/[\p{L}_$]/u.test(ch)) {
      let ident = "";
      while (i < n && /[\p{L}\p{N}_$]/u.test(src[i]!)) {
        ident += src[i];
        advance();
      }
      push({ type: "ident", value: ident, line: startLine, col: startCol });
      continue;
    }
    const three = src.slice(i, i + 3);
    if (three === "===" || three === "!==") {
      push({ type: "op", value: three, line: startLine, col: startCol });
      advance(3);
      continue;
    }
    const two = src.slice(i, i + 2);
    if (PUNCT2.has(two)) {
      push({ type: "op", value: two, line: startLine, col: startCol });
      advance(2);
      continue;
    }
    if ("+-*/%=<>!?:.,;()[]{}&|".includes(ch)) {
      push({ type: "op", value: ch, line: startLine, col: startCol });
      advance();
      continue;
    }
    throw new ScriptError(`无法识别的字符: ${ch}`, startLine, startCol);
  }
  tokens.push({ type: "eof", value: "", line, col });
  return tokens;
}

// ---------------------------------------------------------------------------
// VB preprocessor
// ---------------------------------------------------------------------------

/** Replace text outside double-quoted strings. Preserves line count. */
function mapOutsideStrings(line: string, fn: (segment: string) => string): string {
  let out = "";
  let i = 0;
  let segStart = 0;
  while (i < line.length) {
    if (line[i] === '"') {
      out += fn(line.slice(segStart, i));
      const strStart = i;
      i++;
      while (i < line.length) {
        if (line[i] === '"') {
          if (line[i + 1] === '"') {
            i += 2;
            continue;
          }
          i++;
          break;
        }
        i++;
      }
      out += line.slice(strStart, i);
      segStart = i;
    } else {
      i++;
    }
  }
  out += fn(line.slice(segStart));
  return out;
}

function stripApostropheComment(line: string): string {
  let inStr = false;
  for (let i = 0; i < line.length; i++) {
    const c = line[i];
    if (c === '"') {
      if (inStr && line[i + 1] === '"') {
        i++;
        continue;
      }
      inStr = !inStr;
    } else if (c === "'" && !inStr) {
      return `${line.slice(0, i)}//${line.slice(i + 1)}`;
    }
  }
  return line;
}

function replaceKeywordOps(text: string): string {
  return text
    .replace(/\bAnd\b/gi, "&&")
    .replace(/\bOr\b/gi, "||")
    .replace(/\bNot\b/gi, "!")
    .replace(/\bMod\b/gi, "%")
    .replace(/\bTrue\b/gi, "true")
    .replace(/\bFalse\b/gi, "false")
    .replace(/\bNothing\b/gi, "null")
    .replace(/<>/g, "!=")
    .replace(/(?<![&])&(?![&])/g, "+");
}

/** Convert bare `=` comparisons in a condition into `==`. */
function normalizeCondition(cond: string): string {
  let out = "";
  for (let i = 0; i < cond.length; i++) {
    const c = cond[i]!;
    if (c === '"') {
      out += c;
      i++;
      while (i < cond.length) {
        out += cond[i];
        if (cond[i] === '"') {
          if (cond[i + 1] === '"') {
            out += cond[i + 1];
            i += 2;
            continue;
          }
          break;
        }
        i++;
      }
      continue;
    }
    if (c === "=") {
      const prev = cond[i - 1] ?? "";
      const next = cond[i + 1] ?? "";
      if (prev === "<" || prev === ">" || prev === "!" || prev === "=" || next === "=") {
        out += c;
      } else {
        out += "==";
      }
      continue;
    }
    out += c;
  }
  return out;
}

/** Find a whole-word keyword outside strings, returning its index or -1. */
function findKeywordOutside(line: string, word: string, from = 0): number {
  let inStr = false;
  for (let i = from; i < line.length; i++) {
    const c = line[i]!;
    if (c === '"') {
      if (inStr && line[i + 1] === '"') {
        i++;
        continue;
      }
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (line.slice(i, i + word.length).toLowerCase() === word.toLowerCase()) {
      const before = line[i - 1] ?? "";
      const after = line[i + word.length] ?? "";
      if (!/[\p{L}\p{N}_]/u.test(before) && !/[\p{L}\p{N}_]/u.test(after)) return i;
    }
  }
  return -1;
}

function splitTopLevelComma(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let inStr = false;
  let start = 0;
  for (let i = 0; i < text.length; i++) {
    const c = text[i]!;
    if (c === '"') {
      if (inStr && text[i + 1] === '"') {
        i++;
        continue;
      }
      inStr = !inStr;
      continue;
    }
    if (inStr) continue;
    if (c === "(" || c === "[") depth++;
    else if (c === ")" || c === "]") depth--;
    else if (c === "," && depth === 0) {
      parts.push(text.slice(start, i));
      start = i + 1;
    }
  }
  parts.push(text.slice(start));
  return parts;
}

function vbDefaultForType(typeName: string): string {
  const t = typeName.trim().toLowerCase();
  if (t === "string") return '""';
  if (t === "integer" || t === "long" || t === "double" || t === "single" || t === "currency" || t === "decimal") return "0";
  if (t === "boolean") return "false";
  return "undefined";
}

function convertDimDeclaration(body: string): string | null {
  const parts = splitTopLevelComma(body);
  const out: string[] = [];
  for (const raw of parts) {
    const part = raw.trim();
    if (!part) continue;
    const m = /^([\p{L}_$][\p{L}\p{N}_$]*)(?:\s+As\s+([\p{L}\p{N}_]+))?(?:\s*=\s*([\s\S]+))?$/iu.exec(part);
    if (!m) return null;
    const [, name, typeName, init] = m;
    const value = init !== undefined
      ? replaceKeywordOps(init)
      : typeName
        ? vbDefaultForType(typeName)
        : "undefined";
    out.push(`let ${name} = ${value};`);
  }
  return out.join(" ");
}

/** Convert common VB/VBScript forms into the JS subset the parser accepts. */
export function preprocessVb(code: string): { code: string; vbMode: boolean } {
  const lines = code.split(/\r?\n/);
  const vbLikely = lines.some((raw) => {
    const line = raw.trim();
    if (line.startsWith("'")) return true;
    if (line.includes("{") || line.includes("}")) return false;
    return (
      /^(Option\s+Explicit|Dim\s|Set\s|Const\s|End\s+(If|Sub|Function|Select)\b|(?:Public\s+|Private\s+)?(?:Sub|Function)\s+[\p{L}_$][\p{L}\p{N}_$]*\s*\([^)]*\)\s*$|If\b.*\bThen\b|For\s+[\p{L}_$][\p{L}\p{N}_$]*\s*=.*\bTo\b|While\s+(?!\()|Wend\b|Do\s+While\b|Select\s+Case\b|Exit\s+(For|Do|Sub|Function)\b)/iu.test(
        line,
      )
    );
  });
  if (!vbLikely) return { code, vbMode: false };

  const out: string[] = [];
  let uid = 0;
  for (const rawLine of lines) {
    const line = stripApostropheComment(rawLine).trim();
    if (!line) {
      out.push("");
      continue;
    }
    if (/^Option\s+Explicit\b/i.test(line)) {
      out.push("");
      continue;
    }
    if (/^(End\s+Sub|End\s+Function)\b/i.test(line)) {
      out.push("}");
      continue;
    }
    const proc = /^(?:Public\s+|Private\s+)?(?:Sub|Function)\s+([\p{L}_$][\p{L}\p{N}_$]*)\s*\(([^)]*)\)\s*$/iu.exec(line);
    if (proc) {
      const [, name, paramsRaw] = proc;
      const params = (paramsRaw ?? "")
        .split(",")
        .map((p) => p.trim().replace(/^(ByVal|ByRef)\s+/i, "").replace(/\s+As\s+[\p{L}\p{N}_]+/iu, ""))
        .filter(Boolean)
        .join(", ");
      out.push(`function ${name}(${params}) {`);
      continue;
    }
    if (/^Dim\s+/i.test(line)) {
      const decl = convertDimDeclaration(line.replace(/^Dim\s+/i, ""));
      out.push(decl ?? line);
      continue;
    }
    if (/^Const\s+/i.test(line)) {
      out.push(replaceKeywordOps(line.replace(/^Const\s+/i, "const ")));
      continue;
    }
    if (/^Set\s+/i.test(line)) {
      out.push(replaceKeywordOps(line.replace(/^Set\s+/i, "")));
      continue;
    }
    if (/^ElseIf\b/i.test(line)) {
      const rest = line.replace(/^ElseIf\s+/i, "").replace(/\s+Then\s*$/i, "");
      const cond = mapOutsideStrings(replaceKeywordOps(rest), normalizeCondition);
      out.push(`} else if (${cond}) {`);
      continue;
    }
    if (/^Else\b/i.test(line)) {
      const rest = line.replace(/^Else\b/i, "").replace(/^\s+/, "");
      out.push(rest ? `} else { ${replaceKeywordOps(rest)} }` : "} else {");
      continue;
    }
    if (/^End\s+If\b/i.test(line)) {
      out.push("}");
      continue;
    }
    if (/^If\b/i.test(line)) {
      const rest = line.replace(/^If\s+/i, "");
      const thenIdx = findKeywordOutside(rest, "Then");
      if (thenIdx < 0) {
        out.push(replaceKeywordOps(line));
        continue;
      }
      const condRaw = rest.slice(0, thenIdx).trim();
      const afterThen = rest.slice(thenIdx + 4).trim();
      const cond = mapOutsideStrings(replaceKeywordOps(condRaw), normalizeCondition);
      if (afterThen) {
        const elseIdx = findKeywordOutside(afterThen, "Else");
        if (elseIdx >= 0) {
          const a = afterThen.slice(0, elseIdx).trim();
          const b = afterThen.slice(elseIdx + 4).trim();
          out.push(`if (${cond}) { ${replaceKeywordOps(a)} } else { ${replaceKeywordOps(b)} }`);
        } else {
          out.push(`if (${cond}) { ${replaceKeywordOps(afterThen)} }`);
        }
      } else {
        out.push(`if (${cond}) {`);
      }
      continue;
    }
    if (/^For\s+/i.test(line)) {
      const m = /^For\s+([\p{L}_$][\p{L}\p{N}_$]*)\s*=\s*([\s\S]+?)\s+To\s+([\s\S]+?)(?:\s+Step\s+([\s\S]+))?$/iu.exec(line);
      if (m) {
        const [, v, start, end, step] = m;
        const id = `__vb_end_${uid++}`;
        const sid = `__vb_step_${uid++}`;
        const startExpr = replaceKeywordOps(start ?? "");
        const endExpr = replaceKeywordOps(end ?? "");
        const stepExpr = step !== undefined ? replaceKeywordOps(step) : "1";
        out.push(
          `for (let ${v} = ${startExpr}, ${id} = ${endExpr}, ${sid} = (${stepExpr}); (${sid} >= 0 ? ${v} <= ${id} : ${v} >= ${id}); ${v} += ${sid}) {`,
        );
        continue;
      }
    }
    if (/^Next\b/i.test(line)) {
      out.push("}");
      continue;
    }
    if (/^While\b/i.test(line)) {
      const cond = mapOutsideStrings(replaceKeywordOps(line.replace(/^While\s+/i, "")), normalizeCondition);
      out.push(`while (${cond}) {`);
      continue;
    }
    if (/^Wend\b/i.test(line)) {
      out.push("}");
      continue;
    }
    if (/^Do\s+While\b/i.test(line)) {
      const cond = mapOutsideStrings(replaceKeywordOps(line.replace(/^Do\s+While\s+/i, "")), normalizeCondition);
      out.push(`while (${cond}) {`);
      continue;
    }
    if (/^Do\b/i.test(line)) {
      out.push("while (true) {");
      continue;
    }
    if (/^Loop\b/i.test(line)) {
      out.push("}");
      continue;
    }
    if (/^Exit\s+For\b/i.test(line) || /^Exit\s+Do\b/i.test(line)) {
      out.push("break;");
      continue;
    }
    if (/^Exit\s+(Sub|Function)\b/i.test(line)) {
      out.push("return;");
      continue;
    }
    if (/^End\b/i.test(line)) {
      out.push("");
      continue;
    }
    out.push(replaceKeywordOps(line));
  }
  return { code: out.join("\n"), vbMode: true };
}

// ---------------------------------------------------------------------------
// AST & parser
// ---------------------------------------------------------------------------

type Expr =
  | { kind: "num"; value: number; line: number; col: number }
  | { kind: "str"; value: string; line: number; col: number }
  | { kind: "regex"; pattern: string; flags: string; line: number; col: number }
  | { kind: "bool"; value: boolean; line: number; col: number }
  | { kind: "null"; line: number; col: number }
  | { kind: "ident"; name: string; line: number; col: number }
  | { kind: "array"; items: Expr[]; line: number; col: number }
  | { kind: "object"; entries: { key: string; value: Expr }[]; line: number; col: number }
  | { kind: "member"; object: Expr; property: string; line: number; col: number }
  | { kind: "index"; object: Expr; index: Expr; line: number; col: number }
  | { kind: "call"; callee: Expr; args: Expr[]; line: number; col: number }
  | { kind: "unary"; op: string; operand: Expr; line: number; col: number }
  | { kind: "binary"; op: string; left: Expr; right: Expr; line: number; col: number }
  | { kind: "conditional"; cond: Expr; then: Expr; else: Expr; line: number; col: number }
  | { kind: "assign"; op: string; target: Expr; value: Expr; line: number; col: number }
  | { kind: "update"; op: string; target: Expr; prefix: boolean; line: number; col: number };

type Stmt =
  | { kind: "block"; body: Stmt[]; line: number; col: number }
  | { kind: "decl"; name: string; value: Expr | null; line: number; col: number }
  | { kind: "expr"; expr: Expr; line: number; col: number }
  | { kind: "if"; cond: Expr; then: Stmt; else: Stmt | null; line: number; col: number }
  | { kind: "while"; cond: Expr; body: Stmt; line: number; col: number }
  | { kind: "for"; init: Stmt | null; cond: Expr | null; update: Expr | null; body: Stmt; line: number; col: number }
  | { kind: "forOf"; varName: string; iterable: Expr; body: Stmt; line: number; col: number }
  | { kind: "forIn"; varName: string; object: Expr; body: Stmt; line: number; col: number }
  | { kind: "function"; name: string; params: string[]; body: Stmt[]; line: number; col: number }
  | { kind: "return"; value: Expr | null; line: number; col: number }
  | { kind: "break"; line: number; col: number }
  | { kind: "continue"; line: number; col: number }
  | { kind: "empty"; line: number; col: number };

const EXPRESSION_PRECEDENCE: Record<string, number> = {
  "||": 1,
  "&&": 2,
  "==": 3,
  "!=": 3,
  "===": 3,
  "!==": 3,
  "<": 4,
  "<=": 4,
  ">": 4,
  ">=": 4,
  "+": 5,
  "-": 5,
  "*": 6,
  "/": 6,
  "%": 6,
  "**": 7,
};

const ASSIGN_OPS = new Set(["=", "+=", "-=", "*=", "/=", "%="]);

class Parser {
  private pos = 0;
  private readonly tokens: Token[];
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  private peek(offset = 0): Token {
    return this.tokens[Math.min(this.pos + offset, this.tokens.length - 1)]!;
  }

  private next(): Token {
    return this.tokens[this.pos++] ?? this.tokens[this.tokens.length - 1]!;
  }

  private isOp(value: string): boolean {
    const t = this.peek();
    return t.type === "op" && t.value === value;
  }

  private isIdent(value: string): boolean {
    const t = this.peek();
    return t.type === "ident" && t.value.toLowerCase() === value.toLowerCase();
  }

  private eatOp(value: string): Token | null {
    if (this.isOp(value)) return this.next();
    return null;
  }

  private expectOp(value: string): Token {
    const t = this.peek();
    if (t.type === "op" && t.value === value) return this.next();
    throw new ScriptError(`缺少 "${value}"`, t.line, t.col);
  }

  parseProgram(): Stmt[] {
    const out: Stmt[] = [];
    while (this.peek().type !== "eof") {
      if (this.eatOp(";")) continue;
      out.push(this.parseStatement());
    }
    return out;
  }

  private parseStatement(): Stmt {
    const t = this.peek();
    if (t.type === "op" && t.value === "{") {
      this.next();
      const body: Stmt[] = [];
      while (!this.isOp("}")) {
        if (this.peek().type === "eof") {
          const end = this.peek();
          throw new ScriptError('缺少 "}"', end.line, end.col);
        }
        if (this.eatOp(";")) continue;
        body.push(this.parseStatement());
      }
      this.expectOp("}");
      return { kind: "block", body, line: t.line, col: t.col };
    }
    if (this.isOp(";")) {
      this.next();
      return { kind: "empty", line: t.line, col: t.col };
    }
    if (t.type === "ident") {
      const kw = t.value.toLowerCase();
      if (kw === "let" || kw === "const" || kw === "var") {
        this.next();
        const decls: Stmt[] = [];
        for (;;) {
          const nameTok = this.next();
          if (nameTok.type !== "ident") throw new ScriptError("变量声明缺少名称", nameTok.line, nameTok.col);
          let value: Expr | null = null;
          if (this.eatOp("=")) value = this.parseExpression();
          decls.push({ kind: "decl", name: nameTok.value, value, line: nameTok.line, col: nameTok.col });
          if (this.eatOp(",")) continue;
          break;
        }
        this.eatOp(";");
        if (decls.length === 1) return decls[0]!;
        return { kind: "block", body: decls, line: t.line, col: t.col };
      }
      if (kw === "if") {
        this.next();
        this.expectOp("(");
        const cond = this.parseExpression();
        this.expectOp(")");
        const thenStmt = this.parseStatement();
        let elseStmt: Stmt | null = null;
        if (this.isIdent("else")) {
          this.next();
          elseStmt = this.parseStatement();
        }
        return { kind: "if", cond, then: thenStmt, else: elseStmt, line: t.line, col: t.col };
      }
      if (kw === "while") {
        this.next();
        this.expectOp("(");
        const cond = this.parseExpression();
        this.expectOp(")");
        const body = this.parseStatement();
        return { kind: "while", cond, body, line: t.line, col: t.col };
      }
      if (kw === "for") {
        this.next();
        this.expectOp("(");
        // for (let/const/var x of expr) / for (let/const/var x in expr)
        if (this.peek().type === "ident" && ["let", "const", "var"].includes(this.peek().value.toLowerCase())) {
          const save = this.pos;
          const modeTok = this.next();
          const nameTok = this.next();
          if (nameTok.type === "ident" && (this.isIdent("of") || this.isIdent("in"))) {
            const isOf = this.isIdent("of");
            this.next();
            const iterable = this.parseExpression();
            this.expectOp(")");
            const body = this.parseStatement();
            return isOf
              ? { kind: "forOf", varName: nameTok.value, iterable, body, line: modeTok.line, col: modeTok.col }
              : { kind: "forIn", varName: nameTok.value, object: iterable, body, line: modeTok.line, col: modeTok.col };
          }
          this.pos = save;
        }
        let init: Stmt | null = null;
        if (!this.isOp(";")) {
          if (this.peek().type === "ident" && ["let", "const", "var"].includes(this.peek().value.toLowerCase())) {
            init = this.parseStatementWithoutSemicolon();
          } else {
            init = { kind: "expr", expr: this.parseExpression(), line: t.line, col: t.col };
          }
        }
        this.expectOp(";");
        let cond: Expr | null = null;
        if (!this.isOp(";")) cond = this.parseExpression();
        this.expectOp(";");
        let update: Expr | null = null;
        if (!this.isOp(")")) update = this.parseExpression();
        this.expectOp(")");
        const body = this.parseStatement();
        return { kind: "for", init, cond, update, body, line: t.line, col: t.col };
      }
      if (kw === "function") {
        this.next();
        const nameTok = this.next();
        if (nameTok.type !== "ident") throw new ScriptError("函数声明缺少名称", nameTok.line, nameTok.col);
        this.expectOp("(");
        const params: string[] = [];
        if (!this.isOp(")")) {
          for (;;) {
            const p = this.next();
            if (p.type !== "ident") throw new ScriptError("函数参数必须是标识符", p.line, p.col);
            params.push(p.value);
            if (!this.eatOp(",")) break;
          }
        }
        this.expectOp(")");
        const block = this.parseStatement();
        if (block.kind !== "block") throw new ScriptError("函数体必须用 { } 包围", block.line, block.col);
        return { kind: "function", name: nameTok.value, params, body: block.body, line: t.line, col: t.col };
      }
      if (kw === "return") {
        this.next();
        let value: Expr | null = null;
        if (!this.isOp(";") && !this.isOp("}") && this.peek().type !== "eof") value = this.parseExpression();
        this.eatOp(";");
        return { kind: "return", value, line: t.line, col: t.col };
      }
      if (kw === "break") {
        this.next();
        this.eatOp(";");
        return { kind: "break", line: t.line, col: t.col };
      }
      if (kw === "continue") {
        this.next();
        this.eatOp(";");
        return { kind: "continue", line: t.line, col: t.col };
      }
    }
    const expr = this.parseExpression();
    this.eatOp(";");
    return { kind: "expr", expr, line: t.line, col: t.col };
  }

  private parseStatementWithoutSemicolon(): Stmt {
    const t = this.next(); // let / const / var
    const decls: Stmt[] = [];
    for (;;) {
      const nameTok = this.next();
      if (nameTok.type !== "ident") throw new ScriptError("变量声明缺少名称", nameTok.line, nameTok.col);
      let value: Expr | null = null;
      if (this.eatOp("=")) value = this.parseExpression();
      decls.push({ kind: "decl", name: nameTok.value, value, line: nameTok.line, col: nameTok.col });
      if (this.eatOp(",")) continue;
      break;
    }
    return decls.length === 1 ? decls[0]! : { kind: "block", body: decls, line: t.line, col: t.col };
  }

  parseExpression(minPrec = 0): Expr {
    let left = this.parseUnary();
    for (;;) {
      const t = this.peek();
      if (t.type !== "op") break;
      if (t.value === "?" && minPrec <= 0) {
        this.next();
        const thenExpr = this.parseExpression();
        this.expectOp(":");
        const elseExpr = this.parseExpression(0);
        left = { kind: "conditional", cond: left, then: thenExpr, else: elseExpr, line: t.line, col: t.col };
        continue;
      }
      if (ASSIGN_OPS.has(t.value) && minPrec <= 0) {
        this.next();
        const value = this.parseExpression();
        left = { kind: "assign", op: t.value, target: left, value, line: t.line, col: t.col };
        continue;
      }
      const prec = EXPRESSION_PRECEDENCE[t.value];
      if (prec === undefined || prec < minPrec) break;
      this.next();
      const rightAssoc = t.value === "**";
      const right = this.parseExpression(rightAssoc ? prec : prec + 1);
      left = { kind: "binary", op: t.value, left, right, line: t.line, col: t.col };
    }
    return left;
  }

  private parseUnary(): Expr {
    const t = this.peek();
    if (t.type === "op" && (t.value === "-" || t.value === "+" || t.value === "!")) {
      this.next();
      const operand = this.parseUnary();
      return { kind: "unary", op: t.value, operand, line: t.line, col: t.col };
    }
    if (t.type === "ident" && t.value.toLowerCase() === "typeof") {
      this.next();
      const operand = this.parseUnary();
      return { kind: "unary", op: "typeof", operand, line: t.line, col: t.col };
    }
    if (t.type === "op" && (t.value === "++" || t.value === "--")) {
      this.next();
      const target = this.parseUnary();
      return { kind: "update", op: t.value, target, prefix: true, line: t.line, col: t.col };
    }
    return this.parsePostfix();
  }

  private parsePostfix(): Expr {
    let expr = this.parsePrimary();
    for (;;) {
      const t = this.peek();
      if (t.type === "op" && t.value === ".") {
        this.next();
        const prop = this.next();
        if (prop.type !== "ident" && prop.type !== "num") {
          throw new ScriptError("属性访问缺少名称", prop.line, prop.col);
        }
        expr = { kind: "member", object: expr, property: prop.value, line: t.line, col: t.col };
        continue;
      }
      if (t.type === "op" && t.value === "[") {
        this.next();
        const index = this.parseExpression();
        this.expectOp("]");
        expr = { kind: "index", object: expr, index, line: t.line, col: t.col };
        continue;
      }
      if (t.type === "op" && t.value === "(") {
        this.next();
        const args: Expr[] = [];
        if (!this.isOp(")")) {
          for (;;) {
            args.push(this.parseExpression());
            if (!this.eatOp(",")) break;
          }
        }
        this.expectOp(")");
        expr = { kind: "call", callee: expr, args, line: t.line, col: t.col };
        continue;
      }
      if (t.type === "op" && (t.value === "++" || t.value === "--")) {
        this.next();
        expr = { kind: "update", op: t.value, target: expr, prefix: false, line: t.line, col: t.col };
        continue;
      }
      break;
    }
    return expr;
  }

  private parsePrimary(): Expr {
    const t = this.next();
    if (t.type === "num") return { kind: "num", value: t.num ?? Number(t.value), line: t.line, col: t.col };
    if (t.type === "str") return { kind: "str", value: t.value, line: t.line, col: t.col };
    if (t.type === "regex") return { kind: "regex", pattern: t.pattern ?? "", flags: t.flags ?? "", line: t.line, col: t.col };
    if (t.type === "ident") {
      const lower = t.value.toLowerCase();
      if (lower === "true") return { kind: "bool", value: true, line: t.line, col: t.col };
      if (lower === "false") return { kind: "bool", value: false, line: t.line, col: t.col };
      if (lower === "null" || lower === "undefined") return { kind: "null", line: t.line, col: t.col };
      return { kind: "ident", name: t.value, line: t.line, col: t.col };
    }
    if (t.type === "op" && t.value === "(") {
      const expr = this.parseExpression();
      this.expectOp(")");
      return expr;
    }
    if (t.type === "op" && t.value === "[") {
      const items: Expr[] = [];
      if (!this.isOp("]")) {
        for (;;) {
          items.push(this.parseExpression());
          if (!this.eatOp(",")) break;
        }
      }
      this.expectOp("]");
      return { kind: "array", items, line: t.line, col: t.col };
    }
    if (t.type === "op" && t.value === "{") {
      const entries: { key: string; value: Expr }[] = [];
      if (!this.isOp("}")) {
        for (;;) {
          const keyTok = this.next();
          if (keyTok.type !== "ident" && keyTok.type !== "str" && keyTok.type !== "num") {
            throw new ScriptError("对象字面量的键必须是字符串或标识符", keyTok.line, keyTok.col);
          }
          let value: Expr;
          if (this.eatOp(":")) {
            value = this.parseExpression();
          } else if (keyTok.type === "ident") {
            value = { kind: "ident", name: keyTok.value, line: keyTok.line, col: keyTok.col };
          } else {
            throw new ScriptError('对象字面量缺少 ":"', keyTok.line, keyTok.col);
          }
          entries.push({ key: keyTok.value, value });
          if (!this.eatOp(",")) break;
        }
      }
      this.expectOp("}");
      return { kind: "object", entries, line: t.line, col: t.col };
    }
    throw new ScriptError(`意外的符号: ${t.value || "结尾"}`, t.line, t.col);
  }
}

// ---------------------------------------------------------------------------
// Runtime values & builtins
// ---------------------------------------------------------------------------

interface Scope {
  parent: Scope | null;
  values: Map<string, { value: unknown; constant: boolean }>;
  functions: Map<string, UserFunction>;
}

interface UserFunction {
  name: string;
  params: string[];
  body: Stmt[];
  closure: Scope;
}

const blockedKeys = new Set(["__proto__", "prototype", "constructor"]);
const blockedGlobals = new Set([
  "window",
  "document",
  "fetch",
  "XMLHttpRequest",
  "WebSocket",
  "require",
  "importScripts",
  "process",
  "globalThis",
  "global",
  "self",
  "eval",
  "Function",
  "localStorage",
  "sessionStorage",
  "indexedDB",
  "navigator",
  "location",
  "history",
  "alert",
  "prompt",
  "confirm",
  "setTimeout",
  "setInterval",
  "Deno",
  "Bun",
  "chrome",
  "postMessage",
  "Worker",
]);

class TimeoutSignal extends Error {}

function isPlainObject(v: unknown): v is Record<string, unknown> {
  if (v === null || typeof v !== "object") return false;
  const proto = Object.getPrototypeOf(v);
  return proto === Object.prototype || proto === null;
}

function valueToString(v: unknown): string {
  if (v === null || v === undefined) return "";
  if (typeof v === "string") return v;
  if (typeof v === "number") return Number.isInteger(v) ? String(v) : String(v);
  if (typeof v === "boolean") return v ? "true" : "false";
  if (Array.isArray(v)) return v.map(valueToString).join(",");
  if (isPlainObject(v)) {
    try {
      return JSON.stringify(v);
    } catch {
      return "[object]";
    }
  }
  return String(v);
}

function toNumber(v: unknown): number {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return v ? 1 : 0;
  if (v === null || v === undefined) return 0;
  if (typeof v === "string") {
    const t = v.trim();
    if (t === "") return 0;
    return Number(t);
  }
  return NaN;
}

function truthy(v: unknown): boolean {
  if (typeof v === "string") return v.length > 0;
  return Boolean(v);
}

function clonePlainRecord(obj: Record<string, string> | undefined): Record<string, unknown> {
  const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
  if (obj) {
    for (const [k, v] of Object.entries(obj)) {
      if (blockedKeys.has(k)) continue;
      out[k] = v;
    }
  }
  return out;
}

function stringifyLogArg(v: unknown): string {
  if (typeof v === "string") return v;
  if (typeof v === "number" || typeof v === "boolean" || v === null || v === undefined) return String(v);
  try {
    return JSON.stringify(v);
  } catch {
    return String(v);
  }
}

class Interpreter {
  private steps = 0;
  private readonly deadline: number;
  readonly logs: string[] = [];
  private readonly maxSteps: number;
  private readonly timeoutMs: number;
  private readonly caseInsensitive: boolean;
  private readonly rootScope: Scope;
  private currentLine = 1;
  private currentCol = 1;
  private readonly nowString: string;

  private readonly hookEnv: ScriptRunEnv;
  private readonly options: ScriptRunOptions;

  constructor(hookEnv: ScriptRunEnv, options: ScriptRunOptions, caseInsensitive: boolean) {
    this.hookEnv = hookEnv;
    this.options = options;
    this.timeoutMs = options.timeoutMs ?? SCRIPT_DEFAULT_TIMEOUT_MS;
    this.maxSteps = options.maxSteps ?? SCRIPT_DEFAULT_MAX_STEPS;
    this.deadline = Date.now() + this.timeoutMs;
    this.caseInsensitive = caseInsensitive;
    this.nowString = hookEnv.now ?? "";
    this.rootScope = { parent: null, values: new Map(), functions: new Map() };
    this.installBuiltins();
    this.installHookEnv();
  }

  private tick(line: number, col: number): void {
    this.currentLine = line;
    this.currentCol = col;
    this.steps++;
    if (this.steps > this.maxSteps) {
      throw new ScriptError(`脚本执行步数超过上限（${this.maxSteps} 步）`, line, col);
    }
    if ((this.steps & 63) === 0 && Date.now() > this.deadline) {
      throw new ScriptError(`脚本执行超时（${this.timeoutMs} ms）`, line, col);
    }
  }

  private define(name: string, value: unknown, constant = false): void {
    this.rootScope.values.set(name, { value, constant });
  }

  private installHookEnv(): void {
    const record = clonePlainRecord(this.hookEnv.record);
    const variables = clonePlainRecord(this.hookEnv.variables);
    this.define("record", record);
    this.define("variables", variables);
    if (this.hookEnv.value !== undefined) this.define("value", this.hookEnv.value);
    this.define("event", this.options.event ?? "");
    this.define("index", this.hookEnv.index ?? 0);
    this.define("copies", this.hookEnv.copies ?? 1);
    this.define("printer", this.hookEnv.printer ?? "");
    this.define("template", this.hookEnv.template ?? "");
    this.define("now", this.nowString);
    this.define("log", (...args: unknown[]) => {
      if (this.logs.length < 200) this.logs.push(args.map(stringifyLogArg).join(" "));
      return undefined;
    });
  }

  private installBuiltins(): void {
    const numberFn = (v: unknown) => toNumber(v);
    const stringFn = (v: unknown) => valueToString(v);
    const boolFn = (v: unknown) => truthy(v);
    const mathObj = Object.freeze({
      abs: (x: unknown) => Math.abs(toNumber(x)),
      ceil: (x: unknown) => Math.ceil(toNumber(x)),
      floor: (x: unknown) => Math.floor(toNumber(x)),
      round: (x: unknown, d?: unknown) => {
        const digits = d === undefined ? 0 : Math.trunc(toNumber(d));
        const f = 10 ** digits;
        return Math.round(toNumber(x) * f) / f;
      },
      trunc: (x: unknown) => Math.trunc(toNumber(x)),
      max: (...a: unknown[]) => Math.max(...a.map(toNumber)),
      min: (...a: unknown[]) => Math.min(...a.map(toNumber)),
      pow: (a: unknown, b: unknown) => toNumber(a) ** toNumber(b),
      sqrt: (x: unknown) => Math.sqrt(toNumber(x)),
      sign: (x: unknown) => Math.sign(toNumber(x)),
      log: (x: unknown) => Math.log(toNumber(x)),
      log10: (x: unknown) => Math.log10(toNumber(x)),
      exp: (x: unknown) => Math.exp(toNumber(x)),
      PI: Math.PI,
      E: Math.E,
    });
    const jsonObj = Object.freeze({
      parse: (text: unknown) => {
        try {
          return JSON.parse(valueToString(text));
        } catch {
          throw new Error("JSON.parse: 无效的 JSON");
        }
      },
      stringify: (v: unknown) => JSON.stringify(v),
    });
    const objectObj = Object.freeze({
      keys: (v: unknown) => (isPlainObject(v) ? Object.keys(v) : []),
      values: (v: unknown) => (isPlainObject(v) ? Object.values(v) : []),
      entries: (v: unknown) => (isPlainObject(v) ? Object.entries(v) : []),
    });
    const arrayObj = Object.freeze({
      isArray: (v: unknown) => Array.isArray(v),
    });
    const builtins: Record<string, unknown> = {
      Math: mathObj,
      JSON: jsonObj,
      Object: objectObj,
      Array: arrayObj,
      Number: numberFn,
      String: stringFn,
      Boolean: boolFn,
      parseInt: (v: unknown, radix?: unknown) => parseInt(valueToString(v), radix === undefined ? 10 : toNumber(radix)),
      parseFloat: (v: unknown) => parseFloat(valueToString(v)),
      isNaN: (v: unknown) => Number.isNaN(toNumber(v)),
      isFinite: (v: unknown) => Number.isFinite(toNumber(v)),
      encodeURIComponent: (v: unknown) => encodeURIComponent(valueToString(v)),
      decodeURIComponent: (v: unknown) => decodeURIComponent(valueToString(v)),
      RegExp: (pattern: unknown, flags?: unknown) => new RegExp(valueToString(pattern), flags === undefined ? "" : valueToString(flags)),
      // VB/VBScript compatibility helpers
      CStr: (v: unknown) => valueToString(v),
      CInt: (v: unknown) => {
        const n = Math.trunc(toNumber(v));
        return Number.isFinite(n) ? n : 0;
      },
      CLng: (v: unknown) => Math.trunc(toNumber(v)),
      CDbl: (v: unknown) => toNumber(v),
      CBool: (v: unknown) => {
        if (typeof v === "string") return v.toLowerCase() === "true" || v.trim() === "1";
        return truthy(v);
      },
      Val: (v: unknown) => {
        const m = /[-+]?(?:\d+\.?\d*|\.\d+)(?:e[-+]?\d+)?/i.exec(valueToString(v));
        return m ? Number(m[0]) : 0;
      },
      Len: (v: unknown) => [...valueToString(v)].length,
      Left: (v: unknown, n: unknown) => [...valueToString(v)].slice(0, Math.max(0, Math.trunc(toNumber(n)))).join(""),
      Right: (v: unknown, n: unknown) => {
        const chars = [...valueToString(v)];
        const count = Math.max(0, Math.trunc(toNumber(n)));
        return count === 0 ? "" : chars.slice(-count).join("");
      },
      Mid: (v: unknown, start: unknown, len?: unknown) => {
        const chars = [...valueToString(v)];
        const s = Math.max(0, Math.trunc(toNumber(start)) - 1);
        const count = len === undefined ? undefined : Math.max(0, Math.trunc(toNumber(len)));
        return chars.slice(s, count === undefined ? undefined : s + count).join("");
      },
      Trim: (v: unknown) => valueToString(v).trim(),
      LTrim: (v: unknown) => valueToString(v).replace(/^\s+/, ""),
      RTrim: (v: unknown) => valueToString(v).replace(/\s+$/, ""),
      UCase: (v: unknown) => valueToString(v).toUpperCase(),
      LCase: (v: unknown) => valueToString(v).toLowerCase(),
      Replace: (v: unknown, find: unknown, repl: unknown) => {
        const s = valueToString(v);
        const f = valueToString(find);
        return f === "" ? s : s.replaceAll(f, valueToString(repl));
      },
      InStr: (...args: unknown[]) => {
        if (args.length >= 3) {
          const start = Math.max(0, Math.trunc(toNumber(args[0])) - 1);
          const idx = valueToString(args[1]).indexOf(valueToString(args[2]), start);
          return idx < 0 ? 0 : [...valueToString(args[1]).slice(0, idx)].length + 1;
        }
        const idx = valueToString(args[0]).indexOf(valueToString(args[1]));
        return idx < 0 ? 0 : [...valueToString(args[0]).slice(0, idx)].length + 1;
      },
      InStrRev: (haystack: unknown, needle: unknown) => {
        const idx = valueToString(haystack).lastIndexOf(valueToString(needle));
        return idx < 0 ? 0 : [...valueToString(haystack).slice(0, idx)].length + 1;
      },
      IIf: (cond: unknown, a: unknown, b: unknown) => (truthy(cond) ? a : b),
      IsNumeric: (v: unknown) => {
        const t = valueToString(v).trim();
        return t !== "" && Number.isFinite(Number(t));
      },
      Asc: (v: unknown) => valueToString(v).charCodeAt(0) || 0,
      Chr: (v: unknown) => String.fromCharCode(Math.trunc(toNumber(v))),
      Space: (v: unknown) => " ".repeat(Math.max(0, Math.trunc(toNumber(v)))),
    };
    for (const [name, value] of Object.entries(builtins)) this.define(name, value, true);
  }

  private norm(name: string): string {
    return this.caseInsensitive ? name.toLowerCase() : name;
  }

  private lookupScope(scope: Scope, name: string): { value: unknown } | undefined {
    let cur: Scope | null = scope;
    const target = this.norm(name);
    while (cur) {
      if (cur.values.has(name)) return { value: cur.values.get(name)!.value };
      if (this.caseInsensitive) {
        for (const [k, v] of cur.values) {
          if (this.norm(k) === target) return { value: v.value };
        }
      }
      cur = cur.parent;
    }
    return undefined;
  }

  private lookupFunction(scope: Scope, name: string): UserFunction | undefined {
    let cur: Scope | null = scope;
    const target = this.norm(name);
    while (cur) {
      if (cur.functions.has(name)) return cur.functions.get(name);
      if (this.caseInsensitive) {
        for (const [k, v] of cur.functions) {
          if (this.norm(k) === target) return v;
        }
      }
      cur = cur.parent;
    }
    return undefined;
  }

  private assignName(scope: Scope, name: string, value: unknown, line: number, col: number): void {
    let cur: Scope | null = scope;
    const target = this.norm(name);
    while (cur) {
      if (cur.values.has(name)) {
        const slot = cur.values.get(name)!;
        if (slot.constant) throw new ScriptError(`不能给常量 ${name} 赋值`, line, col);
        slot.value = value;
        return;
      }
      if (this.caseInsensitive) {
        for (const [k, v] of cur.values) {
          if (this.norm(k) === target) {
            if (v.constant) throw new ScriptError(`不能给常量 ${name} 赋值`, line, col);
            v.value = value;
            return;
          }
        }
      }
      cur = cur.parent;
    }
    throw new ScriptError(`未声明的变量: ${name}`, line, col);
  }

  private declare(scope: Scope, name: string, value: unknown, constant: boolean, line: number, col: number): void {
    if (blockedKeys.has(name)) throw new ScriptError(`禁止使用名称: ${name}`, line, col);
    const duplicate = this.caseInsensitive
      ? [...scope.values.keys()].some((k) => this.norm(k) === this.norm(name))
      : scope.values.has(name);
    if (duplicate) throw new ScriptError(`变量已声明: ${name}`, line, col);
    scope.values.set(name, { value, constant });
  }

  private getMember(object: unknown, property: string, line: number, col: number): unknown {
    if (blockedKeys.has(property)) throw new ScriptError(`禁止访问属性: ${property}`, line, col);
    if (object === null || object === undefined) {
      throw new ScriptError(`无法读取空值的属性 "${property}"`, line, col);
    }
    if (typeof object === "string") return this.stringMember(object, property);
    if (typeof object === "number") return this.numberMember(object, property);
    if (object instanceof RegExp) return this.regexpMember(object, property);
    if (Array.isArray(object)) return this.arrayMember(object, property);
    if (isPlainObject(object)) {
      return Object.prototype.hasOwnProperty.call(object, property) ? object[property] : undefined;
    }
    if (typeof object === "object" && Object.prototype.hasOwnProperty.call(object, property)) {
      const val = (object as Record<string, unknown>)[property];
      return typeof val === "function" ? undefined : val;
    }
    return undefined;
  }

  private stringMember(s: string, prop: string): unknown {
    switch (prop) {
      case "length": return [...s].length;
      case "toUpperCase": return () => s.toUpperCase();
      case "toLowerCase": return () => s.toLowerCase();
      case "trim": return () => s.trim();
      case "trimStart": return () => s.trimStart();
      case "trimEnd": return () => s.trimEnd();
      case "replace": return (find: unknown, repl: unknown) => {
        if (find instanceof RegExp) {
          const replacement: (substring: string, ...args: string[]) => string =
            typeof repl === "function"
              ? (m: string, ...a: string[]) => valueToString((repl as (...x: unknown[]) => unknown)(m, ...a.slice(0, -2)))
              : () => valueToString(repl);
          return s.replace(find, replacement);
        }
        const f = valueToString(find);
        return f === "" ? s : s.replace(f, valueToString(repl));
      };
      case "replaceAll": return (find: unknown, repl: unknown) => {
        if (find instanceof RegExp) {
          if (!find.global) throw new Error("replaceAll 使用正则时必须带 g 标志");
          return s.replaceAll(find, valueToString(repl));
        }
        const f = valueToString(find);
        return f === "" ? s : s.replaceAll(f, valueToString(repl));
      };
      case "split": return (sep?: unknown) => (sep === undefined ? [s] : s.split(sep instanceof RegExp ? sep : valueToString(sep)));
      case "match": return (re: unknown) => (re instanceof RegExp ? s.match(re) : null);
      case "search": return (re: unknown) => (re instanceof RegExp ? s.search(re) : s.indexOf(valueToString(re)));
      case "slice": return (a?: unknown, b?: unknown) => s.slice(a === undefined ? 0 : toNumber(a), b === undefined ? undefined : toNumber(b));
      case "substring": return (a?: unknown, b?: unknown) => s.substring(a === undefined ? 0 : toNumber(a), b === undefined ? undefined : toNumber(b));
      case "substr": return (start?: unknown, len?: unknown) => s.substr(start === undefined ? 0 : toNumber(start), len === undefined ? undefined : toNumber(len));
      case "includes": return (part: unknown) => s.includes(valueToString(part));
      case "startsWith": return (part: unknown) => s.startsWith(valueToString(part));
      case "endsWith": return (part: unknown) => s.endsWith(valueToString(part));
      case "indexOf": return (part: unknown, from?: unknown) => s.indexOf(valueToString(part), from === undefined ? 0 : toNumber(from));
      case "lastIndexOf": return (part: unknown) => s.lastIndexOf(valueToString(part));
      case "charAt": return (idx?: unknown) => s.charAt(idx === undefined ? 0 : toNumber(idx));
      case "padStart": return (len: unknown, fill?: unknown) => s.padStart(toNumber(len), fill === undefined ? " " : valueToString(fill));
      case "padEnd": return (len: unknown, fill?: unknown) => s.padEnd(toNumber(len), fill === undefined ? " " : valueToString(fill));
      case "repeat": return (count: unknown) => s.repeat(Math.max(0, Math.trunc(toNumber(count))));
      case "concat": return (...args: unknown[]) => s + args.map(valueToString).join("");
      case "toString": return () => s;
      default: return undefined;
    }
  }

  private numberMember(n: number, prop: string): unknown {
    switch (prop) {
      case "toFixed": return (d?: unknown) => n.toFixed(Math.max(0, Math.min(20, d === undefined ? 0 : Math.trunc(toNumber(d)))));
      case "toString": return (radix?: unknown) => n.toString(radix === undefined ? 10 : Math.trunc(toNumber(radix)));
      default: return undefined;
    }
  }

  private regexpMember(re: RegExp, prop: string): unknown {
    switch (prop) {
      case "test": return (s: unknown) => re.test(valueToString(s));
      case "exec": return (s: unknown) => re.exec(valueToString(s));
      case "source": return re.source;
      case "flags": return re.flags;
      case "global": return re.global;
      case "ignoreCase": return re.ignoreCase;
      default: return undefined;
    }
  }

  private arrayMember(arr: unknown[], prop: string): unknown {
    if (prop === "length") return arr.length;
    if (/^\d+$/.test(prop)) return arr[Number(prop)];
    switch (prop) {
      case "join": return (sep?: unknown) => arr.map(valueToString).join(sep === undefined ? "," : valueToString(sep));
      case "slice": return (a?: unknown, b?: unknown) => arr.slice(a === undefined ? 0 : toNumber(a), b === undefined ? undefined : toNumber(b));
      case "includes": return (v: unknown) => arr.some((item) => item === v || valueToString(item) === valueToString(v));
      case "indexOf": return (v: unknown) => arr.findIndex((item) => item === v || valueToString(item) === valueToString(v));
      case "concat": return (...other: unknown[]) => arr.concat(...other);
      case "reverse": return () => arr.slice().reverse();
      case "push": return (...items: unknown[]) => arr.push(...items);
      default: return undefined;
    }
  }

  private setMember(object: unknown, property: unknown, value: unknown, line: number, col: number): void {
    const key = typeof property === "number" ? String(property) : valueToString(property);
    if (blockedKeys.has(key)) throw new ScriptError(`禁止写入属性: ${key}`, line, col);
    if (Array.isArray(object)) {
      if (key === "length") {
        arrLengthSet(object, value);
        return;
      }
      if (/^\d+$/.test(key)) {
        object[Number(key)] = value;
        return;
      }
      throw new ScriptError("数组只能按数字下标赋值", line, col);
    }
    if (isPlainObject(object)) {
      object[key] = value;
      return;
    }
    if (typeof object === "object" && object !== null) {
      (object as Record<string, unknown>)[key] = value;
      return;
    }
    throw new ScriptError("赋值目标不是对象", line, col);
  }

  private evaluate(node: Expr, scope: Scope): unknown {
    this.tick(node.line, node.col);
    switch (node.kind) {
      case "num": return node.value;
      case "str": return node.value;
      case "regex": return new RegExp(node.pattern, node.flags);
      case "bool": return node.value;
      case "null": return null;
      case "ident": {
        const lower = node.name.toLowerCase();
        if (blockedGlobals.has(lower)) throw new ScriptError(`禁止访问全局对象: ${node.name}`, node.line, node.col);
        const found = this.lookupScope(scope, node.name);
        if (found) return found.value;
        const fn = this.lookupFunction(scope, node.name);
        if (fn) return this.makeCallable(fn);
        throw new ScriptError(`未定义的变量: ${node.name}`, node.line, node.col);
      }
      case "array": return node.items.map((item) => this.evaluate(item, scope));
      case "object": {
        const out: Record<string, unknown> = Object.create(null) as Record<string, unknown>;
        for (const { key, value } of node.entries) {
          if (blockedKeys.has(key)) throw new ScriptError(`禁止使用键名: ${key}`, node.line, node.col);
          out[key] = this.evaluate(value, scope);
        }
        return out;
      }
      case "member": {
        const obj = this.evaluate(node.object, scope);
        return this.getMember(obj, node.property, node.line, node.col);
      }
      case "index": {
        const obj = this.evaluate(node.object, scope);
        const idx = this.evaluate(node.index, scope);
        if (obj === null || obj === undefined) throw new ScriptError("无法读取空值的下标", node.line, node.col);
        const prop = typeof idx === "number" ? String(idx) : valueToString(idx);
        return this.getMember(obj, prop, node.line, node.col);
      }
      case "call": {
        const callee = this.evaluate(node.callee, scope);
        if (typeof callee !== "function") throw new ScriptError("调用的目标不是函数", node.line, node.col);
        const args = node.args.map((a) => this.evaluate(a, scope));
        try {
          return (callee as (...a: unknown[]) => unknown)(...args);
        } catch (e) {
          if (e instanceof ScriptError || e instanceof BreakSignal || e instanceof ContinueSignal || e instanceof ReturnSignal) throw e;
          if (e instanceof TimeoutSignal) throw new ScriptError(e.message, node.line, node.col);
          throw new ScriptError(e instanceof Error ? e.message : String(e), node.line, node.col);
        }
      }
      case "unary": {
        if (node.op === "typeof") {
          try {
            const v = this.evaluate(node.operand, scope);
            if (v === null) return "object";
            return typeof v;
          } catch {
            return "undefined";
          }
        }
        const v = this.evaluate(node.operand, scope);
        if (node.op === "!") return !truthy(v);
        if (node.op === "-") return -toNumber(v);
        if (node.op === "+") return toNumber(v);
        return v;
      }
      case "binary": {
        if (node.op === "&&") {
          const l = this.evaluate(node.left, scope);
          return truthy(l) ? this.evaluate(node.right, scope) : l;
        }
        if (node.op === "||") {
          const l = this.evaluate(node.left, scope);
          return truthy(l) ? l : this.evaluate(node.right, scope);
        }
        const l = this.evaluate(node.left, scope);
        const r = this.evaluate(node.right, scope);
        switch (node.op) {
          case "+": {
            if (typeof l === "string" || typeof r === "string") return valueToString(l) + valueToString(r);
            return toNumber(l) + toNumber(r);
          }
          case "-": return toNumber(l) - toNumber(r);
          case "*": return toNumber(l) * toNumber(r);
          case "/": {
            const d = toNumber(r);
            if (d === 0) throw new ScriptError("除数不能为 0", node.line, node.col);
            return toNumber(l) / d;
          }
          case "%": {
            const d = toNumber(r);
            if (d === 0) throw new ScriptError("除数不能为 0", node.line, node.col);
            return toNumber(l) % d;
          }
          case "**": return toNumber(l) ** toNumber(r);
          case "==": return l == r;
          case "!=": return l != r;
          case "===": return l === r;
          case "!==": return l !== r;
          case "<": return compareValues(l, r) < 0;
          case "<=": return compareValues(l, r) <= 0;
          case ">": return compareValues(l, r) > 0;
          case ">=": return compareValues(l, r) >= 0;
          default: throw new ScriptError(`不支持的运算符: ${node.op}`, node.line, node.col);
        }
      }
      case "conditional":
        return truthy(this.evaluate(node.cond, scope)) ? this.evaluate(node.then, scope) : this.evaluate(node.else, scope);
      case "assign": {
        const raw = this.evaluate(node.value, scope);
        const value = node.op === "=" ? raw : applyCompound(node.op, this.evaluate(node.target, scope), raw, node.line, node.col);
        this.assignTarget(node.target, value, scope, node.line, node.col);
        return value;
      }
      case "update": {
        const old = toNumber(this.evaluate(node.target, scope));
        const next = node.op === "++" ? old + 1 : old - 1;
        this.assignTarget(node.target, next, scope, node.line, node.col);
        return node.prefix ? next : old;
      }
    }
  }

  private assignTarget(target: Expr, value: unknown, scope: Scope, line: number, col: number): void {
    this.tick(line, col);
    if (target.kind === "ident") {
      const lower = target.name.toLowerCase();
      if (blockedGlobals.has(lower)) throw new ScriptError(`禁止访问全局对象: ${target.name}`, line, col);
      this.assignName(scope, target.name, value, line, col);
      return;
    }
    if (target.kind === "member") {
      const obj = this.evaluate(target.object, scope);
      this.setMember(obj, target.property, value, line, col);
      return;
    }
    if (target.kind === "index") {
      const obj = this.evaluate(target.object, scope);
      const idx = this.evaluate(target.index, scope);
      this.setMember(obj, idx, value, line, col);
      return;
    }
    throw new ScriptError("无效的赋值目标", line, col);
  }

  private makeCallable(fn: UserFunction): (...args: unknown[]) => unknown {
    return (...args: unknown[]) => this.callUserFunction(fn, args, this.currentLine, this.currentCol);
  }

  private callUserFunction(fn: UserFunction, args: unknown[], line: number, col: number): unknown {
    if (args.length > 32) throw new ScriptError("函数参数过多", line, col);
    const scope: Scope = { parent: fn.closure, values: new Map(), functions: new Map() };
    for (let i = 0; i < fn.params.length; i++) {
      scope.values.set(fn.params[i]!, { value: args[i], constant: false });
    }
    try {
      this.execStatements(fn.body, scope);
      return undefined;
    } catch (signal) {
      if (signal instanceof ReturnSignal) return signal.value;
      throw signal;
    }
  }

  private execStatements(stmts: Stmt[], scope: Scope): void {
    // Hoist function declarations so helpers can be called before their definition.
    for (const stmt of stmts) {
      if (stmt.kind === "function") {
        scope.functions.set(stmt.name, { name: stmt.name, params: stmt.params, body: stmt.body, closure: scope });
      }
    }
    for (const stmt of stmts) {
      if (stmt.kind === "function") continue;
      this.execStatement(stmt, scope);
    }
  }

  private execStatement(stmt: Stmt, scope: Scope): void {
    this.tick(stmt.line, stmt.col);
    switch (stmt.kind) {
      case "empty": return;
      case "block": {
        const child: Scope = { parent: scope, values: new Map(), functions: new Map() };
        this.execStatements(stmt.body, child);
        return;
      }
      case "decl": {
        const value = stmt.value ? this.evaluate(stmt.value, scope) : undefined;
        this.declare(scope, stmt.name, value, false, stmt.line, stmt.col);
        return;
      }
      case "expr":
        this.evaluate(stmt.expr, scope);
        return;
      case "if":
        if (truthy(this.evaluate(stmt.cond, scope))) this.execStatement(stmt.then, scope);
        else if (stmt.else) this.execStatement(stmt.else, scope);
        return;
      case "while": {
        // ES lint/TS guard: re-evaluated each iteration; tick guards runaway loops.
        while (truthy(this.evaluate(stmt.cond, scope))) {
          this.tick(stmt.line, stmt.col);
          try {
            this.execStatement(stmt.body, scope);
          } catch (signal) {
            if (signal instanceof BreakSignal) break;
            if (signal instanceof ContinueSignal) continue;
            throw signal;
          }
        }
        return;
      }
      case "for": {
        const loopScope: Scope = { parent: scope, values: new Map(), functions: new Map() };
        if (stmt.init) {
          if (stmt.init.kind === "decl" || stmt.init.kind === "block") {
            const initStmts = stmt.init.kind === "block" ? stmt.init.body : [stmt.init];
            for (const s of initStmts) {
              if (s.kind === "decl") {
                const value = s.value ? this.evaluate(s.value, loopScope) : undefined;
                this.declare(loopScope, s.name, value, false, s.line, s.col);
              } else {
                this.execStatement(s, loopScope);
              }
            }
          } else {
            this.execStatement(stmt.init, loopScope);
          }
        }
        while (!stmt.cond || truthy(this.evaluate(stmt.cond, loopScope))) {
          this.tick(stmt.line, stmt.col);
          try {
            this.execStatement(stmt.body, loopScope);
          } catch (signal) {
            if (signal instanceof BreakSignal) break;
            if (signal instanceof ContinueSignal) {
              // fall through to update
            } else {
              throw signal;
            }
          }
          if (stmt.update) this.evaluate(stmt.update, loopScope);
        }
        return;
      }
      case "forOf":
      case "forIn": {
        const iterable = this.evaluate(stmt.kind === "forOf" ? stmt.iterable : stmt.object, scope);
        const values: unknown[] = [];
        if (stmt.kind === "forOf") {
          if (Array.isArray(iterable)) values.push(...iterable);
          else if (typeof iterable === "string") values.push(...[...iterable]);
          else throw new ScriptError("for...of 需要一个数组或字符串", stmt.line, stmt.col);
        } else {
          if (!isPlainObject(iterable)) throw new ScriptError("for...in 需要一个对象", stmt.line, stmt.col);
          values.push(...Object.keys(iterable));
        }
        for (const item of values) {
          this.tick(stmt.line, stmt.col);
          const child: Scope = { parent: scope, values: new Map(), functions: new Map() };
          child.values.set(stmt.varName, { value: item, constant: false });
          try {
            this.execStatement(stmt.body, child);
          } catch (signal) {
            if (signal instanceof BreakSignal) break;
            if (signal instanceof ContinueSignal) continue;
            throw signal;
          }
        }
        return;
      }
      case "return":
        throw new ReturnSignal(stmt.value ? this.evaluate(stmt.value, scope) : undefined);
      case "break":
        throw new BreakSignal();
      case "continue":
        throw new ContinueSignal();
    }
  }

  run(program: Stmt[]): unknown {
    try {
      this.execStatements(program, this.rootScope);
      if (this.options.handler) {
        const fn = this.lookupFunction(this.rootScope, this.options.handler);
        if (fn) {
          const rec = this.lookupScope(this.rootScope, "record")?.value ?? {};
          const vars = this.lookupScope(this.rootScope, "variables")?.value ?? {};
          const event = this.lookupScope(this.rootScope, "event")?.value ?? "";
          return this.callUserFunction(fn, [rec, vars, event], 1, 1);
        }
      }
      return undefined;
    } catch (signal) {
      if (signal instanceof ReturnSignal) return signal.value;
      if (signal instanceof BreakSignal || signal instanceof ContinueSignal) {
        throw new ScriptError("break/continue 只能在循环内使用", this.currentLine, this.currentCol);
      }
      throw signal;
    }
  }

  exportRecord(): Record<string, string> {
    const record = this.lookupScope(this.rootScope, "record")?.value;
    return plainToCells(record, this.hookEnv.record);
  }

  exportVariables(): Record<string, string> {
    const vars = this.lookupScope(this.rootScope, "variables")?.value;
    return plainToCells(vars, this.hookEnv.variables);
  }

  exportValue(): string {
    const found = this.lookupScope(this.rootScope, "value");
    return found ? valueToString(found.value) : "";
  }
}

function arrLengthSet(arr: unknown[], value: unknown): void {
  const n = Math.trunc(toNumber(value));
  if (!Number.isFinite(n) || n < 0) throw new Error("无效的数组长度");
  arr.length = n;
}

function compareValues(a: unknown, b: unknown): number {
  if (typeof a === "string" && typeof b === "string") return a < b ? -1 : a > b ? 1 : 0;
  const na = toNumber(a);
  const nb = toNumber(b);
  if (!Number.isNaN(na) && !Number.isNaN(nb)) return na < nb ? -1 : na > nb ? 1 : 0;
  const sa = valueToString(a);
  const sb = valueToString(b);
  return sa < sb ? -1 : sa > sb ? 1 : 0;
}

function applyCompound(op: string, left: unknown, right: unknown, line: number, col: number): unknown {
  switch (op) {
    case "+=":
      return typeof left === "string" || typeof right === "string"
        ? valueToString(left) + valueToString(right)
        : toNumber(left) + toNumber(right);
    case "-=": return toNumber(left) - toNumber(right);
    case "*=": return toNumber(left) * toNumber(right);
    case "/=": {
      const d = toNumber(right);
      if (d === 0) throw new ScriptError("除数不能为 0", line, col);
      return toNumber(left) / d;
    }
    case "%=": {
      const d = toNumber(right);
      if (d === 0) throw new ScriptError("除数不能为 0", line, col);
      return toNumber(left) % toNumber(right);
    }
    default: return right;
  }
}

function plainToCells(value: unknown, original?: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  const keys = new Set<string>([
    ...(original ? Object.keys(original) : []),
    ...(isPlainObject(value) ? Object.keys(value) : []),
  ]);
  for (const key of keys) {
    if (blockedKeys.has(key)) continue;
    const cell = isPlainObject(value) && Object.prototype.hasOwnProperty.call(value, key) ? value[key] : original?.[key];
    if (cell === undefined || cell === null) out[key] = "";
    else if (typeof cell === "string") out[key] = cell;
    else if (typeof cell === "number" || typeof cell === "boolean") out[key] = String(cell);
    else out[key] = valueToString(cell);
  }
  return out;
}

function formatError(err: unknown): ScriptErrorInfo {
  if (err instanceof ScriptError) return { message: err.message, line: err.line, column: err.column };
  if (err instanceof TimeoutSignal) return { message: err.message, line: 1, column: 1 };
  return { message: err instanceof Error ? err.message : String(err), line: 1, column: 1 };
}

/** Execute a sandboxed script. Never throws; failures are returned in `error`. */
export function runScript(source: string, env: ScriptRunEnv = {}, options: ScriptRunOptions = {}): ScriptRunResult {
  const started = Date.now();
  const pre = preprocessVb(source ?? "");
  const vbMode = pre.vbMode;
  const logs: string[] = [];
  let interpreter: Interpreter | null = null;
  try {
    const tokens = lex(pre.code, vbMode);
    const parser = new Parser(tokens);
    const program = parser.parseProgram();
    interpreter = new Interpreter(env, options, vbMode);
    const output = interpreter.run(program);
    logs.push(...interpreter.logs);
    return {
      ok: true,
      output: output === undefined ? undefined : sanitizeOutput(output),
      record: env.record ? interpreter.exportRecord() : undefined,
      variables: env.variables ? interpreter.exportVariables() : undefined,
      value: env.value !== undefined ? interpreter.exportValue() : undefined,
      logs,
      elapsedMs: Date.now() - started,
      vbMode,
    };
  } catch (err) {
    if (interpreter) logs.push(...interpreter.logs);
    return {
      ok: false,
      record: env.record ? { ...env.record } : undefined,
      variables: env.variables ? { ...env.variables } : undefined,
      value: env.value,
      logs,
      error: formatError(err),
      elapsedMs: Date.now() - started,
      vbMode,
    };
  }
}

function sanitizeOutput(v: unknown): unknown {
  if (v === null || typeof v === "string" || typeof v === "number" || typeof v === "boolean") return v;
  if (Array.isArray(v)) return v.map(sanitizeOutput);
  if (isPlainObject(v)) {
    const out: Record<string, unknown> = {};
    for (const [k, val] of Object.entries(v)) {
      if (!blockedKeys.has(k)) out[k] = sanitizeOutput(val);
    }
    return out;
  }
  return valueToString(v);
}

/** Run a script used inside a transform pipeline (`value` in, return value out). */
export function runValueScript(
  source: string,
  value: string,
): { ok: true; value: string } | { ok: false; error: ScriptErrorInfo } {
  const result = runScript(source, { value }, {
    event: "transform",
    handler: "",
    timeoutMs: 100,
    maxSteps: 10_000,
  });
  if (!result.ok) return { ok: false, error: result.error ?? { message: "脚本执行失败", line: 1, column: 1 } };
  if (result.output !== undefined) return { ok: true, value: valueToString(result.output) };
  return { ok: true, value: result.value ?? "" };
}

/** Document-level hook runner: record values move in/out as strings. */
export function runRecordHook(
  source: string,
  event: ScriptHookName,
  record: Record<string, string>,
  variables: Record<string, string> = {},
  index = 0,
): ScriptRunResult {
  return runScript(source, { record: { ...record }, variables: { ...variables }, index }, {
    event,
    handler: event,
  });
}

/**
 * Apply a record-level script hook to one data row given dataset headers.
 * Returns null when there is no script or the hook fails (callers decide
 * whether to fall back; `fallbackToOriginal` controls that here).
 */
export function applyHookToRecord(
  source: string | undefined,
  event: ScriptHookName,
  headers: readonly string[],
  cells: readonly string[],
  variables?: Record<string, string>,
  index = 0,
  fallbackToOriginal = true,
): { record: Record<string, string>; cells: string[]; result: ScriptRunResult } | null {
  const trimmed = (source ?? "").trim();
  if (!trimmed) return null;
  const record: Record<string, string> = {};
  headers.forEach((h, i) => {
    record[h] = cells[i] ?? "";
  });
  const result = runRecordHook(trimmed, event, record, variables, index);
  const finalRecord = result.record ?? record;
  const outCells = headers.map((h) => finalRecord[h] ?? "");
  if (!result.ok && fallbackToOriginal) return { record, cells: [...cells], result };
  return { record: finalRecord, cells: outCells, result };
}

/** Syntax-check a script without running it on real data. */
export function checkScriptSyntax(source: string): ScriptErrorInfo | null {
  const pre = preprocessVb(source ?? "");
  try {
    const tokens = lex(pre.code, pre.vbMode);
    const parser = new Parser(tokens);
    parser.parseProgram();
    return null;
  } catch (err) {
    return formatError(err);
  }
}

/** VB migration reference shown in the script workbench. */
export const VB_MIGRATION_EXAMPLES: readonly { vb: string; js: string; note: string }[] = [
  { vb: 'Dim s As String\ns = UCase(record.sku)', js: 'let s = ""\ns = record.sku.toUpperCase()', note: "Dim/As 与大小写转换" },
  { vb: 'If record.qty > 10 Then\n  record.tag = "大单"\nEnd If', js: 'if (Number(record.qty) > 10) {\n  record.tag = "大单"\n}', note: "条件语句（比较用 = 也可识别）" },
  { vb: 'record.code = Replace(record.code, "-", "")', js: 'record.code = record.code.replaceAll("-", "")', note: "字符串替换" },
  { vb: 'For i = 0 To 2\n  record.note = record.note + "!"\nNext i', js: 'for (let i = 0; i <= 2; i++) {\n  record.note += "!"\n}', note: "For...To...Next 循环" },
  { vb: 'record.ok = IIf(Len(record.sku) > 3, "Y", "N")', js: 'record.ok = record.sku.length > 3 ? "Y" : "N"', note: "IIf 条件取值" },
];