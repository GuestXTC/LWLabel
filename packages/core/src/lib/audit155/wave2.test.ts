import { describe, expect, it } from "vitest";
import { evaluateNamedFormula, evaluateBooleanCondition, BUILTIN_NAMED_FORMULAS } from "./namedFormula";
import { toRoman, fromRoman, toCustomBase, fromCustomBase, applySerializeTransform, toPinyinInitials, convertChineseVariant } from "./serialTextHelpers";
import { compileSharedScriptLibrary, runScriptWithPolicy, applyObjectPropertyRules, mapExtendedEventToHook } from "./scriptLibrary";
import {
  planBatchSequence, buildSeparatorZpl, findDatasetErrorRows, composePrintCenterZpl,
  createBatchPackage, parseBatchPackage, applyReprintSerialToZpl, incrementTrailingNumber,
  BatchQueueController, executeWithFailurePolicy, executePostPrintActions, type PostPrintExecutor,
} from "./batchAndJobs";
import {
  buildLanguageProbePacket, parseLanguageProbeResponse, serialHandshakeSettings, reduceSerialRetry,
  printheadAlignmentInfo, compactZplDetailed, planSmartPrintDelivery, buildStoredFormatRecallZpl,
} from "./residentAndCompact";
import { importZplText } from "../zplImportService";
import { getAllLeaves, type LabelObject } from "../../types/Group";

function fixtureLeaf(props: Record<string, unknown> = {}): LabelObject {
  const [leaf] = getAllLeaves(importZplText("^XA\n^FO20,30^A0N,30,30^FDx^FS\n^XZ", 8).pages[0]?.objects ?? []);
  if (!leaf) throw new Error("fixture missing");
  const { dirty: _dirty, ...plain } = leaf;
  return { ...plain, id: "t1", x: 80, y: 16, props: { ...leaf.props, ...props } } as LabelObject;
}

describe("Wave 2 named formulas & transforms", () => {
  it("evaluates arithmetic, string functions and user named formulas with arg bindings", () => {
    const r = evaluateNamedFormula('nf("双倍", 重量)', (k) => (k === "重量" ? "3.5" : undefined), [
      { id: "u1", name: "双倍", expression: "arg1 * 2" },
    ]);
    expect(r).toEqual({ ok: true, value: "7" });
    expect(evaluateBooleanCondition("重量 > 25", (k) => (k === "重量" ? "30" : undefined))).toBe(true);
    expect(evaluateNamedFormula('upper(left("abcdef", 3)) + len("xy")', () => undefined)).toEqual({ ok: true, value: "ABC2" });
    expect(BUILTIN_NAMED_FORMULAS.length).toBeGreaterThan(2);
  });

  it("roman numerals and custom base serial conversions roundtrip", () => {
    expect(toRoman(1994)).toBe("MCMXCIV");
    expect(fromRoman("MCMXCIV")).toBe(1994);
    expect(fromRoman("IIII")).toBeNull();
    expect(toCustomBase(35, "01", 2)).toBe("100011");
    expect(fromCustomBase("100011", "01")).toBe(35);
    expect(applySerializeTransform("5", { minWidth: 3 })).toBe("005");
    expect(applySerializeTransform("5", { format: "roman" })).toBe("V");
  });

  it("pinyin initials, polyphone overrides and simplified/traditional conversion work", () => {
    expect(toPinyinInitials("北京")).toBe("BJ");
    expect(toPinyinInitials("上海")).toBe("SH");
    expect(toPinyinInitials("重庆银行")).toBe("CQYH");
    expect(convertChineseVariant("标签打印机", "toTraditional")).toBe("標籤打印機");
    expect(convertChineseVariant("國標籤", "toSimplified")).toBe("国标签");
  });
});

