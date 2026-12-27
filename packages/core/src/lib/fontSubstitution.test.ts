import { describe, it, expect } from "vitest";
import {
  collectUsedFonts,
  fontKeyOf,
  fontSubstitutionPatch,
  fontTargetFromKey,
  labelOfFontKey,
} from "./fontSubstitution";

const objs = [
  { id: "t1", type: "text", props: { fontId: "0" } },
  { id: "t2", type: "text", props: { printerFontName: "arial.ttf" } },
  {
    id: "r1",
    type: "richText",
    props: { runs: [{ id: "a", text: "x", fontId: "0" }, { id: "b", text: "y" }] },
  },
  { id: "box", type: "box", props: {} },
];

describe("font key helpers", () => {
  it("keys ids and file references the way the font picker does", () => {
    expect(fontKeyOf({ fontId: "E" })).toBe("id:E");
    expect(fontKeyOf({ printerFontName: "arial.ttf" })).toBe("file:arial.ttf");
    expect(fontKeyOf({})).toBe("");
    expect(labelOfFontKey("id:E")).toBe("E");
    expect(labelOfFontKey("file:arial.ttf")).toBe("arial.ttf");
  });

  it("round-trips picker values into prop patches", () => {
    expect(fontTargetFromKey("id:E")).toEqual({ fontId: "E" });
    expect(fontTargetFromKey("file:arial.ttf")).toEqual({ printerFontName: "arial.ttf" });
    expect(fontTargetFromKey("")).toEqual({});
  });
});

describe("collectUsedFonts", () => {
  it("counts own props and rich-text runs under one key", () => {
    const used = collectUsedFonts(objs);
    const id0 = used.find((u) => u.key === "id:0");
    expect(id0?.count).toBe(2);
    expect(id0?.objectIds).toEqual(["t1", "r1"]);
    const file = used.find((u) => u.key === "file:arial.ttf");
    expect(file?.count).toBe(1);
    expect(file?.objectIds).toEqual(["t2"]);
    expect(used.find((u) => u.key === "")).toBeUndefined();
  });
});

describe("fontSubstitutionPatch", () => {
  it("rewrites the object's own font and clears the opposite field", () => {
    const patch = fontSubstitutionPatch(objs[0]!, "id:0", { fontId: "E" });
    expect(patch).toEqual({ fontId: "E", printerFontName: undefined });
    expect(fontSubstitutionPatch(objs[1]!, "id:0", { fontId: "E" })).toBeNull();
  });

  it("rewrites rich-text runs that referenced the old id", () => {
    const patch = fontSubstitutionPatch(objs[2]!, "id:0", { fontId: "E" });
    const runs = patch?.runs as { id: string; fontId?: string }[];
    expect(runs[0]?.fontId).toBe("E");
    expect(runs[1]?.fontId).toBeUndefined();
  });
});