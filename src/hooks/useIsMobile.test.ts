// @vitest-environment jsdom
import { describe, expect, it } from "vitest";
import { MOBILE_COARSE_MAX_WIDTH, MOBILE_MAX_WIDTH, isMobileViewport } from "./useIsMobile";

describe("isMobileViewport", () => {
  it("窄屏一律走手机布局，无论指针类型", () => {
    expect(isMobileViewport(390, false)).toBe(true); // iPhone 竖屏
    expect(isMobileViewport(390, true)).toBe(true);
    expect(isMobileViewport(MOBILE_MAX_WIDTH, false)).toBe(true); // 断点本身算手机
  });

  it("宽屏 + 鼠标留在桌面布局", () => {
    expect(isMobileViewport(1280, false)).toBe(false);
    expect(isMobileViewport(2560, false)).toBe(false);
  });

  it("平板（粗指针、不太宽）用手机布局", () => {
    expect(isMobileViewport(1024, true)).toBe(true);
    expect(isMobileViewport(MOBILE_COARSE_MAX_WIDTH, true)).toBe(true);
    // 超过平板上限就回到桌面布局，免得大触屏一体机被误判
    expect(isMobileViewport(MOBILE_COARSE_MAX_WIDTH + 1, true)).toBe(false);
  });

  it("桌面窗口的最小宽度（900）不被当成手机", () => {
    expect(isMobileViewport(MOBILE_MAX_WIDTH + 1, false)).toBe(false);
    expect(isMobileViewport(900, false)).toBe(false);
    expect(isMobileViewport(820, false)).toBe(false);
  });

  it("触屏笔记本这类宽屏 + 粗指针仍走桌面布局", () => {
    expect(isMobileViewport(1920, true)).toBe(false);
  });
});
