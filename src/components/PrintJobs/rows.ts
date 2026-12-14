import type { PrintLogEntry } from "../../lib/printAudit";
import type { PrintJob, PrintJobPage } from "../../lib/printJobsApi";
import type { ServerFailure, ServerResult } from "../../lib/serverClient";
import type { PrintJobsStrings } from "../../locales/printJobsStrings";

/** One line of the panel: a server job or a local record, shown alike. */
export interface Row {
  key: string;
  /** ISO timestamp, so local and server rows sort together. */
  at: string;
  source: "server" | "local";
  printerId: string;
  channel: string;
  status: string;
  operator: string | null;
  template: string | null;
  copies: number;
  error: string | null;
  payload: string | null;
  dataSnapshot: string | null;
  reprintOf: string | null;
  canReprint: boolean;
  job: PrintJob | null;
}

/** Imported desktop rows keep a byte count or a file path instead of the bytes. */
const printable = (payload: string): boolean => !payload.startsWith("file:") && !/^\d+ bytes$/.test(payload);

const asServerRow = (job: PrintJob): Row => ({
  key: `s-${job.id}`,
  at: job.createdAt,
  source: "server",
  printerId: job.printerId,
  channel: job.channel,
  status: job.status,
  operator: job.operator,
  template: job.templateId ? `${job.templateId} v${job.templateVersion ?? "?"}` : null,
  copies: job.copies,
  error: job.error,
  payload: job.payload,
  dataSnapshot: job.dataSnapshot,
  reprintOf: job.reprintOf,
  canReprint: printable(job.payload),
  job,
});

const asLocalRow = (row: PrintLogEntry): Row => ({
  key: `l-${row.ts}-${row.target}`,
  at: new Date(row.ts).toISOString(),
  source: "local",
  printerId: row.target,
  channel: row.transport === "tcp" ? "raw" : "local",
  status: row.result === "sent" ? "sent" : "failed",
  operator: null,
  template: null,
  copies: 1,
  error: row.result === "sent" ? null : (row.detail ?? row.result),
  payload: null,
  dataSnapshot: null,
  reprintOf: null,
  canReprint: false,
  job: null,
});

/** Server jobs first-class, desktop records beside them, newest on top. */
export function mergeRows(server: ServerResult<PrintJobPage>, local: readonly PrintLogEntry[]): Row[] {
  const rows = [...(server.kind === "ok" ? server.value.jobs.map(asServerRow) : []), ...local.map(asLocalRow)];
  return rows.sort((a, b) => b.at.localeCompare(a.at));
}

/** The line a failure shows; each kind has its own sentence. */
export function printJobsFailureText(failure: ServerFailure, t: PrintJobsStrings): string {
  switch (failure.kind) {
    case "no_server":
      return t.noServer;
    case "unauthorized":
      return t.unauthorized;
    case "unreachable":
      return t.unreachable;
    case "error":
      return failure.message;
  }
}
