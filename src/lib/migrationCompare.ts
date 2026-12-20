import type { ImportFindingKind, ImportReport } from "@lwlabel/core/lib/importReport";

/** How a finding affects the migrated design. */
export type MigrationImpact = "converted" | "manual";

/**
 * Exhaustive so a new finding kind in the parser cannot silently drop out of
 * the migration summary.
 */
const IMPACT: Record<ImportFindingKind, MigrationImpact> = {
  partial: "converted",
  browserLimit: "manual",
  unknown: "manual",
  replayRisk: "manual",
  deviceAction: "manual",
  hostQuery: "converted",
  lossyEdit: "converted",
  fnRenumbered: "converted",
  fnDefaultDropped: "manual",
  rowSlotRenumbered: "converted",
  rowDefaultDropped: "manual",
  mixedPageGeometry: "manual",
  unterminatedField: "manual",
  hexControl: "manual",
};

export interface MigrationCompare {
  objectCount: number;
  convertedFindings: number;
  manualFindings: number;
  /** Distinct source commands per bucket, in report order. */
  convertedCommands: string[];
  manualCommands: string[];
}

/** Summarise an import report as kept / converted / needs-review buckets. */
export function compareMigration(report: ImportReport, objectCount: number): MigrationCompare {
  const converted = new Set<string>();
  const manual = new Set<string>();
  let convertedFindings = 0;
  let manualFindings = 0;
  for (const finding of report.findings) {
    if (IMPACT[finding.kind] === "converted") {
      convertedFindings++;
      converted.add(finding.command);
    } else {
      manualFindings++;
      manual.add(finding.command);
    }
  }
  return {
    objectCount,
    convertedFindings,
    manualFindings,
    convertedCommands: [...converted],
    manualCommands: [...manual],
  };
}