// Default export only: the generic build's NAMED `raw` is the raw-input
// symbology encoder, not the ToRaw encodation API the kernel needs.
import bwipjs from "bwip-js/generic";
import {
  barcodeEncodeIssueWith,
  measureBarcodeBoundsWith,
  resolveForMeasure,
  type BwipEngine,
} from "@lwlabel/core/lib/barcodeDims";
import { clockCtxFromLabel, type ClockResolveCtx } from "@lwlabel/core/lib/variableBinding";
import { type LeafObject } from "@lwlabel/core/registry";
import { isGroup, type LabelObject } from "@lwlabel/core/types/Group";
import type { Variable } from "@lwlabel/core/types/Variable";
import type { LabelConfig } from "@lwlabel/core/types/LabelConfig";
import type { TextSources } from "@lwlabel/core/lib/textSource";

const engine: BwipEngine = bwipjs as unknown as BwipEngine;

let binding: { variables: readonly Variable[]; clock: ClockResolveCtx; sources?: TextSources } | null = null;

/** Marker content resolved to its defaults, so a box measures what prints
 *  rather than the marker's own length. Identity-preserving when unbound. */
export function resolveForReport<T extends LabelObject>(o: T, sources?: TextSources): T {
  return binding ? resolveForMeasure(o, binding.variables, binding.clock, sources ?? binding.sources) : o;
}

/** Measured-bounds record for the geometry report. */
export function measureBoundsEntry(o: LabelObject, dpmm: number, sources?: TextSources) {
  if (isGroup(o)) return null;
  return measureBarcodeBoundsWith(engine, resolveForReport(o, sources) as LeafObject, dpmm);
}

/** Encode check on an already-resolved clone (the one barcodeEncodeFindingsCore
 *  hands its callback), so the report does not resolve a second time. */
export function barcodeEncodeIssueResolved(resolved: LabelObject, dpmm: number): string | null {
  if (isGroup(resolved)) return null;
  return barcodeEncodeIssueWith(engine, resolved as LeafObject, dpmm);
}

/** Runs `fn` with markers resolved against the design's bindings. */
export function withFootprintBinding<T>(
  label: Pick<LabelConfig, "secondaryClockOffset" | "tertiaryClockOffset">,
  variables: readonly Variable[],
  fn: () => T,
  sources?: TextSources,
): T {
  const prev = binding;
  binding = { variables, clock: clockCtxFromLabel(label), sources };
  try {
    return fn();
  } finally {
    binding = prev;
  }
}
