import { describe, expect, it } from "vitest";
import { openDb } from "./db.js";
import { finishJob, getJob, importLocalJobs, listJobs, printJobStats, startJob } from "./printJobs.js";

const fresh = () => openDb(":memory:");

const base = { printerId: "p1", payload: "^XA^FDhi^FS^XZ" };

describe("print jobs", () => {
  it("lands a job as queued before the send and closes it with the outcome", () => {
    const db = fresh();
    const job = startJob(db, base);
    expect(job.status).toBe("queued");
    expect(job.finishedAt).toBeNull();
    expect(job.copies).toBe(1);
    const done = finishJob(db, job.id, "sent");
    expect(done?.status).toBe("sent");
    expect(done?.finishedAt).not.toBeNull();
    expect(getJob(db, job.id)?.status).toBe("sent");
  });

  it("keeps the failure reason on a failed send", () => {
    const db = fresh();
    const job = startJob(db, base);
    const done = finishJob(db, job.id, "failed", "unreachable");
    expect(done?.error).toBe("unreachable");
  });

  it("records every channel the shell can print through", () => {
    const db = fresh();
    for (const channel of ["native", "raw", "gdi"] as const) {
      const job = startJob(db, { ...base, channel, status: "sent" });
      expect(job.channel).toBe(channel);
    }
    const page = listJobs(db);
    expect(page.total).toBe(3);
    expect(page.jobs.map((j) => j.channel).sort()).toEqual(["gdi", "native", "raw"]);
  });

  it("keeps the template link and the payload for a reprint", () => {
    const db = fresh();
    const job = startJob(db, { ...base, templateId: "t1", templateVersion: 3, dataSnapshot: '{"sn":"1"}' });
    const read = getJob(db, job.id);
    expect(read?.templateId).toBe("t1");
    expect(read?.templateVersion).toBe(3);
    expect(read?.dataSnapshot).toBe('{"sn":"1"}');
    expect(read?.payload).toBe(base.payload);
  });

  it("filters by printer, status and operator, and by time window", () => {
    const db = fresh();
    startJob(db, { ...base, printerId: "a", status: "sent", operator: "alice" });
    startJob(db, { ...base, printerId: "b", status: "failed", error: "refused", operator: "bob" });
    expect(listJobs(db, { printer: "a" }).total).toBe(1);
    expect(listJobs(db, { status: "failed" }).jobs[0]?.printerId).toBe("b");
    expect(listJobs(db, { operator: "alice" }).total).toBe(1);
    expect(listJobs(db, { from: "2000-01-01T00:00:00.000Z", to: "2000-01-02T00:00:00.000Z" }).total).toBe(0);
    expect(listJobs(db, { from: "2000-01-01T00:00:00.000Z" }).total).toBe(2);
  });

  it("pages without repeating a row and reports the unpaged total", () => {
    const db = fresh();
    for (let i = 0; i < 5; i++) startJob(db, { ...base, operator: `op${i}` });
    const first = listJobs(db, { limit: 2, offset: 0 });
    const second = listJobs(db, { limit: 2, offset: 2 });
    expect(first.total).toBe(5);
    expect(first.jobs).toHaveLength(2);
    expect(second.jobs).toHaveLength(2);
    expect(first.jobs.map((j) => j.id)).not.toEqual(second.jobs.map((j) => j.id));
  });

  it("clamps the page size instead of trusting the caller", () => {
    const db = fresh();
    expect(listJobs(db, { limit: 9999 }).limit).toBe(500);
    expect(listJobs(db, { limit: 0 }).limit).toBe(1);
    expect(listJobs(db, { offset: -5 }).offset).toBe(0);
  });

  it("imports a desktop log once and skips it on a second import", () => {
    const db = fresh();
    const rows = [
      { ts: 1_760_000_000_000, transport: "tcp", target: "10.0.0.9:9100", bytes: 120, result: "sent", attempts: 1, durationMs: 30 },
      { ts: 1_760_000_001_000, transport: "local", target: "ZDesigner", bytes: 88, result: "refused", attempts: 2, durationMs: 15, detail: "spooler refused" },
    ];
    expect(importLocalJobs(db, rows)).toEqual({ imported: 2, skipped: 0 });
    expect(importLocalJobs(db, rows)).toEqual({ imported: 0, skipped: 2 });
    const page = listJobs(db);
    expect(page.total).toBe(2);
    const failed = page.jobs.find((j) => j.status === "failed");
    expect(failed?.channel).toBe("local");
    expect(failed?.error).toBe("spooler refused");
    expect(page.jobs.find((j) => j.status === "sent")?.channel).toBe("raw");
  });

  it("aggregates totals and five groupings for the statistics view", () => {
    const db = fresh();
    startJob(db, { ...base, printerId: "p1", channel: "native", status: "sent", copies: 3, operator: "alice", templateId: "t1" });
    startJob(db, { ...base, printerId: "p1", channel: "raw", status: "failed", copies: 1, operator: "alice", error: "jam" });
    startJob(db, { ...base, printerId: "p2", channel: "gdi", status: "sent", copies: 2, operator: "bob" });

    const stats = printJobStats(db);
    expect(stats.total).toBe(3);
    expect(stats.sent).toBe(2);
    expect(stats.failed).toBe(1);
    expect(stats.copies).toBe(6);
    expect(stats.byDay).toHaveLength(1);
    expect(stats.byDay[0]?.total).toBe(3);
    expect(stats.byPrinter[0]).toMatchObject({ key: "p1", total: 2, sent: 1, failed: 1, copies: 4 });
    expect(stats.byPrinter.find((b) => b.key === "p2")?.copies).toBe(2);
    expect(stats.byTemplate).toEqual([
      { key: "—", total: 2, sent: 1, failed: 1, copies: 3 },
      { key: "t1", total: 1, sent: 1, failed: 0, copies: 3 },
    ]);
    expect(stats.byOperator.find((b) => b.key === "alice")?.failed).toBe(1);
    expect(stats.byChannel.map((b) => b.key).sort()).toEqual(["gdi", "native", "raw"]);
  });

  it("returns zeroed totals on an empty log and honours filters", () => {
    const db = fresh();
    expect(printJobStats(db)).toMatchObject({ total: 0, sent: 0, failed: 0, copies: 0, byDay: [] });
    startJob(db, { ...base, printerId: "p1", status: "sent" });
    startJob(db, { ...base, printerId: "p2", status: "sent" });
    expect(printJobStats(db, { printer: "p1" }).total).toBe(1);
    expect(printJobStats(db, { from: "2999-01-01T00:00:00.000Z" }).total).toBe(0);
  });
});

