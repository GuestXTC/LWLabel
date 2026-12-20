import { beforeEach, describe, expect, it } from "vitest";
import { designFile } from "@lwlabel/headless/testing";
import { createApp } from "./app.js";
import { openDb } from "./db.js";

/**
 * v0.11 regression: the M1–M4 main paths over the real router and a real
 * SQLite database, in the order an operator walks them. This is the T5.1
 * report's evidence; a failure here means a milestone regressed, not a unit
 * detail changed.
 */

const TOKEN = "regression-token";
const auth = { authorization: `Bearer ${TOKEN}` };

let app: ReturnType<typeof createApp>;

beforeEach(() => {
  app = createApp({
    token: TOKEN,
    version: "0.11.0-regression",
    printers: new Map([["p1", { id: "p1", name: "Refused", host: "127.0.0.1", port: 9 }]]),
    db: openDb(":memory:"),
  });
});

async function call(method: string, path: string, body?: unknown) {
  const res = await app.request(`/api/v1${path}`, {
    method,
    headers: body === undefined ? auth : { ...auth, "content-type": "application/json" },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return { status: res.status, json: (await res.json()) as Record<string, unknown> };
}

const taller = { ...designFile, label: { ...designFile.label, heightMm: 70 } };

describe("M1 模板闭环：新建 → 追加版本 → 回滚 → 发布 → 检索", () => {
  it("walks the whole loop and keeps the rolled-back body", async () => {
    const made = await call("POST", "/templates", { name: "回归-箱贴", folder: "/回归", designFile });
    expect(made.status).toBe(200);
    expect(made.json).toMatchObject({ status: "draft", currentVersion: 1, dpi: 203, widthMm: 100 });
    const id = made.json.id as string;

    const added = await call("POST", `/templates/${id}/versions`, { designFile: taller, note: "加高到 70" });
    expect(added.json).toMatchObject({ version: 2, note: "加高到 70" });

    const back = await call("POST", `/templates/${id}/rollback/1`);
    expect(back.json).toMatchObject({ version: 3 });
    expect(String(back.json.note)).toMatch(/rollback/i);

    const detail = await call("GET", `/templates/${id}`);
    expect(detail.json.template).toMatchObject({ currentVersion: 3 });
    expect((detail.json.current as { designFile: { label: { heightMm: number } } }).designFile.label.heightMm).toBe(50);

    const published = await call("POST", `/templates/${id}/publish`);
    expect(published.json).toMatchObject({ status: "approved" });

    const listed = await call("GET", "/templates?q=%E5%9B%9E%E5%BD%92");
    expect((listed.json.templates as { id: string; currentVersion: number }[]).map((t) => [t.id, t.currentVersion])).toEqual([[id, 3]]);
  });

  it("rejects an unknown field instead of silently dropping it", async () => {
    const bad = await call("POST", "/templates", { name: "x", designFile, draft: true });
    expect(bad.status).toBe(400);
  });
});

describe("M2 打印记录：失败的发送落库 → 可查 → 可重打", () => {
  it("records a refused send with its payload and error", async () => {
    const sent = await call("POST", "/printers/p1/send", { zpl: "^XA^FO10,10^FDHELLO^FS^XZ", operator: "回归员", copies: 1 });
    expect(sent.status).toBe(200);
    expect(sent.json.kind).toBe("refused");

    const failed = await call("GET", "/print-jobs?status=failed");
    expect(failed.json.total).toBe(1);
    const job = (failed.json.jobs as Record<string, unknown>[])[0]!;
    expect(job).toMatchObject({ printerId: "p1", channel: "raw", status: "failed", operator: "回归员" });
    expect(job.error).toBe("refused");

    const detail = await call("GET", `/print-jobs/${job.id as string}`);
    expect(detail.status).toBe(200);
    expect(detail.json.payload).toContain("^XA");
    expect(detail.json.createdAt).toBeTruthy();
    expect(detail.json.finishedAt).toBeTruthy();
  });

  it("reprints as a new job that points back at the original", async () => {
    const sent = await call("POST", "/printers/p1/send", { zpl: "^XA^FD1^FS^XZ" });
    expect(sent.json.kind).toBe("refused");
    const first = (await call("GET", "/print-jobs")).json.jobs as { id: string }[];

    const again = await call("POST", `/print-jobs/${first[0]?.id as string}/reprint`);
    expect(again.status).toBe(200);
    expect(again.json).toMatchObject({ reprintOf: first[0]?.id, status: "failed" });

    expect((await call("GET", "/print-jobs")).json.total).toBe(2);
  });

  it("imports the shell's local rows once and keeps their channel", async () => {
    const rows = [
      { ts: 1765500000000, transport: "local-gdi", target: "queue-gdi", bytes: 4800, result: "sent", attempts: 1, durationMs: 12, channel: "gdi" },
      { ts: 1765500001000, transport: "local", target: "queue-native", bytes: 37, result: "sent", attempts: 1, durationMs: 5, channel: "native" },
      { ts: 1765500002000, transport: "tcp", target: "10.0.0.9:9100", bytes: 37, result: "error", attempts: 1, durationMs: 300, detail: "refused" },
    ];
    const first = await call("POST", "/print-jobs/import", { rows });
    expect(first.json).toEqual({ imported: 3, skipped: 0 });

    const second = await call("POST", "/print-jobs/import", { rows });
    expect(second.json).toEqual({ imported: 0, skipped: 3 });

    const gdi = await call("GET", "/print-jobs?printer=queue-gdi");
    expect((gdi.json.jobs as { channel: string }[])[0]?.channel).toBe("gdi");
    const native = await call("GET", "/print-jobs?printer=queue-native");
    expect((native.json.jobs as { channel: string }[])[0]?.channel).toBe("native");
    // A row from before v0.11 has no channel: the transport still decides.
    const tcp = await call("GET", "/print-jobs?printer=10.0.0.9:9100");
    expect((tcp.json.jobs as { channel: string }[])[0]?.channel).toBe("raw");
  });

  it("refuses to reprint an imported row that only names its bytes", async () => {
    await call("POST", "/print-jobs/import", {
      rows: [{ ts: 1765500003000, transport: "local", target: "queue-a", bytes: 12, result: "sent", attempts: 1, durationMs: 1 }],
    });
    const job = ((await call("GET", "/print-jobs")).json.jobs as { id: string }[])[0];
    const again = await call("POST", `/print-jobs/${job?.id as string}/reprint`);
    expect(again.status).toBe(409);
  });
});

const label = (extra: Record<string, unknown> = {}) => ({ widthMm: 100, heightMm: 60, dpmm: 8, ...extra });
const text = (props: Record<string, unknown> = {}, at: Record<string, unknown> = {}) => ({
  id: "t1",
  type: "text",
  x: 5,
  y: 5,
  rotation: 0,
  props: { content: "HELLO", fontHeight: 30, fontWidth: 0, rotation: "N", ...props },
  ...at,
});
const design = (objects: unknown[], extra: Record<string, unknown> = {}) => ({ designFile: { label: label(), pages: [{ objects }], ...extra } });

describe("M3 打印前校验：六条规则", () => {
  const check = (body: unknown) => call("POST", "/preflight", body);
  const codes = (json: Record<string, unknown>) => [
    ...(json.errors as { rule: string; code: string }[]).map((e) => `E:${e.rule}/${e.code}`),
    ...(json.warnings as { rule: string; code: string }[]).map((w) => `W:${w.rule}/${w.code}`),
  ];

  it("passes a clean design", async () => {
    const r = await check(design([text()]));
    expect(r.json).toMatchObject({ ok: true, errors: [], warnings: [] });
  });

  it("blocks an empty required field and names the object", async () => {
    const r = await check({
      designFile: { label: label(), variables: [{ name: "sn", defaultValue: "A-001" }], pages: [{ objects: [text({ content: "«sn»" })] }] },
      data: { sn: "" },
    });
    expect(r.json.ok).toBe(false);
    expect(codes(r.json)).toEqual(["E:emptyField/requiredFieldEmpty"]);
    expect((r.json.errors as { objectId?: string; pageIndex?: number }[])[0]).toMatchObject({ objectId: "t1", pageIndex: 0 });
  });

  it("blocks text wider than its block", async () => {
    const r = await check(design([text({ content: "WIDE CONTENT", fontHeight: 60, blockWidth: 6 })]));
    expect(codes(r.json)).toEqual(["E:oversize/blockTooNarrow"]);
  });

  it("ignores an object placed off the label", async () => {
    const r = await check(design([text({}, { x: 900 })]));
    expect(codes(r.json)).toEqual([]);
    expect(r.json.ok).toBe(true);
  });

  it("blocks a barcode too small to scan and a bad check digit", async () => {
    const r = await check(
      design([
        { id: "bc", type: "code128", x: 5, y: 200, rotation: 0, props: { content: "12345678", height: 80, moduleWidth: 0.05, rotation: "N" } },
        { id: "ean", type: "ean13", x: 5, y: 300, rotation: 0, props: { content: "5901234123450", height: 80 } },
      ]),
    );
    expect(codes(r.json)).toEqual(["E:barcodeUnscannable/barcodeTooSmall", "E:barcodeUnscannable/checkDigitMismatch"]);
  });

  it("warns on a dpi mismatch and an undeclared cutter, and still prints", async () => {
    const r = await check({
      designFile: { label: label({ hostCommands: ["^CN1"] }), pages: [{ objects: [text()] }] },
      printer: { dpi: 300, features: [] },
    });
    expect(r.json.ok).toBe(true);
    expect(codes(r.json).sort()).toEqual(["W:dpiMismatch/resolutionMismatch", "W:missingCapability/missingPrinterCapability"]);
  });

  it("clears both warnings once the device matches", async () => {
    const r = await check({
      designFile: { label: label({ hostCommands: ["^CN1"] }), pages: [{ objects: [text()] }] },
      printer: { dpi: 203, features: ["cutter"] },
    });
    expect(r.json).toMatchObject({ ok: true, errors: [], warnings: [] });
  });
});
