import { describe, it, expect, vi, beforeEach } from "vitest";
import type { DownloadEvent } from "@tauri-apps/plugin-updater";
import { createAppUpdateSlice, type AppUpdatePhase } from "./appUpdateSlice";
import { makeSlice } from "../../test/sliceHarness";
import { selectAppUpdateBusy, selectAppUpdateSettled } from "../labelStore.selectors";
import { useLabelStore, type LabelState } from "../labelStore";

const supported = vi.fn<() => Promise<boolean>>();
const check = vi.fn<(options?: { timeout?: number }) => Promise<unknown>>();
vi.mock("../../lib/platform", () => ({ isDesktopShell: true }));
vi.mock("../../lib/appUpdate", () => ({ appUpdateSupported: () => supported() }));
vi.mock("@tauri-apps/plugin-updater", () => ({ check: (options?: { timeout?: number }) => check(options) }));

function fakeUpdate(version = "9.9.9") {
  const download = vi.fn<(onEvent?: (event: DownloadEvent) => void) => Promise<void>>();
  const install = vi.fn<() => Promise<void>>();
  const close = vi.fn<() => Promise<void>>();
  download.mockImplementation(async (onEvent) => {
    onEvent?.({ event: "Started", data: { contentLength: 100 } });
    onEvent?.({ event: "Progress", data: { chunkLength: 40 } });
    onEvent?.({ event: "Progress", data: { chunkLength: 60 } });
    onEvent?.({ event: "Finished" });
  });
  install.mockResolvedValue(undefined);
  close.mockResolvedValue(undefined);
  return { version, download, install, close };
}

/** App updater slice plus the lifecycle action it reaches through get(). */
function makeUpdateStore() {
  const relaunchApp = vi.fn<() => Promise<void>>().mockResolvedValue(undefined);
  useLabelStore.setState({ appUpdate: { phase: "idle" }, relaunchApp });
  return { get: useLabelStore.getState, relaunchApp };
}

beforeEach(() => {
  supported.mockReset().mockResolvedValue(true);
  check.mockReset();
});

describe("app updater gate", () => {
  it("downloads a new version in the background and ends ready to install", async () => {
    let finishDownload!: () => void;
    const update = fakeUpdate();
    update.download.mockImplementation(async (onEvent) => {
      onEvent?.({ event: "Started", data: { contentLength: 200 } });
      onEvent?.({ event: "Progress", data: { chunkLength: 50 } });
      await new Promise<void>((resolve) => {
        finishDownload = resolve;
      });
    });
    check.mockResolvedValue(update);
    const { get } = makeSlice(createAppUpdateSlice);

    const pending = get().checkForAppUpdate();
    await vi.waitFor(() => {
      expect(get().appUpdate).toMatchObject({
        phase: "downloading",
        version: "9.9.9",
        progress: 25,
      });
    });
    // A second check while the background download owns the result is a no-op.
    await get().checkForAppUpdate();
    expect(check).toHaveBeenCalledExactlyOnceWith({ timeout: expect.any(Number) });
    expect(update.download).toHaveBeenCalledOnce();

    finishDownload();
    await pending;
    expect(get().appUpdate).toEqual({ phase: "ready", version: "9.9.9", update });
  });

  it("reports a download failure and releases the update resource", async () => {
    const update = fakeUpdate();
    update.download.mockRejectedValue(new Error("network down"));
    check.mockResolvedValue(update);
    const { get } = makeSlice(createAppUpdateSlice);

    await get().checkForAppUpdate();

    expect(get().appUpdate).toEqual({ phase: "error", message: "network down" });
    expect(update.close).toHaveBeenCalledOnce();
  });

  it("reports up to date without downloading when no update exists", async () => {
    check.mockResolvedValue(null);
    const { get } = makeSlice(createAppUpdateSlice);
    await get().checkForAppUpdate();
    expect(check).toHaveBeenCalledExactlyOnceWith({ timeout: expect.any(Number) });
    expect(get().appUpdate.phase).toBe("upToDate");
  });

  it("never reaches the updater when the install updates through its package", async () => {
    supported.mockResolvedValue(false);
    const { get } = makeSlice(createAppUpdateSlice);
    await get().checkForAppUpdate();
    expect(check).not.toHaveBeenCalled();
    expect(supported).toHaveBeenCalledOnce();
    expect(get().appUpdate.phase).toBe("unsupported");
  });
});

