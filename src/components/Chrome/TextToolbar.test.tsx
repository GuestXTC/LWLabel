// @vitest-environment jsdom
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import { render, screen, fireEvent, cleanup, waitFor } from "@testing-library/react";

// 真 Select 基于 react-aria，在 jsdom 里初始化 focus 事件会崩，这里换成原生 select。
vi.mock("../ui/Select", () => ({
  Select: ({ ariaLabel, value, groups, disabled, onChange }: {
    ariaLabel?: string;
    value: string;
    groups: { options: { value: string; label: string }[] }[];
    disabled?: boolean;
    onChange: (v: string) => void;
  }) => (
    <select aria-label={ariaLabel} value={value} disabled={disabled} onChange={(e) => onChange(e.target.value)}>
      {groups.flatMap((g) => g.options).map((o) => (
        <option key={o.value} value={o.value}>{o.label}</option>
      ))}
    </select>
  ),
}));

import type * as SystemFontPickModule from "../../lib/systemFontPick";
// 内置字体 + 本机系统字体各一条：系统字体分组里的字体要能像内置字体一样被选中。
const BUNDLED_FONT = { family: "Noto Sans SC", style: "Regular", path: "C:\\App\\fonts\\NotoSansSC-Regular.ttf", file_name: "NotoSansSC-Regular.ttf", bytes: 1000, restricted: false, variable: false, bundled: true };
const SYSTEM_FONT = { family: "Microsoft YaHei", style: "Regular", path: "C:\\Windows\\Fonts\\msyh.ttc", file_name: "msyh.ttc", bytes: 1000, restricted: false, variable: false, bundled: false };
vi.mock("../../lib/systemFonts", () => ({
  listSystemFonts: vi.fn(async () => [BUNDLED_FONT, SYSTEM_FONT]),
  readSystemFont: vi.fn(async () => new Uint8Array([0, 1, 0, 0])),
}));
vi.mock("../../lib/systemFontPick", async (importOriginal) => {
  const actual = await importOriginal<typeof SystemFontPickModule>();
  return { ...actual, loadSystemFont: vi.fn(async () => undefined) };
});
import { useLabelStore } from "../../store/labelStore";
import { DEFAULT_CANVAS_SETTINGS } from "../../store/slices/uiSlice";
import { TextToolbar } from "./TextToolbar";

const text = (id: string, props: Record<string, unknown> = {}) => ({
  id,
  type: "text",
  x: 10,
  y: 10,
  rotation: 0,
  props: { content: "苏州", fontHeight: 30, fontWidth: 0, rotation: "N", reverse: false, ...props },
});

const propsOf = (id: string) => {
  const objs = useLabelStore.getState().pages[0]!.objects as unknown as { id: string; props: Record<string, unknown> }[];
  return objs.find((o) => o.id === id)!.props;
};

beforeEach(() => {
  useLabelStore.setState({
    // Chrome labels follow the settings' language picker; pin Chinese so the
    // textual assertions below stay readable.
    locale: "zh-hans",
    canvasSettings: { ...DEFAULT_CANVAS_SETTINGS },
    currentPageIndex: 0,
    pages: [{ objects: [text("a"), text("b", { fontHeight: 40 })] as never }],
    selectedIds: [],
  });
});

afterEach(cleanup);

describe("TextToolbar", () => {
  it("没选中文字时给出提示，按钮不可用", () => {
    render(<TextToolbar />);
    expect(screen.getByText("选中文字后可调整")).toBeTruthy();
    expect(screen.getByLabelText(/粗体/).hasAttribute("disabled")).toBe(true);
  });

  it("选中文字后粗体/反白一次改到所有选中的文字对象", () => {
    useLabelStore.setState({ selectedIds: ["a", "b"] });
    render(<TextToolbar />);

    fireEvent.click(screen.getByLabelText(/粗体/));
    expect(propsOf("a").bold).toBe(true);
    expect(propsOf("b").bold).toBe(true);

    fireEvent.click(screen.getByLabelText(/反白/));
    expect(propsOf("a").reverse).toBe(true);
    expect(propsOf("b").reverse).toBe(true);

    fireEvent.click(screen.getByLabelText(/粗体/));
    expect(propsOf("a").bold).toBe(false);
  });

  it("普通 ^A 单行文字的对齐按钮是灰的（只有块文本能对齐）", () => {
    useLabelStore.setState({ selectedIds: ["a"] });
    render(<TextToolbar />);
    expect(screen.getByLabelText(/左对齐/).hasAttribute("disabled")).toBe(true);
  });

  it("语言换成 English 后工具条标题随之切换", () => {
    useLabelStore.setState({ locale: "en" });
    render(<TextToolbar />);
    expect(screen.getByRole("toolbar").getAttribute("aria-label")).toBe("Text formatting");
    expect(screen.getByLabelText("Text height")).toBeTruthy();
  });

  it("选中「系统字体」分组里的本机字体后写到选中文字上", async () => {
    useLabelStore.setState({ selectedIds: ["a"] });
    render(<TextToolbar />);
    const fontSelect = screen.getAllByRole("combobox")[0] as HTMLSelectElement;
    await waitFor(() => {
      expect([...fontSelect.options].map((o) => o.value)).toContain(`sys:${SYSTEM_FONT.path}`);
    });

    fireEvent.change(fontSelect, { target: { value: `sys:${SYSTEM_FONT.path}` } });

    await waitFor(() => {
      expect(propsOf("a").printerFontName).toBe("msyh.ttc");
    });
    expect(propsOf("a").fontId).toBeUndefined();
    // 选完后下拉仍显示这项系统字体，而不是退回文件名或空白。
    expect(fontSelect.value).toBe(`sys:${SYSTEM_FONT.path}`);
  });
});
