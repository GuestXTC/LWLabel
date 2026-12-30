/**
 * LWLabel XML script interchange (legacy BTXML naming kept on exported API
 * names for source compatibility).
 *
 * Export writes LWLabel's own schema: root <LWLabelDocument>, <Design>
 * geometry, <Variable> entries, <Element> entries and a lossless base64
 * design payload. Import accepts LWLabel files (including legacy documents
 * exported by older LWLabel versions) and reconstructs the exact design;
 * foreign XML without the payload is rejected with a clear error.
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

/** Convert a LWLabel design JSON string (`serializeDesign` output) to LWLabel XML. */
export function designJsonToBtxml(designJson: string): string {
  const design = JSON.parse(designJson) as BtXmlShape;
  const label = design.label ?? {};
  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<LWLabelDocument Schema="lwlabel-xml-1" Version="1.0" Generator="LWLabel">',
    `  <Design Name="LWLabel" Width="${xmlEscape(String(label.widthMm ?? 0))}" Height="${xmlEscape(String(label.heightMm ?? 0))}" Dpmm="${xmlEscape(String(label.dpmm ?? 8))}" Units="mm">`,
  ];
  for (const variable of design.variables ?? []) {
    if (!variable.name) continue;
    lines.push(
      `    <Variable Name="${xmlEscape(variable.name)}" Value="${xmlEscape(variable.defaultValue ?? "")}" />`,
    );
  }
  for (const page of design.pages ?? []) {
    for (const object of page.objects ?? []) {
      if (!object.type) continue;
      lines.push(
        `    <Element Type="${xmlEscape(object.type)}" X="${xmlEscape(String(object.x ?? 0))}" Y="${xmlEscape(String(object.y ?? 0))}">`,
      );
      for (const [key, value] of Object.entries(object.props ?? {})) {
        if (value === undefined || typeof value === "object") continue;
        lines.push(`      <Property Name="${xmlEscape(key)}">${xmlEscape(String(value))}</Property>`);
      }
      lines.push("    </Element>");
    }
  }
  lines.push(`    <Payload Encoding="base64">${encodeUtf8Base64(designJson)}</Payload>`);
  lines.push("  </Design>", "</LWLabelDocument>");
  return lines.join("\n");
}

export type BtxmlImportResult =
  | { ok: true; json: string }
  | { ok: false; error: "not_btxml" | "missing_payload" | "invalid_payload" | "invalid_design"; issues?: string[] };

/** Parse an LWLabel XML document (or legacy LWLabel export) back into design JSON. */
export function btxmlToDesignJson(xml: string): BtxmlImportResult {
  if (!/<(LWLabelDocument|BarTenderDocument)\b/i.test(xml)) return { ok: false, error: "not_btxml" };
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