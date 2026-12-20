import { beforeEach, describe, expect, it } from "vitest";
import { useLabelStore } from "../labelStore";
import type { LabelObject, Page } from "@lwlabel/core/types/Group";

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

describe("renaming a text source through updateObject", () => {
  const state = () => useLabelStore.getState();

  beforeEach(() => {
    useLabelStore.setState({
      label: { widthMm: 100, heightMm: 60, dpmm: 8 },
      pages: [
        {
          objects: [
            leaf("src", "Hello", "Title"),
            leaf("f1", "A:«Title»"),
            group("g", [leaf("f2", "«Title»/«Title»")]),
          ],
        } as Page,
      ],
      variables: [
        { id: "sku", name: "SKU", fnNumber: 1, defaultValue: "S1" },
        { id: "code", name: "Code", fnNumber: 2, defaultValue: "C", kind: "expr", formula: 'upper(Title) + "Title"' },
      ],
      columnMapping: null,
      selectedIds: [],
      currentPageIndex: 0,
      sourceEdit: { status: "off" },
      previewMode: { status: "idle" },
    });
    useLabelStore.temporal.getState().clear();
  });

  it("ripples content markers on the page and formula identifiers, leaving strings and functions alone", () => {
    state().updateObject("src", { name: "Heading" });
    const objects = state().pages[0]!.objects;
    expect((objects[0] as { name?: string }).name).toBe("Heading");
    expect((objects[0] as { props: { content: string } }).props.content).toBe("Hello");
    expect((objects[1] as { props: { content: string } }).props.content).toBe("A:«Heading»");
    const nested = (objects[2] as { children: LabelObject[] }).children[0] as { props: { content: string } };
    expect(nested.props.content).toBe("«Heading»/«Heading»");
    const code = state().variables.find((v) => v.name === "Code")!;
    expect(code.formula).toBe('upper(Heading) + "Title"');
    expect(code.id).toBe("code");
  });

  it("does not ripple onto a rename that collides with a variable or belongs to an inactive duplicate", () => {
    state().updateObject("src", { name: "SKU" });
    expect((state().pages[0]!.objects[1] as { props: { content: string } }).props.content).toBe("A:«Title»");
    expect(state().variables.find((v) => v.name === "Code")!.formula).toBe('upper(Title) + "Title"');

    // Restore the active name and add a second, shadowed leaf named Title.
    state().updateObject("src", { name: "Title" });
    useLabelStore.setState({
      pages: [
        {
          objects: [
            leaf("src", "Hello", "Title"),
            leaf("shadow", "Shadow", "Title"),
            leaf("f1", "A:«Title»"),
          ],
        } as Page,
      ],
    });
    state().updateObject("shadow", { name: "ShadowName" });
    expect((state().pages[0]!.objects[2] as { props: { content: string } }).props.content).toBe("A:«Title»");
  });

  it("does not ripple when the new name belongs to another leaf, even if this source comes first", () => {
    useLabelStore.setState({
      pages: [
        {
          objects: [
            leaf("src", "Hello", "Title"),
            leaf("taken", "Taken", "Taken"),
            leaf("f1", "A:«Title»"),
          ],
        } as Page,
      ],
    });
    state().updateObject("src", { name: "Taken" });
    expect((state().pages[0]!.objects[2] as { props: { content: string } }).props.content).toBe("A:«Title»");
  });
});