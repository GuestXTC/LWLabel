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
import type { PrintedVariable, Variable } from "../types/Variable";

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

  it("blames the later duplicate rather than the active first leaf", () => {
    const objects = [leaf("a", "x", "Title"), leaf("b", "y", "Title"), leaf("c", "z", "Other")];
    expect(textSourceIssue("Title", objects, [], "a")).toBeNull();
    expect(textSourceIssue("Title", objects, [], "b")).toBe("duplicate");
    expect(textSourceIssue("Title", objects, [])).toBe("duplicate");
    expect(textSourceIssue("Other", objects, [], "c")).toBeNull();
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

describe("text sources: label context on separate labels", () => {
  const marked = (name: string, label: number): PrintedVariable => ({
    id: `${name}~label${label}`,
    name: `${name}~label${label}`,
    fnNumber: 100 + label,
    defaultValue: `row${label}-${name}`,
    source: { variable: v(name, { defaultValue: "base" }), labelIndex: label },
  });

  it("prefers the same label's variable for formulas and source content", () => {
    const vars: PrintedVariable[] = [
      v("SKU", { defaultValue: "base" }),
      marked("SKU", 1),
      marked("SKU", 2),
      v("Code", { kind: "expr", formula: "upper(Title)", defaultValue: "baseCode" }),
      marked("Code", 1),
      marked("Code", 2),
    ].map((x) => {
      if (x.name.startsWith("Code")) {
        return { ...x, kind: "expr" as const, formula: "upper(Title)" };
      }
      return x;
    });
    const src = textSourcesOf([leaf("t", "sku-«SKU»", "Title")], vars);
    const valueOf = makeVariableValueOf(vars, (x) => x.defaultValue, "preview", new Date(), textSourceLookup(src, undefined, "byte"));
    expect(valueOf("Title")).toBe("sku-base");
    expect(valueOf("Code")).toBe("SKU-BASE");
    expect(valueOf("Code~label1")).toBe("SKU-ROW1-SKU");
    expect(valueOf("Code~label2")).toBe("SKU-ROW2-SKU");
    // A printed source whose markers were renamed for another label still
    // resolves against the consuming formula's own label.
    const printed = textSourcesOf([leaf("t", "sku-«SKU~label2»", "Title")], vars);
    const valueOf2 = makeVariableValueOf(vars, (x) => x.defaultValue, "preview", new Date(), textSourceLookup(printed, undefined, "byte"));
    expect(valueOf2("Code")).toBe("SKU-BASE");
    expect(valueOf2("Code~label1")).toBe("SKU-ROW1-SKU");
    expect(valueOf2("Code~label2")).toBe("SKU-ROW2-SKU");
  });
});

describe("formula and source cycles: no order-dependent cache", () => {
  it("evaluates mutual expression cycles from either entry without caching the guard fallback", () => {
    const vars = [
      v("A", { kind: "expr", formula: "B", defaultValue: "fallbackA" }),
      v("B", { kind: "expr", formula: "A", defaultValue: "fallbackB" }),
    ];
    const first = makeVariableValueOf(vars, (x) => x.defaultValue);
    expect(first("A")).toBe("fallbackA");
    expect(first("B")).toBe("fallbackB");
    expect(first("A")).toBe("fallbackA");
    const reverse = makeVariableValueOf(vars, (x) => x.defaultValue);
    expect(reverse("B")).toBe("fallbackB");
    expect(reverse("A")).toBe("fallbackA");
  });

  it("evaluates cyclic text sources symmetrically from either entry", () => {
    const cyclic = textSourcesOf([leaf("a", "x«B»", "A"), leaf("b", "y«A»", "B")], []);
    const first = makeVariableValueOf([], () => "", "preview", new Date(), textSourceLookup(cyclic, undefined, "byte"));
    expect(first("A")).toBe("xy«A»");
    expect(first("B")).toBe("yx«B»");
    const reverse = makeVariableValueOf([], () => "", "preview", new Date(), textSourceLookup(cyclic, undefined, "byte"));
    expect(reverse("B")).toBe("yx«B»");
    expect(reverse("A")).toBe("xy«A»");
  });

  it("truncates over-deep chains at the same point regardless of earlier lookups", () => {
    const chain = Array.from({ length: 34 }, (_, i) =>
      v(`N${i}`, {
        kind: "expr",
        formula: i === 33 ? '"leaf"' : `N${i + 1}`,
        defaultValue: `D${i}`,
      }),
    );
    const fresh = makeVariableValueOf(chain, (x) => x.defaultValue);
    expect(fresh("N0")).toBe("D33");
    const warmed = makeVariableValueOf(chain, (x) => x.defaultValue);
    expect(warmed("N33")).toBe("leaf");
    expect(warmed("N0")).toBe("D33");
  });
});