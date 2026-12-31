/**
 * 命名公式（Named Formula）与安全四则/逻辑/字符串函数库（#263）。
 * 同时供条件对象属性规则（#270）复用做布尔条件求值。
 * 纯解析器（Pratt / precedence climbing），不使用 eval / Function，无宿主副作用。
 */

export interface NamedFormula {
  id: string;
  name: string;
  expression: string;
  description?: string;
  builtin?: boolean;
}

export type NamedFormulaResult = { ok: true; value: string } | { ok: false; error: string };

interface Tok {
  t: 'num' | 'str' | 'id' | 'op';
  v: string;
}

const OPS = ['>=', '<=', '!=', '==', '&&', '||', '+', '-', '*', '/', '%', '(', ')', ',', '>', '<', '!'];

function tokenize(src: string): Tok[] {
  const out: Tok[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = src.charAt(i);
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') { i++; continue; }
    if (ch === '"' || ch === "'") {
      let s = '';
      i++;
      while (i < src.length && src.charAt(i) !== ch) {
        if (src.charAt(i) === '\\' && i + 1 < src.length) {
          const n = src.charAt(i + 1);
          s += n === 'n' ? '\n' : n === 't' ? '\t' : n;
          i += 2;
        } else {
          s += src.charAt(i++);
        }
      }
      if (src.charAt(i) !== ch) throw new Error('字符串缺少闭合引号');
      i++;
      out.push({ t: 'str', v: s });
      continue;
    }
    if (/[0-9]/.test(ch) || (ch === '.' && /[0-9]/.test(src.charAt(i + 1) ?? ''))) {
      let s = '';
      while (i < src.length && /[0-9.]/.test(src.charAt(i))) s += src.charAt(i++);
      if (!/^(?:\d+\.?\d*|\.\d+)$/.test(s)) throw new Error(`无效的数字：${s}`);
      out.push({ t: 'num', v: s });
      continue;
    }
    // Identifiers (ASCII letters, digits, _, and CJK)
    if (/[A-Za-z_\u4e00-\u9fa5]/.test(ch)) {
      let s = '';
      while (i < src.length && /[A-Za-z0-9_.\u4e00-\u9fa5]/.test(src.charAt(i))) s += src.charAt(i++);
      out.push({ t: 'id', v: s });
      continue;
    }
    const three = src.slice(i, i + 2);
    const op = OPS.includes(three) ? three : ch;
    if (!OPS.includes(op)) throw new Error(`不支持的符号：${ch}`);
    out.push({ t: 'op', v: op });
    i += op.length;
  }
  return out;
}

interface Ast {
  kind: 'num' | 'str' | 'id' | 'unary' | 'bin' | 'call';
  v?: string;
  args?: Ast[];
  left?: Ast;
  right?: Ast;
}

class P {
  private pos = 0;
  private toks: readonly Tok[];
  constructor(toks: readonly Tok[]) { this.toks = toks; }
  private peek(): Tok | undefined { return this.toks[this.pos]; }
  private eat(): Tok { const t = this.toks[this.pos]; if (!t) throw new Error('意外的表达式结尾'); this.pos++; return t; }
  private expectOp(op: string): void { const t = this.eat(); if (t.t !== 'op' || t.v !== op) throw new Error(`期望 ${op}`); }

  parse(): Ast {
    const node = this.expr(0);
    if (this.pos < this.toks.length) throw new Error(`多余的内容：${this.peek()?.v ?? ''}`);
    return node;
  }

  private prec(op: string): number {
    switch (op) {
      case '||': return 1;
      case '&&': return 2;
      case '==': case '!=': return 3;
      case '>': case '>=': case '<': case '<=': return 4;
      case '+': case '-': return 5;
      case '*': case '/': case '%': return 6;
      default: return 0;
    }
  }

  private expr(minP: number): Ast {
    let left = this.unary();
    for (;;) {
      const t = this.peek();
      if (!t || t.t !== 'op') break;
      const p = this.prec(t.v);
      if (p === 0 || p < minP) break;
      this.eat();
      const right = this.expr(p + 1);
      left = { kind: 'bin', v: t.v, left, right };
    }
    return left;
  }

