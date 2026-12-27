/** Safe arithmetic evaluator for length/number inputs.
 *
 * Designers often type measurements like `25.4/2` or `(100-10)/3` into a
 * field. `eval` is off-limits (CSP + untrusted templates), so this is a tiny
 * recursive-descent parser supporting + - * / × ÷ parentheses and unary signs.
 * Returns null for anything incomplete, non-finite or unparseable; callers
 * keep the previous store value on null. */

const PLAIN_NUMBER_RE = /^[+-]?(?:\d+\.?\d*|\.\d+)$/;

/** True when the text is a single plain number (no operators), so callers can
 *  commit live while typing without treating `25.4/2` as `25.42`. */
export function isPlainNumberText(raw: string): boolean {
  return PLAIN_NUMBER_RE.test(raw.trim());
}

export function parseNumericExpression(raw: string): number | null {
  const src = raw
    .trim()
    .replace(/×/g, "*")
    .replace(/÷/g, "/")
    .replace(/\s+/g, "");
  if (src === "") return null;
  if (isPlainNumberText(src)) {
    const n = Number(src);
    return Number.isFinite(n) ? n : null;
  }

  let pos = 0;
  const peek = (): string => src[pos] ?? "";
  const take = (): string => src[pos++] ?? "";

  function parseExpression(): number | null {
    let left = parseTerm();
    if (left === null) return null;
    while (peek() === "+" || peek() === "-") {
      const op = take();
      const right = parseTerm();
      if (right === null) return null;
      left = op === "+" ? left + right : left - right;
    }
    return left;
  }

  function parseTerm(): number | null {
    let left = parseFactor();
    if (left === null) return null;
    while (peek() === "*" || peek() === "/") {
      const op = take();
      const right = parseFactor();
      if (right === null) return null;
      if (op === "/") {
        if (right === 0) return null;
        left /= right;
      } else {
        left *= right;
      }
    }
    return left;
  }

  function parseFactor(): number | null {
    if (peek() === "+") {
      take();
      return parseFactor();
    }
    if (peek() === "-") {
      take();
      const n = parseFactor();
      return n === null ? null : -n;
    }
    if (peek() === "(") {
      take();
      const inner = parseExpression();
      if (inner === null || take() !== ")") return null;
      return inner;
    }
    const start = pos;
    while (pos < src.length && /[0-9.]/.test(src[pos] ?? "")) pos += 1;
    if (pos === start) return null;
    const token = src.slice(start, pos);
    // Reject malformed numbers such as `1.2.3` or a lone dot.
    if (!/^(?:\d+\.?\d*|\.\d+)$/.test(token)) return null;
    const n = Number(token);
    return Number.isFinite(n) ? n : null;
  }

  const result = parseExpression();
  if (result === null || pos !== src.length || !Number.isFinite(result)) return null;
  return result;
}