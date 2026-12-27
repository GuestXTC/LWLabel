import { useEffect } from "react";
import { designFileErrors } from "@lwlabel/core/lib/designFile";
import { useLabelStore } from "../store/labelStore";
import { isDesktopShell } from "../lib/platform";
import { openLabelFileText, editableOpenedPath } from "../lib/openLabelFile";
import { prefetchSystemFonts } from "../lib/systemFontPick";
import { openDocument } from "../lib/documentTabs";
import { basename, dirname } from "../lib/fileDialogs";
import { unsupportedExternalMessage } from "../locales/migrationStrings";

// 动态 import 放在模块级的 loader 里，钩子内部只调函数（react-hooks 规则不接受
// 钩子体内的 import 表达式，也顺带把 Tauri 包挡在 web 主包之外）。
const loadTauri = () => Promise.all([import("@tauri-apps/api/core"), import("@tauri-apps/api/event")]);

async function readDesign(path: string): Promise<string> {
  const [{ invoke }] = await loadTauri();
  return invoke<string>("read_design_file", { path });
}

async function readStartupDesign(): Promise<string | null> {
  const [{ invoke }] = await loadTauri();
  return invoke<string | null>("open_design_arg");
}

async function readPendingDesign(): Promise<string | null> {
  const [{ invoke }] = await loadTauri();
  return invoke<string | null>("open_design_ready");
}

async function listenForOpen(cb: (path: string) => void): Promise<() => void> {
  const [, { listen }] = await loadTauri();
  const unlisten = await listen<string>("open-design-file", (event) => cb(event.payload));
  return unlisten;
}

/**
 * 双击 .lw/.prn/.xtc/.ddl 等文件打开本程序时，文件路径通过命令行参数（首次启动）或
 * single-instance 的 open-design-file 事件（程序已在运行）传进来。读盘走 Rust
 * 的 read_design_file（绕开 fs 插件作用域），内容交给 openLabelFileText 按内容分流：
 * JSON 设计文件直接载入，旧 .xtc / .ddl 工程或裸 ZPL 指令文本走同一套导入校验。
 */
export function useOpenDesignFromOs(): void {
  useEffect(() => {
    if (!isDesktopShell) return;
    let disposed = false;
    let unlisten: (() => void) | undefined;

    const openPath = async (path: string) => {
      const blocked = unsupportedExternalMessage(basename(path), useLabelStore.getState().locale);
      if (blocked) {
        useLabelStore.getState().setUserError(blocked);
        return;
      }
      try {
        const text = await readDesign(path);
        // 只有「本应用自己存的 .lw/.prn/.zpl 设计」和可回写的旧工程 .xtc 才记路径，
        // 保存时才能原位覆盖；裸 ZPL / .ddl / .json 打开后保存走另存为。
        const remember = editableOpenedPath(path, text);
        openDocument(basename(path), openLabelFileText, text, remember, dirname(path));
      } catch {
        useLabelStore.getState().setUserError(designFileErrors.parse_error);
      }
    };

    void (async () => {
      try {
        // Register the second-instance listener before any slow startup work so a
        // double-click while the app is still booting is not dropped.
        const off = await listenForOpen((path) => void openPath(path));
        if (disposed) {
          off();
          return;
        }
        unlisten = off;
        // 模板导入要同步挑字族替代字体，先把系统字体列表备好。
        await prefetchSystemFonts();
        const startup = await readStartupDesign();
        if (startup) await openPath(startup);
        // 告知 Rust 前端监听已就绪，并取走启动期间暂存的第二个文件路径。
        const pending = await readPendingDesign();
        if (pending) await openPath(pending);
      } catch {
        // 没有 Tauri 运行时（例如浏览器里跑）就什么都不做。
      }
    })();

    return () => {
      disposed = true;
      unlisten?.();
    };
  }, []);
}
