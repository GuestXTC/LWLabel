import { describe, it, expect } from "vitest";
import { generateZPL } from "./zplGenerator";
import type { LabelConfig } from "../types/LabelConfig";
import type { LabelObject } from "../types/Group";
import { gs1KeyWithCheck } from "./rfidTagData";
import { rfidActionLines } from "./rfidCommands";
import { buildRfidAntennaGuide } from "./rfidAntenna";
import { createSimulatedTag, rfidPreflightIssues, simulateRfidJob } from "./rfidSimulator";

const text = (id: string, content: string): LabelObject =>
  ({
    id,
    type: "text",
    x: 10,
    y: 10,
    rotation: 0,
    props: { content, fontHeight: 30, fontWidth: 0, rotation: "N" },
  }) as never;

const base: LabelConfig = { widthMm: 70, heightMm: 50, dpmm: 8 };
const gtin = gs1KeyWithCheck("1061414100734");
const epcLabel: LabelConfig = {
  ...base,
  rfidTagData: {
    scheme: "sgtin-96",
    filter: 7,
    companyPrefix: "0614141",
    gtin,
    serial: "2",
  },
};

describe("RFID Gen2 ZPL commands", () => {
  it("emits ^RB + hex ^RFW before label fields for write-print", () => {
    const zpl = generateZPL(epcLabel, [text("t1", "HELLO")]);
    const rb = zpl.indexOf("^RB96,8,3,3,24,20,38");
    const rf = zpl.indexOf("^RFW,H^FD30F4257BF4625F8000000002^FS");
    const field = zpl.indexOf("^FDHELLO^FS");
    expect(rb).toBeGreaterThan(-1);
    expect(rf).toBeGreaterThan(rb);
    expect(rf).toBeLessThan(field);
  });

  it("moves writes after fields for print-write and keeps them before fields for write-verify-print", () => {
    const printWrite = generateZPL(
      { ...epcLabel, rfidPrintOrder: "print-write" },
      [text("t1", "HELLO")],
    );
    expect(printWrite.indexOf("^RFW,H^FD30F4257BF4625F8000000002^FS")).toBeGreaterThan(
      printWrite.indexOf("^FDHELLO^FS"),
    );
    const verify = generateZPL(
      { ...epcLabel, rfidPrintOrder: "write-verify-print" },
      [text("t1", "HELLO")],
    );
    expect(verify.indexOf("^RU")).toBeGreaterThan(-1);
    expect(verify.indexOf("^RFW,H^FD30F4257BF4625F8000000002^FS")).toBeLessThan(
      verify.indexOf("^FDHELLO^FS"),
    );
    expect(verify.indexOf("^RFR,H,0,8,2^FN9999^FS^HV9999,,TID:^FS")).toBeGreaterThan(
      verify.indexOf("^RFW,H^FD30F4257BF4625F8000000002^FS"),
    );
  });

  it("resolves «variable» markers inside structured EPC fields", () => {
    const zpl = generateZPL(
      { ...epcLabel, rfidTagData: { ...epcLabel.rfidTagData!, serial: "«sn»" } },
      [text("t1", "HELLO")],
      [{ id: "v1", name: "sn", type: "text", defaultValue: "42" } as never],
    );
    expect(zpl).toContain("^RFW,H^FD30F4257BF4625F800000002A^FS");
  });

  it("emits password, lock, permalock and TID read commands in order", () => {
    const label: LabelConfig = {
      ...epcLabel,
      rfidAccessPassword: "A1B2C3D4",
      rfidKillPassword: "11223344",
      rfidLock: { access: "L", epc: "L", user: "P", permalockSections: { start: 4, count: 2 } },
      rfidTidReadback: true,
    };
    const lines = rfidActionLines(label, () => undefined, "before");
    expect(lines).toContain("^RFW,H,P^FDA1B2C3D4,11223344^FS");
    expect(lines).toContain("^RLB,4,2^FS");
    expect(lines).toContain("^RLM,L,L,P^FS");
    expect(lines).toContain("^RFR,H,0,8,2^FN9999^FS^HV9999,,TID:^FS");
    expect(lines.indexOf("^RFW,H,P^FDA1B2C3D4,11223344^FS")).toBeLessThan(lines.indexOf("^RLM,L,L,P^FS"));
    const all = rfidActionLines({ ...label, rfidLock: { ...label.rfidLock, permalockAll: true } }, () => undefined, "before");
    expect(all).toContain("^RLP^FS");
  });

  it("preserves TID tokens in raw ^RF hex writes only when TID readback is enabled", () => {
    const label: LabelConfig = {
      ...base,
      rfidTidReadback: true,
      rfidWrite: { operation: "W", format: "H", block: 0, length: 12, bank: "E", data: "12#H" },
    };
    expect(rfidActionLines(label, () => undefined, "before")).toContain("^RFW,H,0,12,E^FD12#H^FS");
    const noTid = rfidActionLines({ ...label, rfidTidReadback: false }, () => undefined, "before");
    expect(noTid).toContain("^RFW,H,0,12,E^FD12^FS");
  });
});

describe("RFID antenna guide", () => {
  it("computes the inlay window and flags a mismatch", () => {
    const guide = buildRfidAntennaGuide({
      ...base,
      rfidPosition: "F10",
      rfidAntenna: { centerFromTopMm: 22, widthMm: 30, heightMm: 4, toleranceMm: 3, port: 2 },
    });
    expect(guide.recommendedPositionMm).toBe(22);
    expect(guide.minMm).toBe(19);
    expect(guide.maxMm).toBe(25);
    expect(guide.currentPositionMm).toBe(10);
    expect(guide.status).toBe("outside");
    expect(guide.port).toBe(2);
    expect(guide.steps.join(" ")).toContain("F22");
    expect(
      buildRfidAntennaGuide({ ...base, rfidPosition: "F23", rfidAntenna: { centerFromTopMm: 22, widthMm: 30, heightMm: 4 } }).status,
    ).toBe("ok");
    expect(buildRfidAntennaGuide({ ...base }).status).toBe("unknown");
  });
});