  private unary(): Ast {
    const t = this.peek();
    if (t && t.t === 'op' && (t.v === '-' || t.v === '!' || t.v === '+')) {
      this.eat();
      return { kind: 'unary', v: t.v, left: this.unary() };
    }
    return this.primary();
  }

  private primary(): Ast {
    const t = this.eat();
    if (t.t === 'num') return { kind: 'num', v: t.v };
    if (t.t === 'str') return { kind: 'str', v: t.v };
    if (t.t === 'id') {
      const next = this.peek();
      if (next && next.t === 'op' && next.v === '(') {
        this.eat();
        const args: Ast[] = [];
        if (!(this.peek()?.t === 'op' && this.peek()?.v === ')')) {
          for (;;) {
            args.push(this.expr(0));
            const sep = this.peek();
            if (sep && sep.t === 'op' && sep.v === ',') { this.eat(); continue; }
            break;
          }
        }
        this.expectOp(')');
        return { kind: 'call', v: t.v.toLowerCase(), args };
      }
      if (t.v === 'true') return { kind: 'num', v: '1' };
      if (t.v === 'false') return { kind: 'num', v: '0' };
      return { kind: 'id', v: t.v };
    }
    if (t.t === 'op' && t.v === '(') {
      const n = this.expr(0);
      this.expectOp(')');
      return n;
    }
    throw new Error(`无法解析：${t.v}`);
  }
}

export type Value = string | number | boolean;

function toNum(v: Value): number {
  if (typeof v === 'number') return v;
  if (typeof v === 'boolean') return v ? 1 : 0;
  const n = Number(v.trim());
  if (!Number.isFinite(n)) throw new Error(`"${v}" 不是有效数字`);
  return n;
}
function toStr(v: Value): string { return String(v); }
function truthy(v: Value): boolean { return typeof v === 'boolean' ? v : typeof v === 'number' ? v !== 0 : (v.trim() !== '' && v.trim() !== '0'); }

function callBuiltin(name: string, args: Value[]): Value {
  const a0 = args[0] ?? '';
  switch (name) {
    case 'len': case 'length': return toStr(a0).length;
    case 'upper': case 'ucase': return toStr(a0).toUpperCase();
    case 'lower': case 'lcase': return toStr(a0).toLowerCase();
    case 'trim': return toStr(a0).trim();
    case 'ltrim': return toStr(a0).replace(/^\s+/, '');
    case 'rtrim': return toStr(a0).replace(/\s+$/, '');
    case 'left': return toStr(a0).slice(0, Math.max(0, toNum(args[1] ?? 0)));
    case 'right': { const n = Math.max(0, toNum(args[1] ?? 0)); return n === 0 ? '' : toStr(a0).slice(-n); }
    case 'mid': { const s = toStr(a0); const st = Math.max(1, toNum(args[1] ?? 1)) - 1; const len = args[2] !== undefined ? toNum(args[2]) : undefined; return len !== undefined ? s.slice(st, st + len) : s.slice(st); }
    case 'substr': return toStr(a0).slice(Math.max(0, toNum(args[1] ?? 0)), args[2] !== undefined ? Math.max(0, toNum(args[1] ?? 0)) + Math.max(0, toNum(args[2])) : undefined);
    case 'concat': return args.map(toStr).join('');
    case 'replace': {
      const search = toStr(args[1] ?? '');
      // split('') would weave the replacement between every character; an empty
      // search string replaces nothing and must leave the input untouched.
      return search === '' ? toStr(a0) : toStr(a0).split(search).join(toStr(args[2] ?? ''));
    }
    case 'contains': return toStr(a0).includes(toStr(args[1] ?? ''));
    case 'startswith': return toStr(a0).startsWith(toStr(args[1] ?? ''));
    case 'endswith': return toStr(a0).endsWith(toStr(args[1] ?? ''));
    case 'round': { const d = args[1] !== undefined ? toNum(args[1]) : 0; const f = 10 ** d; return Math.round(toNum(a0) * f) / f; }
    case 'abs': return Math.abs(toNum(a0));
    case 'int': case 'floor': return Math.floor(toNum(a0));
    case 'ceil': return Math.ceil(toNum(a0));
    case 'max': return Math.max(...args.map(toNum));
    case 'min': return Math.min(...args.map(toNum));
    case 'if': case 'iif': return truthy(a0) ? (args[1] ?? '') : (args[2] ?? '');
    case 'coalesce': case 'nz': return a0 === '' || a0 === undefined ? (args[1] ?? '') : a0;
    default: return undefined as unknown as string;
  }
}

