// Cloud template upload boundary. A cloud template is data only, never a raw
// file upload, so everything accepted here is parsed, re-checked against the
// current object registry and serialized back from known fields. Unknown
// properties (for example arbitrary payloads hidden inside `props`) and cached
// render data never reach cloud storage.

import { getEntry } from "../registry";
import { gfShipsSafely, parseGfHeader } from "../registry/image";
import { isGroup, walkObjects, type LabelObject } from "../types/Group";
import { propTypeIssue } from "../types/propSpec";
import { duplicateVariableIssue, normalizeLeaves, RAW_GRAPHIC_PROPS } from "./designInput";
import { parseDesignFile, serializeDesign, type DesignFile, type DesignFilePage, type SerializedDesign } from "./designFile";
import { designSizeIssue } from "./designLimits";

/** The server refuses bodies above 16 MiB; keep each design safely below that. */
export const MAX_CLOUD_TEMPLATE_BYTES = 4 * 1024 * 1024;

export type CloudTemplateDesignError = "invalid" | "too_large";

export type CloudTemplateDesignResult =
  | { ok: true; value: SerializedDesign; json: string }
  | { ok: false; error: CloudTemplateDesignError };

const utf8Bytes = (text: string): number => new TextEncoder().encode(text).length;

/** A verbatim graphic may only carry graphic data, not arbitrary text hidden behind a ^GF header. */
function safeRawGf(value: string): boolean {
  if (!gfShipsSafely(value)) return false;
  const head = parseGfHeader(value);
  if (!head) return false;
  const payload = head.payload.trim();
  if (/^:(?:B64|Z64):/.test(payload)) return /^:(?:B64|Z64):[A-Za-z0-9+/=\s]+$/.test(payload);
  if (head.format === "A") return /^[0-9A-Fa-f\s]+$/.test(payload);
  return true;
}

function sanitizeObjects(objects: LabelObject[]): LabelObject[] | null {
  const out: LabelObject[] = [];
  for (const obj of objects) {
    if (isGroup(obj)) {
      const children = sanitizeObjects(obj.children);
      if (!children) return null;
      out.push({ ...obj, children });
      continue;
    }
    const entry = getEntry(obj.type);
    if (!entry) return null;
    const specs = entry.propSpecs as Readonly<Record<string, unknown>>;
    const props: Record<string, unknown> = {};
    for (const [key, value] of Object.entries(obj.props ?? {})) {
      // _gfaCache is a regenerable rendering cache, never source material.
      if (key === "_gfaCache") continue;
      if (RAW_GRAPHIC_PROPS.get(key) === true) {
        if (typeof value !== "string" || !safeRawGf(value)) return null;
        props[key] = value;
        continue;
      }
      if (!Object.hasOwn(specs, key)) continue;
      const issue = propTypeIssue(specs[key] as never, value);
      if (issue) return null;
      props[key] = value;
    }
    out.push({ ...obj, props } as unknown as LabelObject);
  }
  return out;
}

function canonicalize(designFile: DesignFile): CloudTemplateDesignResult {
  const { label, variables, columnMapping, dataSource, printForm, printer } = designFile;
  const { widthMm, heightMm, dpmm } = label;
  if (
    designFile.pages.length === 0 ||
    designSizeIssue(designFile.pages) !== null ||
    !Number.isFinite(widthMm) ||
    widthMm <= 0 ||
    !Number.isFinite(heightMm) ||
    heightMm <= 0 ||
    !Number.isFinite(dpmm) ||
    dpmm <= 0
  ) {
    return { ok: false, error: "invalid" };
  }
  const seenIds = new Set<string>();
  for (const page of designFile.pages) {
    for (const obj of walkObjects(page.objects)) {
      if (seenIds.has(obj.id)) return { ok: false, error: "invalid" };
      seenIds.add(obj.id);
    }
  }
  if (duplicateVariableIssue(variables ?? []) !== null) return { ok: false, error: "invalid" };

  const pages: DesignFilePage[] = [];
  for (const page of designFile.pages) {
    const objects = sanitizeObjects(normalizeLeaves(page.objects));
    if (!objects) return { ok: false, error: "invalid" };
    pages.push({ ...page, objects });
  }
  const json = serializeDesign(label, pages, variables, columnMapping, dataSource, printForm, printer);
  if (utf8Bytes(json) > MAX_CLOUD_TEMPLATE_BYTES) return { ok: false, error: "too_large" };
  return { ok: true, value: JSON.parse(json) as SerializedDesign, json };
}

/** Validates and canonicalizes a parsed design object or design JSON string. */
export function canonicalCloudTemplateDesign(value: unknown): CloudTemplateDesignResult {
  let text: string;
  try {
    text = typeof value === "string" ? value : JSON.stringify(value);
  } catch {
    return { ok: false, error: "invalid" };
  }
  if (typeof text !== "string") return { ok: false, error: "invalid" };
  return canonicalCloudTemplateDesignFromText(text);
}

/** Validates a local file's text before it is sent to the cloud library. */
export function canonicalCloudTemplateDesignFromText(text: string): CloudTemplateDesignResult {
  const body = text.replace(/^\uFEFF/, "");
  if (body.includes("\0")) return { ok: false, error: "invalid" };
  if (utf8Bytes(body) > MAX_CLOUD_TEMPLATE_BYTES) return { ok: false, error: "too_large" };
  const parsed = parseDesignFile(body);
  if (!parsed.ok) return { ok: false, error: "invalid" };
  return canonicalize(parsed.value);
}