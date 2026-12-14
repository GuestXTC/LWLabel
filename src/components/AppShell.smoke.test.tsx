// @vitest-environment jsdom
import { describe, it, expect, afterEach } from "vitest";
import { render, cleanup } from "@testing-library/react";
import { AppShell } from "./AppShell";
import { useLabelStore } from "../store/labelStore";

afterEach(cleanup);

describe("AppShell 冒烟", () => {
  it("能渲染出菜单、工具条、组件库、状态栏", () => {
    // Chrome labels follow the settings' language picker; pin Chinese here.
    useLabelStore.setState({ locale: "zh-hans" });
    const { container } = render(<AppShell />);
    expect(container.textContent).toContain("菜单");
    expect(container.textContent).toContain("新建");
    expect(container.textContent).toContain("组件库");
    expect(container.textContent).toContain("标签尺寸");
  });

  it("切到 English 后整条界面换成英文", () => {
    useLabelStore.setState({ locale: "en" });
    const { container } = render(<AppShell />);
    expect(container.textContent).toContain("Menu");
    expect(container.textContent).toContain("Components");
    expect(container.textContent).toContain("Label size");
  });
});
