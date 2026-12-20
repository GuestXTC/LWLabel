import { beforeEach, describe, expect, it } from "vitest";
import { stampDirtyLeaves } from "./dirtyTracking";
import { useLabelStore } from "./labelStore";
import type { LabelObject, Page } from "@lwlabel/core/types/Group";
import type { Variable } from "@lwlabel/core/types/Variable";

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

const overlayPage = (objects: LabelObject[]): Page =>
  ({ objects, overlay: { segments: [], v: 3, regenSafe: true } as never }) as Page;

const contentOf = (o: LabelObject | undefined): string | undefined =>
  (o as { props?: { content?: string } } | undefined)?.props?.content;

const withContent = (o: LabelObject, content: string): LabelObject =>
  ({ ...o, props: { ...(o as { props: object }).props, content } }) as unknown as LabelObject;

describe("text-source dirty tracking on overlay pages", () => {
  it("stamps a referencing leaf dirty when the source's content changes", () => {
    const src = leaf("src", "hello", "Title");
    const field = leaf("f", "«Title»");
    const plain = leaf("p", "plain");
    const next = [withContent(src, "bye"), field, plain];
    const out = stampDirtyLeaves([overlayPage([src, field, plain])], [overlayPage(next)]);
    expect(out[0]!.objects[0]!.dirty).toBe(true);
    expect(out[0]!.objects[1]!.dirty).toBe(true);
    expect(out[0]!.objects[2]!.dirty).toBeFalsy();
  });

  it("stamps through source chains and expression formulas", () => {
    const b = leaf("b", "x", "B");
    const a = leaf("a", "«B»", "A");
    const field = leaf("c", "«Code»");
    const code: Variable = { id: "v", name: "Code", fnNumber: 1, defaultValue: "d", kind: "expr", formula: "upper(A)" };
    const nextB = withContent(b, "y");
    const out = stampDirtyLeaves([overlayPage([b, a, field])], [overlayPage([nextB, a, field])], false, [code]);
    expect(out[0]!.objects[0]!.dirty).toBe(true);
    expect(out[0]!.objects[1]!.dirty).toBe(true);
    expect(out[0]!.objects[2]!.dirty).toBe(true);
  });

  it("stamps references when the source is renamed, without touching unrelated pages", () => {
    const src = leaf("src", "hello", "Title");
    const field = leaf("f", "«Title»");
    const renamed = { ...src, name: "Heading" };
    const out = stampDirtyLeaves([overlayPage([src, field])], [overlayPage([renamed, field])]);
    expect(out[0]!.objects[0]!.dirty).toBeFalsy();
    expect(out[0]!.objects[1]!.dirty).toBe(true);

    const noOverlay = stampDirtyLeaves([{ objects: [src, field] }], [{ objects: [renamed, field] }]);
    expect(noOverlay[0]!.objects[1]!.dirty).toBeFalsy();
  });
});

describe("dirtyTracking middleware passes variables to text-source dependents", () => {
  const state = () => useLabelStore.getState();

  beforeEach(() => {
    useLabelStore.setState({
      label: { widthMm: 100, heightMm: 60, dpmm: 8 },
      pages: [overlayPage([leaf("src", "hello", "Title"), leaf("f", "«Code»")])],
      variables: [{ id: "v-code", name: "Code", fnNumber: 1, defaultValue: "d", kind: "expr", formula: "upper(Title)" }],
      columnMapping: null,
      selectedIds: [],
      currentPageIndex: 0,
      sourceEdit: { status: "off" },
      previewMode: { status: "idle" },
    });
    useLabelStore.temporal.getState().clear();
  });

  it("marks a formula-referencing leaf dirty on a source content edit", () => {
    const src = state().pages[0]!.objects[0]!;
    state().updateObject("src", { props: { content: "bye" } });
    const objects = state().pages[0]!.objects;
    expect(contentOf(objects[0])).toBe("bye");
    expect(src.dirty).toBeFalsy();
    expect(objects[0]!.dirty).toBe(true);
    expect(objects[1]!.dirty).toBe(true);
  });
});