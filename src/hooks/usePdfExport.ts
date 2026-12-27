import { useRef, useState, type RefObject } from "react";
import { writePdf, type PdfPage } from "@lwlabel/core/lib/pdfWriter";
import type { ImpositionRequest } from "@lwlabel/core/lib/imposition";
import { imposeLabelPages } from "../lib/impositionRaster";
import { pageLabelConfig, type Page } from "@lwlabel/core/types/Group";
import { buildActiveRow, scriptedRows, type ActiveRow } from "@lwlabel/core/lib/variableBinding";
import { pagePrintsFor, pagesForRow } from "@lwlabel/core/lib/pageConditions";
import { printStarts, recordsPerPrint } from "@lwlabel/core/lib/labelsAcross";
import { currentObjects, printDocumentOf, selectBatchInputs, useLabelStore } from "../store/labelStore";
import { currentPageLabel, selectEffectivePreviewProvider } from "../store/labelStore.selectors";
import { renderLabelMono, type RenderDeps, type RenderJob } from "../lib/labelImage";
import { PDF_FILTER, saveErrorMessage, saveFile } from "../lib/fileDialogs";
import { formatTemplate } from "../lib/formatTemplate";
import { errorMessage } from "../lib/errorMessage";
import { previewProviderLabel } from "../lib/previewProviderLabel";
import type { LabelCanvasHandle } from "../components/Canvas/LabelCanvas";
import type { Translations } from "../locales";
import { useT } from "./useT";

export type PdfExportProgress = { done: number; total: number; saving: boolean } | null;

interface ExportRun {
  t: Translations;
  deps: RenderDeps;
  cancelled: () => boolean;
  onProgress: (p: NonNullable<PdfExportProgress>) => void;
  onError: (message: string) => void;
}

/** Renders every job, then writes the one file. A failure or a cancel leaves no file behind. */
async function exportPages(jobs: RenderJob[], filename: string, run: ExportRun, imposition?: ImpositionRequest): Promise<boolean> {
  const s = useLabelStore.getState();
  const renderer = selectEffectivePreviewProvider(s);
  const rendered: PdfPage[] = [];
  for (const [i, job] of jobs.entries()) {
    if (run.cancelled()) return false;
    try {
      const raster = await renderLabelMono(renderer, job, run.deps);
      rendered.push({ widthMm: raster.width / job.label.dpmm, heightMm: raster.height / job.label.dpmm, ...raster });
    } catch (e) {
      if (!run.cancelled()) run.onError(formatTemplate(run.t.pdfExport.failedFmt, { i: String(i + 1), error: errorMessage(e) }));
      return false;
    }
    run.onProgress({ done: i + 1, total: jobs.length, saving: false });
  }
  if (run.cancelled()) return false;
  run.onProgress({ done: jobs.length, total: jobs.length, saving: true });
  const pages = imposition ? imposeLabelPages(rendered, imposition).pages : rendered;
  const pdf = writePdf(pages, { producer: "LWLabel", subject: formatTemplate(run.t.pdfExport.renderedWithFmt, { renderer: previewProviderLabel(run.t, renderer) }) });
  try {
    return await saveFile(new Blob([pdf.buffer as ArrayBuffer], { type: PDF_FILTER.mimeType }), { filename, filters: [PDF_FILTER] });
  } catch {
    run.onError(saveErrorMessage);
    return false;
  }
}

/** One PDF per export, a page per label or batch row, rendered by the preview renderer. */
export function usePdfExport(canvasRef: RefObject<LabelCanvasHandle | null>) {
  const t = useT();
  const [progress, setProgress] = useState<PdfExportProgress>(null);
  const cancelled = useRef(false);
  const running = useRef(false);
  const setUserError = useLabelStore((s) => s.setUserError);
  const clearUserError = useLabelStore((s) => s.clearUserError);

  const start = (jobs: RenderJob[], filename: string, imposition?: ImpositionRequest) => {
    if (jobs.length === 0 || running.current) return;
    running.current = true;
    cancelled.current = false;
    setProgress({ done: 0, total: jobs.length, saving: false });
    const run: ExportRun = {
      t,
      deps: {
        printTarget: useLabelStore.getState().printTarget,
        captureCanvas: async (dots) => (await canvasRef.current?.captureLabelDots(dots)) ?? null,
      },
      cancelled: () => cancelled.current,
      onProgress: setProgress,
      onError: setUserError,
    };
    void exportPages(jobs, filename, run, imposition)
      .then((wrote) => wrote && clearUserError())
      .finally(() => {
        running.current = false;
        setProgress(null);
      });
  };

  const exportPdf = (imposition?: ImpositionRequest) => {
    const s = useLabelStore.getState();
    const pages = (selectEffectivePreviewProvider(s) === "none" ? [s.pages[s.currentPageIndex]] : s.pages)
      .filter((p): p is Page => p !== undefined);
    const { variables } = printDocumentOf(s);
    const jobs = pages.flatMap((p) => {
      const label = pageLabelConfig(s.label, p);
      // 每一栏读自己那一条记录，PDF 才对得上打印。
      const active = buildActiveRow(s.dataset, s.columnMapping, label);
      // 条件模板页：当前数据记录下条件不成立的页不导出。
      if (!pagePrintsFor(p, variables, active)) return [];
      return [{ label, objects: p.objects, variables, active }];
    });
    if (jobs.length === 0) {
      if (pages.some((p) => p.printCondition !== undefined)) setUserError(t.app.pageConditionNoMatch);
      return;
    }
    start(jobs, imposition ? "label-imposed.pdf" : "label.pdf", imposition);
  };

  const exportBatchPdf = (imposition?: ImpositionRequest) => {
    const s = useLabelStore.getState();
    const rawBatch = selectBatchInputs(s);
    if (!rawBatch || selectEffectivePreviewProvider(s) === "none") return;
    const batch = s.label.scripts
      ? { ...rawBatch, dataset: scriptedRows(rawBatch.dataset, s.label.scripts) }
      : rawBatch;
    const { variables } = printDocumentOf(s);
    const conditional = s.pages.some((p) => p.printCondition !== undefined);
    let jobs: RenderJob[];
    if (conditional) {
      // 条件模板页：每条记录只导出其条件成立的页，与批量打印的页切换一致。
      jobs = [];
      for (const row of batch.dataset.rows) {
        const active: ActiveRow = { headers: batch.dataset.headers, records: [row], mapping: batch.mapping };
        for (const { page } of pagesForRow(s.pages, variables, active)) {
          jobs.push({ label: pageLabelConfig(s.label, page), objects: page.objects, variables, active });
        }
      }
      if (jobs.length === 0) {
        setUserError(t.app.pageConditionNoMatch);
        return;
      }
    } else {
      const label = currentPageLabel(s);
      const objects = currentObjects(s);
      // 一排多栏时一次打印消耗多条记录，批量页按打印起点排，不按记录逐条排。
      jobs = printStarts(batch.dataset.rows.length, recordsPerPrint(label)).map((first) => ({
        label,
        objects,
        variables,
        active: buildActiveRow({ ...batch.dataset, activeRowIndex: first }, batch.mapping, label),
      }));
    }
    start(jobs, imposition ? "label-batch-imposed.pdf" : "label-batch.pdf", imposition);
  };

  return { progress, exportPdf, exportBatchPdf, cancel: () => { cancelled.current = true; } };
}
