import { isDesktopShell } from "./platform";
import { saveTextFile } from "./fileDialogs";

/** Mirrors the Rust PrintLogEntry (camelCase over IPC). */
export interface PrintLogEntry {
  ts: number;
  transport: "tcp" | "local" | string;
  /** `host:port` for tcp, the queue's system name for local. */
  target: string;
  bytes: number;
  result: "sent" | "refused" | "unreachable" | "error" | string;
  attempts: number;
  durationMs: number;
  /** `native` | `raw` | `gdi`: which device channel carried this send. Absent on rows from before v0.11. */
  channel?: string;
  /** The design's tab name / saved path, snapped when the send started. Absent on
   *  unsaved designs, payload-only resends, and rows from before v0.12.39. */
  fileName?: string;
  filePath?: string;
  /** Labels asked for in that one send (^PQ / the quantity field). */
  copies?: number;
  detail?: string;
  /** Present when the failed payload was kept under `print-failed/`. */
  payloadPath?: string;
}

const MAX_ROWS = 500;

/** Desktop only: the web build has no audit trail. */
export async function readPrintLog(limit = MAX_ROWS): Promise<PrintLogEntry[]> {
  if (!isDesktopShell) return [];
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    return await invoke<PrintLogEntry[]>("print_log_read", { limit });
  } catch {
    return [];
  }
}

export async function clearPrintLog(): Promise<void> {
  if (!isDesktopShell) return;
  const { invoke } = await import("@tauri-apps/api/core");
  await invoke("print_log_clear");
}

/** Reads back the exact ZPL that failed, so it can be sent again unchanged. */
export async function readFailedPayload(path: string): Promise<string> {
  const { invoke } = await import("@tauri-apps/api/core");
  return invoke<string>("print_log_payload", { path });
}

function cell(value: string | number): string {
  const s = String(value);
  return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
}

function stamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

export function printLogToCsv(entries: PrintLogEntry[]): string {
  const head = "时间,文件名,文件路径,打印个数,传输,通道,目标,字节数,结果,尝试次数,耗时ms,详情,失败件路径";
  const rows = entries.map((e) =>
    [
      stamp(e.ts),
      e.fileName ?? "",
      e.filePath ?? "",
      e.copies ?? "",
      e.transport,
      e.channel ?? "",
      e.target,
      e.bytes,
      e.result,
      e.attempts,
      e.durationMs,
      e.detail ?? "",
      e.payloadPath ?? "",
    ]
      .map(cell)
      .join(","),
  );
  return [head, ...rows].join("\n");
}

/** Exports the whole table as CSV through the app's save dialog. */
export function exportPrintLog(entries: PrintLogEntry[]): Promise<boolean> {
  const name = `lwlabel-print-log-${new Date().toISOString().slice(0, 10)}.csv`;
  return saveTextFile(printLogToCsv(entries), {
    filename: name,
    filters: [{ name: "CSV", extensions: ["csv"], mimeType: "text/csv" }],
  });
}
