import { describe, expect, it } from "vitest";
import { mergeRows, printJobsFailureText } from "./rows";
import type { PrintJob, PrintJobPage } from "../../lib/printJobsApi";
import type { PrintLogEntry } from "../../lib/printAudit";
import { printJobsStringsFor } from "../../locales/printJobsStrings";

const t = printJobsStringsFor("zh-hans");

const job = (over: Partial<PrintJob>): PrintJob => ({
  id: "j1",
  templateId: null,
  templateVersion: null,
  printerId: "p1",
  channel: "raw",
  payload: "^XA^XZ",
  dataSnapshot: null,
  copies: 1,
  status: "sent",
  error: null,
  operator: null,
  reprintOf: null,
  createdAt: "2026-12-11T10:00:00.000Z",
  finishedAt: "2026-12-11T10:00:01.000Z",
  ...over,
});

const local = (over: Partial<PrintLogEntry>): PrintLogEntry => ({
  ts: 1_760_000_000_000,
  transport: "tcp",
  target: "10.0.0.9:9100",
  bytes: 120,
  result: "sent",
  attempts: 1,
  durationMs: 30,
  ...over,
});

const page = (jobs: PrintJob[]): PrintJobPage => ({ jobs, total: jobs.length, limit: 200, offset: 0 });

describe("the print-log rows", () => {
  it("puts server jobs and desktop records in one list, newest first", () => {
    const rows = mergeRows(
      { kind: "ok", value: page([job({ createdAt: "2026-12-11T10:00:00.000Z" })]) },
      [local({ ts: Date.parse("2026-12-11T11:00:00.000Z") })],
    );
    expect(rows).toHaveLength(2);
    expect(rows[0]?.source).toBe("local");
    expect(rows[1]?.source).toBe("server");
  });

  it("maps a desktop tcp send onto the raw channel and a queue send onto local", () => {
    const rows = mergeRows({ kind: "ok", value: page([]) }, [
      local({ ts: 1, transport: "tcp" }),
      local({ ts: 2, transport: "local" }),
    ]);
    expect(rows.map((r) => r.channel).sort()).toEqual(["local", "raw"]);
  });

  it("keeps the failure detail of a desktop record", () => {
    const rows = mergeRows({ kind: "ok", value: page([]) }, [local({ result: "refused", detail: "spooler refused" })]);
    expect(rows[0]?.status).toBe("failed");
    expect(rows[0]?.error).toBe("spooler refused");
  });

  it("offers a reprint only when a real payload exists", () => {
    const rows = mergeRows(
      { kind: "ok", value: page([job({ id: "a", payload: "^XA^XZ" }), job({ id: "b", payload: "120 bytes" }), job({ id: "c", payload: "file:C:/x.zpl" })]) },
      [local({})],
    );
    expect(rows.find((r) => r.job?.id === "a")?.canReprint).toBe(true);
    expect(rows.find((r) => r.job?.id === "b")?.canReprint).toBe(false);
    expect(rows.find((r) => r.job?.id === "c")?.canReprint).toBe(false);
    expect(rows.find((r) => r.source === "local")?.canReprint).toBe(false);
  });

  it("names the template with its version", () => {
    const rows = mergeRows({ kind: "ok", value: page([job({ templateId: "tpl", templateVersion: 2 })]) }, []);
    expect(rows[0]?.template).toBe("tpl v2");
  });

  it("shows a sentence for every failure kind", () => {
    expect(printJobsFailureText({ kind: "no_server" }, t)).toBe(t.noServer);
    expect(printJobsFailureText({ kind: "unauthorized" }, t)).toBe(t.unauthorized);
    expect(printJobsFailureText({ kind: "unreachable" }, t)).toBe(t.unreachable);
    expect(printJobsFailureText({ kind: "error", message: "HTTP 500" }, t)).toBe("HTTP 500");
  });
});