describe("installing a downloaded update", () => {
  it("installs the downloaded bytes and relaunches only after the user confirms", async () => {
    const update = fakeUpdate();
    check.mockResolvedValue(update);
    const { get, relaunchApp } = makeUpdateStore();

    await get().checkForAppUpdate();
    expect(update.download).toHaveBeenCalledOnce();
    expect(update.install).not.toHaveBeenCalled();
    expect(relaunchApp).not.toHaveBeenCalled();

    await get().installAppUpdate();
    expect(update.install).toHaveBeenCalledOnce();
    expect(relaunchApp).toHaveBeenCalledOnce();
    expect(get().appUpdate.phase).toBe("installed");
  });

  it("reports an install failure without relaunching", async () => {
    const update = fakeUpdate();
    update.install.mockRejectedValue(new Error("installer refused"));
    check.mockResolvedValue(update);
    const { get, relaunchApp } = makeUpdateStore();

    await get().checkForAppUpdate();
    await get().installAppUpdate();

    expect(get().appUpdate).toEqual({ phase: "error", message: "installer refused" });
    expect(relaunchApp).not.toHaveBeenCalled();
  });

  it("dismissing a ready update closes its resource and allows checking again", async () => {
    const update = fakeUpdate();
    check.mockResolvedValue(update);
    const { get } = makeSlice(createAppUpdateSlice);

    await get().checkForAppUpdate();
    get().dismissAppUpdate();

    expect(update.close).toHaveBeenCalledOnce();
    expect(get().appUpdate.phase).toBe("idle");
  });
});

describe("a user-clicked check", () => {
  it("reports a failure instead of swallowing it", async () => {
    check.mockRejectedValue(new Error("offline"));
    const { get } = makeSlice(createAppUpdateSlice);
    await get().checkForAppUpdate();
    expect(get().appUpdate).toEqual({ phase: "error", message: "offline" });
  });

  it("keeps a second click from overwriting the running check's result", async () => {
    let settle!: (update: unknown) => void;
    check.mockReturnValue(new Promise((resolve) => (settle = resolve)));
    const { get } = makeSlice(createAppUpdateSlice);
    const first = get().checkForAppUpdate();
    await get().checkForAppUpdate();
    expect(get().appUpdate.phase).toBe("checking");
    settle(null);
    await first;
    expect(check).toHaveBeenCalledOnce();
    expect(get().appUpdate.phase).toBe("upToDate");
  });

  it("can be run again after an up-to-date result", async () => {
    check.mockResolvedValue(null);
    const { get } = makeSlice(createAppUpdateSlice);
    await get().checkForAppUpdate();
    await get().checkForAppUpdate();
    expect(check).toHaveBeenCalledTimes(2);
    expect(get().appUpdate.phase).toBe("upToDate");
  });
});

describe("update selectors", () => {
  const at = (phase: AppUpdatePhase["phase"]) => ({ appUpdate: { phase } }) as unknown as LabelState;

  it("counts a pending restart and a package install as settled, and a download as busy", () => {
    expect(selectAppUpdateSettled(at("unsupported"))).toBe(true);
    expect(selectAppUpdateSettled(at("installed"))).toBe(true);
    expect(selectAppUpdateSettled(at("ready"))).toBe(true);
    expect(selectAppUpdateSettled(at("idle"))).toBe(false);
    expect(selectAppUpdateBusy(at("downloading"))).toBe(true);
    expect(selectAppUpdateBusy(at("installing"))).toBe(true);
    expect(selectAppUpdateBusy(at("upToDate"))).toBe(false);
  });
});