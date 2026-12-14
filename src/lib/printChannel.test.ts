import { describe, expect, it } from "vitest";
import { channelReason, listProfiles, pickChannel, probeLocalPrinter, resolvePrinterProfile, type ProfileResolution } from "./printChannel";

const resolution = (over: Partial<ProfileResolution> = {}): ProfileResolution => ({
  profile: null,
  channel: "gdi",
  reason: "no-profile",
  ...over,
});

describe("pickChannel", () => {
  it("keeps a manual pick", () => {
    expect(pickChannel("native", "gdi")).toBe("native");
    expect(pickChannel("raw", "native")).toBe("raw");
    expect(pickChannel("gdi", "native")).toBe("gdi");
  });

  it("takes the resolved channel under auto", () => {
    expect(pickChannel("auto", "native")).toBe("native");
    expect(pickChannel("auto", "gdi")).toBe("gdi");
  });
});

describe("channelReason", () => {
  it("names the manual override", () => {
    expect(channelReason("gdi", resolution())).toBe("manual:gdi");
  });

  it("passes the resolution reason through under auto", () => {
    expect(channelReason("auto", resolution({ reason: "profile:qr588" }))).toBe("profile:qr588");
  });
});

describe("the web build", () => {
  it("offers no device table", async () => {
    await expect(listProfiles()).resolves.toEqual([]);
  });

  it("resolves to the native path without a printer", async () => {
    await expect(resolvePrinterProfile("")).resolves.toMatchObject({ channel: "native", reason: "no-printer" });
  });

  it("probes as absent without a shell", async () => {
    await expect(probeLocalPrinter("queue")).resolves.toMatchObject({ exists: false, portKind: "none" });
  });
});
