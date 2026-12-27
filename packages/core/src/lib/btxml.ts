/**
 * BarTender XML (BTXML) subset interchange for LWLabel.
 *
 * The export writes a human-readable BTXML document (Format geometry,
 * NamedSubString variables, Object entries) plus a lossless base64 design
 * payload. Import accepts documents produced by LWLabel and reconstructs the
 * exact design; foreign BTXML files without the payload are rejected with a
 * clear error rather than silently guessed.
 */
import { parseDesignFile } from "./designFile";

function xmlEscape(value: string): string {
  return value
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&apos;");
}

function xmlUnescape(value: string): string {
  return value
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&amp;/g, "&");
}

function encodeUtf8Base64(text: string): string {
  const bytes = new TextEncoder().encode(text);
  let binary = "";
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary);
}

function decodeUtf8Base64(b64: string): string {
  const binary = atob(b64.trim());
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
  return new TextDecoder().decode(bytes);
}

interface BtXmlShape {
  label?: { widthMm?: number; heightMm?: number; dpmm?: number };
  pages?: { objects?: { type?: string; x?: number; y?: number; props?: Record<string, unknown> }[] }[];
  variables?: { name?: string; defaultValue?: string }[];
}

/** Convert a LWLabel design JSON string (`serializeDesign` output) to BTXML. */
export function designJsonToBtxml(designJson: string): string {
  const design = JSON.parse(designJson) as BtXmlShape;
  const label = design.label ?? {};
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<BarTenderDocument Version="1.0" Generator="LWLabel" Subset="LWLabel-1">',
    `  <Format Name="LWLabel" Width="${xmlEscape(String(label.widthMm ?? 0))}" Height="${xmlEscape(String(label.heightMm ?? 0))}" Dpmm="${xmlEscape(String(label.dpmm ?? 8))}" Units="mm">`,
  ];
  for (const variable of design.variables ?? []) {
    if (!variable.name) continue;
    lines.push(
      `    <NamedSubString Name="${xmlEscape(variable.name)}" Value="${xmlEscape(variable.defaultValue ?? "")}" />`,
    );
  }
  for (const page of design.pages ?? []) {
    for (const object of page.objects ?? []) {
      if (!object.type) continue;
      lines.push(
        `    <Object Type="${xmlEscape(object.type)}" X="${xmlEscape(String(object.x ?? 0))}" Y="${xmlEscape(String(object.y ?? 0))}">`,
      );
      for (const [key, value] of Object.entries(object.props ?? {})) {
        if (value === undefined || typeof value === "object") continue;
        lines.push(`      <Property Name="${xmlEscape(key)}">${xmlEscape(String(value))}</Property>`);
      }
      lines.push("    </Object>");
    }
  }
  lines.push(`    <Payload Encoding="base64">${encodeUtf8Base64(designJson)}</Payload>`);
  lines.push("  </Format>", "</BarTenderDocument>");
  return lines.join("\n");
}

export type BtxmlImportResult =
  | { ok: true; json: string }
  | { ok: false; error: "not_btxml" | "missing_payload" | "invalid_payload" | "invalid_design"; issues?: string[] };

/** Parse a BTXML document produced by LWLabel back into design JSON. */
export function btxmlToDesignJson(xml: string): BtxmlImportResult {
  if (!/<BarTenderDocument\b/i.test(xml)) return { ok: false, error: "not_btxml" };
  const payload = /<Payload\s+Encoding="base64">([\s\S]*?)<\/Payload>/i.exec(xml);
  if (!payload?.[1]) return { ok: false, error: "missing_payload" };
  let json: string;
  try {
    json = decodeUtf8Base64(xmlUnescape(payload[1]));
  } catch {
    return { ok: false, error: "invalid_payload" };
  }
  try {
    JSON.parse(json);
  } catch {
    return { ok: false, error: "invalid_payload" };
  }
  const design = parseDesignFile(json);
  if (!design.ok) {
    return { ok: false, error: "invalid_design", issues: design.issues };
  }
  return { ok: true, json };
}