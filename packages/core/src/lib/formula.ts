/**
 * Tiny formula language for `expr` variables.
 *
 * A formula is the body after `=` and evaluates to the string a variable
 * prints: `concat(料号, "-", 批次)`, `date("yyyyMMdd")`, `substr(批次,1,4)`.
 * Identifiers that are not function names read other variables of the same
 * label, which is why evaluation takes a `lookup` callback instead of a plain
 * value map — the caller resolves those lazily with its own cycle guard.
 *
 * Deliberately small: no operators besides `+` (string concatenation), no
 * assignment, no side effects, no access to the host. A label formula must be
 * safe to run on every preview frame and on the server's headless path.
 */

export type FormulaResult = { ok: true; value: string } | { ok: false; error: string };

export interface FormulaCtx {
  /** Value of another variable by name, undefined when the name is unknown. */
  lookup: (name: string) => string | undefined;
  now: Date;
}

interface Token {
  t: 'num' | 'str' | 'id' | 'punct';
  v: string;
}

const PUNCT = new Set(['(', ')', ',', '+']);

const charAt = (s: string, i: number): string => s.charAt(i);

function tokenize(src: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  while (i < src.length) {
    const ch = charAt(src, i);
    if (ch === ' ' || ch === '\t' || ch === '\n' || ch === '\r') {
      i++;
      continue;
    }
    if (PUNCT.has(ch)) {
      out.push({ t: 'punct', v: ch });
      i++;
      continue;
    }
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let value = '';
      i++;
      let closed = false;
      while (i < src.length) {
        const c = charAt(src, i);
        if (c === '\\' && i + 1 < src.length) {
          const n = charAt(src, i + 1);
          value += n === 'n' ? '\n' : n === 't' ? '\t' : n;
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
      if (!closed) throw new Error('字符串未闭合');
      out.push({ t: 'str', v: value });
      continue;
    }
    // A leading minus makes a signed numeric literal (e.g. -1 for dateAdd).
    if (/[0-9]/.test(ch) || (ch === '-' && /[0-9]/.test(charAt(src, i + 1)))) {
      let j = ch === '-' ? i + 1 : i;
      while (j < src.length && /[0-9.]/.test(charAt(src, j))) j++;
      out.push({ t: 'num', v: src.slice(i, j) });
      i = j;
      continue;
    }
    // Letters (any script, so CJK variable names work), digits and underscore.
    if (/[\p{L}_]/u.test(ch)) {
      let j = i;
      while (j < src.length && /[\p{L}\p{N}_]/u.test(charAt(src, j))) j++;
      out.push({ t: 'id', v: src.slice(i, j) });
      i = j;
      continue;
    }
    throw new Error(`无法识别的字符「${ch}」`);
  }
  return out;
}

type Node =
  | { n: 'str'; v: string }
  | { n: 'id'; v: string }
  | { n: 'call'; name: string; args: Node[] }
  | { n: 'concat'; parts: Node[] };

class Parser {
  private pos = 0;
  private readonly tokens: Token[];
  constructor(tokens: Token[]) {
    this.tokens = tokens;
  }

  parse(): Node {
    const node = this.concat();
    if (this.pos < this.tokens.length) throw new Error('公式结尾有多余内容');
    return node;
  }

  private peek(): Token | undefined {
    return this.tokens[this.pos];
  }

  private eatPunct(v: string): boolean {
    const t = this.peek();
    if (t?.t === 'punct' && t.v === v) {
      this.pos++;
      return true;
    }
    return false;
  }

  private concat(): Node {
    const first = this.primary();
    const parts = [first];
    while (this.eatPunct('+')) parts.push(this.primary());
    return parts.length === 1 ? first : { n: 'concat', parts };
  }

  private primary(): Node {
    const t = this.peek();
    if (!t) throw new Error('公式不完整');
    if (t.t === 'str' || t.t === 'num') {
      this.pos++;
      return { n: 'str', v: t.v };
    }
    if (t.t === 'id') {
      this.pos++;
      if (this.eatPunct('(')) {
        const args: Node[] = [];
        if (!this.eatPunct(')')) {
          do {
            args.push(this.concat());
          } while (this.eatPunct(','));
          if (!this.eatPunct(')')) throw new Error(`函数 ${t.v} 缺少右括号`);
        }
        return { n: 'call', name: t.v, args };
      }
      return { n: 'id', v: t.v };
    }
    if (this.eatPunct('(')) {
      const inner = this.concat();
      if (!this.eatPunct(')')) throw new Error('缺少右括号');
      return inner;
    }
    throw new Error(`意外的符号「${t.v}」`);
  }
}

/** Names a formula reads, for validation and for the UI's reference list. */
export function formulaRefs(src: string): string[] {
  const names = new Set<string>();
  const walk = (node: Node): void => {
    switch (node.n) {
      case 'id':
        names.add(node.v);
        return;
      case 'concat':
        node.parts.forEach(walk);
        return;
      case 'call':
        node.args.forEach(walk);
        return;
      default:
        return;
    }
  };
  try {
    walk(new Parser(tokenize(src)).parse());
  } catch {
    return [];
  }
  return [...names];
}

/** Rename variable references in a formula body in one pass. String literals,
 *  numbers and function names stay untouched; invalid syntax is edited
 *  lexically so a partially typed formula is not corrupted. */
export function renameFormulaRefs(src: string, renames: ReadonlyMap<string, string>): string {
  if (renames.size === 0) return src;
  let out = '';
  let changed = false;
  let i = 0;
  while (i < src.length) {
    const ch = src.charAt(i);
    if (ch === '"' || ch === "'") {
      const quote = ch;
      let j = i + 1;
      while (j < src.length) {
        const c = src.charAt(j);
        if (c === '\\' && j + 1 < src.length) {
          j += 2;
          continue;
        }
        j++;
        if (c === quote) break;
      }
      out += src.slice(i, j);
      i = j;
      continue;
    }
    if (/[\p{L}_]/u.test(ch)) {
      let j = i + 1;
      while (j < src.length && /[\p{L}\p{N}_]/u.test(src.charAt(j))) j++;
      const name = src.slice(i, j);
      let k = j;
      while (k < src.length && /[ \t\n\r]/.test(src.charAt(k))) k++;
      const renamed = src.charAt(k) === '(' ? undefined : renames.get(name);
      if (renamed !== undefined) {
        out += renamed;
        changed = true;
      } else {
        out += name;
      }
      i = j;
      continue;
    }
    out += ch;
    i++;
  }
  return changed ? out : src;
}

import {
  addDate,
  dateWholeDiff,
  dayOfYear,
  formatDateValue,
  isoWeek,
  parseDateValue,
  toCanonical,
  weekdayNumber,
  type DateUnit,
} from './dateEngine';
import { isWorkday, parseHolidayList, rollToWorkday } from './workdayCalendar';

const DATE_UNITS = new Set(['day', 'month', 'year', 'hour', 'minute', 'second']);
const requireDate = (s: string, pattern?: string): Date => {
  const d = parseDateValue(s, pattern);
  if (!d) throw new Error('日期无法解析');
  return d;
};
const dateUnitOf = (s: string): DateUnit => (DATE_UNITS.has(s) ? (s as DateUnit) : 'day');

/** Formats `d` with the full numeric token set, including the engine tokens
 *  DDD (day of year), ww (ISO week) and e (weekday). Delegates to the date
 *  engine so the two formatters cannot drift. */
export function formatDate(d: Date, fmt: string): string {
  return formatDateValue(d, fmt);
}

/** Argument `i`, or '' when the caller passed fewer (arity is checked first). */
const arg = (a: readonly string[], i: number): string => a[i] ?? '';

interface Fn {
  min: number;
  max: number;
  run: (args: string[], ctx: FormulaCtx) => string;
}

const truthy = (s: string): boolean => {
  const v = s.trim().toLowerCase();
  return v !== '' && v !== '0' && v !== 'false' && v !== 'no';
};

const FUNCS: Record<string, Fn> = {
  date: { min: 0, max: 1, run: (a, c) => formatDate(c.now, a[0] ?? 'yyyy-MM-dd') },
  time: { min: 0, max: 1, run: (a, c) => formatDate(c.now, a[0] ?? 'HH:mm:ss') },
  concat: { min: 1, max: 64, run: (a) => a.join('') },
  upper: { min: 1, max: 1, run: (a) => arg(a, 0).toUpperCase() },
  lower: { min: 1, max: 1, run: (a) => arg(a, 0).toLowerCase() },
  trim: { min: 1, max: 1, run: (a) => arg(a, 0).trim() },
  len: { min: 1, max: 1, run: (a) => String([...arg(a, 0)].length) },
  substr: {
    min: 2,
    max: 3,
    run: (a) => {
      const chars = [...arg(a, 0)];
      const start = Math.max(1, Math.trunc(Number(arg(a, 1)))) - 1;
      const len = a[2] === undefined ? chars.length : Math.max(0, Math.trunc(Number(a[2])));
      return chars.slice(start, start + len).join('');
    },
  },
  left: { min: 2, max: 2, run: (a) => [...arg(a, 0)].slice(0, Math.max(0, Math.trunc(Number(arg(a, 1))))).join('') },
  right: {
    min: 2,
    max: 2,
    run: (a) => {
      const chars = [...arg(a, 0)];
      const n = Math.max(0, Math.trunc(Number(arg(a, 1))));
      return chars.slice(Math.max(0, chars.length - n)).join('');
    },
  },
  pad: {
    min: 2,
    max: 4,
    run: (a) => {
      const target = Math.max(0, Math.trunc(Number(arg(a, 1))));
      const fill = arg(a, 2) || '0';
      const side = arg(a, 3) === 'right' ? 'right' : 'left';
      let s = arg(a, 0);
      while ([...s].length < target) s = side === 'right' ? s + fill : fill + s;
      return s;
    },
  },
  replace: {
    min: 3,
    max: 3,
    run: (a) => {
      const from = arg(a, 1);
      return from === '' ? arg(a, 0) : arg(a, 0).split(from).join(arg(a, 2));
    },
  },
  if: { min: 3, max: 3, run: (a) => (truthy(arg(a, 0)) ? arg(a, 1) : arg(a, 2)) },
  round: {
    min: 1,
    max: 2,
    run: (a) => {
      const n = Number(arg(a, 0));
      if (!Number.isFinite(n)) return '';
      const digits = Math.max(0, Math.min(10, Math.trunc(Number(arg(a, 1) || '0'))));
      return n.toFixed(digits);
    },
  },
  // ── Date engine ──────────────────────────────────────────────────────────
  dateAdd: {
    min: 2,
    max: 4,
    run: (a) => {
      const d = requireDate(arg(a, 0));
      const amount = Math.trunc(Number(arg(a, 1)));
      if (!Number.isFinite(amount)) throw new Error('增量必须是整数');
      const unit = dateUnitOf(arg(a, 2));
      return formatDateValue(addDate(d, amount, unit), arg(a, 3) || 'yyyy-MM-dd');
    },
  },
  dateDiff: {
    min: 2,
    max: 3,
    run: (a) =>
      String(dateWholeDiff(requireDate(arg(a, 0)), requireDate(arg(a, 1)), dateUnitOf(arg(a, 2)))),
  },
  parseDate: {
    min: 2,
    max: 2,
    run: (a) => toCanonical(requireDate(arg(a, 0), arg(a, 1))),
  },
  formatDate: {
    min: 2,
    max: 2,
    run: (a) => formatDateValue(requireDate(arg(a, 0)), arg(a, 1)),
  },
  dayOfYear: { min: 1, max: 1, run: (a) => String(dayOfYear(requireDate(arg(a, 0)))) },
  weekOfYear: { min: 1, max: 1, run: (a) => String(isoWeek(requireDate(arg(a, 0)))) },
  dayOfWeek: { min: 1, max: 1, run: (a) => String(weekdayNumber(requireDate(arg(a, 0)))) },
  /** Weekend/holiday rollover: workday("2026-10-01", "2026-10-01,2026-10-02", "forward", "yyyy-MM-dd"). */
  workday: {
    min: 1,
    max: 4,
    run: (a) => {
      const d = requireDate(arg(a, 0));
      const holidays = parseHolidayList(arg(a, 1));
      const direction = arg(a, 2) === 'back' || arg(a, 2) === 'prev' ? 'back' : 'forward';
      return formatDateValue(rollToWorkday(d, { holidays, direction }), arg(a, 3) || 'yyyy-MM-dd');
    },
  },
  isWorkday: {
    min: 1,
    max: 2,
    run: (a) => (isWorkday(requireDate(arg(a, 0)), { holidays: parseHolidayList(arg(a, 1)) }) ? '1' : ''),
  },
};

function evalNode(node: Node, ctx: FormulaCtx): string {
  switch (node.n) {
    case 'str':
      return node.v;
    case 'concat':
      return node.parts.map((p) => evalNode(p, ctx)).join('');
    case 'id': {
      const value = ctx.lookup(node.v);
      if (value === undefined) throw new Error(`未知字段「${node.v}」`);
      return value;
    }
    case 'call': {
      const fn = FUNCS[node.name];
      if (!fn) throw new Error(`未知函数「${node.name}」`);
      if (node.args.length < fn.min || node.args.length > fn.max) {
        throw new Error(`函数 ${node.name} 的参数个数不对`);
      }
      const args = node.args.map((a) => evalNode(a, ctx));
      try {
        return fn.run(args, ctx);
      } catch {
        throw new Error(`函数 ${node.name} 的参数无效`);
      }
    }
  }
}

/** Evaluates a formula body; never throws. */
export function evaluateFormula(src: string, ctx: FormulaCtx): FormulaResult {
  const body = src.trim().replace(/^=/, '').trim();
  if (body === '') return { ok: false, error: '公式为空' };
  try {
    const ast = new Parser(tokenize(body)).parse();
    return { ok: true, value: evalNode(ast, ctx) };
  } catch (e) {
    return { ok: false, error: e instanceof Error ? e.message : String(e) };
  }
}

/** Null when the formula parses, else the user-facing error. */
export function checkFormula(src: string): string | null {
  const body = src.trim().replace(/^=/, '').trim();
  if (body === '') return '公式为空';
  try {
    new Parser(tokenize(body)).parse();
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : String(e);
  }
}
