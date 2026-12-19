import { afterEach, describe, expect, it, vi } from "vitest";

const shell = vi.hoisted(() => ({ isDesktopShell: false }));
vi.mock("./platform", () => shell);

/** Each case gets fresh modules, so the store that printReach reads and the
 *  store the test writes are the same instance. */
async function build(apiUrl: string | undefined, desktop = false, serverUrl = "") {
  vi.resetModules();
  shell.isDesktopShell = desktop;
  if (apiUrl !== undefined) vi.stubEnv("VITE_SERVER_API_URL", apiUrl);
  const store = await import("../store/labelStore");
  store.useLabelStore.setState({ serverUrl });
  const { printReach } = await import("./printReach");
  return { printReach, useLabelStore: store.useLabelStore };
}

afterEach(() => vi.unstubAllEnvs());

describe("printReach", () => {
  it("names no server when neither the build nor this install names one", async () => {
    expect((await build(undefined)).printReach).toEqual({ desktop: false, server: false, direct: false });
    expect((await build("  ")).printReach).toEqual({ desktop: false, server: false, direct: false });
  });

  it("reaches the server the build names", async () => {
    expect((await build(" /api/v1/ ")).printReach).toEqual({ desktop: false, server: true, direct: false });
  });

  it("lets the desktop shell reach a server of its own", async () => {
    const offline = await build(undefined, true);
    expect(offline.printReach.server).toBe(false);
    offline.useLabelStore.setState({ serverUrl: "http://192.168.1.10:8787/api/v1" });
    expect(offline.printReach).toEqual({ desktop: true, server: true, direct: false });
  });
});
