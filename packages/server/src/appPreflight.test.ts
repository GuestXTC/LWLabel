import { describe, expect, it } from "vitest";
import { createApp } from "./app.js";
import { openDb } from "./db.js";

const TOKEN = "test-token";
const app = () => createApp({ token: TOKEN, version: "test", printers: new Map(), db: openDb(":memory:") });
const auth = { Authorization: `Bearer ${TOKEN}`, "Content-Type": "application/json" };

const post = (path: string, body: unknown, headers: Record<string, string> = auth) =>
  app().request(path, { method: "POST", headers, body: JSON.stringify(body) });

const label = { widthMm: 100, heightMm: 60, dpmm: 8 };
const text = (id: string, content: string, x = 5) => ({
  id,
  type: "text",
  x,
  y: 5,
  rotation: 0,
  props: { content, fontHeight: 30, fontWidth: 0, rotation: "N" },
});

describe("POST /preflight", () => {
  it("needs the bearer token", async () => {
    const r = await post("/api/v1/preflight", { designFile: { label, pages: [{ objects: [] }] } }, { "Content-Type": "application/json" });
    expect(r.status).toBe(401);
  });

  it("answers 200 with ok for a clean design", async () => {
    const r = await post("/api/v1/preflight", { designFile: { label, pages: [{ objects: [text("t1", "HELLO")] }] } });
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ ok: true, errors: [], warnings: [] });
  });

  it("answers 200 with errors for a design that would not print right", async () => {
    const r = await post("/api/v1/preflight", {
      designFile: { label, pages: [{ objects: [{ ...text("far", "WIDE CONTENT", 5), props: { content: "WIDE CONTENT", fontHeight: 60, fontWidth: 0, rotation: "N", blockWidth: 6 } }] }] },
    });
    expect(r.status).toBe(200);
    const body = await r.json();
    expect(body.ok).toBe(false);
    expect(body.errors[0]).toMatchObject({ rule: "oversize", code: "blockTooNarrow", level: "error", objectId: "far", pageIndex: 0 });
  });

  it("uses the caller's measured barcode footprint", async () => {
    const barcode = {
      id: "bc",
      type: "code128",
      x: 310,
      y: 50,
      rotation: 0,
      props: {
        content: "12345678",
        height: 80,
        moduleWidth: 2,
        printInterpretation: true,
        printInterpretationAbove: false,
        checkDigit: false,
        rotation: "N",
      },
    };
    const label50 = { widthMm: 50, heightMm: 30, dpmm: 8 };
    const measured = { bc: { width: 80, height: 80, uprightBarWDots: 80, uprightBarHDots: 80 } };
    const fallback = await post("/api/v1/preflight", { designFile: { label: label50, pages: [{ objects: [barcode] }] } });
    expect(await fallback.json()).toEqual({ ok: true, errors: [], warnings: [] });
    const fitted = await post("/api/v1/preflight", {
      designFile: { label: label50, pages: [{ objects: [barcode] }] },
      measured,
    });
    expect(fitted.status).toBe(200);
    const body = await fitted.json();
    expect(body.ok).toBe(false);
    expect(body.errors.some((e: { code: string; objectId: string }) => e.code === "barcodeQuietZone" && e.objectId === "bc")).toBe(true);
  });

  it("rejects an unknown top-level field", async () => {
    const r = await post("/api/v1/preflight", { designFile: { label, pages: [] }, nope: true });
    expect(r.status).toBe(400);
  });

  it("documents the route in the openapi document", async () => {
    const doc = await (await app().request("/api/v1/openapi.json")).json();
    expect(doc.paths["/api/v1/preflight"]?.post?.operationId).toBe("preflight");
  });
});
