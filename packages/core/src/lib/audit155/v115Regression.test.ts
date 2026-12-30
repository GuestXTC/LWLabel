import { describe, expect, it } from "vitest";
import { labelConfigSchema, type LabelConfig } from "../../types/LabelConfig";
import { getAllLeaves, type GroupObject, type LabelObject } from "../../types/Group";
import { importZplText } from "../zplImportService";
import { generateZPL } from "../zplGenerator";
import { normalizePrintQuantity } from "../printQuantity";
import { mirrorObjectsAcrossAxisMm, objectsOutsideOutlineMm, outlinePolygonMm, pointInPolygonMm } from "./labelGeometry";
import { resolveShiftWindow } from "./dateShift";
import { planBatchSequence } from "./batchAndJobs";
import { toRoman, fromRoman, convertChineseVariant } from "./serialTextHelpers";
import { createApprovalChain, signApprovalStep } from "./complianceAudit";
import {
  auditFontEmbeddingLicense, createColdArchive, createTemplatePackage, importTemplatePackage,
} from "./librarianSuite";

const baseLabel: LabelConfig = { widthMm: 50, heightMm: 40, dpmm: 8 };

function fixtureText(content: string, x: number, y: number, id: string): LabelObject {
  const [leaf] = getAllLeaves(importZplText("^XA\n^FO20,30^A0N,30,30^FDx^FS\n^XZ", 8).pages[0]?.objects ?? []);
  if (!leaf) throw new Error("fixture missing");
  const { dirty: _dirty, ...plain } = leaf;
  return { ...plain, id, x, y, props: { ...leaf.props, content } } as LabelObject;
}