describe("RFID Gen2 simulator", () => {
  const good = {
    ...epcLabel,
    rfidAccessPassword: "A1B2C3D4",
    rfidKillPassword: "11223344",
    rfidTidReadback: true,
    rfidBlankCheck: true,
    rfidRetries: 3,
  };

  it("simulates a clean Gen2 job with TID readback and dual-sequence agreement", () => {
    const result = simulateRfidJob(good, { labels: 3, printedSerials: ["2", "2", "2"] });
    expect(result.hardwareVerified).toBe(false);
    expect(result.outcomes).toHaveLength(3);
    for (const outcome of result.outcomes) {
      expect(outcome.ok).toBe(true);
      expect(outcome.epcHex).toBe("30F4257BF4625F8000000002");
      expect(outcome.serial).toBe("2");
      expect(outcome.sequenceOk).toBe(true);
      expect(outcome.tidHex).toMatch(/^[0-9A-F]{16}$/);
      expect(outcome.pureUri).toBe("urn:epc:id:sgtin:0614141.100734.2");
    }
    expect(result.outcomes[1]!.tidHex).not.toBe(result.outcomes[0]!.tidHex);
  });

  it("voids a blank transponder after retries and reports the blank flag", () => {
    const result = simulateRfidJob(good, { labels: 2, blankTagIndices: [1] });
    expect(result.outcomes[0]!.ok).toBe(true);
    const blank = result.outcomes[1]!;
    expect(blank.ok).toBe(false);
    expect(blank.blank).toBe(true);
    expect(blank.voided).toBe(true);
    expect(blank.tidHex).toBeNull();
    expect(blank.errors.join(" ")).toContain("3 retries");
  });

  it("rejects lock operations without a non-zero access password and respects permalocks", () => {
    const locked = simulateRfidJob({
      ...epcLabel,
      rfidLock: { epc: "L" },
    });
    expect(locked.outcomes[0]!.ok).toBe(false);
    expect(locked.outcomes[0]!.errors.join(" ")).toContain("non-zero access password");

    const permalocked = simulateRfidJob(
      { ...epcLabel, rfidLock: { permalockAll: true } },
      { labels: 2 },
    );
    expect(permalocked.outcomes[0]!.ok).toBe(true);
    expect(permalocked.outcomes[0]!.lock).toEqual({
      kill: "permalocked",
      access: "permalocked",
      epc: "permalocked",
      user: "permalocked",
    });
  });

  it("models Kill as pending unless an external kill-capable reader is declared", () => {
    const pending = simulateRfidJob({ ...epcLabel, rfidKillPassword: "11223344", rfidKillAfterWrite: true });
    expect(pending.outcomes[0]!.ok).toBe(true);
    expect(pending.outcomes[0]!.killed).toBe(false);
    expect(pending.outcomes[0]!.killPending).toBe(true);
    expect(pending.warnings.join(" ")).toContain("cannot issue");
    const killed = simulateRfidJob(
      { ...epcLabel, rfidKillPassword: "11223344", rfidKillAfterWrite: true },
      { externalKillReader: true },
    );
    expect(killed.outcomes[0]!.killed).toBe(true);
    expect(killed.outcomes[0]!.killPending).toBe(false);
  });

  it("backfills #H TID serial token into raw writes and flags dual-sequence mismatch", () => {
    const result = simulateRfidJob(
      {
        ...epcLabel,
        rfidTidReadback: true,
        rfidWrite: { operation: "W", format: "H", block: 4, length: 8, bank: "3", data: "#H" },
      },
      { labels: 1, printedSerials: ["2"] },
    );
    // Token resolves to a 10-hex serial; the simulator writes it into user memory.
    expect(result.outcomes[0]!.ok).toBe(true);
    const mismatch = simulateRfidJob(epcLabel, { labels: 1, printedSerials: ["999"] });
    expect(mismatch.outcomes[0]!.ok).toBe(false);
    expect(mismatch.outcomes[0]!.sequenceOk).toBe(false);
    expect(mismatch.outcomes[0]!.errors.join(" ")).toContain("dual-sequence mismatch");
    const padded = simulateRfidJob(epcLabel, { labels: 1, printedSerials: ["002"] });
    expect(padded.outcomes[0]!.sequenceOk).toBe(true);
  });

  it("surfaces preflight issues for invalid EPC, antenna mismatch and missing password", () => {
    const issues = rfidPreflightIssues({
      ...base,
      rfidTagData: { ...epcLabel.rfidTagData!, gtin: "10614141007340" },
      rfidPosition: "F10",
      rfidAntenna: { centerFromTopMm: 22, widthMm: 30, heightMm: 4, toleranceMm: 3 },
      rfidLock: { epc: "L" },
      rfidKillAfterWrite: true,
    });
    const codes = issues.map((i) => i.code);
    expect(codes).toContain("rfidInvalidTagData");
    expect(codes).toContain("rfidAntennaOutside");
    expect(codes).toContain("rfidLockNeedsPassword");
    expect(codes).toContain("rfidHardwareCaveat");
    expect(createSimulatedTag(0).tidHex).toHaveLength(16);
  });
});