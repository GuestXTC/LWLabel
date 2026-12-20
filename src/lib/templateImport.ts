import { parseDesignFile, serializeDesign } from "@lwlabel/core/lib/designFile";
import { designSizeIssue } from "@lwlabel/core/lib/designLimits";
import { importZplText, routeSetupCommands } from "@lwlabel/core/lib/zplImportService";
import { classifyLabelFile } from "./openLabelFile";
import { useLabelStore } from "../store/labelStore";

/**
 * Turns a picked file into a design file **without touching the canvas**: a saved
 * design is taken as-is, raw ZPL runs through the same importer the canvas uses,
 * and formats that need a real document (`.ddl`, legacy `.xtc`) are refused with
 * null so the caller can explain what to do instead.
 */
export function designFileFromText(text: string): unknown | null {
  const body = text.replace(/^\uFEFF/, "");
  const kind = classifyLabelFile(body);
  if (kind === "design") {
    try {
      return JSON.parse(body);
    } catch {
      return null;
    }
  }
  if (kind !== "zpl") return null;
  const store = useLabelStore.getState();
  const imported = importZplText(body, store.label.dpmm);
  const routed = routeSetupCommands("keep", imported);
  const label = { ...store.label, ...imported.labelConfig };
  return JSON.parse(
    serializeDesign(label, routed.pages, imported.variables, imported.batch?.columnMapping ?? null, null),
  );
}

/**
 * Parses a local file for upload to the cloud template library. Unlike
 * `designFileFromText`, raw ZPL and arbitrary JSON are not accepted: the file
 * must be a persisted LWLabel design with a real label size, density and at
 * least one page. The returned object is the validated, current-schema design.
 */
export function cloudTemplateDesignFileFromText(text: string): unknown | null {
  const parsed = parseDesignFile(text.replace(/^\uFEFF/, ""));
  if (!parsed.ok) return null;
  const { label, pages, variables, columnMapping, dataSource, printForm, printer } = parsed.value;
  const { widthMm, heightMm, dpmm } = label;
  if (
    pages.length === 0 ||
    designSizeIssue(pages) !== null ||
    !Number.isFinite(widthMm) ||
    widthMm <= 0 ||
    !Number.isFinite(heightMm) ||
    heightMm <= 0 ||
    !Number.isFinite(dpmm) ||
    dpmm <= 0
  ) {
    return null;
  }
  return JSON.parse(serializeDesign(label, pages, variables, columnMapping, dataSource, printForm, printer));
}
