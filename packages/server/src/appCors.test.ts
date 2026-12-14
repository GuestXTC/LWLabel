import { describe, expect, it } from "vitest";
import { createApp, DEFAULT_CORS_ORIGINS } from "./app.js";
import { openDb } from "./db.js";

const TOKEN = "test-token";
const make = (corsOrigins?: string[] | "*") =>
  createApp({ token: TOKEN, version: "test", printers: new Map(), db: openDb(":memory:"), ...(corsOrigins === undefined ? {} : { corsOrigins }) });

const preflight = (app: ReturnType<typeof createApp>, origin: string) =>
  app.request("/api/v1/templates", {
    method: "OPTIONS",
    headers: { origin, "access-control-request-method": "GET", "access-control-request-headers": "authorization" },
  });

describe("CORS", () => {
  it("answers a preflight from the desktop shell without a token", async () => {
    const res = await preflight(make(), "http://tauri.localhost");
    expect(res.status).toBe(204);
    expect(res.headers.get("access-control-allow-origin")).toBe("http://tauri.localhost");
    expect(res.headers.get("access-control-allow-headers")?.toLowerCase()).toContain("authorization");
  });

  it("leaves a foreign origin without the allow header", async () => {
    const res = await preflight(make(), "https://evil.example");
    expect(res.headers.get("access-control-allow-origin")).toBeNull();
  });

  it("opens any origin when asked", async () => {
    const res = await preflight(make("*"), "https://anywhere.example");
    expect(res.headers.get("access-control-allow-origin")).toBe("https://anywhere.example");
  });

  it("names the desktop origins by default", () => {
    expect(DEFAULT_CORS_ORIGINS).toContain("http://tauri.localhost");
  });

  it("still answers a tokenless GET with 401 when the origin is allowed", async () => {
    const res = await make().request("/api/v1/templates", { headers: { origin: "http://tauri.localhost" } });
    expect(res.status).toBe(401);
  });
});
