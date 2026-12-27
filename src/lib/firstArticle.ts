import { getEntry } from "@lwlabel/core/registry";
import { exportableLeaves, type Page } from "@lwlabel/core/types/Group";
import { getObjectStringContent, resolveForRow } from "@lwlabel/core/lib/variableBinding";
import type { ColumnMapping, Variable } from "@lwlabel/core/types/Variable";
import type { DocumentScripts } from "@lwlabel/core/types/LabelConfig";
import { gs1Compliance, type Gs1ComplianceIssue } from "@lwlabel/core/lib/gs1Compliance";

export interface FirstArticleDataset {
  headers: readonly string[];
  rows: readonly (readonly string[])[];
  activeRowIndex?: number;
}

/** The slice of the live document the first-article check needs. */
export interface FirstArticleState {
  pages: readonly Page[];
  variables: readonly Variable[];
  columnMapping: ColumnMapping | null;
  dataset: FirstArticleDataset | null;
  pageIndex?: number;
  scripts?: DocumentScripts;
}

export interface ExpectedCode {
  objectId: string;
  type: string;
  value: string;
}

export interface ExpectedField {
  name: string;
  value: string;
}

export interface FirstArticleExpected {
  /** Values printed in barcode fields on the page; these are what an operator usually scans. */
  codes: ExpectedCode[];
  /** Plain text fields, used only when the design has no barcode. */
  texts: ExpectedCode[];
  /** Effective variable values for the active record, shown for reference / fallback matching. */
  fields: ExpectedField[];
  /** Changes whenever the expected print content changes, so a stale pass is not reused. */
  fingerprint: string;
}

const normalize = (value: string): string => value.split("\u001d").join("").trim();

/** Clock read for the verified-at stamp, kept out of component render scope. */
export function firstArticleNow(): number {
  return Date.now();
}

/** Values the current page and active data record will actually print. Runtime
 *  form answers are already folded into `variables` by the caller (via
 *  applyFormAnswers), matching every downstream print path. */
export function firstArticleExpected(state: FirstArticleState): FirstArticleExpected {
  const page = state.pages[state.pageIndex ?? 0];
  if (!page) return { codes: [], texts: [], fields: [], fingerprint: "[]" };
  const dataset = state.dataset && state.dataset.rows.length > 0 ? state.dataset : null;
  const rowIndex = dataset ? Math.min(Math.max(state.dataset?.activeRowIndex ?? 0, 0), dataset.rows.length - 1) : -1;
  const rowData = dataset ? { headers: dataset.headers, rows: dataset.rows } : null;
  const codes: ExpectedCode[] = [];
  const texts: ExpectedCode[] = [];
  for (const leaf of exportableLeaves(page.objects)) {
    const raw = getObjectStringContent(leaf);
    if (raw === undefined) continue;
    const value = normalize(resolveForRow(raw, rowIndex, state.variables, rowData, state.columnMapping, new Date(), undefined, state.scripts));
    if (value === "") continue;
    const entry = getEntry(leaf.type);
    const cmd = entry?.zplCmd ?? "";
    if (cmd.startsWith("^B")) {
      codes.push({ objectId: leaf.id, type: leaf.type, value });
    } else if (leaf.type === "text") {
      texts.push({ objectId: leaf.id, type: leaf.type, value });
    }
  }
  const fields: ExpectedField[] = state.variables.map((variable) => ({
    name: variable.name,
    value: normalize(resolveForRow(`«${variable.name}»`, rowIndex, state.variables, rowData, state.columnMapping, new Date(), undefined, state.scripts)),
  }));
  return {
    codes,
    texts,
    fields,
    fingerprint: JSON.stringify({
      codes: codes.map((c) => [c.type, c.value]),
      texts: texts.map((t) => t.value),
      fields: fields.map((f) => [f.name, f.value]),
    }),
  };
}

export type FirstArticleMatchKind = "barcode" | "text" | "variable";

export type FirstArticleVerdict =
  | { ok: true; kind: FirstArticleMatchKind; value: string; label: string; fingerprint: string }
  | { ok: false; reason: "empty" | "mismatch" | "nothing" | "duplicate"; expected: string[]; fingerprint: string };

export interface VerifyFirstArticleOptions {
  /** Values already verified in this session; scanning the same code twice is rejected. */
  seen?: readonly string[];
}

export interface DuplicateCode {
  value: string;
  type: string;
  objectId: string;
  /** 1-based dataset row numbers carrying the same value. */
  rows: number[];
}

