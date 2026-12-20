import type { LabelObject } from "@lwlabel/core/types/Group";
import type { ObjectChanges } from "@lwlabel/core/types/LabelObject";
import { anchorRepin as coreAnchorRepin, type BarcodeFootprint } from "@lwlabel/core/lib/anchorRepin";
import type { PageLabel } from "@lwlabel/core/types/LabelConfig";
import type { Variable } from "@lwlabel/core/types/Variable";
import type { TextSources } from "@lwlabel/core/lib/textSource";

/** The page and variables a probe measures under when they differ from the canvas's. */
export interface ProbeCtx {
  label: PageLabel;
  variables: readonly Variable[];
  sources?: TextSources;
}

type BarcodeWidthProber = (obj: LabelObject, ctx?: ProbeCtx) => BarcodeFootprint | null;

/** Probe resolving variable DEFAULTS, the same source the sidecar uses, so a preview toggle cannot move the persisted x.
 *  Null in node tests, where re-pinning is simply off. */
let prober: BarcodeWidthProber | null = null;

export function registerBarcodeWidthProber(p: BarcodeWidthProber | null): void {
  prober = p;
}

/** Clears only if `p` is still active, so a stale unmount cleanup can't null
 *  a successor registration. */
export function unregisterBarcodeWidthProber(p: BarcodeWidthProber): void {
  if (prober === p) prober = null;
}

export function probeBarcodeFootprint(obj: LabelObject, ctx?: ProbeCtx): BarcodeFootprint | null {
  return prober ? prober(obj, ctx) : null;
}

/** Store-side repin: the shared rule bound to the canvas prober (preview
 *  binding), see the core function for the contract. */
export function anchorRepin(obj: LabelObject, changes: ObjectChanges, next: LabelObject): LabelObject {
  return coreAnchorRepin(obj, changes, next, probeBarcodeFootprint);
}
