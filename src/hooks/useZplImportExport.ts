import { useState, type RefObject } from "react";
import { finishZplExport } from "../lib/exportZpl";
import {
  currentObjects,
  printDocumentOf,
  selectCanBatchExport,
  useLabelStore,
} from "../store/labelStore";
import { generateMultiPageZPL } from "@lwlabel/core/lib/zplGenerator";
import { sendPrintZpl, sendZpl } from "../lib/sendZpl";
import { printCopiesOf } from "../lib/printCopies";
import { generateSetupScript, setupFormatBlocks } from "../lib/zplSetupScript";
import { printErrorMessage, printLabel, printReplaced } from "../lib/printSheet";
import { saveTextFile, saveErrorMessage, ZPL_SAVE_FILTERS } from "../lib/fileDialogs";
import { saveLabelImage } from "../lib/saveLabelImage";
import { currentPageLabel } from "../store/labelStore.selectors";
import { buildActiveRow } from "@lwlabel/core/lib/variableBinding";
import { pagePrintsFor } from "@lwlabel/core/lib/pageConditions";
import { pageLabelConfig, type Page } from "@lwlabel/core/types/Group";
import { useT } from "./useT";
import { renderLabelImageUrl, renderLabelMono } from "../lib/labelImage";
import { tsplFromMono } from "../lib/tspl";
import { dotsAt, packDibRows, scaleMono } from "../lib/localBitmap";
import { sendGdiLocal, type PrintOrigin } from "../lib/localPrint";
import { currentPrintOrigin } from "../lib/printOrigin";
import { printQueue } from "../lib/printQueue";
import { noteRawPrintSuccess, recordPrintBookkeeping } from "../lib/printSuccess";
import { pickChannel, resolvePrinterProfile, type LocalChannel } from "../lib/printChannel";
import { dpmmForDpi } from "../lib/printDpi";
import { applyZplOffset, getPrinterOverride, localPrinterOverrideKey, mmToDotsAtDpi, shiftMono } from "../lib/printerOverrides";
import { errorMessage } from "../lib/errorMessage";
import type { LabelCanvasHandle } from "../components/Canvas/LabelCanvas";
import { deriveTsplMediaOptions } from "@lwlabel/core/lib/audit155/printerMedia";

/** Runs after the canvas has drawn the page switched into view; frame-less test hosts fall back to a task. */
function afterNextPaint(run: () => void): void {
  if (typeof requestAnimationFrame === "function") requestAnimationFrame(() => requestAnimationFrame(run));
  else setTimeout(run, 0);
}

