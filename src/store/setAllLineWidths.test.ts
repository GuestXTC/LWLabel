import { describe, it, expect, beforeEach } from "vitest";
import { useLabelStore } from "./labelStore";
import { DEFAULT_CANVAS_SETTINGS } from "./slices/uiSlice";

beforeEach(() => {
  useLabelStore.setState({
    canvasSettings: { ...DEFAULT_CANVAS_SETTINGS },
    currentPageIndex: 0,
    selectedIds: [],
  });
});

const leaf = (type: string, props: Record<string, unknown>, extra: Record<string, unknown> = {}) => ({
  id: `${type}-${Math.random().toString(36).slice(2, 8)}`,
  type,
  x: 0,
  y: 0,
  rotation: 0,
  props,
  ...extra,
});

type Props = Record<string, unknown>;
const propsOf = (obj: unknown): Props => (obj as { props?: Props }).props ?? {};

describe("setAllLineWidths", () => {
  it("restyles every stroked type on every page, both table weights included", () => {
    useLabelStore.setState({
      pages: [
        {
          objects: [
            leaf("box", { width: 100, height: 40, thickness: 3 }),
            leaf("ellipse", { width: 40, height: 40, thickness: 1 }),
            leaf("line", { width: 100, height: 0, thickness: 2 }),
            leaf("shape", { kind: "star", width: 60, height: 60, thickness: 4, filled: false }),
            leaf("vector", { d: "M3 3", width: 80, height: 80, strokeWidth: 6 }),
            leaf("table", { rows: 2, cols: 2, cellW: 40, cellH: 20, lineWidth: 1, outerLineWidth: 2 }),
            leaf("text", { content: "A", fontHeight: 30 }),
          ] as never,
        },
        { objects: [leaf("box", { width: 10, height: 10, thickness: 9 })] as never },
      ],
      currentPageIndex: 0,
    });
    useLabelStore.getState().setAllLineWidths(5);

    const all = useLabelStore.getState().pages.flatMap((p) => p.objects);
    const byType = Object.fromEntries(all.map((o) => [o.id, o]));
    for (const o of all) {
      const p = propsOf(o);
      if (o.type === "vector") expect(p.strokeWidth).toBe(5);
      else if (o.type === "text") expect(p.fontHeight).toBe(30);
      else expect(p.thickness ?? p.lineWidth).toBe(5);
      if (o.type === "table") expect(p.outerLineWidth).toBe(5);
    }
    expect(Object.keys(byType)).toHaveLength(8);
  });

  it("leaves a locked object and one already at the weight untouched", () => {
    const locked = leaf("box", { width: 10, height: 10, thickness: 2 }, { locked: true });
    const same = leaf("box", { width: 10, height: 10, thickness: 4 });
    useLabelStore.setState({ pages: [{ objects: [locked, same] as never }], currentPageIndex: 0 });
    const before = useLabelStore.getState().pages[0]!.objects;
    useLabelStore.getState().setAllLineWidths(4);
    const after = useLabelStore.getState().pages[0]!.objects;
    // Nothing to change: the store keeps the same page reference (no history entry).
    expect(after[0]).toBe(before[0]);
    expect(propsOf(after[0]).thickness).toBe(2);
    expect(propsOf(after[1]).thickness).toBe(4);
  });

  it("respects a lock inherited from a group and rounds to a whole dot", () => {
    const inner = leaf("ellipse", { width: 10, height: 10, thickness: 1 });
    const free = leaf("line", { width: 30, height: 0, thickness: 1 });
    useLabelStore.setState({
      pages: [
        {
          objects: [
            { id: "g", type: "group", x: 0, y: 0, rotation: 0, locked: true, children: [inner], props: {} },
            free,
          ] as never,
        },
      ],
      currentPageIndex: 0,
    });
    useLabelStore.getState().setAllLineWidths(2.6);
    const objs = useLabelStore.getState().pages[0]!.objects;
    const group = objs[0] as unknown as { children: { props: Props }[] };
    expect(group.children[0]!.props.thickness).toBe(1);
    expect(propsOf(objs[1]).thickness).toBe(3);
  });
});
