import { describe, expect, it } from "vitest";
import { handleWpsRequest } from "./wpsBridge";

const deps = { canvasRef: { current: null } };
const event = (method: string, path: string, body = "") => JSON.stringify({ id: 1, method, path, body });

describe("handleWpsRequest routing", () => {
  it("rejects a malformed event payload", async () => {
    const reply = await handleWpsRequest("not-json", deps);
    expect(reply.status).toBe(400);
    expect(reply.body).toMatchObject({ ok: false, code: "bad_request" });
  });

  it("answers unknown routes with 404", async () => {
    const reply = await handleWpsRequest(event("GET", "/v2/unknown"), deps);
    expect(reply.status).toBe(404);
    expect(reply.body).toMatchObject({ ok: false, code: "not_found" });
  });

  it("rejects a print body that is not JSON", async () => {
    const reply = await handleWpsRequest(event("POST", "/v1/print", "{"), deps);
    expect(reply.status).toBe(400);
    expect(reply.body).toMatchObject({ ok: false, code: "bad_request" });
  });

  it("refuses a print job without a template before touching any document", async () => {
    const body = JSON.stringify({ printer: "QR-588", columns: ["料号"], rows: [["A-1"]] });
    const reply = await handleWpsRequest(event("POST", "/v1/print", body), deps);
    expect(reply.status).toBe(400);
    expect(reply.body).toMatchObject({ ok: false, code: "bad_request" });
  });

  it("reports the web build as unsupported for a complete job", async () => {
    const body = JSON.stringify({ template: "外箱.lw", printer: "QR-588", columns: ["料号"], rows: [["A-1"]] });
    const reply = await handleWpsRequest(event("POST", "/v1/print", body), deps);
    expect(reply.body).toMatchObject({ ok: false, code: "web" });
  });

  it("reports the web build as unsupported for bridge-only routes", async () => {
    const reply = await handleWpsRequest(event("GET", "/v1/printers"), deps);
    expect(reply.body.ok).toBe(false);
    expect(["web", "printers_failed"]).toContain(reply.body.code);
  });
});