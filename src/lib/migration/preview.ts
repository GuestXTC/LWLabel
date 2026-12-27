import { parseDesignFile } from "@lwlabel/core/lib/designFile";
import { importZplText } from "@lwlabel/core/lib/zplImportService";
import { btxmlToDesignJson } from "@lwlabel/core/lib/btxml";
import { eplToZpl } from "@lwlabel/core/lib/eplImport";
import { reportOf, type ImportReport } from "@lwlabel/core/lib/importReport";
import type { LabelObject, Page } from "@lwlabel/core/types/Group";
import { DEFAULT_DPMM } from "@lwlabel/core/types/LabelConfig";
import { classifyLabelFile, type LabelFileKind } from "../openLabelFile";
import { ddlToZpl } from "../ddlImport";
import { xtcDocToZpl } from "../xtcDoc";
import {
  looksLikeBinaryTemplateText,
  migrateExternalXml,
  unsupportedExternalFileKind,
} from "./externalTemplate";
import { compareMigration } from "../migrationCompare";

export type MigrationBlockCode =
  | "btw"
  | "nlbl"
  | "nicelabel-data"
  | "nicelabel-template"
  | "unrecognized-xml"
  | "no-objects"
  | "bad-file";

export interface PreviewObject {
  type: string;
  x: number;
  y: number;
  /** Approximate box in dots, for the schematic preview only. */
  width: number;
  height: number;
  label: string;
}

export interface PreviewPage {
  objects: PreviewObject[];
}

export interface MigrationPreview {
  status: "ready" | "review" | "blocked";
  kind: LabelFileKind | "binary";
  objectCount: number;
  manualCount: number;
  convertedCount: number;
  report: ImportReport;
  widthMm: number;
  heightMm: number;
  dpmm: number;
  pages: PreviewPage[];
  variables: string[];
  /** Blocked reason; UI turns this into localized copy. */
  blockCode?: MigrationBlockCode;
  blockVariables?: string[];
}

const EMPTY_REPORT = reportOf([]);

function leavesOf(objects: readonly LabelObject[], out: LabelObject[] = []): LabelObject[] {
  for (const obj of objects) {
    if (obj.type === "group") leavesOf(obj.children, out);
    else out.push(obj);
  }
  return out;
}

function propsOf(obj: LabelObject): Record<string, unknown> {
  return ((obj as unknown as { props?: Record<string, unknown> }).props ?? {}) as Record<string, unknown>;
}

function previewObjects(pages: readonly { objects: readonly LabelObject[] }[]): PreviewPage[] {
  return pages.map((page) => ({
    objects: leavesOf(page.objects).map((obj) => {
      const props = propsOf(obj);
      const content = typeof props.content === "string" ? props.content : "";
      const isText = obj.type === "text";
      const fontHeight = typeof props.fontHeight === "number" && props.fontHeight > 0 ? props.fontHeight : 30;
      const isCode = obj.type !== "text" && /^(code|qr|data|ean|upc|aztec|pdf|maxi|micro|postnet|planet|itf|code128|code39|barcode)/i.test(obj.type);
      const barHeight = typeof props.height === "number" && props.height > 0 ? props.height : 50;
      const width = isText
        ? Math.max(20, Math.round(content.length * fontHeight * 0.6))
        : isCode
          ? 150
          : 80;
      const height = isText ? Math.round(fontHeight) : isCode ? Math.round(barHeight) : 30;
      return {
        type: obj.type,
        x: obj.x,
        y: obj.y,
        width,
        height,
        label: content || obj.name || obj.type,
      };
    }),
  }));
}

interface PreviewBase {
  widthMm: number;
  heightMm: number;
  dpmm: number;
  pages: readonly Page[];
  variables?: { name?: string }[];
}

function fromPages(
  kind: LabelFileKind,
  base: PreviewBase,
  report: ImportReport,
): MigrationPreview {
  const pages = previewObjects(base.pages);
  const objectCount = pages.reduce((sum, page) => sum + page.objects.length, 0);
  const compare = compareMigration(report, objectCount);
  return {
    status: compare.manualFindings > 0 ? "review" : "ready",
    kind,
    objectCount,
    manualCount: compare.manualFindings,
    convertedCount: compare.convertedFindings,
    report,
    widthMm: base.widthMm,
    heightMm: base.heightMm,
    dpmm: base.dpmm,
    pages,
    variables: (base.variables ?? []).map((v) => v.name ?? "").filter(Boolean),
  };
}

function blocked(kind: MigrationPreview["kind"], blockCode: MigrationBlockCode, variables?: string[]): MigrationPreview {
  return {
    status: "blocked",
    kind,
    objectCount: 0,
    manualCount: 0,
    convertedCount: 0,
    report: EMPTY_REPORT,
    widthMm: 100,
    heightMm: 60,
    dpmm: DEFAULT_DPMM,
    pages: [],
    variables: [],
    blockCode,
    blockVariables: variables,
  };
}

