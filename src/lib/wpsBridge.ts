import { flushSync } from "react-dom";
import { buildActiveRow } from "@lwlabel/core/lib/variableBinding";
import { parseDesignFile } from "@lwlabel/core/lib/designFile";
import { isExpressionVariable } from "@lwlabel/core/types/Variable";
import type { JsonDatasetSource } from "@lwlabel/core/types/DataSource";
import type { RefObject } from "react";
import type { LabelCanvasHandle } from "../components/Canvas/LabelCanvas";
import { currentPageLabel } from "../store/labelStore.selectors";
import { currentObjects, printDocumentOf, useLabelStore } from "../store/labelStore";
import { closeDocument, getDocuments, openDocument, switchDocument } from "./documentTabs";
import { errorMessage } from "./errorMessage";
import { renderLabelMono } from "./labelImage";
import { dotsAt, packDibRows, scaleMono } from "./localBitmap";
import { readLocalTemplate, readStoredLocalTemplateDir } from "./localTemplateApi";
import { listLocalPrinters, sendGdiLocal, type LocalPrinter } from "./localPrint";
import { openLabelFileText } from "./openLabelFile";
import { isDesktopShell } from "./platform";
import { pickChannel, resolvePrinterProfile } from "./printChannel";
import { dpmmForDpi } from "./printDpi";
import { currentPrintOrigin } from "./printOrigin";
import { printQueue } from "./printQueue";
import {
  applyZplOffset,
  getPrinterOverride,
  localPrinterOverrideKey,
  mmToDotsAtDpi,
  shiftMono,
} from "./printerOverrides";
import { sendPrintZpl } from "./sendZpl";
import { tsplFromMono } from "./tspl";
import { autoBindings, normalizeWpsTable, templateSummary, type WpsTemplateSummary } from "./wpsMapping";

/**
 * Bridge between the WPS task pane and this app. The Rust side (`src-tauri/src/wps.rs`)
 * forwards every add-in request as a `wps://request` event; this module answers
 * it from the webview, where the template folder, the printer channel table and
 * the print queue live.
 *
 * Printing follows the same route as the Output dialog: the template is opened
 * as a temporary document tab with the selection loaded as its dataset, the
 * bytes are produced by the same channel code (ZPL text, TSPL bitmap, GDI
 * raster) and sent through the app's print queue, then the tab is closed and
 * the previously active document restored.
 */

export interface WpsPrintRequest {
  /** Relative path inside the local template folder, as listed by /v1/templates. */
  template: string;
  /** Header row of the selection (first selected row). */
  columns: string[];
  /** Data rows, cells aligned with `columns`. */
  rows: string[][];
  /** OS print queue `system_name`. */
  printer: string;
  copies?: number;
  /** Optional overrides keyed by variable id or variable name → column header. */
  bindings?: Record<string, string>;
  /** Display label of the source range, e.g. "WPS 表格 · Sheet1!A1:D20". */
  source?: string;
}

export interface WpsReply {
  status: number;
  body: Record<string, unknown>;
}

export interface WpsBridgeDeps {
  canvasRef: RefObject<LabelCanvasHandle | null>;
}

const MAX_COPIES = 999;
const JOB_TIMEOUT_MS = 120_000;

const fail = (status: number, code: string, error: string): WpsReply => ({
  status,
  body: { ok: false, code, error },
});

const ok = (body: Record<string, unknown>): WpsReply => ({ status: 200, body: { ok: true, ...body } });

export async function wpsListPrinters(): Promise<WpsReply> {
  if (!isDesktopShell) return fail(501, "web", "仅桌面版 LWLabel 提供 WPS 桥接");
  try {
    const printers: LocalPrinter[] = await listLocalPrinters();
    return ok({
      printers: printers.map((p) => ({
        id: p.system_name,
        name: p.name,
        driver: p.driver_name,
        port: p.port_name,
      })),
    });
  } catch (e) {
    return fail(500, "printers_failed", `读取打印机列表失败：${errorMessage(e)}`);
  }
}

export async function wpsListTemplates(): Promise<WpsReply> {
  if (!isDesktopShell) return fail(501, "web", "仅桌面版 LWLabel 提供 WPS 桥接");
  const dir = readStoredLocalTemplateDir();
  if (!dir) {
    return fail(409, "no_template_dir", "尚未在 LWLabel 的「模板库 → 本地模板」中选择模板目录");
  }
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    const files = await invoke<{ path: string; text: string; modifiedMs?: number | null }[]>("list_local_templates", {
      dir,
    });
    const templates: WpsTemplateSummary[] = files
      .map((file) => templateSummary(file.path, file.text, file.modifiedMs ?? null))
      .sort((a, b) => a.folder.localeCompare(b.folder) || a.name.localeCompare(b.name));
    return ok({ dir, templates });
  } catch (e) {
    return fail(500, "template_dir_failed", `读取模板目录失败：${errorMessage(e)}`);
  }
}

