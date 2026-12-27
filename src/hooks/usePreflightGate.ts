import { useCallback } from "react";
import { serializeDesign } from "@lwlabel/core/lib/designFile";
import { useLabelStore } from "../store/labelStore";
import { runPreflight, type PreflightReport } from "../lib/preflightApi";
import { currentServerBase } from "../lib/serverEndpoint";
import { isDesktopShell } from "../lib/platform";
import { resolvePrinterProfile } from "../lib/printChannel";
import { runLocalPreflight, rowValuesFor, scriptAndTransformIssues, type LocalPreflightPrinter } from "../lib/localPreflight";
import { measuredBoundsMap } from "../lib/measuredBoundsCache";

/** Why the gate let the press go or stopped it. `skipped` is only a local
 *  fallback that itself failed; printing must never be bricked by the checker. */
export type PreflightOutcome =
  | { status: "ok"; report: PreflightReport }
  | { status: "warn"; report: PreflightReport }
  | { status: "blocked"; report: PreflightReport }
  | { status: "skipped" }
  | { status: "failed" };

/** A report with only warnings still deserves the dialog: the operator gets
 *  to see it and decide, instead of the warning dying in a console log. */
function outcomeOf(report: PreflightReport): PreflightOutcome {
  // Objects outside the label are clipped by the label at print time, so an
  // older server's off-label findings are ignored too.
  const errors = report.errors.filter((i) => i.rule !== "offLabel");
  const warnings = report.warnings.filter((i) => i.rule !== "offLabel");
  if (errors.length > 0) return { status: "blocked", report: { ...report, ok: false, errors, warnings } };
  if (warnings.length > 0) return { status: "warn", report: { ...report, ok: true, errors, warnings } };
  return { status: "ok", report: { ...report, ok: true, errors, warnings } };
}

/** The row about to print: the mapped dataset row when one is loaded, else
 *  each variable's stored default. Mapping by variable id, not by guessing
 *  that the column header repeats the variable name. */
function rowValues(state: ReturnType<typeof useLabelStore.getState>): Record<string, string> {
  const row = state.dataset?.rows[state.dataset.activeRowIndex];
  return rowValuesFor(state, row);
}

/** Resolve the selected Windows queue against the device table for its head
 *  density. A queue with no profile still gets checked; the dpi comparison is
 *  simply omitted rather than guessed. */
async function printerContext(): Promise<LocalPreflightPrinter | undefined> {
  const target = useLabelStore.getState().printTarget;
  if (!isDesktopShell || !target.localPrinter) return undefined;
  const queue = target.localPrinter;
  try {
    const resolution = await resolvePrinterProfile(queue, target.profileId || undefined);
    const profile = resolution.profile;
    if (!profile) return { id: queue, transport: target.transport };
    const features = Object.entries(profile.features)
      .filter(([, on]) => on)
      .map(([name]) => name);
    return { id: profile.id, dpi: profile.dpi[0], features, transport: target.transport };
  } catch {
    return { id: queue, transport: target.transport };
  }
}

/** Runs the pre-press check against the canvas as it stands now. The server
 *  is authoritative when present; desktop installs run the same rules locally
 *  instead of skipping the check. A checker fault never blocks a print. */
export function usePreflightGate(): () => Promise<PreflightOutcome> {
  return useCallback(async () => {
    const state = useLabelStore.getState();
    const printer = await printerContext();
    const designFile = JSON.parse(
      serializeDesign(state.label, state.pages, state.variables, state.columnMapping, state.dataSourceRef, state.printForm),
    ) as unknown;
    const measured = measuredBoundsMap();
    const measuredRecord =
      measured.size > 0 ? Object.fromEntries(measured) : undefined;
    const localScriptErrors = scriptAndTransformIssues(state);
      if (currentServerBase() !== undefined) {
      const result = await runPreflight({
        designFile,
        data: rowValues(state),
        printer: printer && { ...printer, features: printer.features ? [...printer.features] : undefined },
        ...(measuredRecord ? { measured: measuredRecord } : {}),
      });
      if (result.kind === "ok") {
        if (localScriptErrors.length === 0) return outcomeOf(result.value);
        const seen = new Set(result.value.errors.map((i) => `${i.code}:${i.message}:${i.detail ?? ""}`));
        const extra = localScriptErrors.filter((i) => !seen.has(`${i.code}:${i.message}:${i.detail ?? ""}`));
        return outcomeOf({
          ...result.value,
          ok: extra.length === 0 && result.value.ok,
          errors: [...result.value.errors, ...extra],
        });
      }
    }
    try {
      return outcomeOf(runLocalPreflight(state, printer, measured));
    } catch {
      return { status: "failed" };
    }
  }, []);
}
