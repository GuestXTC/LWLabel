import type { PrintJobPage, PrintJobSnapshot, ReprintPlan } from '@lwlabel/core/lib/reprint';

/** Only the most recent N print jobs are kept for reprint. */
export const PRINT_HISTORY_LIMIT = 20;
const PRINT_HISTORY_KEY = 'lwlabel.reprint.history.v1';
const PRINT_HISTORY_EVENT = 'lwlabel:print-history-changed';
/** Soft storage budget so 20 large batches cannot exhaust localStorage. */
const PRINT_HISTORY_BYTE_BUDGET = 2_500_000;

export type PrintHistoryFormat = 'zpl' | 'tspl' | 'gdi' | 'raw';

export interface PrintHistoryBitmap {
  width: number;
  height: number;
  dpi: number;
}

export interface PrintHistoryEntry extends PrintJobSnapshot {
  title: string;
  printer: string;
  kind: 'zpl' | 'raw';
  totalBytes: number;
  /** Channel the job was sent through, so a reprint can reuse it. */
  channel?: 'network' | 'local' | 'usb' | 'browser' | 'server';
  host?: string;
  port?: number;
  /** Wire format of a native job; legacy entries without it are ZPL. */
  format?: PrintHistoryFormat;
  /** Exact raw bytes (TSPL/GDI/ESC-POS) encoded as standard base64. */
  binaryBase64?: string;
  /** Grid used by a GDI bitmap job. */
  bitmap?: PrintHistoryBitmap;
  /** Set on a job created by reprinting an earlier one. */
  reprintOf?: string;
  reprintReason?: string;
}

function canUseStorage(): boolean {
  return typeof localStorage !== 'undefined';
}

function emitChange(): void {
  if (typeof window !== 'undefined' && typeof window.dispatchEvent === 'function') {
    window.dispatchEvent(new Event(PRINT_HISTORY_EVENT));
  }
}

export function subscribePrintHistory(listener: () => void): () => void {
  if (typeof window === 'undefined' || typeof window.addEventListener !== 'function') return () => undefined;
  window.addEventListener(PRINT_HISTORY_EVENT, listener);
  return () => window.removeEventListener(PRINT_HISTORY_EVENT, listener);
}

export function loadPrintHistory(): PrintHistoryEntry[] {
  if (!canUseStorage()) return [];
  try {
    const raw = localStorage.getItem(PRINT_HISTORY_KEY);
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (entry): entry is PrintHistoryEntry =>
        typeof entry === 'object' &&
        entry !== null &&
        typeof (entry as PrintHistoryEntry).jobId === 'string' &&
        Array.isArray((entry as PrintHistoryEntry).pages),
    );
  } catch {
    return [];
  }
}

function savePrintHistory(entries: readonly PrintHistoryEntry[]): void {
  if (!canUseStorage()) return;
  try {
    localStorage.setItem(PRINT_HISTORY_KEY, JSON.stringify(entries));
  } catch {
    // Quota errors: drop older jobs and retry once with only the newest.
    try {
      const newest = entries.slice(-1);
      localStorage.setItem(PRINT_HISTORY_KEY, JSON.stringify(newest));
    } catch {
      /* storage unavailable: history is best-effort */
    }
  }
}

function framePages(payload: string): PrintJobPage[] {
  const frames = payload.match(/\^XA[\s\S]*?\^XZ/gi);
  if (!frames || frames.length === 0) return [{ pageNumber: 1, payload }];
  return frames.map((frame, index) => ({ pageNumber: index + 1, payload: frame }));
}

/** Records a successfully sent ZPL/raw job, keeping only the latest N jobs.
 *  Returns the stored snapshot (or null when there is nothing reprintable). */