function waitForQueueJob(jobId: string): Promise<{ ok: true } | { ok: false; error: string }> {
  return new Promise((resolve) => {
    let settled = false;
    const finish = (result: { ok: true } | { ok: false; error: string }) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      off();
      resolve(result);
    };
    const check = () => {
      const job = printQueue.getSnapshot().find((j) => j.id === jobId);
      if (!job) return finish({ ok: false, error: "打印任务已不在队列中" });
      if (job.status === "done") return finish({ ok: true });
      if (job.status === "failed") return finish({ ok: false, error: job.error || "打印机返回错误" });
    };
    const timer = setTimeout(
      () => finish({ ok: false, error: "等待打印超时：打印队列可能已暂停，请到 LWLabel 查看打印队列" }),
      JOB_TIMEOUT_MS,
    );
    const off = printQueue.subscribe(check);
    check();
  });
}

interface ChannelOutcome {
  ok: boolean;
  error?: string;
  channel?: string;
  sent?: number;
}

/**
 * Sends the active temporary document through the same channel decision the
 * Output dialog uses. `rows` copies are produced per record: the ZPL path
 * carries ^PQ, TSPL carries PRINT copies and GDI repeats the raster.
 */
async function sendActiveDocument(deps: WpsBridgeDeps, printer: string, copies: number, rows: number): Promise<ChannelOutcome> {
  const resolution = await resolvePrinterProfile(printer);
  const channel = pickChannel("auto", resolution.channel);
  const override = getPrinterOverride(localPrinterOverrideKey(printer));
  const dpi = resolution.profile?.dpi?.[0] ?? 203;
  const offsetX = mmToDotsAtDpi(override.offsetXMm ?? 0, dpi);
  const offsetY = mmToDotsAtDpi(override.offsetYMm ?? 0, dpi);
  const origin = currentPrintOrigin();
  const wasPaused = printQueue.getPaused();
  const settleQueue = () => {
    // A failed job pauses the queue (pauseOnFailure); release the pause this
    // job caused so later jobs — the user's own included — are not stranded.
    if (!wasPaused && printQueue.getPaused()) printQueue.resume();
  };

  const sendQueued = async (title: string, kind: "zpl" | "raw", payload: string | Uint8Array): Promise<{ ok: boolean; error?: string }> => {
    const id = printQueue.enqueue({ title, printer, kind, payload, source: { ...origin, copies } });
    const outcome = await waitForQueueJob(id);
    if (!outcome.ok) settleQueue();
    return outcome;
  };

  // GDI: the vendor driver receives a 1-bit raster per label; copies repeat it.
  if (channel === "gdi") {
    const s = useLabelStore.getState();
    const page = currentPageLabel(s);
    const label = { ...page, dpmm: dpi / 25.4 };
    const job = {
      label,
      objects: currentObjects(s),
      variables: printDocumentOf(s).variables,
      active: buildActiveRow(s.dataset, s.columnMapping, label),
    };
    const dots = dotsAt(dpi, page.widthMm, page.heightMm);
    for (let r = 0; r < rows; r += 1) {
      setActiveRow(r);
      try {
        const raster = await renderLabelMono(
          "none",
          { ...job, active: buildActiveRow(useLabelStore.getState().dataset, useLabelStore.getState().columnMapping, label) },
          {
            printTarget: s.printTarget,
            captureCanvas: async (grid) => (await deps.canvasRef.current?.captureLabelDots(grid)) ?? null,
          },
        );
        const shifted = shiftMono(raster, offsetX, offsetY);
        const packed = packDibRows(scaleMono(shifted, dots.width, dots.height));
        // Rust/GDI repeats the page `copies` times inside one job; do not loop here as well.
        const result = await sendGdiLocal(printer, packed, dots.width, dots.height, dpi, { ...origin, copies });
        if (result.kind === "error") {
          return { ok: false, error: `第 ${r + 1} 行：${result.message}`, channel };
        }
      } catch (e) {
        return { ok: false, error: `第 ${r + 1} 行：${errorMessage(e)}`, channel };
      }
    }
    return { ok: true, channel, sent: rows };
  }

  const pdl = resolution.profile?.pdl ?? [];
  // TSPL (QR-588 and other TSC-family printers): one 1-bit BITMAP per record,
  // rendered from the canvas exactly like the Output dialog's TSPL send.
  if (channel === "raw" && pdl.includes("tspl")) {
    const s = useLabelStore.getState();
    const page = currentPageLabel(s);
    const dpmm = dpmmForDpi(dpi);
    const label = { ...page, dpmm };
    const rasterDpi = label.dpmm * 25.4;
    const dx = mmToDotsAtDpi(override.offsetXMm ?? 0, rasterDpi);
    const dy = mmToDotsAtDpi(override.offsetYMm ?? 0, rasterDpi);
    for (let r = 0; r < rows; r += 1) {
      setActiveRow(r);
      try {
        const state = useLabelStore.getState();
        const raster = await renderLabelMono(
          "none",
          {
            label,
            objects: currentObjects(state),
            variables: printDocumentOf(state).variables,
            active: buildActiveRow(state.dataset, state.columnMapping, label),
          },
          {
            printTarget: state.printTarget,
            captureCanvas: async (grid) => (await deps.canvasRef.current?.captureLabelDots(grid)) ?? null,
          },
        );
        const script = tsplFromMono(shiftMono(raster, dx, dy), {
          widthMm: label.widthMm,
          heightMm: label.heightMm,
          copies,
          density: override.density,
        });
        const outcome = await sendQueued(`TSPL ${label.widthMm}×${label.heightMm} mm @ ${Math.round(dpi)} dpi`, "raw", script);
        if (!outcome.ok) return { ok: false, error: `第 ${r + 1} 行：${outcome.error}`, channel };
      } catch (e) {
        return { ok: false, error: `第 ${r + 1} 行：${errorMessage(e)}`, channel };
      }
    }
    return { ok: true, channel, sent: rows };
  }

  // ZPL text: one batch job carrying every record (native ZPL or raw bytes for
  // a pass-through queue). Copies ride on the label's ^PQ.
  const state = useLabelStore.getState();
  useLabelStore.setState({ label: { ...state.label, printQuantity: copies } });
  try {
    const page = currentPageLabel(useLabelStore.getState());
    const zpl = applyZplOffset(sendPrintZpl(useLabelStore.getState()), offsetX, offsetY);
    const payload = channel === "raw" ? new TextEncoder().encode(zpl) : zpl;
    const outcome = await sendQueued(`${page.widthMm}×${page.heightMm} mm × ${rows}`, channel === "raw" ? "raw" : "zpl", payload);
    return outcome.ok ? { ok: true, channel, sent: rows } : { ok: false, error: outcome.error, channel };
  } catch (e) {
    return { ok: false, error: errorMessage(e), channel };
  }
}

