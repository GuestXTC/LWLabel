/**
 * Small, side-effect-free boolean expression language for conditional print.
 *
 * Example: `notEmpty(批号) && (qty >= 10 || matches(客户, "^VIP"))`
 *
 * Deliberately has no assignment, loops, host access or `eval`; it only reads
 * named variables through the caller's lookup and returns a boolean. Length,
 * token and depth limits keep a pasted script from blocking preview frames.
 */

export type RuleExprResult = { ok: true; value: boolean } | { ok: false; error: string };

type Value = string | number | boolean;

type TokenType = "str" | "num" | "id" | "op" | "punct";

interface Token {
  t: TokenType;
  v: string;
}

const MAX_SOURCE_LENGTH = 600;
const MAX_TOKENS = 300;
const MAX_DEPTH = 32;

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const push = (t: TokenType, v: string) => {
    out.push({ t, v });
    if (out.length > MAX_TOKENS) throw new Error("表达式过长");
  };
  while (i < src.length) {
    const ch = src.charAt(i);
    if (ch === " " || ch === "\t" || ch === "\n" || ch === "\r") {
      i++;
      continue;
    }
    const two = src.slice(i, i + 2);
    if (two === "&&" || two === "||" || two === "==" || two === "!=" || two === ">=" || two === "<=") {
      push("op", two);
      i += 2;
      continue;
    }
    if ("!><".includes(ch)) {
      push("op", ch);
      i++;
      continue;
    }
    if ("(),".includes(ch)) {
      push("punct", ch);
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let value = "";
      i++;
      let closed = false;
      while (i < src.length) {
        const c = src.charAt(i);
        if (c === "\\" && i + 1 < src.length) {
          const n = src.charAt(i + 1);
          value += n === "n" ? "\n" : n === "t" ? "\t" : n;
          i += 2;
          continue;
        }
        if (c === quote) {
          closed = true;
          i++;
          break;
        }
        value += c;
        i++;
      }
      if (!closed) throw new Error("字符串未闭合");
      push("str", value);
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === "-" && /[0-9]/.test(src.charAt(i + 1)))) {
      let j = ch === "-" ? i + 1 : i;
      while (j < src.length && /[0-9.]/.test(src.charAt(j))) j++;
      push("num", src.slice(i, j));
      i = j;
      continue;
    }
    if (/[\p{L}_]/u.test(ch)) {
      let j = i;
      while (j < src.length && /[\p{L}\p{N}_]/u.test(src.charAt(j))) j++;
      push("id", src.slice(i, j));
      i = j;
      continue;
    }
    throw new Error(`无法识别的字符「${ch}」`);
  }
  return out;
}

type Node =
  | { n: "lit"; v: Value }
  | { n: "id"; name: string }
  | { n: "call"; name: string; args: Node[] }
  | { n: "not"; arg: Node }
  | { n: "bool"; op: "&&" | "||"; left: Node; right: Node }
  | { n: "cmp"; op: "==" | "!=" | ">" | ">=" | "<" | "<="; left: Node; right: Node };

class Parser {
  private pos = 0;
  private depth = 0;
  private readonly tokens: Token[];
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): Node {
    const node = this.or();
    if (this.pos < this.tokens.length) throw new Error("表达式结尾有多余内容");
    return node;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private eat(t: TokenType, v: string): boolean {
    const tok = this.peek();
    if (tok?.t === t && tok.v === v) {
      this.pos++;
      return true;
    }
    return false;
  }

  private guard<T>(fn: () => T): T {
    this.depth++;
    if (this.depth > MAX_DEPTH) throw new Error("表达式嵌套过深");
    try {
      return fn();
    } finally {
      this.depth--;
    }
  }

  private or(): Node {
    let left = this.and();
    while (this.eat("op", "||")) left = { n: "bool", op: "||", left, right: this.and() };
    return left;
  }

  private and(): Node {
    let left = this.not();
    while (this.eat("op", "&&")) left = { n: "bool", op: "&&", left, right: this.not() };
    return left;
  }

  private not(): Node {
    if (this.eat("op", "!")) return { n: "not", arg: this.not() };
    return this.cmp();
  }

  private cmp(): Node {
    const left = this.primary();
    const tok = this.peek();
    if (tok?.t === "op" && ["==", "!=", ">", ">=", "<", "<="].includes(tok.v)) {
      this.pos++;
      return { n: "cmp", op: tok.v as "==" | "!=" | ">" | ">=" | "<" | "<=", left, right: this.primary() };
    }
    return left;
  }

  private primary(): Node {
    return this.guard(() => {
      const t = this.peek();
      if (!t) throw new Error("表达式不完整");
      if (t.t === "str") {
        this.pos++;
        return { n: "lit", v: t.v };
      }
      if (t.t === "num") {
        this.pos++;
        const n = Number(t.v);
        if (!Number.isFinite(n)) throw new Error(`无效数字「${t.v}」`);
        return { n: "lit", v: n };
      }
      if (t.t === "id") {
        this.pos++;
        if (t.v === "true" || t.v === "false") return { n: "lit", v: t.v === "true" };
        if (this.eat("punct", "(")) {
          const args: Node[] = [];
          if (!this.eat("punct", ")")) {
            do {
              args.push(this.or());
            } while (this.eat("punct", ","));
            if (!this.eat("punct", ")")) throw new Error(`函数 ${t.v} 缺少右括号`);
          }
          return { n: "call", name: t.v, args };
        }
        return { n: "id", name: t.v };
      }
      if (this.eat("punct", "(")) {
        const inner = this.or();
        if (!this.eat("punct", ")")) throw new Error("缺少右括号");
        return inner;
      }
      throw new Error(`意外的符号「${t.v}」`);
    });
  }
}

