import type { ImportFinding } from "@lwlabel/core/lib/importReport";
import { DEFAULT_DPMM } from "@lwlabel/core/types/LabelConfig";
import { fdField } from "@lwlabel/core/registry/zplHelpers";
import { parseXmlLite, walkXml, xmlAttr, xmlChild, xmlText, type XmlNode } from "./xmlLite";

export type ExternalXmlVendor = "bartender" | "nicelabel";

export type ExternalXmlOutcome =
  | {
      ok: true;
      vendor: "bartender";
      /** Converted ZPL subset, ready for the shared ZPL importer. */
      zpl: string;
      dpmm: number;
      widthMm: number;
      heightMm: number;
      /** Items that need an operator decision (unsupported object types, properties, variables). */
      findings: ImportFinding[];
      convertedObjects: number;
    }
  | {
      ok: false;
      vendor: ExternalXmlVendor | null;
      code:
        | "unrecognized"
        | "no_objects"
        | "nicelabel_data_only"
        | "nicelabel_template_unsupported";
      /** NiceLabel print-data variables or root element name, for the guidance message. */
      variables?: string[];
      formatName?: string;
      rootName?: string;
    };

const TEXT_TYPES = new Set(["text", "textbox"]);
const BARCODE_TYPES = new Set(["code128", "code39", "ean13", "qrcode", "qr", "datamatrix"]);

const normalizeType = (value: string): string => value.toLowerCase().replace(/[\s_-]+/g, "");



function zplRotation(raw: string | undefined): { code: string; supported: boolean } {
  if (raw === undefined || raw.trim() === "") return { code: "N", supported: true };
  const value = raw.trim().toUpperCase();
  if (value === "N" || value === "0") return { code: "N", supported: true };
  if (value === "R" || value === "90") return { code: "R", supported: true };
  if (value === "I" || value === "180") return { code: "I", supported: true };
  if (value === "B" || value === "270") return { code: "B", supported: true };
  return { code: "N", supported: false };
}