/** Moves the previewed record of the temporary document and flushes React so
 *  the canvas capture reads the new row. */
function setActiveRow(index: number): void {
  flushSync(() => {
    useLabelStore.setState((s) => (s.dataset ? { dataset: { ...s.dataset, activeRowIndex: index } } : {}));
  });
}

export interface WpsPrintOutcome {
  sent: number;
  copies: number;
  channel: string;
  labels: number;
}

/**
 * Runs one WPS print job end to end. Never throws for expected failures: the
 * caller turns the outcome into a JSON reply for the add-in.
 */
export async function wpsPrintJob(req: WpsPrintRequest, deps: WpsBridgeDeps): Promise<{ ok: true; result: WpsPrintOutcome } | { ok: false; code: string; error: string }> {
  if (!req || typeof req.template !== "string" || !req.template.trim()) {
    return { ok: false, code: "bad_request", error: "缺少模板" };
  }
  if (!req.printer || !req.printer.trim()) {
    return { ok: false, code: "bad_request", error: "缺少目标打印机" };
  }
  if (!isDesktopShell) return { ok: false, code: "web", error: "仅桌面版 LWLabel 提供 WPS 桥接" };
  const { headers, rows } = normalizeWpsTable(Array.isArray(req.columns) ? req.columns : [], Array.isArray(req.rows) ? req.rows : []);
  if (rows.length === 0) {
    return { ok: false, code: "no_rows", error: "选区没有可打印的数据行" };
  }
  const copies = Math.min(MAX_COPIES, Math.max(1, Math.round(Number(req.copies) || 1)));
  const dir = readStoredLocalTemplateDir();
  if (!dir) {
    return { ok: false, code: "no_template_dir", error: "尚未在 LWLabel 的「模板库 → 本地模板」中选择模板目录" };
  }
  let text: string;
  try {
    text = await readLocalTemplate(dir, req.template);
  } catch (e) {
    return { ok: false, code: "template_read_failed", error: `读取模板失败：${errorMessage(e)}` };
  }
  const parsed = parseDesignFile(text);
  if (!parsed.ok) {
    return { ok: false, code: "invalid_template", error: "所选文件不是有效的 LWLabel 模板" };
  }

  const before = getDocuments();
  const prevActive = before.activeId;
  const errBefore = useLabelStore.getState().userError;
  openDocument(`WPS·${req.template.split("/").pop() || "模板"}`, openLabelFileText, text);
  const after = getDocuments();
  const tempId = after.activeId;
  if (after.tabs.length !== before.tabs.length + 1 || !tempId || tempId === prevActive) {
    const err = useLabelStore.getState().userError;
    return {
      ok: false,
      code: "open_failed",
      error: err && err !== errBefore ? errorMessage(err) : "无法在 LWLabel 中载入模板",
    };
  }

  try {
    const st = useLabelStore.getState();
    const source: JsonDatasetSource = {
      kind: "json",
      filename: req.source?.trim() || "WPS 表格",
      importedAt: new Date().toISOString(),
      format: "json",
      rowCount: rows.length,
    };
    // loadDataset bumps the context epoch and resets the row selection; the
    // mapping and cleared print-time answers belong to the same load.
    st.loadDataset({ headers, rows, source });
    const bindings = autoBindings(useLabelStore.getState().variables, headers, req.bindings ?? null);
    useLabelStore.getState().setColumnMapping({ bindings, headerSnapshot: headers });
    useLabelStore.setState({ typedValues: {}, runtimeAnswers: null, datasetRowSelection: null });
    // A template without printable variables (static content) needs no binding;
    // one that has them must receive at least one column, or it would silently
    // print every label with the template's default values.
    const hasPrintableVariables = parsed.value.variables.some((v) => !isExpressionVariable(v));
    if (hasPrintableVariables && Object.keys(bindings).length === 0) {
      return {
        ok: false,
        code: "no_binding",
        error: "没有字段绑定成功：请把模板变量与表格列对应起来",
      };
    }
    if (!deps.canvasRef.current) {
      return { ok: false, code: "canvas_not_ready", error: "LWLabel 画布尚未就绪，请让 LWLabel 窗口保持打开后重试" };
    }
    const outcome = await sendActiveDocument(deps, req.printer.trim(), copies, rows.length);
    if (!outcome.ok) return { ok: false, code: "print_failed", error: outcome.error ?? "打印失败" };
    const sent = outcome.sent ?? rows.length;
    return { ok: true, result: { sent, copies, channel: outcome.channel ?? "auto", labels: sent * copies } };
  } catch (e) {
    return { ok: false, code: "print_failed", error: errorMessage(e) };
  } finally {
    restoreDocument(tempId, prevActive);
  }
}

