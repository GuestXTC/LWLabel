// @vitest-environment jsdom
import { beforeEach, describe, expect, it } from "vitest";
import { loadDeviceOpsProfile, saveDeviceOpsProfile } from "./deviceOpsStore";

describe("deviceOpsStore", () => {
  beforeEach(() => localStorage.clear());

  it("saves and reloads a normalized profile per printer key", () => {
    saveDeviceOpsProfile("net:1.2.3.4:9100", {
      labelRollCount: 1000,
      labelRollCost: 80,
      ribbonMmPerLabel: -5,
      currency: " CNY ",
    });
    const loaded = loadDeviceOpsProfile("net:1.2.3.4:9100");
    expect(loaded).toEqual({ labelRollCount: 1000, labelRollCost: 80, currency: "CNY" });
    expect(loadDeviceOpsProfile("usb:abc")).toEqual({});
  });

  it("removes the entry when the profile is emptied", () => {
    saveDeviceOpsProfile("k", { labelRollCount: 500 });
    saveDeviceOpsProfile("k", {});
    expect(loadDeviceOpsProfile("k")).toEqual({});
  });

  it("survives corrupt storage", () => {
    localStorage.setItem("lwlabel.deviceOps.v1", "{not json");
    expect(loadDeviceOpsProfile("k")).toEqual({});
  });
});