function numberAttr(value: string | undefined): number | undefined {
  if (value === undefined) return undefined;
  const parsed = Number.parseFloat(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function manual(command: string): ImportFinding {
  return { kind: "unknown", command, pageIndex: 0 };
}

function propsOf(node: XmlNode): Map<string, string> {
  const props = new Map<string, string>();
  for (const child of node.children) {
    if (child.name.toLowerCase() === "property") {
      const name = xmlAttr(child, "Name");
      if (name) props.set(name.toLowerCase(), xmlText(child));
    }
  }
  return props;
}

function contentOf(node: XmlNode, props: Map<string, string>): string | undefined {
  for (const key of ["content", "text", "value", "data"]) {
    const value = props.get(key);
    if (value !== undefined && value !== "") return value;
  }
  for (const name of ["Text", "Content", "Value"]) {
    const child = xmlChild(node, name);
    if (child && xmlText(child) !== "") return xmlText(child);
  }
  return undefined;
}

/** Collect Object nodes under Format, including inside an <Objects> wrapper,
 *  without descending into an object's own children. */
function collectObjects(node: XmlNode, out: XmlNode[]): void {
  for (const child of node.children) {
    if (child.name.toLowerCase() === "object") out.push(child);
    else collectObjects(child, out);
  }
}

function convertBartender(root: XmlNode): ExternalXmlOutcome {
  const findings: ImportFinding[] = [];
  const format = xmlChild(root, "Format") ?? (() => {
    let found: XmlNode | undefined;
    walkXml(root, (node) => {
      if (!found && node.name.toLowerCase() === "format") found = node;
    });
    return found;
  })();
  if (!format) {
    return { ok: false, vendor: "bartender", code: "no_objects" };
  }

  const unitsRaw = (xmlAttr(format, "Units") ?? "mm").trim().toLowerCase();
  const unitFactor = unitsRaw === "in" || unitsRaw === "inch" ? 25.4 : unitsRaw === "cm" ? 10 : 1;
  const dpmmAttr = numberAttr(xmlAttr(format, "Dpmm"));
  const dpiAttr = numberAttr(xmlAttr(format, "Dpi") ?? xmlAttr(format, "Resolution"));
  let dpmm = DEFAULT_DPMM;
  if (dpmmAttr !== undefined && dpmmAttr >= 1 && dpmmAttr <= 24) {
    dpmm = Math.round(dpmmAttr);
  } else if (dpiAttr !== undefined && dpiAttr >= 60 && dpiAttr <= 1200) {
    dpmm = Math.min(24, Math.max(1, Math.round(dpiAttr / 25.4)));
  } else {
    findings.push(manual("[Format] resolution missing, 203 dpi assumed"));
  }

  const widthMm = numberAttr(xmlAttr(format, "Width"));
  const heightMm = numberAttr(xmlAttr(format, "Height"));
  if (widthMm === undefined || heightMm === undefined || widthMm <= 0 || heightMm <= 0) {
    findings.push(manual("[Format] Width/Height missing, 100×60 mm assumed"));
  }
  const width = (widthMm !== undefined && widthMm > 0 ? widthMm : 100) * unitFactor;
  const height = (heightMm !== undefined && heightMm > 0 ? heightMm : 60) * unitFactor;
  const widthDots = Math.max(1, Math.round(width * dpmm));
  const heightDots = Math.max(1, Math.round(height * dpmm));

  // Variables / named substrings cannot be reconstructed safely into LWLabel
  // variables without a sample binding; list them so they are visible in the report.
  walkXml(format, (node) => {
    const lower = node.name.toLowerCase();
    if (lower === "namedsubstring" || lower === "variable") {
      const name = xmlAttr(node, "Name") ?? xmlText(node) ?? "";
      if (name) findings.push(manual(`Variable "${name}" (bind manually)`));
    }
  });

  const objects: XmlNode[] = [];
  collectObjects(format, objects);

  // BarTender coordinates/heights are in the format's measurement units; font
  // sizes are points. Convert both to printer dots so the ZPL canvas lands at
  // the same physical position and size.
  const unitToDots = (value: number): number => Math.round(value * unitFactor * dpmm);
  const ptToDots = (pt: number): number => Math.round((pt * 25.4 * dpmm) / 72);

  let converted = 0;
  const commands: string[] = [];
  for (const obj of objects) {
    const typeRaw = xmlAttr(obj, "Type") ?? xmlAttr(obj, "type") ?? "";
    const type = normalizeType(typeRaw);
    const props = propsOf(obj);
    const x = Math.max(0, unitToDots(numberAttr(xmlAttr(obj, "X") ?? props.get("x")) ?? 0));
    const y = Math.max(0, unitToDots(numberAttr(xmlAttr(obj, "Y") ?? props.get("y")) ?? 0));
    const rotation = zplRotation(
      xmlAttr(obj, "Rotation") ?? props.get("rotation") ?? props.get("orientation"),
    );
    if (!rotation.supported) {
      findings.push(manual(`Object "${typeRaw}" rotation not mapped, printed upright`));
    }

    if (TEXT_TYPES.has(type)) {
      const content = contentOf(obj, props);
      if (content === undefined) {
        findings.push(manual(`Object "${typeRaw}": missing text content`));
        continue;
      }
      const fontSizeRaw = props.get("fontsize");
      const heightRaw = props.get("height");
      const sizeRaw = props.get("size");
      const fontSize = numberAttr(fontSizeRaw ?? sizeRaw);
      let h = 20;
      if (fontSize !== undefined && fontSize > 0) h = Math.max(1, ptToDots(fontSize));
      else if (numberAttr(heightRaw) !== undefined && (numberAttr(heightRaw) ?? 0) > 0) {
        h = Math.max(1, unitToDots(numberAttr(heightRaw) ?? 0));
      } else {
        findings.push(manual(`Object "${typeRaw}": font size missing, 20 dots used`));
      }
      commands.push(`^FO${x},${y}^A0N,${h},${h}${rotation.code}${fdField(content.replace(/\r?\n/g, " "))}`);
      converted++;
      continue;
    }

    if (BARCODE_TYPES.has(type)) {
      const content = contentOf(obj, props);
      if (content === undefined) {
        findings.push(manual(`Object "${typeRaw}": missing barcode content`));
        continue;
      }
      const heightRaw = numberAttr(props.get("height") ?? props.get("barheight") ?? props.get("heightdots"));
      const convertedHeight = heightRaw !== undefined && heightRaw > 0 ? Math.max(1, unitToDots(heightRaw)) : 50;
      const data = content.replace(/\r?\n/g, " ");
      if (type === "code128") {
        commands.push(`^FO${x},${y}^BCN,${convertedHeight},Y,N,N${fdField(data)}`);
      } else if (type === "code39") {
        commands.push(`^FO${x},${y}^B3N,N,${convertedHeight},Y,N${fdField(data)}`);
      } else if (type === "ean13") {
        commands.push(`^FO${x},${y}^BEN,${convertedHeight},Y,N${fdField(data)}`);
      } else if (type === "qrcode" || type === "qr") {
        const magRaw = numberAttr(props.get("magnification") ?? props.get("size"));
        const mag = magRaw !== undefined && magRaw >= 1 && magRaw <= 10 ? Math.round(magRaw) : 4;
        commands.push(`^FO${x},${y}^BQN,2,${mag}${fdField(`QA,${data}`)}`);
      } else {
        const sizeRaw = numberAttr(props.get("size") ?? props.get("magnification"));
        const size = sizeRaw !== undefined && sizeRaw >= 1 && sizeRaw <= 20 ? Math.round(sizeRaw) : 4;
        commands.push(`^FO${x},${y}^BXN,${size},200${fdField(data)}`);
      }
      converted++;
      continue;
    }

    findings.push(manual(`Object "${typeRaw || "unknown"}" not mapped`));
  }

  if (converted === 0) {
    return { ok: false, vendor: "bartender", code: "no_objects" };
  }

  const zpl = [
    "^XA",
    `^PW${widthDots}`,
    `^LL${heightDots}`,
    ...commands,
    "^XZ",
  ].join("\n");
  return {
    ok: true,
    vendor: "bartender",
    zpl,
    dpmm,
    widthMm: width,
    heightMm: height,
    findings,
    convertedObjects: converted,
  };
}

/**
 * Convert a foreign XML template export into the common ZPL migration path.
 *
 * Supported today: the documented BarTender BTXML subset (Format geometry +
 * Object text / Code 128 / Code 39 / EAN-13 / QR / DataMatrix with property
 * children). Unsupported object types, properties and variables are reported
 * as manual findings instead of being guessed. NiceLabel XML print data
 * (`<labels><label><variable ...>`) is recognised and diagnosed, never
 * silently converted into a layout.
 */
export function migrateExternalXml(xml: string): ExternalXmlOutcome {
  const root = parseXmlLite(xml);
  if (!root) return { ok: false, vendor: null, code: "unrecognized" };
  const rootName = root.name;
  const lower = rootName.toLowerCase();
  if (lower === "bartenderdocument") return convertBartender(root);
  if (lower === "nicelabel" || lower === "nicelabeldocument" || lower === "nlabel") {
    return { ok: false, vendor: "nicelabel", code: "nicelabel_template_unsupported", rootName };
  }
  if (lower === "labels") {
    const variables: string[] = [];
    walkXml(root, (node) => {
      if (node.name.toLowerCase() !== "variable") return;
      const name = xmlAttr(node, "name") ?? xmlAttr(node, "Name");
      if (name) variables.push(name);
    });
    return {
      ok: false,
      vendor: "nicelabel",
      code: "nicelabel_data_only",
      variables,
      formatName: xmlAttr(root, "_FORMAT") ?? undefined,
    };
  }
  return { ok: false, vendor: null, code: "unrecognized" };
}

/** True when a file name points at a proprietary binary template format. */
export function unsupportedExternalFileKind(fileName: string): "btw" | "nlbl" | null {
  const lower = fileName.toLowerCase();
  if (lower.endsWith(".btw")) return "btw";
  if (lower.endsWith(".nlbl")) return "nlbl";
  return null;
}

/** Binary template bytes decoded as text usually contain NULs or replacement noise. */
export function looksLikeBinaryTemplateText(text: string): boolean {
  if (text.includes("\u0000")) return true;
  if (text.startsWith("PK\u0003\u0004")) return true;
  // Control bytes other than TAB/LF/CR are not legal in XML/JSON/ZPL text.
  const sample = text.slice(0, 512);
  for (let i = 0; i < sample.length; i++) {
    const code = sample.charCodeAt(i);
    if (code < 0x20 && code !== 0x09 && code !== 0x0a && code !== 0x0d) return true;
  }
  return false;
}