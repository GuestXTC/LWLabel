import { useEffect, useState } from "react";

/** 手机布局的断点：竖屏手机、横屏手机与小平板都落在这一侧；
 *  PC 窗口再窄也不会误判成手机（它靠 coarse 指针条件区分）。 */
export const MOBILE_MAX_WIDTH = 780;
export const MOBILE_COARSE_MAX_WIDTH = 1200;

/** 纯函数，方便单测：宽度 + 是否粗指针 → 该不该用手机布局。 */
export function isMobileViewport(width: number, coarsePointer: boolean): boolean {
  if (width <= MOBILE_MAX_WIDTH) return true;
  // 平板（粗指针且不太宽）也用手机布局：三栏在 1000px 左右的触屏上一样挤。
  return coarsePointer && width <= MOBILE_COARSE_MAX_WIDTH;
}

function readNow(): boolean {
  if (typeof window === "undefined" || typeof window.matchMedia !== "function") return false;
  return isMobileViewport(window.innerWidth, window.matchMedia("(pointer: coarse)").matches);
}

/** 屏幕尺寸一变就重算，转屏时桌面/手机布局能即时切换。
 *  useSyncExternalStore 的等价写法，但避免在测试环境里依赖它的 polyfill。 */
export function useIsMobile(): boolean {
  const [mobile, setMobile] = useState(readNow);

  useEffect(() => {
    const update = () => setMobile(readNow());
    update();
    window.addEventListener("resize", update);
    window.addEventListener("orientationchange", update);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("orientationchange", update);
    };
  }, []);

  return mobile;
}
