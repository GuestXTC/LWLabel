import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { openDb } from "./db.js";
import type { Db } from "./db.js";
import { deadPrinter, received, stubPrinter } from "./printerStub.js";
import type { Printer } from "./printers.js";

const TOKEN = "test-token";

const appWith = (printers: Printer[], db: Db = openDb(":memory:")) =>
  createApp({ token: TOKEN, version: "test", printers: new Map(printers.map((p) => [p.id, p])), db });

const auth = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" };

const post = (app: ReturnType<typeof appWith>, path: string, body?: unknown) =>
  app.request(path, { method: "POST", headers: auth, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });

const get = (app: ReturnType<typeof appWith>, path: string) => app.request(path, { headers: auth });

describe("the print log written by the send route", () => {
  it("records a successful send with the raw channel and marks it sent", async () => {
    const printer = await stubPrinter((socket) => received(socket));
    const app = appWith([printer]);
    const sent = await post(app, `/api/v1/printers/${printer.id}/send`, { zpl: "^XA^FDhi^FS^XZ" });
    expect(await sent.json()).toEqual({ kind: "sent" });

    const page = await (await get(app, "/api/v1/print-jobs")).json();
    expect(page.total).toBe(1);
    expect(page.jobs[0]).toMatchObject({ printerId: printer.id, channel: "raw", status: "sent", error: null });
    expect(page.jobs[0].finishedAt).not.toBeNull();
  });

  it("keeps a failed send with its reason, so the failure is queryable", async () => {
    const printer = await deadPrinter();
    const app = appWith([printer]);
    const answer = await (await post(app, `/api/v1/printers/${printer.id}/send`, { zpl: "^XA^XZ" })).json();
    expect(answer.kind).not.toBe("sent");

    const page = await (await get(app, "/api/v1/print-jobs?status=failed")).json();
    expect(page.total).toBe(1);
    expect(page.jobs[0].status).toBe("failed");
    expect(page.jobs[0].error).toBe(answer.kind);
  });

  it("keeps the template link and the operator the client annotates", async () => {
    const printer = await stubPrinter((socket) => received(socket));
    const app = appWith([printer]);
    await post(app, `/api/v1/printers/${printer.id}/send`, {
      zpl: "^XA^XZ",
      templateId: "tpl-1",
      templateVersion: 4,
      operator: "alice",
      copies: 2,
    });
    const page = await (await get(app, "/api/v1/print-jobs?operator=alice")).json();
    expect(page.total).toBe(1);
    expect(page.jobs[0]).toMatchObject({ templateId: "tpl-1", templateVersion: 4, operator: "alice", copies: 2 });
  });

  it("answers 404 for a job that does not exist", async () => {
    const app = appWith([]);
    expect((await get(app, "/api/v1/print-jobs/nope")).status).toBe(404);
  });
});

describe("reprinting", () => {
  it("sends the same payload again and links the new job to the original", async () => {
    const printer = await stubPrinter((socket) => received(socket));
    const app = appWith([printer]);
    await post(app, `/api/v1/printers/${printer.id}/send`, { zpl: "^XA^FDagain^FS^XZ" });
    const first = (await (await get(app, "/api/v1/print-jobs")).json()).jobs[0];

    const made = await (await post(app, `/api/v1/print-jobs/${first.id}/reprint`)).json();
    expect(made.reprintOf).toBe(first.id);
    expect(made.status).toBe("sent");
    expect(made.payload).toBe("^XA^FDagain^FS^XZ");

    const page = await (await get(app, "/api/v1/print-jobs")).json();
    expect(page.total).toBe(2);
  });

  it("refuses when the printer of the job is no longer configured", async () => {
    const printer = await stubPrinter((socket) => received(socket));
    const db = openDb(":memory:");
    const withPrinter = appWith([printer], db);
    await post(withPrinter, `/api/v1/printers/${printer.id}/send`, { zpl: "^XA^XZ" });
    const job = (await (await get(withPrinter, "/api/v1/print-jobs")).json()).jobs[0];

    const without = appWith([], db);
    const answer = await post(without, `/api/v1/print-jobs/${job.id}/reprint`);
    expect(answer.status).toBe(409);
  });

  it("refuses a job imported from the desktop log, which has no payload", async () => {
    const app = appWith([]);
    await post(app, "/api/v1/print-jobs/import", {
      rows: [{ ts: 1_760_000_000_000, transport: "tcp", target: "p1", bytes: 120, result: "sent", attempts: 1, durationMs: 30 }],
    });
    const imported = (await (await get(app, "/api/v1/print-jobs")).json()).jobs[0];
    expect((await post(app, `/api/v1/print-jobs/${imported.id}/reprint`)).status).toBe(409);
  });
});

describe("importing the desktop log", () => {
  it("is idempotent and maps the local fields onto the row shape", async () => {
    const app = appWith([]);
    const rows = [
      { ts: 1_760_000_000_000, transport: "tcp", target: "10.0.0.9:9100", bytes: 120, result: "sent", attempts: 1, durationMs: 30 },
      { ts: 1_760_000_001_000, transport: "local", target: "ZDesigner", bytes: 88, result: "refused", attempts: 2, durationMs: 15, detail: "spooler refused" },
    ];
    expect(await (await post(app, "/api/v1/print-jobs/import", { rows })).json()).toEqual({ imported: 2, skipped: 0 });
    expect(await (await post(app, "/api/v1/print-jobs/import", { rows })).json()).toEqual({ imported: 0, skipped: 2 });

    const page = await (await get(app, "/api/v1/print-jobs")).json();
    expect(page.total).toBe(2);
    const failed = page.jobs.find((job: { status: string }) => job.status === "failed");
    expect(failed).toMatchObject({ channel: "local", error: "spooler refused" });
  });
});
