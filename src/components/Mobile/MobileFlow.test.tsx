// @vitest-environment jsdom
import { afterEach, describe, expect, it } from "vitest";
import { act, cleanup, fireEvent, render } from "@testing-library/react";
import { AppShell } from "../AppShell";
import { VariablesPanel } from "../Variables/VariablesPanel";
import { isMobileViewport } from "../../hooks/useIsMobile";
import { useLabelStore } from "../../store/labelStore";
import { showDialog } from "../Output/OutputDialog.testkit";

const originalWidth = window.innerWidth;

function setWidth(width: number) {
  Object.defineProperty(window, "innerWidth", { configurable: true, value: width });
  window.dispatchEvent(new Event("resize"));
}

afterEach(() => {
  cleanup();
  setWidth(originalWidth);
  document.body.innerHTML = "";
});

describe("手机端布局隔离", () => {
  it("只按宽度/粗指针判定手机布局", () => {
    expect(isMobileViewport(390, false)).toBe(true);
    expect(isMobileViewport(780, false)).toBe(true);
    expect(isMobileViewport(781, false)).toBe(false);
    expect(isMobileViewport(1100, true)).toBe(true);
    expect(isMobileViewport(1400, true)).toBe(false);
  });

  it("窄屏走手机布局：三列组件抽屉、迷你选中条、属性抽屉与底部完成键", () => {
    setWidth(390);
    act(() => useLabelStore.setState({ locale: "zh-hans" }));
    const { container } = render(<AppShell />);
    expect(container.querySelector(".m-app")).not.toBeNull();
    expect(container.textContent).not.toContain("标签尺寸");

    // 组件抽屉：三列大卡片网格 + 搜索
    fireEvent.click(container.querySelectorAll(".m-tab")[0]!);
    expect(container.querySelector(".m-palette-grid")).not.toBeNull();
    expect(container.querySelectorAll(".m-palette-tile").length).toBeGreaterThanOrEqual(9);

    // 点卡片把对象放到画布中央，选中条随之出现
    fireEvent.click(container.querySelectorAll(".m-palette-tile")[0]!);
    fireEvent.click(container.querySelector(".m-sheet-head button")!);
    expect(container.querySelector(".m-selbar")).not.toBeNull();

    // 属性抽屉：大页签 + 固定底部「完成」
    fireEvent.click(container.querySelectorAll(".m-tab")[1]!);
    expect(container.querySelector(".m-sheet-footer .m-primary-btn")).not.toBeNull();
    expect(container.querySelectorAll(".m-sheet-body [role='tab']").length).toBe(4);
  });

  it("宽屏仍走原来的桌面三栏，不出现 .m-app", () => {
    setWidth(1280);
    act(() => useLabelStore.setState({ locale: "zh-hans" }));
    const { container } = render(<AppShell />);
    expect(container.querySelector(".m-app")).toBeNull();
    expect(container.textContent).toContain("标签尺寸");
    expect(container.textContent).toContain("组件库");
  });

  it("打印对话框在手机走三步向导，桌面保留原两栏", () => {
    setWidth(390);
    act(() => useLabelStore.setState({ locale: "zh-hans" }));
    const mobile = showDialog();
    const flow = mobile.container.querySelector(".m-output-flow");
    expect(flow).not.toBeNull();
    expect(mobile.container.querySelectorAll(".m-output-steps button").length).toBe(3);
    expect(mobile.container.querySelectorAll(".m-way-card").length).toBeGreaterThan(0);

    const next = () => mobile.container.querySelector(".m-output-footer .m-primary-btn")!;
    fireEvent.click(next());
    expect(flow!.querySelector(".m-output-preview-stage")).not.toBeNull();
    fireEvent.click(next());
    expect(flow!.querySelectorAll(".m-output-card").length).toBeGreaterThan(0);
    expect(flow!.textContent).toContain("上一步");
    mobile.unmount();

    cleanup();
    setWidth(1280);
    const desktop = showDialog();
    expect(desktop.container.querySelector(".m-output")).toBeNull();
    expect(desktop.container.querySelector(".output-body")).not.toBeNull();
  });
});

describe("变量面板手机卡片", () => {
  it("mobile 时每个变量渲染为独立卡片", () => {
    act(() => {
      useLabelStore.setState({
        locale: "zh-hans",
        pages: [{ objects: [] }],
        currentPageIndex: 0,
        dataset: null,
        columnMapping: null,
        variables: [
          { id: "v1", name: "sku", fnNumber: 1, defaultValue: "A-001" },
          { id: "v2", name: "lot", fnNumber: 2, defaultValue: "L1" },
        ],
      });
    });
    const { container } = render(<VariablesPanel mobile />);
    expect(container.querySelector(".m-vars")).not.toBeNull();
    expect(container.querySelectorAll(".m-var-card").length).toBe(2);
    expect(container.querySelectorAll(".m-var-card input").length).toBeGreaterThan(0);
  });
});