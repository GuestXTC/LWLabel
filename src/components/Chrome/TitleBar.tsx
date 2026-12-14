import { useEffect, useState } from "react";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { DocumentTabs } from "../Documents/DocumentTabs";
import { useChrome } from "../../hooks/useChrome";

/**
 * 自绘标题栏（桌面版）：窗口去掉了系统标题栏（tauri.conf 的 decorations:false），
 * 由这一行接管「拖动窗口 / 双击最大化 / 最小化 / 最大化 / 关闭」。
 * 左侧是应用图标 + 名称，紧接着就是文档标签——和驰腾一样，标签不单独占一行。
 */
export function TitleBar() {
  const c = useChrome();
  const [maximized, setMaximized] = useState(false);

  useEffect(() => {
    const w = getCurrentWindow();
    let alive = true;
    const sync = () => {
      void w.isMaximized().then((v) => {
        if (alive) setMaximized(v);
      });
    };
    sync();
    const unlisten = w.onResized(sync);
    return () => {
      alive = false;
      void unlisten.then((fn) => fn());
    };
  }, []);

  const win = getCurrentWindow();

  return (
    // 注意：这里不能再给整行加 data-tauri-drag-region。Tauri 的拖动判定会命中
    // 祖先节点，把最小化/最大化/关闭的点击当成拖窗口，按钮就完全没反应。
    // 拖动只交给左边的图标+应用名那一块。
    <div className="flex h-11 shrink-0 items-center gap-1 border-b border-border bg-surface-2 pl-2">
      {/* 图标 + 名称：品牌位，也是拖动窗口的把手 */}
      <div data-tauri-drag-region className="flex shrink-0 items-center gap-1.5 pr-2 select-none">
        <img src="/logo-mark.png" alt="" className="h-4 w-auto" draggable={false} />
        <span data-tauri-drag-region className="text-[12.5px] font-semibold text-text">
          LWLabel
        </span>
      </div>

      <div className="flex min-w-0 flex-1 items-center">
        <DocumentTabs inline />
      </div>

      <div className="flex shrink-0 items-center self-stretch">
        <WindowButton label={c.winMinimize} onClick={() => void win.minimize()}>
          <svg viewBox="0 0 10 10" className="h-[10px] w-[10px]" aria-hidden="true">
            <path d="M2 5h6" stroke="currentColor" strokeWidth="1" />
          </svg>
        </WindowButton>
        <WindowButton
          label={maximized ? c.winRestore : c.winMaximize}
          onClick={() => void win.toggleMaximize()}
        >
          <svg viewBox="0 0 10 10" className="h-[10px] w-[10px]" aria-hidden="true">
            <rect x="2.5" y="2.5" width="5" height="5" fill="none" stroke="currentColor" strokeWidth="1" />
          </svg>
        </WindowButton>
        <WindowButton label={c.winClose} onClick={() => void win.close()} danger>
          <svg viewBox="0 0 10 10" className="h-[10px] w-[10px]" aria-hidden="true">
            <path d="M2.5 2.5l5 5M7.5 2.5l-5 5" stroke="currentColor" strokeWidth="1" />
          </svg>
        </WindowButton>
      </div>
    </div>
  );
}

function WindowButton({
  label,
  onClick,
  danger,
  children,
}: {
  label: string;
  onClick: () => void;
  danger?: boolean;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-label={label}
      title={label}
      className={`flex h-full w-[46px] items-center justify-center text-muted transition-colors ${
        danger ? "hover:bg-[#e81123] hover:text-white" : "hover:bg-black/10 hover:text-text"
      }`}
    >
      {children}
    </button>
  );
}
