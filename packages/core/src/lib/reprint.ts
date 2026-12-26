/**
 * Reprint planning: choose pages from a previous print job snapshot, require a
 * reason for the audit trail, and describe a reprint watermark. The print
 * history and UI consume these helpers; no I/O happens here.
 */

export interface PrintJobPage {
  /** 1-based page number within the batch. */
  pageNumber: number;
  /** Exact bytes/ZPL sent for this page, kept in the job snapshot. */
  payload: string;
}

export interface PrintJobSnapshot {
  jobId: string;
  createdAt: string;
  pages: readonly PrintJobPage[];
}

export interface ReprintPlan {
  sourceJobId: string;
  pages: readonly PrintJobPage[];
  reason: string;
  watermark: string;
  /** ISO timestamp of when this reprint was requested. */
  reprintedAt: string;
}

export type PageSelectionResult =
  | { ok: true; pageNumbers: number[] }
  | { ok: false; error: string };

/** Parses `1-3,5` style selections against the job's page count. Numbers are
 *  1-based, ranges inclusive, duplicates collapse, output is ascending. */
export function parsePageSelection(selection: string, pageCount: number): PageSelectionResult {
  const trimmed = selection.trim();
  if (trimmed === "") return { ok: false, error: "请填写要重印的页码" };
  const pages = new Set<number>();
  for (const part of trimmed.split(/[,，;；\s]+/)) {
    if (part === "") continue;
    const range = part.match(/^(\d+)\s*[-–~]\s*(\d+)$/);
    if (range) {
      const from = Number(range[1]);
      const to = Number(range[2]);
      if (!Number.isInteger(from) || !Number.isInteger(to) || from < 1 || to < from) {
        return { ok: false, error: `页码范围无效：${part}` };
      }
      if (to > pageCount) return { ok: false, error: `页码 ${to} 超出本批共 ${pageCount} 页` };
      for (let n = from; n <= to; n++) pages.add(n);
      continue;
    }
    if (!/^\d+$/.test(part)) return { ok: false, error: `页码格式无效：${part}` };
    const n = Number(part);
    if (n < 1 || n > pageCount) return { ok: false, error: `页码 ${n} 超出本批共 ${pageCount} 页` };
    pages.add(n);
  }
  if (pages.size === 0) return { ok: false, error: "请填写要重印的页码" };
  return { ok: true, pageNumbers: [...pages].sort((a, b) => a - b) };
}

/** Builds a reprint plan from a job snapshot and either explicit page numbers
 *  or a selection string. A non-empty reason is mandatory so the audit log can
 *  explain every reprint. */
export function buildReprintPlan(
  job: PrintJobSnapshot,
  selection: string | readonly number[],
  reason: string,
  options: { watermark?: boolean; timestamp?: Date } = {},
): { ok: true; plan: ReprintPlan } | { ok: false; error: string } {
  const trimmedReason = reason.trim();
  if (trimmedReason === "") return { ok: false, error: "重印必须填写原因" };
  const pageCount = job.pages.length;
  if (pageCount === 0) return { ok: false, error: "该打印作业没有可重印的页面" };

  let pageNumbers: number[];
  if (typeof selection === "string") {
    const parsed = parsePageSelection(selection, pageCount);
    if (!parsed.ok) return parsed;
    pageNumbers = parsed.pageNumbers;
  } else {
    const unique = new Set<number>();
    for (const n of selection) {
      if (!Number.isInteger(n) || n < 1 || n > pageCount) {
        return { ok: false, error: `页码 ${n} 超出本批共 ${pageCount} 页` };
      }
      unique.add(n);
    }
    pageNumbers = [...unique].sort((a, b) => a - b);
    if (pageNumbers.length === 0) return { ok: false, error: "请至少选择一页" };
  }

  const byNumber = new Map(job.pages.map((page) => [page.pageNumber, page]));
  const pages: PrintJobPage[] = [];
  for (const n of pageNumbers) {
    const page = byNumber.get(n);
    if (!page) return { ok: false, error: `作业快照缺少第 ${n} 页` };
    pages.push(page);
  }
  const timestamp = options.timestamp ?? new Date();
  const watermark =
    options.watermark === false
      ? ""
      : `REPRINT ${job.jobId} p${pageNumbers.join(",")} ${trimmedReason}`.slice(0, 120);
  return {
    ok: true,
    plan: {
      sourceJobId: job.jobId,
      pages,
      reason: trimmedReason,
      watermark,
      reprintedAt: timestamp.toISOString(),
    },
  };
}

/** Most recent job snapshot (history is stored oldest-first). */
export function latestPrintJob(history: readonly PrintJobSnapshot[]): PrintJobSnapshot | null {
  return history.length > 0 ? (history[history.length - 1] ?? null) : null;
}

/** Newest job: whole-batch reprint plan with a mandatory reason. */
export function reprintLastBatch(
  history: readonly PrintJobSnapshot[],
  reason: string,
  options: { watermark?: boolean; timestamp?: Date } = {},
): { ok: true; plan: ReprintPlan } | { ok: false; error: string } {
  const job = latestPrintJob(history);
  if (!job) return { ok: false, error: "还没有可重印的打印作业" };
  return buildReprintPlan(job, job.pages.map((page) => page.pageNumber), reason, options);
}