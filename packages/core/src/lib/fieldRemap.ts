import { normalizeHeaderForMatch, suggestColumnMapping, type Variable } from "../types/Variable";

export interface RemapMatch {
  variableId: string;
  header: string;
  /** 1 for an exact normalised match, below 1 for a fuzzy match. */
  score: number;
  kind: "exact" | "fuzzy";
}

export interface ColumnRemapReport {
  /** Bindings safe to apply in one click: exact matches first, then confident
   *  fuzzy matches. Ambiguous candidates are deliberately left unbound. */
  bindings: Record<string, string>;
  matches: RemapMatch[];
  /** Variables with no exact or confident fuzzy candidate. */
  unmatchedVariables: string[];
  /** Variables that had multiple near-equal headers; the user must choose. */
  ambiguousVariables: string[];
}

const FUZZY_THRESHOLD = 0.72;
const AMBIGUITY_GAP = 0.03;

/** Header text with separators removed and Latin lowercased; keeps CJK and
 *  digits so `客户编号` and `客户名称` only match when their characters overlap. */
function compactForFuzzy(header: string): string {
  return normalizeHeaderForMatch(header).replace(/[\s_\-./\\]+/g, "");
}

/** Camel-case and separator tokens, useful for `productCode` ↔ `商品编码`? No
 *  cross-language guessing; this only helps `productCode` ↔ `code_product`. */
function tokensOf(header: string): string[] {
  return normalizeHeaderForMatch(header)
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .split(/[^a-z0-9\u4e00-\u9fff]+|(?<=[a-z])(?=[0-9])/i)
    .filter((t) => t.length >= 2);
}

function levenshtein(a: string[], b: string[]): number {
  let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const cur: number[] = [i];
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      cur[j] = Math.min((prev[j] ?? 0) + 1, (cur[j - 1] ?? 0) + 1, (prev[j - 1] ?? 0) + cost);
    }
    prev = cur;
  }
  return prev[b.length] ?? 0;
}

/** Conservative 0..1 similarity: containment of a meaningful name inside a
 *  longer header, token overlap, or near-equal spelling. */
export function fuzzyHeaderScore(variableName: string, header: string): number {
  const a = compactForFuzzy(variableName);
  const b = compactForFuzzy(header);
  if (a === "" || b === "") return 0;
  if (a === b) return 1;

  const minLen = Math.min(a.length, b.length);
  const maxLen = Math.max(a.length, b.length);
  if (minLen >= 3 && (a.includes(b) || b.includes(a))) {
    return 0.8 + 0.15 * (minLen / maxLen);
  }

  const ta = tokensOf(variableName);
  const tb = tokensOf(header);
  if (ta.length > 0 && tb.length > 0) {
    const setB = new Set(tb);
    const shared = ta.filter((t) => setB.has(t));
    if (shared.length > 0) {
      const coverage = shared.length / Math.max(ta.length, tb.length);
      const sharedChars = shared.join("").length;
      if (sharedChars >= 3 || shared.length === Math.max(ta.length, tb.length)) {
        return 0.7 + 0.25 * coverage;
      }
    }
  }

  const ca = [...a];
  const cb = [...b];
  const dist = levenshtein(ca, cb);
  const ratio = 1 - dist / Math.max(ca.length, cb.length);
  // Short names (2 chars) are too collision-prone to fuzzy-match.
  return maxLen >= 4 ? ratio : 0;
}

/** One-click remap after replacing the dataset/Excel source: exact normalised
 *  matches stay authoritative, then confident fuzzy matches fill the rest;
 *  ambiguous candidates are reported instead of guessed. */
export function remapColumnMapping(
  variables: readonly Pick<Variable, "id" | "name">[],
  headers: readonly string[],
): ColumnRemapReport {
  const exact = suggestColumnMapping(variables as readonly Variable[], headers as string[]);
  const matches: RemapMatch[] = [];
  const bindings: Record<string, string> = {};
  const usedHeaders = new Set<string>();
  for (const [variableId, header] of Object.entries(exact)) {
    bindings[variableId] = header;
    usedHeaders.add(header);
    matches.push({ variableId, header, score: 1, kind: "exact" });
  }

  const freeHeaders = headers.filter((h) => !usedHeaders.has(h));
  const remaining = variables.filter((v) => !(v.id in bindings));
  const candidates: { variableId: string; header: string; score: number }[] = [];
  for (const variable of remaining) {
    for (const header of freeHeaders) {
      const score = fuzzyHeaderScore(variable.name, header);
      if (score >= FUZZY_THRESHOLD) candidates.push({ variableId: variable.id, header, score });
    }
  }
  candidates.sort((x, y) => y.score - x.score || x.variableId.localeCompare(y.variableId) || x.header.localeCompare(y.header));

  const assignedVars = new Set<string>();
  const assignedHeaders = new Set<string>();
  const ambiguousVariables = new Set<string>();
  for (const candidate of candidates) {
    if (assignedVars.has(candidate.variableId) || assignedHeaders.has(candidate.header)) continue;
    const sameVar = candidates.filter((c) => c.variableId === candidate.variableId && !assignedHeaders.has(c.header));
    const rival = sameVar.find((c) => c.header !== candidate.header);
    if (rival && Math.abs(rival.score - candidate.score) < AMBIGUITY_GAP) {
      ambiguousVariables.add(candidate.variableId);
      continue;
    }
    const rivalVar = candidates.find(
      (c) =>
        c.header === candidate.header &&
        c.variableId !== candidate.variableId &&
        !assignedVars.has(c.variableId) &&
        Math.abs(c.score - candidate.score) < AMBIGUITY_GAP,
    );
    if (rivalVar) {
      ambiguousVariables.add(candidate.variableId);
      ambiguousVariables.add(rivalVar.variableId);
      continue;
    }
    assignedVars.add(candidate.variableId);
    assignedHeaders.add(candidate.header);
    bindings[candidate.variableId] = candidate.header;
    matches.push({ variableId: candidate.variableId, header: candidate.header, score: candidate.score, kind: "fuzzy" });
  }

  const unmatchedVariables = variables
    .filter((v) => !(v.id in bindings) && !ambiguousVariables.has(v.id))
    .map((v) => v.id);
  return {
    bindings,
    matches,
    unmatchedVariables,
    ambiguousVariables: [...ambiguousVariables],
  };
}