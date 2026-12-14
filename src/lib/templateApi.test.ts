import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const reach = vi.hoisted(() => ({ serverApiBase: "/api/v1" as string | undefined }));

vi.mock("./serverEndpoint", () => ({
  currentServerBase: () => reach.serverApiBase,
}));
vi.mock("./credentialStore", () => ({ getCredential: async () => "tok" }));

const api = await import("./templateApi");

const ROW = {
  id: "t1",
  name: "样品标签",
  folder: "/",
  widthMm: 50,
  heightMm: 40,
  dpi: 203,
  status: "draft" as const,
  currentVersion: 1,
  createdAt: "2026-12-11T00:00:00Z",
  updatedAt: "2026-12-11T00:00:00Z",
};

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

beforeEach(() => {
  reach.serverApiBase = "/api/v1";
});

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("the template client without a server", () => {
  it("reports no_server and never calls fetch when the build has no server at all", async () => {
    reach.serverApiBase = undefined;
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    expect(await api.listTemplates()).toEqual({ kind: "no_server" });
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("reports unreachable instead of throwing when the network is down", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Promise.reject(new TypeError("Failed to fetch"))));
    expect(await api.listTemplates()).toEqual({ kind: "unreachable" });
  });

  it("reports unauthorized on 401 so the drawer can ask for the token", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({}, 401)));
    expect(await api.listTemplates()).toEqual({ kind: "unauthorized" });
  });

  it("surfaces the server's own message for a 409", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => answer({ errors: ["name already taken"] }, 409)));
    expect(await api.createTemplate({ name: "x", folder: "/", designFile: {} })).toEqual({
      kind: "error",
      message: "name already taken",
    });
  });

  it("falls back to the status line when the body is not the error shape", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("<html>500</html>", { status: 500 })));
    expect(await api.archiveTemplate("t1")).toEqual({ kind: "error", message: "HTTP 500" });
  });

  it("returns the parsed rows when the server answers", async () => {
    const fetchMock = vi.fn(async () => answer({ templates: [ROW] }));
    vi.stubGlobal("fetch", fetchMock);
    expect(await api.listTemplates()).toEqual({ kind: "ok", value: [ROW] });
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/v1/templates");
    expect((init.headers as Record<string, string>).Authorization).toBe("Bearer tok");
  });

  it("treats a body that is not the documented shape as an unexpected answer", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response("not json", { status: 200 })));
    expect(await api.listTemplates()).toEqual({ kind: "error", message: "unexpected answer from the server" });
  });
});
