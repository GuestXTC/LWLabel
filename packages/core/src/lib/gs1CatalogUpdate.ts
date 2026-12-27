/**
 * Validated GS1 AI dictionary update files. The bundled catalog is generated
 * from the GS1 Barcode Syntax Dictionary at build time; this module lets a
 * site import a newer dictionary snapshot (JSON) without shipping a new app.
 *
 * Safety: entries only shape parsing/validation metadata (AI code, kind,
 * length, title, req/ex constraints). Nothing is executable, every code is
 * checked against the GS1 AI grammar, and an update is rejected atomically
 * when any entry is invalid.
 */
import type {
  Gs1AiCatalogEntry,
  Gs1AiGroup,
  Gs1AiKind,
  Gs1AiLinter,
} from "./gs1AiCatalog.types";

export const GS1_AI_UPDATE_FORMAT = "lwlabel-gs1-ai-update";

const KINDS: readonly Gs1AiKind[] = ["gtin", "fixedNum", "fixedAlnum", "varNum", "varAlnum", "date", "decimal"];
const GROUPS: readonly Gs1AiGroup[] = [
  "identification", "date", "batchQty", "measures", "logistics", "attributes", "internal", "url", "other",
];
const LINTERS: readonly Gs1AiLinter[] = ["yesno", "iso3166alpha2", "csumalpha", "cset39", "cset64"];
const AI_CODE = /^\d{2,4}$/;
const AI_PATTERN = /^[0-9n]{2,6}$/;
const AI_RANGE = /^(\d{2,4})-(\d{2,4})$/;

export interface Gs1AiCatalogUpdate {
  format: typeof GS1_AI_UPDATE_FORMAT;
  version: string;
  updatedAt?: string;
  source?: string;
  entries: Gs1AiCatalogEntry[];
}

export interface Gs1AiCatalogUpdateResult {
  ok: boolean;
  errors: string[];
  update?: Gs1AiCatalogUpdate;
  /** Non-fatal notes (e.g., an entry that overrides a bundled AI). */
  notes: string[];
  fingerprint?: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value);
}

function stringArray(value: unknown, field: string, errors: string[], patterns = false): string[] | undefined {
  if (value === undefined) return undefined;
  if (!Array.isArray(value) || value.some((v) => typeof v !== "string")) {
    errors.push(`${field} must be an array of strings`);
    return undefined;
  }
  const list = value as string[];
  if (patterns && list.some((v) => !AI_PATTERN.test(v))) {
    errors.push(`${field} contains an invalid AI pattern`);
    return undefined;
  }
  return list;
}

function validAiToken(ai: string): boolean {
  const range = AI_RANGE.exec(ai);
  if (range) {
    const lo = range[1] ?? "";
    const hi = range[2] ?? "";
    return lo.length === hi.length && Number(lo) <= Number(hi);
  }
  return AI_CODE.test(ai);
}

function parseEntry(raw: unknown, index: number, errors: string[]): Gs1AiCatalogEntry | null {
  const at = `entries[${index}]`;
  if (!isRecord(raw)) {
    errors.push(`${at} must be an object`);
    return null;
  }
  const local: string[] = [];
  const ai = raw.ai;
  if (typeof ai !== "string" || !validAiToken(ai)) {
    local.push(`${at}.ai must be a 2-4 digit AI or range like 3100-3105`);
  }
  const kind = raw.kind;
  if (typeof kind !== "string" || !KINDS.includes(kind as Gs1AiKind)) {
    local.push(`${at}.kind must be one of ${KINDS.join(", ")}`);
  }
  const len = raw.len;
  if (typeof len !== "number" || !Number.isInteger(len) || len < 1 || len > 999) {
    local.push(`${at}.len must be an integer between 1 and 999`);
  }
  const group = raw.group;
  if (typeof group !== "string" || !GROUPS.includes(group as Gs1AiGroup)) {
    local.push(`${at}.group must be one of ${GROUPS.join(", ")}`);
  }
  const title = raw.title;
  if (typeof title !== "string" || title.trim() === "" || title.length > 80) {
    local.push(`${at}.title must be a non-empty string up to 80 characters`);
  }
  for (const flag of ["checkDigit", "day00", "multiComponent"] as const) {
    if (raw[flag] !== undefined && typeof raw[flag] !== "boolean") {
      local.push(`${at}.${flag} must be boolean`);
    }
  }
  let linters: Gs1AiLinter[] | undefined;
  if (raw.linters !== undefined) {
    const list = stringArray(raw.linters, `${at}.linters`, local);
    if (list) {
      const bad = list.filter((l) => !LINTERS.includes(l as Gs1AiLinter));
      if (bad.length > 0) local.push(`${at}.linters has unknown linter(s): ${bad.join(", ")}`);
      else linters = list as Gs1AiLinter[];
    }
  }
  let req: string[][] | undefined;
  if (raw.req !== undefined) {
    if (!Array.isArray(raw.req)) {
      local.push(`${at}.req must be an array of alternative AI groups`);
    } else {
      req = [];
      for (const [altIndex, alt] of raw.req.entries()) {
        const list = stringArray(alt, `${at}.req[${altIndex}]`, local, true);
        if (list) {
          if (list.length === 0) local.push(`${at}.req[${altIndex}] must not be empty`);
          else req.push(list);
        }
      }
    }
  }
  const ex = stringArray(raw.ex, `${at}.ex`, local, true);
  let dlKey: string[][] | undefined;
  if (raw.dlKey !== undefined) {
    if (!Array.isArray(raw.dlKey)) {
      local.push(`${at}.dlKey must be an array of ordered qualifier lists`);
    } else {
      dlKey = [];
      for (const [altIndex, alt] of raw.dlKey.entries()) {
        const list = stringArray(alt, `${at}.dlKey[${altIndex}]`, local, true);
        if (list) dlKey.push(list);
      }
    }
  }
  if (local.length > 0) {
    errors.push(...local);
    return null;
  }
  const entry: Gs1AiCatalogEntry = {
    ai: ai as string,
    kind: kind as Gs1AiKind,
    len: len as number,
    group: group as Gs1AiGroup,
    title: (title as string).trim(),
  };
  if (raw.checkDigit === true) entry.checkDigit = true;
  if (raw.day00 === true) entry.day00 = true;
  if (raw.multiComponent === true) entry.multiComponent = true;
  if (linters && linters.length > 0) entry.linters = linters;
  if (req && req.length > 0) entry.req = req;
  if (ex && ex.length > 0) entry.ex = ex;
  if (dlKey && dlKey.length > 0) entry.dlKey = dlKey;
  return entry;
}