function restoreDocument(tempId: string, prevActive: string): void {
  try {
    closeDocument(tempId, () => true);
    const docs = getDocuments();
    if (prevActive && docs.activeId !== prevActive && docs.tabs.some((tab) => tab.id === prevActive)) {
      switchDocument(prevActive);
    }
  } catch {
    // Restoring is best-effort; a failure must not swallow the print result.
  }
}

/** Serialises jobs: a WPS print swaps the active document, so two jobs must
 *  never overlap on the canvas. */
let running: Promise<unknown> = Promise.resolve();

function serialised<T>(work: () => Promise<T>): Promise<T> {
  const next = running.then(work, work);
  running = next.catch(() => undefined);
  return next;
}

/**
 * Entry point for one request forwarded by the Rust bridge. `raw` is the JSON
 * text `{ id, method, path, body }` carried by the `wps://request` event.
 */
export async function handleWpsRequest(raw: string, deps: WpsBridgeDeps): Promise<WpsReply> {
  let payload: { method?: unknown; path?: unknown; body?: unknown };
  try {
    payload = JSON.parse(raw) as typeof payload;
  } catch {
    return fail(400, "bad_request", "无效请求");
  }
  const method = String(payload.method ?? "").toUpperCase();
  const path = String(payload.path ?? "");
  if (method === "GET" && path === "/v1/printers") return wpsListPrinters();
  if (method === "GET" && path === "/v1/templates") return wpsListTemplates();
  if (method === "POST" && path === "/v1/print") {
    let job: WpsPrintRequest;
    try {
      job = JSON.parse(String(payload.body ?? "")) as WpsPrintRequest;
    } catch {
      return fail(400, "bad_request", "打印参数不是有效的 JSON");
    }
    const outcome = await serialised(() => wpsPrintJob(job, deps));
    if (!outcome.ok) return fail(outcome.code === "bad_request" ? 400 : 422, outcome.code, outcome.error);
    return ok({ ...outcome.result });
  }
  return fail(404, "not_found", "未知接口");
}