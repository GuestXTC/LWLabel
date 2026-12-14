import { describe, it, expect } from "vitest";
import {
  NAMED_STYLE_NAME_MAX,
  normalizeStyleName,
  styleNameTaken,
  stylesForFamily,
  toNamedStyle,
  toPickedStyle,
  type NamedStyle,
} from "./namedStyles";

const style = (id: string, name: string, family: NamedStyle["family"] = "text"): NamedStyle => ({
  id,
  name,
  family,
  values: { bold: true },
});

describe("normalizeStyleName", () => {
  it("trims and returns null for blank input", () => {
    expect(normalizeStyleName("  Body  ")).toBe("Body");
    expect(normalizeStyleName("   ")).toBeNull();
  });

  it("caps the length", () => {
    const long = "x".repeat(NAMED_STYLE_NAME_MAX + 20);
    expect(normalizeStyleName(long)).toHaveLength(NAMED_STYLE_NAME_MAX);
  });
});

describe("styleNameTaken", () => {
  const styles = [style("1", "Body")];

  it("matches case-insensitively within one family", () => {
    expect(styleNameTaken(styles, "text", "body")).toBe(true);
  });

  it("allows the same name in another family", () => {
    expect(styleNameTaken(styles, "shape", "Body")).toBe(false);
  });

  it("ignores the style being renamed", () => {
    expect(styleNameTaken(styles, "text", "Body", "1")).toBe(false);
  });
});

describe("stylesForFamily", () => {
  it("filters to the target family", () => {
    const all = [style("1", "A", "text"), style("2", "B", "shape")];
    expect(stylesForFamily(all, "shape").map((s) => s.id)).toEqual(["2"]);
  });
});

describe("round trip", () => {
  it("converts a pick to a named style and back", () => {
    const picked = { family: "shape" as const, values: { thickness: 5 } };
    const named = toNamedStyle(picked, "  Frame  ", "id-1");
    expect(named).toMatchObject({ id: "id-1", name: "Frame", family: "shape", values: { thickness: 5 } });
    expect(toPickedStyle(named)).toEqual({ family: "shape", values: { thickness: 5 } });
  });

  it("copies the values so later edits don't leak into the saved style", () => {
    const values = { bold: true };
    const named = toNamedStyle({ family: "text", values }, "T", "id-2");
    values.bold = false;
    expect(named.values.bold).toBe(true);
  });
});