describe("Wave 2 script library, policy and object property rules", () => {
  it("compiles shared #include libraries with cycle guard and applies error branches", () => {
    const libs = [
      { id: "m1", name: "util", enabled: true, source: 'function addOne(v) { return v + 1 }\n#include "util"' },
      { id: "m2", name: "off", enabled: false, source: "disabled()" },
    ];
    const compiled = compileSharedScriptLibrary('#include "util"\naddOne(4)', libs);
    expect(compiled.source).toContain("function addOne");
    expect(compiled.warnings.length).toBeGreaterThan(0);

    const ok = runScriptWithPolicy('result = printer_name', { record: {} }, {
      libraries: [{ id: "a", name: "a", enabled: true, source: 'var printer_name = "QR-588"\nfunction OnBeforePrint() { return printer_name }' }],
      extendedEvent: "onBeforePrint",
    });
    expect(mapExtendedEventToHook("onBeforePrint")).toBe("onRecord");
    void ok;

    const err = runScriptWithPolicy('nonexistent_fn()', {}, { errorBranch: "hashError" });
    expect(err.value).toBe("#ERROR#");
    expect(err.ok).toBe(false);
    const skip = runScriptWithPolicy('nonexistent_fn()', {}, { errorBranch: "skipRecord" });
    expect(skip.skippedRecord).toBe(true);
  });

  it("applies object property rules (move X, scale font, hide when condition true)", () => {
    const obj = fixtureLeaf({ content: "超长产品编码123456789", fontHeight: 32 });
    const out = applyObjectPropertyRules([obj], [
      { id: "r1", enabled: true, condition: "len(content) > 10", xOffsetMm: 2, fontScalePct: 80, hidden: true },
    ], {}, 8);
    expect(out.matchedObjectIds).toContain("t1");
    expect(out.objects[0]!.x).toBe(96);
    expect(out.objects[0]!.includeInExport).toBe(false);
    expect(out.objects[0]!.visible).toBe(false);
  });
});

describe("Wave 2 batch, print center, reprint, queue and failure policies", () => {
  it("plans batch separators, headers/footers and separator ZPL", () => {
    const rows = [{ 客户: "甲" }, { 客户: "甲" }, { 客户: "乙" }];
    const plan = planBatchSequence(rows, { triggerMode: "byField", batchField: "客户", insertHeader: true, insertFooter: true, insertBetween: true, cutBetween: true });
    const kinds = plan.map((p) => p.kind);
    expect(kinds[0]).toBe("header");
    expect(kinds).toContain("separator");
    const z = buildSeparatorZpl({ widthMm: 100, heightMm: 60, dpmm: 8 }, ["批次分隔标签", "下一批：乙"]);
    expect(z).toContain("^XA");
    expect(z).toContain("下一批：乙");
  });

  it("finds dataset error rows and composes print center ZPL with copies", () => {
    const errs = findDatasetErrorRows([{ code: "" }, { code: "12345" }], { requiredFields: ["code"], maxLengths: { code: 4 } });
    expect(errs.map((e) => e.rowNumber)).toEqual([1, 2]);
    const merged = composePrintCenterZpl([
      { id: "a", name: "A", enabled: true, copies: 2, zpl: "^XA^FO10,10^FDX^FS^XZ" },
    ]);
    expect(merged).toContain("^PQ2");
  });

  it("creates and validates Batch Package files", () => {
    const json = createBatchPackage("发货包", [{ id: "e1", name: "箱唛", designJson: '{"version":1}', records: [{ a: "1" }], copies: 5 }]);
    const parsed = parseBatchPackage(json);
    expect(parsed.ok).toBe(true);
    if (parsed.ok) expect(parsed.bundle.entries[0]!.copies).toBe(5);
    expect(parseBatchPackage('{"foo":1}').ok).toBe(false);
  });

  it("handles reprint serial policies and pause/resume/cancel controller", async () => {
    expect(incrementTrailingNumber("SN0009", 1)).toBe("SN0010");
    expect(applyReprintSerialToZpl("^XA^FDABC0009^FS^XZ", { mode: "increment", step: 2 })).toContain("^FDABC0011^FS");

    const ctrl = new BatchQueueController();
    ctrl.start();
    ctrl.pause();
    let resolved = false;
    const pending = ctrl.beforeNextItem().then((v) => { resolved = true; return v; });
    await new Promise((r) => setTimeout(r, 10));
    expect(resolved).toBe(false);
    ctrl.resume();
    expect(await pending).toBe(true);
    ctrl.cancel();
    expect(await ctrl.beforeNextItem()).toBe(false);
  });

  it("runs failure policy retries vs abort and post-print actions with error isolation", async () => {
    let calls = 0;
    const s1 = await executeWithFailurePolicy(3, async (i) => {
      calls++;
      if (i === 1) throw new Error("no paper");
    }, "retryThenSkip", 1);
    expect(s1.succeeded).toBe(2);
    expect(s1.skipped).toBe(1);
    expect(calls).toBe(4);

    const s2 = await executeWithFailurePolicy(3, async (i) => {
      if (i === 1) throw new Error("fail");
    }, "abort");
    expect(s2.aborted).toBe(true);
    expect(s2.reports.length).toBe(2);

    const events: string[] = [];
    const exec: PostPrintExecutor = {
      beep: (n) => { events.push(`beep${n}`); },
      webhook: (u) => { events.push(u); },
      downloadResult: () => undefined,
      runScript: () => undefined,
      closeDocument: () => { events.push("close"); },
      copyText: () => undefined,
    };
    const r = await executePostPrintActions([
      { id: "a1", type: "webhook", url: "bad-url" },
      { id: "a2", type: "beep", times: 3 },
      { id: "a3", type: "closeDocument" },
    ], { documentName: "标签A", jobCount: 10 }, exec);
    expect(r.failed.length).toBe(1);
    expect(r.okIds).toEqual(["a2", "a3"]);
  });
});