/**
 * Pure migration preview used by the batch migration dialog: parses the file
 * exactly the way "open" does, without touching the canvas, and returns the
 * three-bucket report plus schematic geometry. Unsupported formats are
 * diagnosed instead of guessed.
 */
export function previewMigration(fileName: string, text: string): MigrationPreview {
  const binaryKind = unsupportedExternalFileKind(fileName);
  if (binaryKind) return blocked("binary", binaryKind);
  if (looksLikeBinaryTemplateText(text)) {
    const lower = fileName.toLowerCase();
    return blocked("binary", lower.endsWith(".btw") ? "btw" : lower.endsWith(".nlbl") ? "nlbl" : "bad-file");
  }
  const kind = classifyLabelFile(text);

  if (kind === "design") {
    const parsed = parseDesignFile(text);
    if (!parsed.ok) return blocked("design", "bad-file");
    const design = parsed.value;
    return fromPages(
      "design",
      {
        widthMm: design.label.widthMm,
        heightMm: design.label.heightMm,
        dpmm: design.label.dpmm ?? DEFAULT_DPMM,
        pages: design.pages as Page[],
        variables: design.variables,
      },
      EMPTY_REPORT,
    );
  }

  if (kind === "btxml") {
    const native = btxmlToDesignJson(text);
    if (native.ok) {
      const parsed = parseDesignFile(native.json);
      if (parsed.ok) {
        const design = parsed.value;
        return fromPages(
          "btxml",
          {
            widthMm: design.label.widthMm,
            heightMm: design.label.heightMm,
            dpmm: design.label.dpmm ?? DEFAULT_DPMM,
            pages: design.pages as Page[],
            variables: design.variables,
          },
          EMPTY_REPORT,
        );
      }
    }
    return previewExternalXml(text);
  }

  if (kind === "bartender-xml") return previewExternalXml(text);

  if (kind === "nicelabel-xml") {
    const outcome = migrateExternalXml(text);
    if (!outcome.ok && outcome.code === "nicelabel_data_only") {
      return blocked("nicelabel-xml", "nicelabel-data", outcome.variables ?? []);
    }
    return blocked("nicelabel-xml", "nicelabel-template");
  }

  if (kind === "zpl") {
    const imported = importZplText(text, DEFAULT_DPMM);
    const label = imported.labelConfig;
    return fromPages(
      "zpl",
      {
        widthMm: label.widthMm ?? 100,
        heightMm: label.heightMm ?? 60,
        dpmm: label.dpmm ?? DEFAULT_DPMM,
        pages: imported.pages,
        variables: imported.variables,
      },
      imported.report,
    );
  }

  if (kind === "epl") {
    const converted = eplToZpl(text);
    const imported = importZplText(converted.zpl, DEFAULT_DPMM);
    const label = imported.labelConfig;
    return fromPages(
      "epl",
      {
        widthMm: label.widthMm ?? 100,
        heightMm: label.heightMm ?? 60,
        dpmm: label.dpmm ?? DEFAULT_DPMM,
        pages: imported.pages,
        variables: imported.variables,
      },
      imported.report,
    );
  }

  if (kind === "ddl") {
    const converted = ddlToZpl(text);
    const imported = importZplText(converted.zpl, converted.dpmm);
    const label = imported.labelConfig;
    return fromPages(
      "ddl",
      {
        widthMm: label.widthMm ?? 100,
        heightMm: label.heightMm ?? 60,
        dpmm: converted.dpmm,
        pages: imported.pages,
        variables: imported.variables,
      },
      imported.report,
    );
  }

  if (kind === "xtc") {
    const doc = JSON.parse(text.replace(/^\uFEFF/, "")) as Parameters<typeof xtcDocToZpl>[0];
    const converted = xtcDocToZpl(doc);
    const imported = importZplText(converted.zpl, converted.dpmm);
    const label = imported.labelConfig;
    return fromPages(
      "xtc",
      {
        widthMm: label.widthMm ?? 100,
        heightMm: label.heightMm ?? 60,
        dpmm: converted.dpmm,
        pages: imported.pages,
        variables: imported.variables,
      },
      imported.report,
    );
  }

  return blocked("unknown", "bad-file");
}

function previewExternalXml(text: string): MigrationPreview {
  const outcome = migrateExternalXml(text);
  if (!outcome.ok) {
    return blocked("bartender-xml", outcome.code === "no_objects" ? "no-objects" : "unrecognized-xml");
  }
  const imported = importZplText(outcome.zpl, outcome.dpmm);
  const label = imported.labelConfig;
  const report = reportOf([...imported.report.findings, ...outcome.findings]);
  return fromPages(
    "bartender-xml",
    {
      widthMm: label.widthMm ?? outcome.widthMm,
      heightMm: label.heightMm ?? outcome.heightMm,
      dpmm: outcome.dpmm,
      pages: imported.pages,
      variables: imported.variables,
    },
    report,
  );
}