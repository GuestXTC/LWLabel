import type { MeasuredFootprint } from "@lwlabel/core/lib/objectBounds";
import { jsonInit, serverRequest, type ServerResult } from "./serverClient";

/** One finding of the server-side gate, as `POST /preflight` returns it. */
export interface PreflightIssue {
  rule: "emptyField" | "oversize" | "offLabel" | "barcodeUnscannable" | "dpiMismatch" | "missingCapability" | "other";
  /** The editor producer kind, or `requiredFieldEmpty` for the data-side rule. */
  code: string;
  level: "error" | "warn";
  message: string;
  objectId?: string;
  pageIndex?: number;
  detail?: string;
}

export interface PreflightReport {
  ok: boolean;
  errors: PreflightIssue[];
  warnings: PreflightIssue[];
}

export interface PreflightInput {
  /** The saved design, the same JSON a .lw (or .prn) save writes. */
  designFile: unknown;
  /** Values of the row about to print, keyed by variable name. */
  data?: Record<string, string>;
  printer?: { id?: string; dpi?: number; features?: string[] };
  /** Canvas-measured barcode/text footprints, keyed by object id. */
  measured?: Readonly<Record<string, MeasuredFootprint>>;
}

export function runPreflight(input: PreflightInput): Promise<ServerResult<PreflightReport>> {
  return serverRequest<PreflightReport>("/preflight", jsonInit("POST", input));
}