export function recordPrintJob(input: {
  title: string;
  printer: string;
  kind: 'zpl' | 'raw';
  payload: string;
  channel?: PrintHistoryEntry['channel'];
  host?: string;
  port?: number;
  format?: PrintHistoryFormat;
  binaryBase64?: string;
  bitmap?: PrintHistoryBitmap;
  reprintOf?: string;
  reprintReason?: string;
}): PrintHistoryEntry | null {
  const payload = input.payload;
  const binaryBase64 = input.binaryBase64 ?? '';
  const format = input.format ?? 'zpl';
  if (!payload && !binaryBase64) return null;
  const binaryBytes = binaryBase64
    ? Math.max(0, Math.floor((binaryBase64.length * 3) / 4) - (binaryBase64.endsWith('==') ? 2 : binaryBase64.endsWith('=') ? 1 : 0))
    : 0;
  const pages: PrintJobPage[] =
    format === 'zpl'
      ? framePages(payload)
      : [
          {
            pageNumber: 1,
            payload: `[${format.toUpperCase()}] ${input.bitmap ? `${input.bitmap.width}x${input.bitmap.height}@${input.bitmap.dpi}dpi` : `${binaryBytes} bytes`}`,
          },
        ];
  const totalBytes = payload ? payload.length : binaryBytes;
  const jobId = `job-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
  const entry: PrintHistoryEntry = {
    jobId,
    createdAt: new Date().toISOString(),
    title: input.title || '打印作业',
    printer: input.printer || '',
    kind: input.kind,
    totalBytes,
    ...(input.channel ? { channel: input.channel } : {}),
    ...(input.host ? { host: input.host } : {}),
    ...(input.port !== undefined ? { port: input.port } : {}),
    ...(format !== 'zpl' ? { format } : {}),
    ...(binaryBase64 ? { binaryBase64 } : {}),
    ...(input.bitmap ? { bitmap: input.bitmap } : {}),
    ...(input.reprintOf ? { reprintOf: input.reprintOf } : {}),
    ...(input.reprintReason ? { reprintReason: input.reprintReason } : {}),
    pages,
  };
  let next = [...loadPrintHistory(), entry];
  if (next.length > PRINT_HISTORY_LIMIT) next = next.slice(-PRINT_HISTORY_LIMIT);
  // Trim oldest entries until the serialized history fits the soft budget,
  // always keeping the job that was just recorded.
  while (next.length > 1) {
    const size = next.reduce((sum, item) => sum + item.totalBytes, 0);
    if (size <= PRINT_HISTORY_BYTE_BUDGET) break;
    next = next.slice(1);
  }
  savePrintHistory(next);
  emitChange();
  return entry;
}

export function clearPrintHistory(): void {
  if (!canUseStorage()) return;
  try {
    localStorage.removeItem(PRINT_HISTORY_KEY);
  } catch {
    /* ignore */
  }
  emitChange();
}

/** Adds a ZPL comment watermark marker to each selected page when requested. */
export function applyReprintWatermark(payload: string, watermark: string): string {
  if (!watermark) return payload;
  const safe = watermark.replace(/[\^~]/g, ' ').slice(0, 120);
  return payload.replace(/\^XA/gi, (match) => `${match}^FX ${safe}`);
}

/** Joins the pages of a reprint plan into one payload ready for the queue. */
export function reprintPlanPayload(plan: ReprintPlan): string {
  return plan.pages.map((page) => applyReprintWatermark(page.payload, plan.watermark)).join('');
}

export function formatHistoryTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${date.getMonth() + 1}-${pad(date.getDate())} ${pad(date.getHours())}:${pad(date.getMinutes())}:${pad(date.getSeconds())}`;
}

/** Decodes the exact raw bytes kept for TSPL/GDI/raw history entries. */
export function decodeHistoryBytes(entry: Pick<PrintHistoryEntry, 'binaryBase64'>): Uint8Array | null {
  if (!entry.binaryBase64) return null;
  try {
    const binary = atob(entry.binaryBase64);
    const bytes = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i++) bytes[i] = binary.charCodeAt(i);
    return bytes;
  } catch {
    return null;
  }
}

/** What kind of bytes a history entry carries; legacy records are ZPL. */
export function historyFormatOf(entry: Pick<PrintHistoryEntry, 'format'>): PrintHistoryFormat {
  return entry.format ?? 'zpl';
}

export function historySnapshot(entry: PrintHistoryEntry): PrintJobSnapshot {
  return { jobId: entry.jobId, createdAt: entry.createdAt, pages: entry.pages };
}