describe("Wave 2 resident resources, serial retry, head alignment, compact ZPL", () => {
  it("probes languages and parses signatures", () => {
    expect(buildLanguageProbePacket()).toContain("~HI");
    const res = parseLanguageProbeResponse('Zebra ZT411 V85 firmware "ZPL"');
    expect(res.protocols).toContain("ZPL");
  });

  it("serial handshake retry reducer backs off and fails after max retries", () => {
    const cfg = serialHandshakeSettings("rtscts");
    expect(cfg.flowControl.rtscts).toBe(true);
    const s = { phase: "idle", attempts: 0, maxRetries: 2, backoffMs: 0 } as const;
    let next = reduceSerialRetry(s, { type: "startWrite" });
    next = reduceSerialRetry(next, { type: "error", kind: "timeout" });
    expect(next.phase).toBe("retrying");
    next = reduceSerialRetry(next, { type: "startWrite" });
    next = reduceSerialRetry(next, { type: "error", kind: "parityError" });
    next = reduceSerialRetry(next, { type: "startWrite" });
    next = reduceSerialRetry(next, { type: "error", kind: "timeout" });
    expect(next.phase).toBe("failed");
    expect(reduceSerialRetry(s, { type: "error", kind: "flowControlTimeout" }).phase).toBe("flowPaused");
  });

  it("printhead nominal vs physical dual display and drift calc", () => {
    const info = printheadAlignmentInfo(12, 300);
    expect(info.physicalDotsPerMm).toBeCloseTo(11.811, 3);
    expect(info.mmPerNominalDot).toBeCloseTo(0.08333, 4);
    expect(Math.abs(info.driftMmPer100Mm)).toBeGreaterThan(1);
  });

  it("compact ZPL strips comments/newlines but never touches ^FD content spaces", () => {
    const zpl = "^XA\n^FX comment line\n^CFA,30\n^CFA,30\n^FO10,10^FDHello  World\nLine2^FS\n^XZ";
    const r = compactZplDetailed(zpl);
    expect(r.output).not.toContain("comment");
    expect(r.output).not.toContain("\n");
    expect(r.output).toContain("Hello  WorldLine2");
    expect(r.output.split("^CFA,30").length - 1).toBe(1);
  });

  it("SmartPrint recall decision and ^XF/^FN generation", () => {
    const d = planSmartPrintDelivery({ storedFormatPath: "R:TEST.ZPL" }, [{ storedFormatPath: "R:TEST.ZPL" }]);
    expect(d.mode).toBe("recall");
    const long = planSmartPrintDelivery({ storedFormatPath: "R:VERYLONGFORMATNAME.ZPL" }, []);
    expect(long.mode).toBe("fullJob");
    const z = buildStoredFormatRecallZpl("R:TEST.ZPL", [{ fnNumber: 1, value: "SN001" }]);
    expect(z).toContain("^XF");
    expect(z).toContain("^FN1^FDSN001^FS");
  });
});
