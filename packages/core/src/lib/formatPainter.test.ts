import { describe, it, expect } from "vitest";
import { applyPickedStyle, familyOfGroup, pickStyle, type StyleFamily } from "./formatPainter";
import type { PropSpec } from "../types/propSpec";

const specs = (...keys: string[]): Record<string, PropSpec> => {
  const out: Record<string, PropSpec> = {};
  for (const k of keys) out[k] = { type: "string" };
  return out;
};

describe("familyOfGroup", () => {
  it("maps registry groups onto style families", () => {
    expect(familyOfGroup("text")).toBe("text");
    expect(familyOfGroup("shape")).toBe("shape");
    expect(familyOfGroup("code-1d")).toBe("code1d");
    expect(familyOfGroup("code-2d")).toBe("code2d");
    expect(familyOfGroup("legacy")).toBe("legacy");
  });
});

describe("pickStyle", () => {
  it("collects only the family's style props, never content or geometry", () => {
    const picked = pickStyle("text", {
      content: "SN-0001",
      x: 10,
      y: 20,
      fontHeight: 30,
      bold: true,
      color: "#101114",
    });
    expect(picked).not.toBeNull();
    expect(picked?.values).toEqual({ fontHeight: 30, bold: true, color: "#101114" });
    expect(picked?.values).not.toHaveProperty("content");
    expect(picked?.values).not.toHaveProperty("x");
  });

  it("returns null when the leaf carries no style worth copying", () => {
    expect(pickStyle("code1d", { content: "123", moduleWidth: 2 })).toBeNull();
  });

  it("shape and text colours stay in separate families", () => {
    const shape = pickStyle("shape", { thickness: 4, color: "B" });
    expect(shape?.family).toBe("shape");
    expect(shape?.values).toEqual({ thickness: 4, color: "B" });
  });
});

describe("applyPickedStyle", () => {
  it("applies family-matching props that the target type supports", () => {
    const picked = pickStyle("shape", { thickness: 5, color: "W" });
    expect(picked).not.toBeNull();
    const next = applyPickedStyle(picked!, "shape", specs("thickness", "color"), { thickness: 2, color: "B" });
    expect(next).toEqual({ thickness: 5, color: "W" });
  });

  it("refuses to cross families", () => {
    const picked = pickStyle("text", { bold: true });
    const props = { thickness: 3 };
    expect(applyPickedStyle(picked!, "shape", specs("thickness"), props)).toBe(props);
  });

  it("skips props the target type does not declare", () => {
    const picked = pickStyle("text", { bold: true, blockJustify: "C" });
    const next = applyPickedStyle(picked!, "text", specs("bold"), { bold: false });
    expect(next).toEqual({ bold: true });
  });

  it("returns the same reference when nothing changes", () => {
    const picked = pickStyle("text", { bold: true });
    const props = { bold: true };
    expect(applyPickedStyle(picked!, "text", specs("bold"), props)).toBe(props);
  });

  it("never writes into the source props", () => {
    const picked = pickStyle("text", { bold: true });
    const target = { bold: false };
    applyPickedStyle(picked!, "text", specs("bold"), target);
    expect(target.bold).toBe(false);
  });
});

describe("cross-family guard", () => {
  it("text colour (hex) does not land on a shape's B/W colour", () => {
    const picked = pickStyle("text", { color: "#ff0000" });
    const shapeProps = { color: "B" };
    expect(applyPickedStyle(picked!, "shape" as StyleFamily, specs("color"), shapeProps)).toBe(shapeProps);
  });
});
