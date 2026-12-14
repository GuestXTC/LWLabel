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

describe("setAllTextFonts", () => {
  it("restyles every text on every page and leaves other types alone", () => {
    useLabelStore.setState({
      pages: [
        { objects: [text("a", { fontId: "0" }), { id: "b", type: "rect", x: 0, y: 0, rotation: 0, props: {} }] as never },
        { objects: [text("c", { printerFontName: "L_10646.TTF" })] as never },
      ],
      currentPageIndex: 0,
    });
    useLabelStore.getState().setAllTextFonts({ printerFontName: "msyh.ttf" });

    const pages = useLabelStore.getState().pages;
    const texts = pages.flatMap((p) => p.objects.filter((o) => o.type === "text"));
    expect(texts).toHaveLength(2);
    for (const t of texts) {
      expect(propsOf(t).printerFontName).toBe("msyh.ttf");
      expect(propsOf(t).fontId).toBeUndefined();
    }
    expect(pages[0]!.objects[1]!.type).toBe("rect");
  });

  it("clears both keys when asked for the default face", () => {
    useLabelStore.setState({
      pages: [{ objects: [text("a", { printerFontName: "msyh.ttf" })] as never }],
      currentPageIndex: 0,
    });
    useLabelStore.getState().setAllTextFonts({});
    const p = propsOf(useLabelStore.getState().pages[0]!.objects[0]!);
    expect(p.printerFontName).toBeUndefined();
    expect(p.fontId).toBeUndefined();
  });

  it("leaves locked text on its own face", () => {
    useLabelStore.setState({
      pages: [{ objects: [{ ...text("a", { fontId: "0" }), locked: true }] as never }],
      currentPageIndex: 0,
    });
    useLabelStore.getState().setAllTextFonts({ fontId: "A" });
    expect(propsOf(useLabelStore.getState().pages[0]!.objects[0]!).fontId).toBe("0");
  });
});

