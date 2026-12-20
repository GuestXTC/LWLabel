import type { PageLabel } from "@lwlabel/core/types/LabelConfig";
import type { LabelObject } from "@lwlabel/core/types/Group";
import type { Variable } from "@lwlabel/core/types/Variable";
import type { ActiveRow } from "@lwlabel/core/lib/variableBinding";
import type { PreviewProvider } from "../store/slices/uiSlice";
import { buildPreviewZpl } from "./printPreview";
import { fetchPrinterPreview } from "./printerPreview";
import { printerFailureMessage } from "./printerQuery";
import { resolveQueryTarget, type PrintTarget } from "./printTarget";
import { labelDots, monoFromImageUrl, monoFromPrinterBitmap, RASTER_OVERSAMPLE, rasterToDataUrl, type MonoRaster } from "./labelRaster";

export interface RenderJob {
  label: PageLabel;
  objects: LabelObject[];
  variables: readonly Variable[];
  active: ActiveRow | null;
}

export interface RenderDeps {
  printTarget: PrintTarget;
  /** The canvas as drawn, at `oversample` pixels per dot. Only the current page can be captured. */
  captureCanvas: (dots: { width: number; height: number }) => Promise<Blob | null>;
}

/** The label as the renderer draws it, as the 1-bit raster a PDF page carries. */
export async function renderLabelMono(renderer: PreviewProvider, job: RenderJob, deps: RenderDeps): Promise<MonoRaster> {
  const dots = labelDots(job.label);
  if (renderer === "printer") return monoFromPrinterBitmap(await printerBitmap(job, deps), dots);
  // A canvas capture is rastered finer than the head grid and averaged down to
  // it, so every dot is decided by the ink the glyph put on it.
  const url = await captureUrl(deps, dots, RASTER_OVERSAMPLE);
  try {
    return await monoFromImageUrl(url, dots, { blockScale: RASTER_OVERSAMPLE });
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** The label as the renderer draws it, as an image URL for a print window. */
export async function renderLabelImageUrl(renderer: PreviewProvider, job: RenderJob, deps: RenderDeps): Promise<string> {
  const dots = labelDots(job.label);
  if (renderer === "none") return captureUrl(deps, dots, RASTER_OVERSAMPLE);
  const url = rasterToDataUrl(monoFromPrinterBitmap(await printerBitmap(job, deps), dots));
  if (!url) throw new Error("could not decode the printer preview");
  return url;
}

const previewZpl = (job: RenderJob): string => buildPreviewZpl(job.label, job.objects, job.variables, job.active);

async function captureUrl(
  deps: RenderDeps,
  dots: { width: number; height: number },
  oversample = 1,
): Promise<string> {
  const blob = await deps.captureCanvas(
    oversample > 1 ? { width: dots.width * oversample, height: dots.height * oversample } : dots,
  );
  if (!blob) throw new Error("could not capture the canvas");
  return URL.createObjectURL(blob);
}

async function printerBitmap(job: RenderJob, deps: RenderDeps) {
  const resolved = resolveQueryTarget(deps.printTarget);
  if ("failure" in resolved) throw new Error(printerFailureMessage(resolved.failure));
  const result = await fetchPrinterPreview(resolved.target, previewZpl(job));
  if (result.kind === "ok") return result.value;
  throw new Error(printerFailureMessage(result));
}
