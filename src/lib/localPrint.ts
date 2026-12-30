import { isDesktopShell } from "./platform";
import { errorMessage } from "./errorMessage";
import { bytesToBase64 } from "./localBitmap";
import type { SerialResetState } from "@lwlabel/core/registry/serialField";

/** Mirrors the Rust LocalPrinter DTO (one OS print queue). */
export interface LocalPrinter {
  system_name: string;
  name: string;
  driver_name: string;
  port_name: string;
}

export type LocalPrintResult = { kind: "sent" } | { kind: "error"; message: string };

/** Snapshot of one post-print hook row, captured when the job is queued. */
export interface PostPrintEventSnapshot {
  record: Record<string, string>;
  variables: Record<string, string>;
  index: number;
}
export interface PostPrintSnapshot {
  source: string;
  events: PostPrintEventSnapshot[];
}
export interface SerialWritebackSnapshot {
  cfg: { enabled: boolean; url?: string; token?: string; downloadCsv?: boolean };
  groups: { fieldId: string; seed: string; serials: string[] }[];
}
/** Print bookkeeping captured at click/queue time so a delayed background job
 *  finishes against its own document's serial counters, hooks and writeback,
 *  not whatever tab happens to be open when the printer replies. */
export interface PrintBookkeepingSnapshot {
  labelTitle?: string;
  serialCounters?: Record<string, number>;
  serialResetStates?: Record<string, SerialResetState>;
  postPrint?: PostPrintSnapshot;
  serialWriteback?: SerialWritebackSnapshot;
}

/** What the print log shows next to the device: the design being printed and
 *  how many copies one send asked for. All fields optional — a resend of an old
 *  payload, or a design that was never saved, has nothing to point at. */
export interface PrintOrigin {
  fileName?: string;
  filePath?: string;
  copies?: number;
  /** Tab the send came from; used to write last-print metadata back to the
   *  right document when a queued job finishes after a tab switch. */
  documentId?: string;
  /** Frontend-only snapshot; ignored by native commands (see originArgs). */
  bookkeeping?: PrintBookkeepingSnapshot;
}

/** Tauri maps this camelCase object onto the command's `Option<PrintOrigin>`. */
export function originArgs(origin?: PrintOrigin): {
  origin: { fileName: string | null; filePath: string | null; copies: number | null } | null;
} {
  if (!origin) return { origin: null };
  return {
    origin: {
      fileName: origin.fileName ?? null,
      filePath: origin.filePath ?? null,
      copies: origin.copies ?? null,
    },
  };
}

/** Hint only (sorting/labels), never filtering: a ZDesigner/ZPL driver or a label
 *  printer's own driver name suggests raw-ZPL-capable hardware. A plain USB port
 *  is not evidence — office printers share it with label printers. */
export function isLikelyZebra(p: LocalPrinter): boolean {
  const d = p.driver_name.toLowerCase();
  return d.includes("zdesigner") || d.includes("zpl") || d.includes("zebra");
}

/** 打印机分类（二次开发新增）：标签打印机 vs 其它打印机。
 *  只影响列表分组与提示，不改变发送方式——标签机走原始 ZPL，其它打印机走系统队列。 */
export type PrinterKind = "label" | "other";

const LABEL_VENDORS = [
  "zdesigner", "zebra", "zpl", "epl", "tsc", "godex", "argox", "sato", "datamax", "intermec",
  "citizen", "cab ", "gainscha", "xprinter", "hprt", "deli", "brother ql", "brother td", "brother rj",
  "标签", "label", "barcode", "条码",
];

export function printerKind(p: LocalPrinter): PrinterKind {
  if (isLikelyZebra(p)) return "label";
  const d = `${p.driver_name} ${p.name}`.toLowerCase();
  if (LABEL_VENDORS.some((v) => d.includes(v))) return "label";
  // 直通端口（RAW / 9100）通常是标签机的网络队列，但仍以驱动名为准，端口只作旁证。
  return p.port_name.toUpperCase().startsWith("RAW") ? "label" : "other";
}

/** Desktop shell only: enumerates OS print queues via the Rust command; the web
 *  build has no spooler access, so it returns nothing. */
export async function listLocalPrinters(): Promise<LocalPrinter[]> {
  if (!isDesktopShell) return [];
  const { invoke } = await import("@tauri-apps/api/core");
  const printers = await invoke<LocalPrinter[]>("list_printers");
  // Likely-Zebra first, then by name (no OS-default: an office printer is a
  // worse pick than the label printer for this app).
  return [...printers].sort(
    (a, b) => Number(printerKind(b) === "label") - Number(printerKind(a) === "label") || a.name.localeCompare(b.name),
  );
}

export async function sendZplLocal(
  systemName: string,
  zpl: string,
  origin?: PrintOrigin,
): Promise<LocalPrintResult> {
  const { invoke } = await import("@tauri-apps/api/core");
  try {
    await invoke("send_zpl_local", { printer: systemName, zpl, ...originArgs(origin) });
    return { kind: "sent" };
  } catch (e) {
    return { kind: "error", message: errorMessage(e) };
  }
}

/** 字节流直发（TSPL 的 BITMAP 数据段是二进制，字符串通道传不了，走 base64）。 */
export async function sendRawLocal(
  systemName: string,
  bytes: Uint8Array,
  origin?: PrintOrigin,
): Promise<LocalPrintResult> {
  const { invoke } = await import("@tauri-apps/api/core");
  let dataB64: string;
  try {
    const chunks: string[] = [];
    // 逐块转，避免 112 KB 一次性 spread 爆栈。
    const CHUNK = 0x8000;
    for (let i = 0; i < bytes.length; i += CHUNK) {
      chunks.push(String.fromCharCode(...bytes.subarray(i, i + CHUNK)));
    }
    dataB64 = btoa(chunks.join(""));
  } catch (e) {
    return { kind: "error", message: errorMessage(e) };
  }
  try {
    await invoke("send_raw_local", { printer: systemName, dataB64, ...originArgs(origin) });
    return { kind: "sent" };
  } catch (e) {
    return { kind: "error", message: errorMessage(e) };
  }
}

/** GDI channel: a 1-bit DIB body the shell blits through the vendor driver. */
export async function sendGdiLocal(
  systemName: string,
  bits: Uint8Array,
  width: number,
  height: number,
  dpi: number,
  origin?: PrintOrigin,
): Promise<LocalPrintResult> {
  const { invoke } = await import("@tauri-apps/api/core");
  let bitsB64: string;
  try {
    bitsB64 = bytesToBase64(bits);
  } catch (e) {
    return { kind: "error", message: errorMessage(e) };
  }
  try {
    await invoke("print_gdi_bitmap", { printer: systemName, bitsB64, width, height, dpi, ...originArgs(origin) });
    return { kind: "sent" };
  } catch (e) {
    return { kind: "error", message: errorMessage(e) };
  }
}
