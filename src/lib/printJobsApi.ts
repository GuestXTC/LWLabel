import { jsonInit, serverRequest, type ServerResult } from "./serverClient";

export type PrintChannel = "native" | "raw" | "gdi" | "auto" | "local";
export type PrintStatus = "queued" | "sent" | "failed";

export interface PrintJob {
  id: string;
  templateId: string | null;
  templateVersion: number | null;
  printerId: string;
  channel: PrintChannel;
  payload: string;
  dataSnapshot: string | null;
  copies: number;
  status: PrintStatus;
  error: string | null;
  operator: string | null;
  reprintOf: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export interface PrintJobPage {
  jobs: PrintJob[];
  total: number;
  limit: number;
  offset: number;
}

export interface PrintJobFilter {
  from?: string;
  to?: string;
  printer?: string;
  status?: PrintStatus;
  operator?: string;
  limit?: number;
  offset?: number;
}

/** One line of the desktop shell's print audit, as the panel sees it. */
export interface LocalJobRow {
  ts: number;
  transport: string;
  target: string;
  bytes: number;
  result: string;
  attempts: number;
  durationMs: number;
  detail?: string;
  payloadPath?: string;
  /** Which device channel carried it; absent on rows from before v0.11. */
  channel?: string;
}

export interface PrintStatsBucket {
  key: string;
  total: number;
  sent: number;
  failed: number;
  copies: number;
}

export interface PrintJobStats {
  total: number;
  sent: number;
  failed: number;
  copies: number;
  byDay: PrintStatsBucket[];
  byPrinter: PrintStatsBucket[];
  byTemplate: PrintStatsBucket[];
  byOperator: PrintStatsBucket[];
  byChannel: PrintStatsBucket[];
}

export async function printJobStats(
  filter: Pick<PrintJobFilter, "from" | "to" | "printer" | "operator"> = {},
): Promise<ServerResult<PrintJobStats>> {
  const query = new URLSearchParams();
  if (filter.from) query.set("from", filter.from);
  if (filter.to) query.set("to", filter.to);
  if (filter.printer) query.set("printer", filter.printer);
  if (filter.operator) query.set("operator", filter.operator);
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  return serverRequest<PrintJobStats>(`/print-jobs/stats${suffix}`);
}

export async function listPrintJobs(filter: PrintJobFilter = {}): Promise<ServerResult<PrintJobPage>> {
  const query = new URLSearchParams();
  if (filter.from) query.set("from", filter.from);
  if (filter.to) query.set("to", filter.to);
  if (filter.printer) query.set("printer", filter.printer);
  if (filter.status) query.set("status", filter.status);
  if (filter.operator) query.set("operator", filter.operator);
  if (filter.limit !== undefined) query.set("limit", String(filter.limit));
  if (filter.offset !== undefined) query.set("offset", String(filter.offset));
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  return serverRequest<PrintJobPage>(`/print-jobs${suffix}`);
}

export const getPrintJob = (id: string): Promise<ServerResult<PrintJob>> =>
  serverRequest<PrintJob>(`/print-jobs/${encodeURIComponent(id)}`);

export const reprintJob = (id: string): Promise<ServerResult<PrintJob>> =>
  serverRequest<PrintJob>(`/print-jobs/${encodeURIComponent(id)}/reprint`, { method: "POST" });

export const importLocalPrintJobs = (rows: LocalJobRow[]): Promise<ServerResult<{ imported: number; skipped: number }>> =>
  serverRequest<{ imported: number; skipped: number }>("/print-jobs/import", jsonInit("POST", { rows }));