/** Barcode values that repeat across dataset rows (a batch-level duplicate-code guard). */
export function findDuplicateCodes(state: FirstArticleState): DuplicateCode[] {
  const dataset = state.dataset;
  if (!dataset || dataset.rows.length < 2) return [];
  const page = state.pages[state.pageIndex ?? 0];
  if (!page) return [];
  const seen = new Map<string, DuplicateCode>();
  for (let rowIndex = 0; rowIndex < dataset.rows.length; rowIndex++) {
    for (const leaf of exportableLeaves(page.objects)) {
      const raw = getObjectStringContent(leaf);
      if (raw === undefined) continue;
      const entry = getEntry(leaf.type);
      if (!entry?.zplCmd?.startsWith("^B")) continue;
      const value = normalize(resolveForRow(raw, rowIndex, state.variables, dataset, state.columnMapping, new Date(), undefined, state.scripts));
      if (value === "") continue;
      // Key by barcode object: two fields printing the same value on one label
      // are not a cross-row duplicate-code hazard.
      const key = `${leaf.id}\u0000${value}`;
      const hit = seen.get(key);
      if (hit) {
        if (!hit.rows.includes(rowIndex + 1)) hit.rows.push(rowIndex + 1);
      } else {
        seen.set(key, { value, type: leaf.type, objectId: leaf.id, rows: [rowIndex + 1] });
      }
    }
  }
  return [...seen.values()].filter((d) => d.rows.length > 1);
}

/** Whether a scan looks like a GS1 element string / GS1 payload worth validating. */
export function looksLikeGs1(raw: string): boolean {
  const s = raw.trim();
  return s.startsWith("(") || s.includes("\u001d") || /^(?:01\d{14}|00\d{18}|02\d{14}|8003\d{14})/.test(s);
}

export interface FirstArticleCompliance {
  hri: string | null;
  issues: Gs1ComplianceIssue[];
  /** True when at least one issue blocks releasing the label (invalid syntax/value). */
  blocked: boolean;
}

/** GS1 / UDI syntax + check-digit + expiry validation for a first-article scan. */
export function firstArticleCompliance(raw: string, today?: Date): FirstArticleCompliance {
  if (!looksLikeGs1(raw)) return { hri: null, issues: [], blocked: false };
  const result = gs1Compliance(raw.trim(), today ? { today } : {});
  return {
    hri: result.hri,
    issues: result.issues,
    blocked: result.issues.some((issue) => issue.severity === "error"),
  };
}

/** Checks a scanned (or typed) first-article value against what the label will
 *  print. When the design carries barcodes only those count, so a wrong code
 *  cannot accidentally match an unrelated variable such as "1". */
export function verifyFirstArticle(
  expected: FirstArticleExpected,
  raw: string,
  options: VerifyFirstArticleOptions = {},
): FirstArticleVerdict {
  const scan = normalize(raw);
  if (scan === "") return { ok: false, reason: "empty", expected: [], fingerprint: expected.fingerprint };
  const seen = new Set((options.seen ?? []).map(normalize));

  if (expected.codes.length > 0) {
    const hit = expected.codes.find((c) => c.value === scan);
    if (hit) {
      if (seen.has(hit.value)) {
        return { ok: false, reason: "duplicate", expected: [hit.value], fingerprint: expected.fingerprint };
      }
      return {
        ok: true,
        kind: "barcode",
        value: hit.value,
        label: hit.type,
        fingerprint: expected.fingerprint,
      };
    }
    return {
      ok: false,
      reason: "mismatch",
      expected: expected.codes.map((c) => c.value),
      fingerprint: expected.fingerprint,
    };
  }

  const textHit = expected.texts.find((t) => t.value === scan);
  if (textHit) {
    if (seen.has(scan)) {
      return { ok: false, reason: "duplicate", expected: [scan], fingerprint: expected.fingerprint };
    }
    return { ok: true, kind: "text", value: textHit.value, label: textHit.type, fingerprint: expected.fingerprint };
  }
  const fieldHit = expected.fields.find((f) => f.value !== "" && f.value === scan);
  if (fieldHit) {
    if (seen.has(fieldHit.value)) {
      return { ok: false, reason: "duplicate", expected: [fieldHit.value], fingerprint: expected.fingerprint };
    }
    return { ok: true, kind: "variable", value: fieldHit.value, label: fieldHit.name, fingerprint: expected.fingerprint };
  }
  const candidateValues = [...new Set([...expected.texts.map((t) => t.value), ...expected.fields.map((f) => f.value).filter(Boolean)])];
  return {
    ok: false,
    reason: candidateValues.length === 0 ? "nothing" : "mismatch",
    expected: candidateValues,
    fingerprint: expected.fingerprint,
  };
}