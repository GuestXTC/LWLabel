import { describe, expect, it } from "vitest";
import { buildReprintPlan, latestPrintJob, parsePageSelection, reprintLastBatch } from "./reprint";

const job = {
  jobId: "J-100",
  createdAt: "2026-12-26T08:00:00.000Z",
  pages: [
    { pageNumber: 1, payload: "P1" },
    { pageNumber: 2, payload: "P2" },
    { pageNumber: 3, payload: "P3" },
    { pageNumber: 4, payload: "P4" },
  ],
};

describe("reprint planning", () => {
  it("parses page selections with ranges and duplicates", () => {
    expect(parsePageSelection("1-3, 3, 5", 5)).toEqual({ ok: true, pageNumbers: [1, 2, 3, 5] });
    expect(parsePageSelection("4-1", 4).ok).toBe(false);
    expect(parsePageSelection("6", 4).ok).toBe(false);
    expect(parsePageSelection("", 4).ok).toBe(false);
  });

  it("requires a non-empty reason and selects the requested pages", () => {
    expect(buildReprintPlan(job, "2-3", "   ").ok).toBe(false);
    const built = buildReprintPlan(job, "2-3", "打印机卡纸", { timestamp: new Date(2026, 11, 26) });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.plan.pages.map((p) => p.payload)).toEqual(["P2", "P3"]);
    expect(built.plan.reason).toBe("打印机卡纸");
    expect(built.plan.watermark).toContain("J-100");
    expect(built.plan.watermark).toContain("2,3");
  });

  it("supports explicit page arrays and optional watermark", () => {
    const built = buildReprintPlan(job, [4, 1, 4], "补打", { watermark: false });
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.plan.pages.map((p) => p.pageNumber)).toEqual([1, 4]);
    expect(built.plan.watermark).toBe("");
    expect(buildReprintPlan(job, [9], "x").ok).toBe(false);
  });

  it("reprints the latest job as a whole batch", () => {
    expect(latestPrintJob([])).toBeNull();
    expect(reprintLastBatch([], "补打").ok).toBe(false);
    const newer = { ...job, jobId: "J-101", pages: job.pages.slice(0, 2) };
    const built = reprintLastBatch([job, newer], "复核");
    expect(built.ok).toBe(true);
    if (!built.ok) return;
    expect(built.plan.sourceJobId).toBe("J-101");
    expect(built.plan.pages.map((p) => p.pageNumber)).toEqual([1, 2]);
  });
});