/** Stable FNV-1a fingerprint for display and change detection. */
export function gs1CatalogFingerprint(text: string): string {
  let hash = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) {
    hash ^= text.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193);
  }
  return (hash >>> 0).toString(16).padStart(8, "0");
}

/** Validate an AI dictionary update file (JSON text or parsed value). */
export function parseGs1AiCatalogUpdate(
  input: string | unknown,
  bundledAis?: ReadonlySet<string>,
): Gs1AiCatalogUpdateResult {
  const errors: string[] = [];
  const notes: string[] = [];
  let raw: unknown;
  if (typeof input === "string") {
    try {
      raw = JSON.parse(input);
    } catch {
      return { ok: false, errors: ["Invalid JSON"], notes };
    }
  } else {
    raw = input;
  }
  if (!isRecord(raw)) return { ok: false, errors: ["Update must be a JSON object"], notes };
  if (raw.format !== GS1_AI_UPDATE_FORMAT) {
    errors.push(`format must be "${GS1_AI_UPDATE_FORMAT}"`);
  }
  if (typeof raw.version !== "string" || raw.version.trim() === "") {
    errors.push("version must be a non-empty string");
  }
  if (raw.updatedAt !== undefined && typeof raw.updatedAt !== "string") {
    errors.push("updatedAt must be a string");
  }
  if (raw.source !== undefined && typeof raw.source !== "string") {
    errors.push("source must be a string");
  }
  const entriesRaw = raw.entries;
  if (!Array.isArray(entriesRaw) || entriesRaw.length === 0) {
    errors.push("entries must be a non-empty array");
    return { ok: false, errors, notes };
  }
  if (entriesRaw.length > 500) {
    errors.push("entries must contain at most 500 entries");
    return { ok: false, errors, notes };
  }
  const entries: Gs1AiCatalogEntry[] = [];
  const seen = new Set<string>();
  for (const [index, item] of entriesRaw.entries()) {
    const entry = parseEntry(item, index, errors);
    if (!entry) continue;
    if (seen.has(entry.ai)) {
      errors.push(`entries[${index}].ai duplicates ${entry.ai}`);
      continue;
    }
    seen.add(entry.ai);
    if (bundledAis?.has(entry.ai)) notes.push(`overrides bundled AI ${entry.ai}`);
    entries.push(entry);
  }
  if (errors.length > 0) return { ok: false, errors, notes };
  const update: Gs1AiCatalogUpdate = {
    format: GS1_AI_UPDATE_FORMAT,
    version: String(raw.version).trim(),
    ...(typeof raw.updatedAt === "string" ? { updatedAt: raw.updatedAt } : {}),
    ...(typeof raw.source === "string" ? { source: raw.source } : {}),
    entries,
  };
  return {
    ok: true,
    errors: [],
    notes,
    update,
    fingerprint: gs1CatalogFingerprint(JSON.stringify(entries)),
  };
}