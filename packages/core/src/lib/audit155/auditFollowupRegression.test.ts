import { describe, expect, it } from "vitest";
import { evaluateNamedFormula } from "./namedFormula";
import { parseA1Cell, sliceNamedRange } from "./dataSources";
import { evalIntegrationCondition, applyXsltStyleTransform } from "./automationTriggers";
import {
  BatchQueueController, composePrintCenterZpl, incrementTrailingNumber, createBatchPackage, parseBatchPackage,
} from "./batchAndJobs";
import { createSendCheckpoint, recordConfirmedBatchItems, planCheckpointResume } from "./opsAndPreview";

describe("follow-up audit regressions", () => {
  it("named formula if/iif/coalesce evaluate lazily and replace('') keeps the input", () => {
    const vars: Record<string, string> = { 数量: "0", 总数: "10" };
    expect(evaluateNamedFormula("if(数量 == 0, 0, 总数 / 数量)", (k) => vars[k])).toEqual({ ok: true, value: "0" });
    expect(evaluateNamedFormula("iif(数量 != 0, 总数 / 数量, 7)", (k) => vars[k])).toEqual({ ok: true, value: "7" });
    expect(evaluateNamedFormula('coalesce("有值", 1 / 0)', () => undefined)).toEqual({ ok: true, value: "有值" });
    expect(evaluateNamedFormula("数量 / 0", (k) => vars[k]).ok).toBe(false);
    expect(evaluateNamedFormula('replace("abc", "", "-")', () => undefined)).toEqual({ ok: true, value: "abc" });
    expect(evaluateNamedFormula("1.2.3 + 1", () => undefined).ok).toBe(false);
  });

  it("parseA1Cell accepts lowercase cell references", () => {
    expect(parseA1Cell("b2")).toEqual({ row: 1, col: 1 });
    expect(parseA1Cell("$aa$10")).toEqual({ row: 9, col: 26 });
    const grid = [["名称", "数量"], ["A", "1"], ["B", "2"]];
    const rows = sliceNamedRange(grid, "Sheet1!b1:b3");
    expect(rows.map((r) => r["数量"])).toEqual(["1", "2"]);
  });

  it("integration condition comparisons do not treat empty/missing variables as zero", () => {
    expect(evalIntegrationCondition("value >= 0", { value: "" }).ok).toBe(false);
    expect(evalIntegrationCondition("qty > -1", { qty: 5 })).toEqual({ ok: true, value: true });
    expect(evalIntegrationCondition("qty > -1", {}).ok).toBe(false);
    expect(evalIntegrationCondition("qty > -1", { qty: 0 }).value).toBe(true);
  });

  it("XSLT-style transform keeps literal $ patterns in mapped values", () => {
    const r = applyXsltStyleTransform("<R><Item><K>A$&B$1</K></Item></R>", '<X k="{K}"/>', "Item");
    expect(r.ok).toBe(true);
    expect(r.output).toContain('k="A$&B$1"');
  });

  it("queue controller releases a paused waiter when aborted", async () => {
    const ctrl = new BatchQueueController();
    ctrl.start();
    ctrl.pause();
    let settled = false;
    const pending = ctrl.beforeNextItem().then((v) => { settled = true; return v; });
    await Promise.resolve();
    expect(settled).toBe(false);
    ctrl.markAborted();
    expect(await pending).toBe(false);
  });

  it("print center replaces every ^PQ parameter set, not just the number", () => {
    const out = composePrintCenterZpl([{ id: "a", name: "标签", enabled: true, copies: 3, zpl: "^XA\n^PQ2,1,1\n^FO1,1^FDX^FS\n^XZ" }]);
    expect(out).toContain("^PQ3\n^XZ");
    expect(out).not.toContain(",1,1");
    expect(out).not.toMatch(/\^PQ2/);
  });

  it("incrementTrailingNumber keeps precision for long serials and integer steps", () => {
    expect(incrementTrailingNumber("SN0009", 1)).toBe("SN0010");
    expect(incrementTrailingNumber("SN0009", 1.9)).toBe("SN0010");
    expect(incrementTrailingNumber("12345678901234567890", 1)).toBe("12345678901234567891");
  });

  it("batch package sanitises records and non-finite copies", () => {
    const json = createBatchPackage("P", [{ id: "e1", name: "n", designJson: "{}", records: [], copies: Number.NaN }], new Date("2026-01-01T00:00:00Z"));
    expect(JSON.parse(json).entries[0].copies).toBe(1);
    const polluted = JSON.stringify({ magic: "LWLabelBatchPackage", version: 1, entries: [{ designJson: "{}", records: [null, "x", { a: "1" }] }] });
    const parsed = parseBatchPackage(polluted);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.bundle.entries[0]?.records).toEqual([{ a: "1" }]);
  });

  it("send checkpoint retains out-of-order confirmations instead of dropping them", () => {
    let cp = createSendCheckpoint("b1", "batch-v1", 5);
    cp = recordConfirmedBatchItems(cp, [2]);
    expect(cp.confirmedBoundary).toBe(0);
    expect(cp.sentUnconfirmedIds).toEqual([2]);
    cp = recordConfirmedBatchItems(cp, [0, 1]);
    expect(cp.confirmedBoundary).toBe(3);
    expect(cp.sentUnconfirmedIds).toEqual([]);
    cp = recordConfirmedBatchItems(cp, [4]);
    expect(cp.sentUnconfirmedIds).toEqual([4]);
    cp = recordConfirmedBatchItems(cp, [3]);
    expect(cp.confirmedBoundary).toBe(5);
    expect(cp.sentUnconfirmedIds).toEqual([]);
    expect(planCheckpointResume(cp, "batch-v1").canResume).toBe(false);
  });
});
