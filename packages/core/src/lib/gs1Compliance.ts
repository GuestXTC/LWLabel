import {
  aiSpec,
  parseGs1ToSegments,
  segmentsToElementString,
  validateGs1Segment,
  type Gs1Segment,
} from "./gs1";
import { resolveGs1DateValue, type Gs1YearWindow } from "./gs1DateWindow";

export type Gs1ComplianceSeverity = "error" | "warning";

export type Gs1ComplianceIssueCode =
  | "unparsed"
  | "invalidValue"
  | "udiMissingDi"
  | "udiMissingPi"
  | "expired"
  | "expiringSoon";

export interface Gs1ComplianceIssue {
  code: Gs1ComplianceIssueCode;
  severity: Gs1ComplianceSeverity;
  ai?: string;
  detail: string;
}

export interface Gs1ComplianceResult {
  ok: boolean;
  /** True when the payload carries GS1 DI 01 together with a product identifier (10/17/21). */
  isUdi: boolean;
  segments: Gs1Segment[] | null;
  hri: string | null;
  issues: Gs1ComplianceIssue[];
}

export interface Gs1ComplianceOptions {
  /** Reference day for expiry checks; defaults to the current clock. */
  today?: Date;
  /** Treat the payload as a UDI and report missing DI/PI structure. */
  requireUdi?: boolean;
  /** Days before expiry that trigger an expiring-soon warning. */
  expiringDays?: number;
  /** Sliding two-digit year window; defaults to 49 past / 50 future around today. */
  twoDigitYearWindow?: Gs1YearWindow;
}

export const GS1_UDI_AI = ["01", "17", "10", "21"] as const;
export const GS1_UDI_PRODUCTION_AIS: ReadonlySet<string> = new Set(["10", "17", "21"]);
/** Only dates that mark a deadline: (15) best before and (17) expiration.
 *  (11) production date and (13) packaging date are in the past by design and
 *  must not be reported as expired. */
export const GS1_EXPIRY_AIS: ReadonlySet<string> = new Set(["15", "17"]);

/** Days until a GS1 YYMMDD/YYYYMMDD date, where DD=00 means "end of that month".
 *  Two-digit years are resolved through the configurable GS1 sliding window. */
export function gs1DateDaysUntil(
  value: string,
  today: Date,
  window?: Gs1YearWindow,
): number | null {
  const resolved = resolveGs1DateValue(value, { referenceYear: today.getFullYear(), ...window }, today);
  if (!resolved) return null;
  const { year, month } = resolved;
  let day = resolved.day;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  if (day === 0) day = lastDay;
  if (day < 1 || day > lastDay) return null;
  const target = Date.UTC(year, month - 1, day);
  const base = Date.UTC(today.getFullYear(), today.getMonth(), today.getDate());
  return Math.round((target - base) / 86_400_000);
}

/** Human-readable HRI `(01)…(17)…` for any parseable GS1 payload. */
export function formatGs1Hri(content: string): string | null {
  const segments = parseGs1ToSegments(content);
  return segments && segments.length > 0 ? segmentsToElementString(segments) : null;
}

/** GS1 + UDI compliance check shared by the builder, preflight and first-article flow. */
export function gs1Compliance(content: string, options: Gs1ComplianceOptions = {}): Gs1ComplianceResult {
  const segments = parseGs1ToSegments(content);
  if (segments === null) {
    return {
      ok: false,
      isUdi: false,
      segments: null,
      hri: null,
      issues: [{ code: "unparsed", severity: "error", detail: "does not parse as a GS1 element string" }],
    };
  }
  const issues: Gs1ComplianceIssue[] = [];
  for (const segment of segments) {
    const error = validateGs1Segment(segment.ai, segment.value);
    if (error) {
      issues.push({
        code: "invalidValue",
        severity: "error",
        ai: segment.ai,
        detail: `(${segment.ai})${segment.value}: ${error}`,
      });
    }
  }

  const hasDi = segments.some((s) => s.ai === "01");
  const hasPi = segments.some((s) => GS1_UDI_PRODUCTION_AIS.has(s.ai) && s.value !== "");
  const isUdi = hasDi && hasPi;
  if (options.requireUdi) {
    if (!hasDi) {
      issues.push({ code: "udiMissingDi", severity: "error", detail: "UDI needs device identifier (01)" });
    }
    if (!hasPi) {
      issues.push({
        code: "udiMissingPi",
        severity: "error",
        detail: "UDI needs at least one production identifier: (10) lot, (17) expiry or (21) serial",
      });
    }
  }

  const today = options.today ?? new Date();
  const expiringDays = options.expiringDays ?? 90;
  for (const segment of segments) {
    if (!GS1_EXPIRY_AIS.has(segment.ai)) continue;
    const days = gs1DateDaysUntil(segment.value, today, options.twoDigitYearWindow);
    if (days === null) continue;
    if (days < 0) {
      issues.push({
        code: "expired",
        severity: "warning",
        ai: segment.ai,
        detail: `(${segment.ai})${segment.value}: expired ${-days} day(s) ago`,
      });
    } else if (days <= expiringDays) {
      issues.push({
        code: "expiringSoon",
        severity: "warning",
        ai: segment.ai,
        detail: `(${segment.ai})${segment.value}: expires in ${days} day(s)`,
      });
    }
  }

  return {
    ok: issues.every((issue) => issue.severity !== "error"),
    isUdi,
    segments,
    hri: segments.length > 0 ? segmentsToElementString(segments) : null,
    issues,
  };
}

export function udiCompliance(content: string, options: Gs1ComplianceOptions = {}): Gs1ComplianceResult {
  return gs1Compliance(content, { ...options, requireUdi: true });
}

/** Human-readable summary of an AI for compliance labels. */
export function gs1AiTitle(ai: string): string {
  return aiSpec(ai)?.title || `AI ${ai}`;
}