const asString = (v: Value): string => (typeof v === "boolean" ? (v ? "true" : "false") : String(v));

const asNumber = (v: Value): number | null => {
  if (typeof v === "number") return v;
  if (typeof v === "boolean") return null;
  const trimmed = v.trim();
  if (trimmed === "") return null;
  const n = Number(trimmed);
  return Number.isFinite(n) ? n : null;
};

const asBool = (v: Value): boolean | null => {
  if (typeof v === "boolean") return v;
  return null;
};

function compareValues(left: Value, right: Value): number {
  const a = asNumber(left);
  const b = asNumber(right);
  if (a !== null && b !== null) return a - b;
  return asString(left).localeCompare(asString(right));
}

function callFunction(name: string, args: Value[]): Value {
  const expect = (min: number, max = min) => {
    if (args.length < min || args.length > max) throw new Error(`函数 ${name} 的参数数量不正确`);
  };
  switch (name) {
    case "empty":
      expect(1);
      return asString(args[0] ?? "").trim() === "";
    case "notEmpty":
      expect(1);
      return asString(args[0] ?? "").trim() !== "";
    case "len":
      expect(1);
      return asString(args[0] ?? "").length;
    case "contains":
      expect(2);
      return asString(args[0] ?? "").includes(asString(args[1] ?? ""));
    case "startsWith":
      expect(2);
      return asString(args[0] ?? "").startsWith(asString(args[1] ?? ""));
    case "endsWith":
      expect(2);
      return asString(args[0] ?? "").endsWith(asString(args[1] ?? ""));
    case "matches": {
      expect(2);
      const pattern = asString(args[1] ?? "");
      if (pattern.length > 200) throw new Error("正则表达式过长");
      let re: RegExp;
      try {
        re = new RegExp(pattern);
      } catch {
        throw new Error(`无效的正则表达式：${pattern}`);
      }
      return re.test(asString(args[0] ?? ""));
    }
    case "upper":
      expect(1);
      return asString(args[0] ?? "").toUpperCase();
    case "lower":
      expect(1);
      return asString(args[0] ?? "").toLowerCase();
    default:
      throw new Error(`未知函数 ${name}`);
  }
}

function evaluate(node: Node, lookup: (name: string) => string | undefined): Value {
  switch (node.n) {
    case "lit":
      return node.v;
    case "id": {
      const found = lookup(node.name);
      if (found === undefined) throw new Error(`未知变量「${node.name}」`);
      return found;
    }
    case "call":
      return callFunction(node.name, node.args.map((a) => evaluate(a, lookup)));
    case "not": {
      const b = asBool(evaluate(node.arg, lookup));
      if (b === null) throw new Error("! 只能作用于布尔条件");
      return !b;
    }
    case "bool": {
      const left = asBool(evaluate(node.left, lookup));
      if (left === null) throw new Error(`${node.op} 只能连接布尔条件`);
      if (node.op === "&&" && !left) return false;
      if (node.op === "||" && left) return true;
      const right = asBool(evaluate(node.right, lookup));
      if (right === null) throw new Error(`${node.op} 只能连接布尔条件`);
      return right;
    }
    case "cmp": {
      const left = evaluate(node.left, lookup);
      const right = evaluate(node.right, lookup);
      if (node.op === "==") return compareValues(left, right) === 0;
      if (node.op === "!=") return compareValues(left, right) !== 0;
      const c = compareValues(left, right);
      if (node.op === ">") return c > 0;
      if (node.op === ">=") return c >= 0;
      if (node.op === "<") return c < 0;
      return c <= 0;
    }
  }
}

/** Evaluate one script; syntax or runtime problems come back as a message. */
export function evaluateRuleExpression(src: string, lookup: (name: string) => string | undefined): RuleExprResult {
  if (src.length > MAX_SOURCE_LENGTH) return { ok: false, error: "表达式过长" };
  try {
    const ast = new Parser(tokenize(src)).parse();
    const value = evaluate(ast, lookup);
    const b = asBool(value);
    if (b === null) return { ok: false, error: "表达式结果必须是布尔值（true / false）" };
    return { ok: true, value: b };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

/** Variable names referenced by a valid expression, in first-seen order. */
export function ruleExpressionNames(src: string): string[] {
  try {
    const ast = new Parser(tokenize(src)).parse();
    const names = new Set<string>();
    const walk = (node: Node): void => {
      switch (node.n) {
        case "id":
          names.add(node.name);
          return;
        case "call":
          node.args.forEach(walk);
          return;
        case "not":
          walk(node.arg);
          return;
        case "bool":
        case "cmp":
          walk(node.left);
          walk(node.right);
          return;
        default:
          return;
      }
    };
    walk(ast);
    return [...names];
  } catch {
    return [];
  }
}