describe("v1.1.5 regressions", () => {
  it("normalises edited print quantities at schema, batch and ^PQ boundaries", () => {
    expect(labelConfigSchema.parse({ ...baseLabel, printQuantity: -5 }).printQuantity).toBeUndefined();
    expect(labelConfigSchema.parse({ ...baseLabel, printQuantity: 2.6 }).printQuantity).toBeUndefined();
    expect(labelConfigSchema.parse({ ...baseLabel, printQuantity: 6 }).printQuantity).toBe(6);
    expect(normalizePrintQuantity(-5)).toBe(1);
    expect(normalizePrintQuantity(2.6)).toBe(3);
    expect(normalizePrintQuantity(Number.MAX_SAFE_INTEGER)).toBe(99_999_999);
    expect(generateZPL({ ...baseLabel, printQuantity: -5 } as LabelConfig, [])).not.toContain("^PQ-5");
    expect(generateZPL({ ...baseLabel, printQuantity: 2.6 } as LabelConfig, [])).toContain("^PQ3");
    expect(generateZPL({ ...baseLabel, printQuantity: Number.MAX_SAFE_INTEGER } as LabelConfig, [])).toContain("^PQ99999999");
  });

  it("uses a true circle on non-square stock and checks real text bounds", () => {
    const circle: LabelConfig = { ...baseLabel, widthMm: 100, heightMm: 40, outline: { shape: "circle" } };
    const poly = outlinePolygonMm(circle);
    expect(Math.min(...poly.map((p) => p.x))).toBeCloseTo(30);
    expect(Math.max(...poly.map((p) => p.x))).toBeCloseTo(70);
    expect(Math.min(...poly.map((p) => p.y))).toBeCloseTo(0);
    expect(Math.max(...poly.map((p) => p.y))).toBeCloseTo(40);

    const smallCircle: LabelConfig = { ...baseLabel, outline: { shape: "circle" } };
    // The anchor itself is inside, but the text footprint crosses the right edge.
    expect(pointInPolygonMm({ x: 44, y: 20 }, outlinePolygonMm(smallCircle))).toBe(true);
    const text = fixtureText("WIDE TEXT", 44 * 8, 20 * 8, "wide-text");
    expect(objectsOutsideOutlineMm([text], smallCircle)).toContain("wide-text");
  });

  it("mirrors bounding-box edges and recursively mirrors selected groups", () => {
    const box = { ...fixtureText("", 80, 40, "box"), type: "box", props: { width: 160, height: 80 } } as unknown as LabelObject;
    const [mirrored] = mirrorObjectsAcrossAxisMm([box], ["box"], "vertical", 50, 8, baseLabel);
    expect(mirrored).toMatchObject({ x: 560, flipH: true });
    expect((mirrored?.x ?? 0) + 160).toBe(2 * 50 * 8 - 80);

    const group = { id: "g", type: "group", x: 0, y: 0, children: [box] } as unknown as GroupObject;
    const [mirroredGroup] = mirrorObjectsAcrossAxisMm([group], ["g"], "vertical", 50, 8, baseLabel) as GroupObject[];
    expect(mirroredGroup?.children[0]).toMatchObject({ x: 560, flipH: true });
  });

  it("matches the previous business day's overnight shift when cutoff is zero", () => {
    const hit = resolveShiftWindow(new Date(2026, 11, 31, 1, 30, 0), 0, [
      { id: "day", name: "白班", startMinutes: 480, endMinutes: 1200 },
      { id: "night", name: "夜班", startMinutes: 1200, endMinutes: 480 },
    ]);
    expect(hit?.shift.id).toBe("night");
    expect(hit?.shiftDayIso).toBe("2026-12-30");
  });

  it("cuts exactly once at a batch boundary, on its final emitted item", () => {
    const plan = planBatchSequence([{ 客户: "甲" }, { 客户: "甲" }, { 客户: "乙" }], {
      triggerMode: "byField", batchField: "客户", insertHeader: true, insertFooter: true, insertBetween: true, cutBetween: true,
    });
    const cuts = plan.filter((entry) => entry.cutAfter);
    expect(cuts).toHaveLength(1);
    expect(cuts[0]?.kind).toBe("separator");
    expect(plan.find((entry) => entry.kind === "header")?.cutAfter).toBe(false);
  });

  it("bounds Roman numerals and restores missing simplified/traditional pairs", () => {
    expect(toRoman(3999)).toBe("MMMCMXCIX");
    expect(() => toRoman(4000)).toThrow(/3999/);
    expect(fromRoman("MMMM")).toBeNull();
    expect(convertChineseVariant("圆远", "toTraditional")).toBe("圓遠");
  });

  it("keeps rejected approval decisions in the audit trail after return-to-first", () => {
    let chain = createApprovalChain("高风险重印", "payload", ["操作员", "质量复核"]);
    chain = signApprovalStep(chain, 1, "alice", "approve", "ok", "2026-12-30T01:00:00Z").chain;
    const rejected = signApprovalStep(chain, 2, "bob", "reject", "需要修改", "2026-12-30T02:00:00Z");
    expect(rejected.ok).toBe(true);
    expect(rejected.chain.steps.every((step) => step.status === "pending")).toBe(true);
    expect(rejected.chain.auditTrail).toHaveLength(2);
    expect(rejected.chain.auditTrail?.[1]).toMatchObject({ signerAccount: "bob", comment: "需要修改", status: "rejected" });
    expect(rejected.chain.auditTrail?.[1]?.signatureHash).toBeTruthy();
  });

  it("creates unique archive ids and honours a confirmed commercial font licence", () => {
    const first = createColdArchive("same-content", "同名", 10, true);
    const second = createColdArchive("same-content", "同名", 10, true);
    expect(first.archiveId).not.toBe(second.archiveId);
    expect(auditFontEmbeddingLicense("Licensed", "restricted", true).embedAllowed).toBe(true);
    expect(auditFontEmbeddingLicense("Licensed", "noEmbedding", true).embedAllowed).toBe(true);
    expect(auditFontEmbeddingLicense("Restricted", "restricted", false).embedAllowed).toBe(false);
  });

  it("accepts consecutive dots in filenames but rejects every traversal form", () => {
    const pack = createTemplatePackage("safe", [{ path: "images/a..b.png", textContent: "ok" }], "");
    expect(importTemplatePackage(pack)).toMatchObject({ ok: true, errors: [] });
    for (const path of ["../evil.lw", "a/../../evil.lw", "a\\..\\evil.lw", "\\\\server\\share\\evil.lw", "C:evil.lw", "/tmp/evil.lw"]) {
      const malicious = { ...pack, files: pack.files.map((file) => ({ ...file, path })) };
      expect(importTemplatePackage(malicious).ok, path).toBe(false);
      expect(() => createTemplatePackage("bad", [{ path, textContent: "bad" }], ""), path).toThrow(/路径/);
    }
  });
});
