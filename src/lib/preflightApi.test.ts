import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reach = vi.hoisted(() => ({ serverApiBase: "/api/v1" as string | undefined }));

vi.mock("./serverEndpoint", () => ({
  currentServerBase: () => reach.serverApiBase,
}));
vi.mock("./credentialStore", () => ({ getCredential: async () => "tok", makeCredentialHydrator: () => () => Promise.resolve() }));

const api = await import("./preflightApi");

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

const REPORT = {
  ok: false,
  errors: [{ rule: "offLabel", code: "offLabelOutside", level: "error", message: "对象超出标签可打印区域", objectId: "far", pageIndex: 0 }],
  warnings: [],
} as const;

beforeEach(() => {
  reach.serverApiBase = "/api/v1";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the preflight client", () => {
  it("reports no_server and never calls fetch when the build has no server", async () => {
    reach.serverApiBase = undefined;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await api.runPreflight({ designFile: { label: {}, pages: [] } })).toEqual({ kind: "no_server" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the design, the row and the device as one JSON body", async () => {
    const fetchMock = vi.fn(async () => answer(REPORT));
    vi.stubGlobal("fetch", fetchMock);
    const designFile = { label: { widthMm: 100, heightMm: 60, dpmm: 8 }, pages: [{ objects: [] }] };
    expect(await api.runPreflight({ designFile, data: { sn: "A1" }, printer: { dpi: 203 } })).toEqual({
      kind: "ok",
      value: REPORT,
    });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/preflight");
    expect(init.method).toBe("POST");
    expect(JSON.parse(String(init.body))).toEqual({ designFile, data: { sn: "A1" }, printer: { dpi: 203 } });
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("turns a 401 into unauthorized", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ errors: ["no"] }, 401)));
    expect(await api.runPreflight({ designFile: {} })).toEqual({ kind: "unauthorized" });
  });

  it("forwards measured footprints when present", async () => {
    const fetchMock = vi.fn(async () => answer(REPORT));
    vi.stubGlobal("fetch", fetchMock);
    const measured = { bc: { width: 100, height: 80, uprightBarWDots: 100, uprightBarHDots: 80 } };
    await api.runPreflight({ designFile: {}, measured });
    const [, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(JSON.parse(String(init.body)).measured).toEqual(measured);
  });

  it("surfaces the tool error message", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ errors: ["body over 16 MiB"] }, 413)));
    expect(await api.runPreflight({ designFile: {} })).toEqual({ kind: "error", message: "body over 16 MiB" });
  });

  it("reports unreachable when the fetch throws", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new Error("down"))));
    expect(await api.runPreflight({ designFile: {} })).toEqual({ kind: "unreachable" });
  });
});
