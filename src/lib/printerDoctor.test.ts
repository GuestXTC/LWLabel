import { describe, expect, it } from "vitest";
import type { PrinterProfile } from "./printChannel";
import { buildDiagnosticReport, calibrationScript } from "./printerDoctor";

const profile = (over: Partial<PrinterProfile> = {}): PrinterProfile => ({
  id: "qr588",
  vendor: "QR",
  pdl: ["tspl"],
  dpi: [203],
  maxWidthMm: 72,
  features: { cutter: false, peeler: false, blackMark: false, rfid: false },
  port: { raw: 9100, usb: true },
  rawPassthrough: true,
  defaults: { density: 8, speed: 4, gapMm: 2 },
  calibration: { native: true, commands: ["GAPDETECT"], newline: "crlf", fallback: "manual" },
  status: { dialect: "tspl", query: false },
  quirks: [],
  ...over,
});

describe("native calibration script", () => {
  it("builds TSPL lines with CRLF and ZPL commands without a newline", () => {
    const tspl = calibrationScript(profile());
    expect(tspl?.protocol).toBe("tspl");
    expect(tspl?.payload).toBe("GAPDETECT\r\n");
    expect(Array.from(tspl?.bytes ?? [])).toEqual([...new TextEncoder().encode("GAPDETECT\r\n")]);

    const zpl = calibrationScript(
      profile({
        id: "zebra-zd230",
        pdl: ["zpl"],
        calibration: { native: true, commands: ["~JC"], newline: "none", fallback: "manual" },
      }),
    );
    expect(zpl?.protocol).toBe("zpl");
    expect(zpl?.payload).toBe("~JC");
  });

  it("returns null when the profile has no native calibration", () => {
    expect(calibrationScript(profile({ calibration: { native: false, commands: [], newline: "none", fallback: "manual" } }))).toBeNull();
    expect(calibrationScript(null)).toBeNull();
  });
});

describe("diagnostic rules", () => {
  it("passes a healthy local setup with calibration", () => {
    const report = buildDiagnosticReport({
      targetKind: "local",
      profile: profile(),
      channel: "native",
      askedChannel: "auto",
      localProbe: { exists: true, queue: "QR-588", driver: "QR-588", port: "USB001", portKind: "usb" },
      override: { offsetXMm: 0.5, offsetYMm: -1, calibratedAt: 123 },
    });
    expect(report.overall).toBe("pass");
    expect(report.checks.find((c) => c.id === "override")?.status).toBe("pass");
  });

  it("flags a missing queue and falls back to a manual calibration action", () => {
    const report = buildDiagnosticReport({
      targetKind: "local",
      profile: profile({ calibration: { native: false, commands: [], newline: "none", fallback: "manual" } }),
      channel: "gdi",
      askedChannel: "gdi",
      localProbe: { exists: false, queue: "Ghost", driver: "", port: "", portKind: "none" },
      override: { offsetXMm: 0, offsetYMm: 0 },
    });
    expect(report.overall).toBe("fail");
    expect(report.checks.find((c) => c.id === "queue")).toMatchObject({ status: "fail", fix: "choose-target" });
    expect(report.checks.find((c) => c.id === "calibration")).toMatchObject({ status: "warn", fix: "manual-calibrate" });
  });

  it("warns when a native model is forced onto GDI", () => {
    const report = buildDiagnosticReport({
      targetKind: "local",
      profile: profile(),
      channel: "gdi",
      askedChannel: "gdi",
      localProbe: { exists: true, queue: "QR-588", driver: "QR", port: "USB001", portKind: "usb" },
    });
    expect(report.checks.find((c) => c.id === "channel")).toMatchObject({ status: "warn", fix: "pick-profile" });
  });

  it("reports refused network links and device-status faults distinctly", () => {
    const refused = buildDiagnosticReport({
      targetKind: "network",
      profile: profile({ status: { dialect: "zpl", query: true } }),
      networkProbe: { kind: "refused" },
    });
    expect(refused.overall).toBe("fail");
    expect(refused.checks.find((c) => c.id === "network")).toMatchObject({ status: "fail", detail: "refused" });

    const fault = buildDiagnosticReport({
      targetKind: "network",
      profile: profile({ status: { dialect: "zpl", query: true } }),
      networkProbe: { kind: "connected" },
      statusResult: { kind: "ok", model: "ZD230", ready: false, issues: ["mediaOut"] },
    });
    expect(fault.overall).toBe("fail");
    expect(fault.checks.find((c) => c.id === "status")).toMatchObject({ status: "fail", detail: "mediaOut" });
  });

  it("treats a silent status query as a warning, not a dead printer", () => {
    const report = buildDiagnosticReport({
      targetKind: "network",
      profile: profile({ status: { dialect: "zpl", query: true } }),
      networkProbe: { kind: "connected" },
      statusResult: { kind: "failed", message: "silent" },
    });
    expect(report.overall).toBe("warn");
    expect(report.checks.find((c) => c.id === "status")).toMatchObject({ status: "warn", fix: "test-page" });
  });
});