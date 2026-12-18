import { describe, expect, it } from "vitest";
import {
  expandTextSources,
  expandTextSourcesInObjects,
  isValidTextSourceName,
  textSourceEntries,
  textSourceIssue,
  textSourcesOf,
} from "./textSource";
import { makeVariableValueOf } from "./variableFormula";
import { resolveContentPreview, textSourceLookup } from "./markerResolve";
import { applyBindingToTree, resolveForRow } from "./variableBinding";
import type { LabelObject } from "../types/Group";
import type { Variable } from "../types/Variable";

let seq = 1;
const v = (name: string, patch: Partial<Variable> = {}): Variable => ({
  id: `v${seq++}`,
  name,
  fnNumber: seq,
  defaultValue: "",
  ...patch,
});
const leaf = (id: string, content: string, name?: string): LabelObject =>
  ({
    id,
    type: "text",
    x: 10,
    y: 10,
    rotation: 0,
    props: { content, fontHeight: 30, fontWidth: 0 },
    ...(name !== undefined ? { name } : {}),
  }) as unknown as LabelObject;
const group = (id: string, children: LabelObject[]): LabelObject =>
  ({ id, type: "group", x: 0, y: 0, rotation: 0, props: {}, children }) as unknown as LabelObject;

describe("text sources: naming", () => {
  it("accepts formula identifiers and rejects markers, punctuation and leading digits", () => {
    expect(isValidTextSourceName("品名")).toBe(true);
    expect(isValidTextSourceName("Title_2")).toBe(true);
    expect(isValidTextSourceName(" _x ")).toBe(true);
    expect(isValidTextSourceName("")).toBe(false);
    expect(isValidTextSourceName("2Code")).toBe(false);
    expect(isValidTextSourceName("A-B")).toBe(false);
    expect(isValidTextSourceName("有 空格")).toBe(false);
    expect(isValidTextSourceName("a«b»")).toBe(false);
  });

  it("collects named content leaves, skips collisions, invalid names and duplicates (first wins)", () => {
    const vars = [v("Tag", { defaultValue: "x" })];
    const objects = [
      group("g1", [
        leaf("a", "first", "Title"),
        leaf("b", "dupe", "Title"),
        leaf("c", "same as var", "Tag"),
        leaf("d", "bad name", "A B"),
        leaf("e", "unnamed"),
        { id: "img", type: "image", x: 0, y: 0, rotation: 0, props: { src: "x" } } as unknown as LabelObject,
      ]),
    ];
    const entries = textSourceEntries(objects, vars);
    expect(entries).toEqual([{ id: "a", name: "Title", content: "first" }]);
    const sources = textSourcesOf(objects, vars);
    expect([...sources.byName.keys()]).toEqual(["Title"]);
  });

  it("reports name issues for the properties panel", () => {
    const vars = [v("Tag")];
    const objects = [leaf("a", "x", "Title"), leaf("b", "y", "Other"), leaf("c", "z", "Tag")];
    expect(textSourceIssue("Bad Name", objects, vars, "a")).toBe("invalid");
    expect(textSourceIssue("Tag", objects, vars, "a")).toBe("variable");
    expect(textSourceIssue("Other", objects, vars, "a")).toBe("duplicate");
    expect(textSourceIssue("Title", objects, vars, "a")).toBeNull();
    expect(textSourceIssue("", objects, vars, "a")).toBeNull();
  });
});

describe("text sources: expansion and lookup", () => {
  const sources = textSourcesOf(
    [
      leaf("a", "x«B»", "A"),
      leaf("b", "y«Var»", "B"),
      leaf("c", "z«A»", "C"),
    ],
    [v("Var", { defaultValue: "1" })],
  );

  it("inlines recursively while leaving variables and unknown markers alone", () => {
    expect(expandTextSources("«A»", sources)).toBe("xy«Var»");
    expect(expandTextSources("pre«B»-«Var»-«Nope»", sources)).toBe("prey«Var»-«Var»-«Nope»");
  });

  it("keeps a cyclic reference literal instead of looping", () => {
    const cyclic = textSourcesOf([leaf("a", "a«B»", "A"), leaf("b", "b«A»", "B")], []);
    expect(expandTextSources("«A»", cyclic)).toBe("ab«A»");
  });

  it("clones only the leaves whose content changed", () => {
    const plain = leaf("p", "plain");
    const objects = [leaf("a", "«A»", "A"), plain];
    const expanded = expandTextSourcesInObjects(objects, sources);
    expect(expanded).not.toBe(objects);
    expect((expanded[0] as { props: { content: string } }).props.content).toBe("xy«Var»");
    expect(expanded[1]).toBe(plain);
    expect(expandTextSourcesInObjects(objects, { byName: new Map() })).toBe(objects);
  });

  it("lets formulas read a text source and lets a variable win the same name", () => {
    const variables = [
      v("SKU", { defaultValue: "ab-12" }),
      v("Code", { kind: "expr", formula: "upper(Title) + len(SKU)", defaultValue: "fallback" }),
    ];
    const src = textSourcesOf([leaf("a", "hello", "Title")], []);
    const valueOf = makeVariableValueOf(variables, (x) => x.defaultValue, "preview", new Date(), textSourceLookup(src, undefined, "byte"));
    expect(valueOf("Title")).toBe("hello");
    expect(valueOf("Code")).toBe("HELLO5");
    // A variable beats a source resolver claiming the same name.
    const hijack = { has: () => true, resolve: () => "hijacked" };
    const wins = makeVariableValueOf(variables, (x) => x.defaultValue, "preview", new Date(), hijack);
    expect(wins("SKU")).toBe("ab-12");
  });

  it("returns undefined for a cyclic source lookup so the marker stays literal", () => {
    const cyclic = textSourcesOf([leaf("a", "x«B»", "A"), leaf("b", "y«A»", "B")], []);
    const valueOf = makeVariableValueOf([], () => "", "preview", new Date(), textSourceLookup(cyclic, undefined, "byte"));
    expect(valueOf("A")).toBe("xy«A»");
    expect(valueOf("Missing")).toBeUndefined();
  });

  it("resolves source markers in the preview resolver and keeps schema placeholders", () => {
    const vars = [v("Var", { defaultValue: "1" }), v("Code", { kind: "expr", formula: "upper(B)", defaultValue: "d" })];
    const src = textSourcesOf([leaf("b", "row-«Var»", "B")], vars);
    expect(resolveContentPreview("[«B»|«Code»]", vars, undefined, { sources: src })).toBe("[row-1|ROW-1]");
    expect(resolveContentPreview("«B»", vars, undefined, { resolveCtrl: false, sources: src })).toBe("row-1");
  });

  it("substitutes into canvas bindings and dataset rows", () => {
    const vars = [v("Var", { defaultValue: "1" })];
    const objects = [leaf("a", "row-«Var»", "B"), leaf("t", "«B»", undefined)];
    const src = textSourcesOf(objects, vars);
    const preview = applyBindingToTree(objects, vars, null, "preview", undefined, undefined, src);
    expect((preview[1] as { props: { content: string } }).props.content).toBe("row-1");
    const dataset = { headers: ["var"], rows: [["9"]] };
    const mapping = { bindings: { [vars[0]!.id]: "var" }, headerSnapshot: ["var"] };
    expect(resolveForRow("«B»", 0, vars, dataset, mapping, new Date(), src)).toBe("row-9");
  });
});