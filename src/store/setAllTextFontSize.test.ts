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

const text = (id: string, props: Record<string, unknown> = {}) => ({
  id,
  type: "text",
  x: 10,
  y: 10,
  rotation: 0,
  props: { content: "苏州", fontHeight: 30, fontWidth: 0, rotation: "N", reverse: false, ...props },
});

type Props = Record<string, unknown>;
const propsOf = (obj: unknown): Props => (obj as { props?: Props }).props ?? {};

describe("setAllTextFontSize", () => {
  it("改所有页面的每段文字字高，其它对象不动", () => {
    useLabelStore.setState({
      pages: [
        { objects: [text("a"), { id: "b", type: "rect", x: 0, y: 0, rotation: 0, props: {} }] as never },
        { objects: [text("c", { fontHeight: 48 })] as never },
      ],
      currentPageIndex: 0,
    });
    useLabelStore.getState().setAllTextFontSize(24);

    const pages = useLabelStore.getState().pages;
    const texts = pages.flatMap((p) => p.objects.filter((o) => o.type === "text"));
    for (const t of texts) expect(propsOf(t).fontHeight).toBe(24);
    expect(pages[0]!.objects[1]!.type).toBe("rect");
  });

  it("锁定文字保持原字号", () => {
    useLabelStore.setState({
      pages: [{ objects: [{ ...text("a", { fontHeight: 30 }), locked: true }] as never }],
      currentPageIndex: 0,
    });
    useLabelStore.getState().setAllTextFontSize(16);
    expect(propsOf(useLabelStore.getState().pages[0]!.objects[0]!).fontHeight).toBe(30);
  });

  it("已经是目标字号时不产生新状态（不占撤销记录）", () => {
    useLabelStore.setState({
      pages: [{ objects: [text("a", { fontHeight: 24 })] as never }],
      currentPageIndex: 0,
    });
    const before = useLabelStore.getState().pages;
    useLabelStore.getState().setAllTextFontSize(24);
    expect(useLabelStore.getState().pages).toBe(before);
  });
});