const BUILTIN_NAMES = new Set(['len', 'length', 'upper', 'ucase', 'lower', 'lcase', 'trim', 'ltrim', 'rtrim', 'left', 'right', 'mid', 'substr', 'concat', 'replace', 'contains', 'startswith', 'endswith', 'round', 'abs', 'int', 'floor', 'ceil', 'max', 'min', 'if', 'iif', 'coalesce', 'nz']);

function evalAst(node: Ast, lookup: (name: string) => string | undefined, named: ReadonlyMap<string, NamedFormula>, stack: readonly string[]): Value {
  switch (node.kind) {
    case 'num': return Number(node.v);
    case 'str': return node.v ?? '';
    case 'id': {
      const v = lookup(node.v ?? '');
      if (v !== undefined) return v;
      const f = named.get((node.v ?? '').toLowerCase());
      if (f && !stack.includes(f.id)) return evalNamedRaw(f, lookup, named, [...stack, f.id]);
      throw new Error(`未定义的变量或命名公式：${node.v}`);
    }
    case 'unary': {
      const val = evalAst(node.left as Ast, lookup, named, stack);
      if (node.v === '!') return !truthy(val);
      if (node.v === '-') return -toNum(val);
      return toNum(val);
    }
    case 'bin': {
      if (node.v === '&&') return truthy(evalAst(node.left as Ast, lookup, named, stack)) && truthy(evalAst(node.right as Ast, lookup, named, stack));
      if (node.v === '||') return truthy(evalAst(node.left as Ast, lookup, named, stack)) || truthy(evalAst(node.right as Ast, lookup, named, stack));
      const l = evalAst(node.left as Ast, lookup, named, stack);
      const r = evalAst(node.right as Ast, lookup, named, stack);
      switch (node.v) {
        case '+': {
          if (typeof l === 'number' && typeof r === 'number') return l + r;
          if (typeof l === 'number' || typeof r === 'number') {
            const ln = typeof l === 'number' ? l : Number(l);
            const rn = typeof r === 'number' ? r : Number(r);
            if (!Number.isNaN(ln) && !Number.isNaN(rn)) return ln + rn;
          }
          return toStr(l) + toStr(r);
        }
        case '-': return toNum(l) - toNum(r);
        case '*': return toNum(l) * toNum(r);
        case '/': { const d = toNum(r); if (d === 0) throw new Error('除数不能为 0'); return toNum(l) / d; }
        case '%': { const d = toNum(r); if (d === 0) throw new Error('取模不能为 0'); return toNum(l) % d; }
        case '==': return toStr(l) === toStr(r) || (typeof l === 'number' && typeof r === 'number' && l === r);
        case '!=': return !(toStr(l) === toStr(r));
        case '>': return toNum(l) > toNum(r);
        case '>=': return toNum(l) >= toNum(r);
        case '<': return toNum(l) < toNum(r);
        case '<=': return toNum(l) <= toNum(r);
      }
      throw new Error(`未知运算符 ${node.v}`);
    }
    case 'call': {
      const rawArgs = node.args ?? [];
      const name = node.v ?? '';
      // if/iif/coalesce/nz are lazy like && and ||: the untaken branch must not be
      // evaluated, otherwise if(n == 0, 0, total / n) fails on the division by zero.
      if (name === 'if' || name === 'iif') {
        const cond = rawArgs[0] ? evalAst(rawArgs[0], lookup, named, stack) : '';
        if (truthy(cond)) return rawArgs[1] ? evalAst(rawArgs[1], lookup, named, stack) : '';
        return rawArgs[2] ? evalAst(rawArgs[2], lookup, named, stack) : '';
      }
      if (name === 'coalesce' || name === 'nz') {
        const first = rawArgs[0] ? evalAst(rawArgs[0], lookup, named, stack) : '';
        if (first !== '' && first !== undefined) return first;
        return rawArgs[1] ? evalAst(rawArgs[1], lookup, named, stack) : '';
      }
      const args = rawArgs.map((a) => evalAst(a, lookup, named, stack));
      if (BUILTIN_NAMES.has(name)) return callBuiltin(name, args);
      const f = named.get(name === 'nf' ? String(args[0] ?? '').toLowerCase() : name);
      if (f) {
        if (stack.includes(f.id)) throw new Error(`命名公式循环引用：${f.name}`);
        // Bind positional arg1..argN (and a, b, c) for called named formula
        const childMap = new Map(named);
        const localVars: Record<string, string> = {};
        const callArgs = name === 'nf' ? args.slice(1) : args;
        callArgs.forEach((val, idx) => {
          localVars[`arg${idx + 1}`] = toStr(val);
          localVars[`a${idx + 1}`] = toStr(val);
        });
        const localLookup = (k: string) => localVars[k] ?? lookup(k);
        return evalNamedRaw(f, localLookup, childMap, [...stack, f.id]);
      }
      throw new Error(`未知函数：${name}`);
    }
  }
}

