import { code128SymbolsToBwipRaw, code128SymbolsToFd } from './code128Subset';

export type Code128ForcedSubset = 'A' | 'B' | 'C';
export const CODE128_SUBSET_OPTIONS: readonly { value: 'auto' | Code128ForcedSubset; label: string }[] = [
  { value: 'auto', label: '自动 (Auto)' },
  { value: 'A', label: '强制子集 A' },
  { value: 'B', label: '强制子集 B' },
  { value: 'C', label: '强制子集 C' },
];

const START: Record<Code128ForcedSubset, number> = { A: 103, B: 104, C: 105 };
const FNC_MAP: Record<string, number> = { FNC1: 102, FNC2: 97, FNC3: 96, '1': 102, '2': 97, '3': 96 };

function valInA(code: number): number | null {
  if (code < 32) return code + 64;
  if (code <= 95) return code - 32;
  return null;
}

function valInB(code: number): number | null {
  if (code < 32 || code > 127) return null;
  return code === 127 ? 95 : code - 32;
}

function charFromB(v: number): string {
  return String.fromCharCode(v === 95 ? 127 : v + 32);
}

/** Serializes symbol values (start first, no checksum/stop) into ZPL ^BC invocation ^FD. */
export function symbolsToInvocationFd(values: readonly number[]): string {
  if (values.length === 0) return '';
  let subset: Code128ForcedSubset = values[0] === 103 ? 'A' : values[0] === 105 ? 'C' : 'B';
  let out = subset === 'A' ? '>9' : subset === 'C' ? '>;' : '>:';
  for (const value of values.slice(1)) {
    if (value === 99) {
      if (subset !== 'C') { out += '>5'; subset = 'C'; }
      continue;
    }
    if (value === 100) { out += '>6'; subset = 'B'; continue; }
    if (value === 101) { out += '>7'; subset = 'A'; continue; }
    if (value === 102) { out += '>8'; continue; }
    if (value === 97) { out += '>3'; continue; }
    if (value === 96) { out += '>2'; continue; }
    if (subset === 'C') {
      out += String(value).padStart(2, '0');
    } else if (subset === 'A') {
      // Single symbol via proven encoder: strip the 2-char start prefix.
      out += code128SymbolsToFd([START.A, value]).slice(2);
    } else {
      const ch = charFromB(value);
      if (ch === '>') out += '>0';
      else if (ch === '^') out += '><';
      else if (ch === '~') out += '>=';
      else out += ch;
    }
  }
  return out;
}

/** Encodes `content` under a forced Code 128 subset; `[FNC1]`/`[FNC2]`/`[FNC3]` text tokens
 *  and `fncInsertCode` ('1'|'2'|'3' at symbol start) insert explicit FNC symbols (#86 / #87). */
export function buildForcedCode128(content: string, subset: Code128ForcedSubset, fncInsertCode?: string): {
  values: number[];
  fd: string;
  bwipRaw: string;
} | null {
  const tokens: ({ kind: 'char'; ch: string } | { kind: 'fnc'; value: number })[] = [];
  let i = 0;
  while (i < content.length) {
    const m = /^\[FNC([123])\]/i.exec(content.slice(i));
    if (m) {
      tokens.push({ kind: 'fnc', value: FNC_MAP[(m[1] ?? "").toUpperCase()] ?? 102 });
      i += m[0].length;
    } else {
      tokens.push({ kind: 'char', ch: content.charAt(i) });
      i += 1;
    }
  }
  const values: number[] = [START[subset]];
  const fncVal = fncInsertCode ? FNC_MAP[fncInsertCode] : undefined;
  if (fncVal !== undefined) values.push(fncVal);
  let cur: Code128ForcedSubset = subset;

  const switchTo = (target: Code128ForcedSubset) => {
    if (cur === target) return;
    values.push(target === 'C' ? 99 : target === 'B' ? 100 : 101);
    cur = target;
  };

  let pos = 0;
  while (pos < tokens.length) {
    const t = tokens[pos];
    if (!t) { pos++; continue; }
    if (t.kind === 'fnc') {
      values.push(t.value);
      pos++;
      continue;
    }
    const code = t.ch.charCodeAt(0);
    if (cur === 'C') {
      // Gather consecutive digits; encode pairs in C, odd leftover via temporary B switch.
      let run = '';
      while (pos + run.length < tokens.length) {
        const tk = tokens[pos + run.length];
        if (!tk || tk.kind !== 'char' || !/\d/.test(tk.ch)) break;
        run += tk.ch;
      }
      if (run.length >= 2) {
        const evenLen = run.length - (run.length % 2);
        for (let k = 0; k < evenLen; k += 2) values.push(parseInt(run.slice(k, k + 2), 10));
        pos += evenLen;
        if (run.length % 2 === 1) {
          // odd digit stays; loop will switch out of C below
          continue;
        }
      }
      switchTo('B');
      const vb = valInB(code);
      if (typeof vb === 'number') values.push(vb);
      pos++;
      continue;
    }
    const va = valInA(code);
    const vb = valInB(code);
    if (cur === 'A') {
      if (va !== null) { values.push(va); pos++; continue; }
      if (vb !== null) { switchTo('B'); values.push(vb); pos++; continue; }
      return null;
    }
    if (vb !== null) { values.push(vb); pos++; continue; }
    if (va !== null) { switchTo('A'); values.push(va); pos++; continue; }
    return null;
  }
  return { values, fd: symbolsToInvocationFd(values), bwipRaw: code128SymbolsToBwipRaw(values) };
}
