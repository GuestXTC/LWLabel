/**
 * Pure print-job planning helpers: queue reordering, bulk reprint selection and
 * failure triage. Kept in core over a minimal structural interface so the same
 * logic serves the in-memory client queue and the server-backed job panel, with
 * no DOM or transport dependency.
 */

/** The smallest shape the planner needs; callers map their richer job type to it. */
export interface PlanableJob {
  id: string;
  /** "queued" | "sending" | "done" | "failed" | "sent" | ... */
  status: string;
  printer: string;
  /** Whether a payload exists that can be re-sent. */
  hasPayload: boolean;
  createdAt: number;
  error?: string;
}

export type ReorderDirection = 'up' | 'down' | 'top' | 'bottom';

/** The only fields reordering touches, so any job shape (with or without a
 *  payload) can be reordered. */
interface ReorderableJob {
  id: string;
  status: string;
}

/** Moves a still-queued job within the queued segment without disturbing jobs
 *  that are already sending/done/failed. Returns the input reference when the
 *  move is impossible or a no-op so memoisation survives. */
export function reorderQueued<T extends ReorderableJob>(
  jobs: readonly T[],
  id: string,
  direction: ReorderDirection,
): readonly T[] {
  const index = jobs.findIndex((j) => j.id === id);
  if (index < 0) return jobs;
  const target = jobs[index];
  if (!target || target.status !== 'queued') return jobs;

  // The movable region is the contiguous run of queued jobs; a sending job
  // ahead of the queue cannot be jumped over.
  let first = index;
  while (first > 0 && jobs[first - 1]?.status === 'queued') first--;
  let last = index;
  while (last < jobs.length - 1 && jobs[last + 1]?.status === 'queued') last++;

  let destination: number;
  if (direction === 'top') destination = first;
  else if (direction === 'bottom') destination = last;
  else if (direction === 'up') destination = Math.max(first, index - 1);
  else destination = Math.min(last, index + 1);
  if (destination === index) return jobs;

  const next = [...jobs];
  next.splice(index, 1);
  next.splice(destination, 0, target);
  return next;
}

/** Splits a selection into jobs that carry a re-sendable payload and those that
 *  block a bulk reprint (missing payload or unknown id). */
export function classifyReprintSelection(
  jobs: readonly PlanableJob[],
  selectedIds: readonly string[],
): { reprintable: string[]; blocked: string[] } {
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const reprintable: string[] = [];
  const blocked: string[] = [];
  for (const id of selectedIds) {
    const job = byId.get(id);
    if (job && job.hasPayload) reprintable.push(id);
    else blocked.push(id);
  }
  return { reprintable, blocked };
}

export interface ReprintPlanItem {
  id: string;
  /** 1-based occurrence within the expansion. */
  occurrence: number;
  printer: string;
}

export interface ReprintPlan {
  items: ReprintPlanItem[];
  blocked: string[];
}

/** Builds an explicit re-send list: each reprintable job expands to `copies`
 *  occurrences, optionally retargeted to another printer. The plan is data, so
 *  the UI can confirm it before any network call. */
export function buildReprintPlan(
  jobs: readonly PlanableJob[],
  selectedIds: readonly string[],
  options: { copies: number; printer?: string },
): ReprintPlan {
  const copies = Math.max(1, Math.floor(options.copies));
  const { reprintable, blocked } = classifyReprintSelection(jobs, selectedIds);
  const byId = new Map(jobs.map((j) => [j.id, j]));
  const items: ReprintPlanItem[] = [];
  for (const id of reprintable) {
    const job = byId.get(id);
    const printer = options.printer ?? job?.printer ?? '';
    for (let occurrence = 1; occurrence <= copies; occurrence++) {
      items.push({ id, occurrence, printer });
    }
  }
  return { items, blocked };
}

export interface FailureGroup {
  key: string;
  count: number;
  lastCreatedAt: number;
}

/** Groups failed jobs by printer + error for one-glance triage, most recent first. */
export function summarizeFailures(jobs: readonly PlanableJob[]): FailureGroup[] {
  const groups = new Map<string, FailureGroup>();
  for (const job of jobs) {
    if (job.status !== 'failed') continue;
    const key = `${job.printer}::${job.error ?? ''}`;
    const existing = groups.get(key);
    if (existing) {
      existing.count++;
      existing.lastCreatedAt = Math.max(existing.lastCreatedAt, job.createdAt);
    } else {
      groups.set(key, { key, count: 1, lastCreatedAt: job.createdAt });
    }
  }
  return [...groups.values()].sort((a, b) => b.lastCreatedAt - a.lastCreatedAt);
}
