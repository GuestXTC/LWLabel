import { afterEach, describe, expect, it, vi } from "vitest";
import { clockCtxFromLabel, resolveContentPreview } from "./variableBinding";
import { generateMultiPageZPL } from "./zplGenerator";
import { importZplText } from "./zplImportService";
import { getAllLeaves, type LabelObject } from "../types/Group";
import type { LabelConfig, PageLabel } from "../types/LabelConfig";
import type { Variable } from "../types/Variable";

const RealDate = Date;

/** Every `new Date()` advances one second, exposing two instants that should be shared. */
function steppingDate(start: Date): { Date: DateConstructor; calls: () => number } {
  let calls = 0;
  function SteppingDate(...args: unknown[]): Date {
    const at = args.length === 0 ? start.getTime() + calls++ * 1000 : args;
    return Reflect.construct(RealDate, args.length === 0 ? [at] : args) as Date;
  }
  return { Date: SteppingDate as unknown as DateConstructor, calls: () => calls };
}

afterEach(() => {
  vi.unstubAllGlobals();
});

const dateVar: Variable = {
  id: "d",
  name: "D",
  fnNumber: 1,
  kind: "expr",
  formula: 'date("yyyyMMdd")',
  defaultValue: "stale",
};

describe("one Date instant per preview and export pass", () => {
  it("shares the clock instant between an expr date() and a clock marker", () => {
    const label = { widthMm: 60, heightMm: 40, dpmm: 8 } as PageLabel;
    const { Date: FakeDate } = steppingDate(new RealDate(2026, 0, 1, 23, 59, 59));
    vi.stubGlobal("Date", FakeDate);

    const out = resolveContentPreview("«D»|«clock:Y»«clock:m»«clock:d»", [dateVar], clockCtxFromLabel(label));
    expect(out).toBe("20260101|20260101");
  });

  it("keeps every page of one multi-page export on the same date", () => {
    const label: LabelConfig = { widthMm: 60, heightMm: 40, dpmm: 8 };
    const [base] = getAllLeaves(importZplText("^XA\n^FO20,30^A0N,30,30^FDx^FS\n^XZ", 8).pages[0]?.objects ?? []);
    if (!base) throw new Error("fixture");
    const text = (id: string, content: string): LabelObject => {
      const { dirty: _dirty, ...plain } = base;
      return { ...plain, id, props: { ...base.props, content } } as LabelObject;
    };
    const pages = [
      { objects: [text("a", "«D»")] },
      { objects: [text("b", "«D»")] },
    ];
    const { Date: FakeDate } = steppingDate(new RealDate(2026, 0, 1, 23, 59, 59));
    vi.stubGlobal("Date", FakeDate);

    const zpl = generateMultiPageZPL(label, pages, [dateVar]);
    expect(zpl).toContain("20260101");
    expect(zpl).not.toContain("20260102");
  });
});