export function useZplImportExport(canvasRef: RefObject<LabelCanvasHandle | null>) {
  const t = useT();
  // Reactive: only what the UI rendering needs (menu enable +
  // label-count text). Event handlers below all read a fresh
  // snapshot via `useLabelStore.getState()` so generator inputs
  // come from the same point in time and the hook doesn't re-
  // render on every label / page / variable edit.
  const canBatchExport = useLabelStore(selectCanBatchExport);
  const batchRowCount = useLabelStore((s) => s.dataset?.rows.length ?? 0);
  // In the store, so PrinterSettingsModal can open the dialog on the setup script without prop-drilling.
  const outputSource = useLabelStore((s) => s.outputSource);
  const openOutputStore = useLabelStore((s) => s.openOutput);
  const closeOutput = useLabelStore((s) => s.closeOutput);

  const setUserError = useLabelStore((s) => s.setUserError);
  const clearUserError = useLabelStore((s) => s.clearUserError);
  const [showZplImport, setShowZplImport] = useState(false);

  const handleDownload = () => {
    const s = useLabelStore.getState();
    const { variables, pages } = printDocumentOf(s);
    const zpl = finishZplExport(generateMultiPageZPL(s.label, pages, variables));
    void saveTextFile(zpl, { filename: "label.zpl", filters: ZPL_SAVE_FILTERS })
      .then((wrote) => wrote && clearUserError())
      .catch(() => setUserError(saveErrorMessage));
  };

  const handleExportBatch = () => {
    const s = useLabelStore.getState();
    if (!selectCanBatchExport(s)) return;
    void saveTextFile(sendZpl(s), { filename: "label-batch.zpl", filters: ZPL_SAVE_FILTERS })
      .then((wrote) => wrote && clearUserError())
      .catch(() => setUserError(saveErrorMessage));
  };

  // The canvas capture the context menu saves, so both image exports hold the same pixels.
  // Conditional template pages: PNG covers the active data row, so if the current page is skipped
  // for that record, switch to the first page whose condition holds before capturing it.
  const handleExportPng = () => {
    const s = useLabelStore.getState();
    const { variables } = printDocumentOf(s);
    const activeOf = (page: Page) => buildActiveRow(s.dataset, s.columnMapping, pageLabelConfig(s.label, page));
    const current = s.pages[s.currentPageIndex];
    let target = current && pagePrintsFor(current, variables, activeOf(current)) ? s.currentPageIndex : -1;
    if (target === -1) {
      target = s.pages.findIndex((page) => pagePrintsFor(page, variables, activeOf(page)));
    }
    if (target === -1) {
      setUserError(t.app.pageConditionNoMatch);
      return;
    }
    const save = () => {
      clearUserError();
      void saveLabelImage(canvasRef.current?.captureLabel() ?? Promise.resolve(null), "label.png");
    };
    if (target !== s.currentPageIndex) {
      s.setCurrentPage(target);
      afterNextPaint(save);
    } else {
      save();
    }
  };

  // Prints the current page as the canvas draws it, with the active row substituted.
  // 打印一律抓画布：打印机回读会拿 ZPL 重新排版，内置字模没有汉字，中文会乱码或消失。
  const handlePrint = async () => {
    const renderer = "none" as const;
    // 点击瞬间冻结标签与打印快照；渲染耗时期间用户改份数/切标签都不影响本次打印。
    const origin = currentPrintOrigin();
    const rendererState = useLabelStore.getState();
    const page = currentPageLabel(rendererState);
    const objects = currentObjects(rendererState);
    const variables = printDocumentOf(rendererState).variables;
    const activeRow = buildActiveRow(rendererState.dataset, rendererState.columnMapping, page);
    const printTarget = rendererState.printTarget;
    // Two stages with two kinds of failure: the renderer may be out of reach, or no print may start.
    let image: string;
    try {
      const job = { label: page, objects, variables, active: activeRow };
      image = await renderLabelImageUrl(renderer, job, {
        printTarget,
        captureCanvas: async (dots) => (await canvasRef.current?.captureLabelDots(dots)) ?? null,
      });
    } catch (e) {
      setUserError(errorMessage(e));
      return;
    }
    const copies = origin.copies ?? printCopiesOf(page);
    try {
      await printLabel(image, { widthMm: page.widthMm, heightMm: page.heightMm }, copies);
      recordPrintBookkeeping(origin, { printer: "system" });
      clearUserError();
    } catch (e) {
      if (e !== printReplaced) setUserError(printErrorMessage);
    }
  };

  // TSPL 直发（二次开发）：QR-588 等 TSPL 标签机不认 ZPL。按目标机型档案的
  // 真实打印头 DPI 渲染 1-bit 位图（无档案时回退 203dpi），再发 TSPL 原始流，
  // 避免 300/600dpi 机器上尺寸缩小或被二次缩放。几何与中文都按所见打印。
  const handlePrintTspl = async (printerSystemName: string, preCapturedOrigin?: PrintOrigin) => {
    const s = useLabelStore.getState();
    const origin = preCapturedOrigin ?? currentPrintOrigin();
    const resolution = await resolvePrinterProfile(printerSystemName);
    const reportedDpi = resolution.profile?.dpi?.[0] ?? 203;
    const dpmm = dpmmForDpi(reportedDpi);
    const label = { ...currentPageLabel(s), dpmm };
    const job = { label, objects: currentObjects(s), variables: printDocumentOf(s).variables, active: buildActiveRow(s.dataset, s.columnMapping, label) };
    const raster = await renderLabelMono("none", job, {
      printTarget: s.printTarget,
      captureCanvas: async (dots) => (await canvasRef.current?.captureLabelDots(dots)) ?? null,
    });
    const override = getPrinterOverride(localPrinterOverrideKey(printerSystemName));
    // Offsets are shifted on the same dpmm grid the raster was rendered on
    // (e.g. 12 dpmm = 304.8 dpi for a 300 dpi head), not the rounded dpi.
    const rasterDpi = label.dpmm * 25.4;
    const shifted = shiftMono(raster, mmToDotsAtDpi(override.offsetXMm, rasterDpi), mmToDotsAtDpi(override.offsetYMm, rasterDpi));
    const script = tsplFromMono(shifted, {
      widthMm: label.widthMm,
      heightMm: label.heightMm,
      copies: origin.copies ?? printCopiesOf(s.label),
      density: override.density,
      ...deriveTsplMediaOptions(label),
    });
    printQueue.enqueue({
      title: `TSPL ${label.widthMm}×${label.heightMm} mm @ ${Math.round(reportedDpi)} dpi`,
      printer: printerSystemName,
      kind: "raw",
      payload: script,
      source: origin,
      format: "tspl",
    });
  };

  // GDI 通道（T4.4）：按目标打印机 dpi 画成 1-bit 位图，行按 4 字节对齐后交给
  // Windows 驱动。用于只认驱动位图、不认原始指令流的队列（如 Brother QL 系列）。
  const handlePrintGdi = async (printerSystemName: string, dpi: number, preCapturedOrigin?: PrintOrigin) => {
    const origin = preCapturedOrigin ?? currentPrintOrigin();
    const s = useLabelStore.getState();
    const page = currentPageLabel(s);
    const label = { ...page, dpmm: dpi / 25.4 };
    const job = {
      label,
      objects: currentObjects(s),
      variables: printDocumentOf(s).variables,
      active: buildActiveRow(s.dataset, s.columnMapping, label),
    };
    const raster = await renderLabelMono("none", job, {
      printTarget: s.printTarget,
      captureCanvas: async (dots) => (await canvasRef.current?.captureLabelDots(dots)) ?? null,
    });
    const override = getPrinterOverride(localPrinterOverrideKey(printerSystemName));
    const shifted = shiftMono(raster, mmToDotsAtDpi(override.offsetXMm, dpi), mmToDotsAtDpi(override.offsetYMm, dpi));
    const dots = dotsAt(dpi, page.widthMm, page.heightMm);
    const packed = packDibRows(scaleMono(shifted, dots.width, dots.height));
    const result = await sendGdiLocal(printerSystemName, packed, dots.width, dots.height, dpi, origin);
    if (result.kind === "error") throw new Error(result.message);
    // Keep the exact DIB bits (raw history) and record full bookkeeping on the originating label.
    noteRawPrintSuccess({
      title: `GDI ${page.widthMm}×${page.heightMm} mm @ ${dpi} dpi`,
      printer: printerSystemName,
      payload: packed,
      format: "gdi",
      bitmap: { width: dots.width, height: dots.height, dpi },
      source: origin,
    });
  };

  // T4.6 通道分派：手动选择优先，auto 由设备能力表决定。
  // native → ZPL 文本走现有路径；raw → TSPL 位图直发或原始字节；gdi → 驱动位图。
  const handlePrintChannel = async (printerSystemName: string, asked: LocalChannel, profileId: string): Promise<"queued" | "sent"> => {
    const origin = currentPrintOrigin();
    const zplSnapshot = currentZpl();
    const resolution = await resolvePrinterProfile(printerSystemName, profileId || undefined);
    const channel = pickChannel(asked, resolution.channel);
    const override = getPrinterOverride(localPrinterOverrideKey(printerSystemName));
    const dpi = resolution.profile?.dpi?.[0] ?? 203;
    const applyOffset = (zpl: string): string =>
      applyZplOffset(zpl, mmToDotsAtDpi(override.offsetXMm, dpi), mmToDotsAtDpi(override.offsetYMm, dpi));
    if (channel === "gdi") {
      await handlePrintGdi(printerSystemName, resolution.profile?.dpi?.[0] ?? 203, origin);
      return "sent";
    }
    // ZPL 文本与原始字节都只带一个快照，交给本机队列串行发送：点一下即入队，
    // 后面的编辑不会改变已排队作业的内容；队列在后台逐个发送，失败不阻塞后续作业。
    const page = currentPageLabel(useLabelStore.getState());
    const title = `${page.widthMm}×${page.heightMm} mm`;
    if (channel === "raw") {
      const pdl = resolution.profile?.pdl ?? [];
      if (pdl.includes("tspl")) {
        await handlePrintTspl(printerSystemName, origin);
        return "queued";
      }
      printQueue.enqueue({
        title,
        printer: printerSystemName,
        kind: "raw",
        payload: new TextEncoder().encode(applyOffset(zplSnapshot)),
        source: origin,
        format: "raw",
      });
      return "queued";
    }
    printQueue.enqueue({
      title,
      printer: printerSystemName,
      kind: "zpl",
      payload: applyOffset(zplSnapshot),
      source: origin,
    });
    return "queued";
  };

  // The setup script captures `now` at the click, so a live clock stays right.
  const currentZpl = () => {
    const s = useLabelStore.getState();
    if (outputSource === 'setupScript') {
      return generateSetupScript(s.printerProfile, setupFormatBlocks(s.label, s.pages, s.variables));
    }
    return sendPrintZpl(s);
  };

  return {
    showZplImport,
    openZplImport: () => setShowZplImport(true),
    closeZplImport: () => setShowZplImport(false),
    outputSource,
    openOutput: () => openOutputStore('label'),
    closeOutput,
    currentZpl,
    handleDownload,
    handleExportBatch,
    canBatchExport,
    batchRowCount,
    handlePrint,
    handlePrintTspl,
    handlePrintGdi,
    handlePrintChannel,
    handleExportPng,
  };
}
