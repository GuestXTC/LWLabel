import { getCurrentWindow } from "@tauri-apps/api/window";

/** 与 @tauri-apps/api 里未导出的 ResizeDirection 保持一致。 */
type ResizeDirection = "East" | "North" | "NorthEast" | "NorthWest" | "South" | "SouthEast" | "SouthWest" | "West";

/**
 * 自绘标题栏之后窗口没有系统边框，Windows 也不会再给拖边改大小的热区
 * （decorations:false）。这里沿窗口四边和四角铺一圈透明热区，按下就交给
 * Tauri 的 startResizeDragging，让窗口还能像普通窗口那样拉大小。
 */
const EDGES: { dir: ResizeDirection; cls: string }[] = [
  { dir: "North", cls: "left-2 right-2 top-0 h-1 cursor-ns-resize" },
  { dir: "South", cls: "left-2 right-2 bottom-0 h-1 cursor-ns-resize" },
  { dir: "West", cls: "top-2 bottom-2 left-0 w-1 cursor-ew-resize" },
  { dir: "East", cls: "top-2 bottom-2 right-0 w-1 cursor-ew-resize" },
  { dir: "NorthWest", cls: "top-0 left-0 h-2 w-2 cursor-nwse-resize" },
  { dir: "NorthEast", cls: "top-0 right-0 h-2 w-2 cursor-nesw-resize" },
  { dir: "SouthWest", cls: "bottom-0 left-0 h-2 w-2 cursor-nesw-resize" },
  { dir: "SouthEast", cls: "bottom-0 right-0 h-2 w-2 cursor-nwse-resize" },
];

export function WindowResizeHandles() {
  const win = getCurrentWindow();
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 z-[60]">
      {EDGES.map(({ dir, cls }) => (
        <div
          key={dir}
          className={`pointer-events-auto absolute ${cls}`}
          onPointerDown={(e) => {
            if (e.button !== 0) return;
            e.preventDefault();
            void win.startResizeDragging(dir);
          }}
        />
      ))}
    </div>
  );
}