function evalNamedRaw(f: NamedFormula, lookup: (k: string) => string | undefined, named: ReadonlyMap<string, NamedFormula>, stack: string[]): Value {
  const body = f.expression.trim().replace(/^=/, '').trim();
  const ast = new P(tokenize(body)).parse();
  return evalAst(ast, lookup, named, stack);
}

export const BUILTIN_NAMED_FORMULAS: readonly NamedFormula[] = [
  { id: 'nf_lot_short', name: '批次缩写', expression: 'upper(left(批次, 4))', description: '取批次字段前 4 位转大写', builtin: true },
  { id: 'nf_weight_round', name: '净重两位小数', expression: 'round(重量, 2)', description: '将重量数值四舍五入到 2 位小数', builtin: true },
  { id: 'nf_is_overweight', name: '超重判断', expression: '重量 > 25', description: '重量大于 25 时结果为真（非零）', builtin: true },
  { id: 'nf_mfg_compact', name: '紧凑日期码', expression: 'left(生产日期, 4) + substr(生产日期, 5, 2) + substr(生产日期, 8, 2)', description: 'yyyy-MM-dd 去横杠', builtin: true },
];

/** Evaluate a formula string (may be raw expr or NF("名称") reference). */
export function evaluateNamedFormula(
  expression: string,
  lookup: (name: string) => string | undefined,
  namedFormulas: readonly NamedFormula[] = [],
): NamedFormulaResult {
  const byLower = new Map<string, NamedFormula>();
  for (const f of BUILTIN_NAMED_FORMULAS) byLower.set(f.name.toLowerCase(), f);
  for (const f of namedFormulas) byLower.set(f.name.toLowerCase(), f);
  // Also match NF("名称") call by case-insensitive formula name
  const byName = new Map<string, NamedFormula>();
  for (const f of byLower.values()) byName.set(f.name.toLowerCase(), f);
  try {
    const body = expression.trim().replace(/^=/, '').trim();
    const ast = new P(tokenize(body)).parse();
    const val = evalAst(ast, lookup, byName, []);
    const out = typeof val === 'boolean' ? (val ? '1' : '0') : String(val);
    return { ok: true, value: out };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

export function evaluateBooleanCondition(
  expression: string,
  lookup: (name: string) => string | undefined,
): boolean {
  const r = evaluateNamedFormula(expression, lookup);
  if (!r.ok) return false;
  return !(r.value === '0' || r.value === '' || r.value.toLowerCase() === 'false');
}
