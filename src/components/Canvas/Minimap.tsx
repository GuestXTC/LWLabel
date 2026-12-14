import { useRef } from "react";
import { useLabelStore } from "../../store/labelStore";
import { minimapStrings } from "../../locales/minimapStrings";
import {
  clipToContent,
  contentFits,
  minimapLayout,
  panToContentPoint,
  viewportInContent,
  type Size,
} from "./minimapMath";

const BOX: Size = { w: 148, h: 104 };

/**
 * Navigator thumbnail in the canvas corner: the whole label at a glance with
 * the visible area outlined, and click/drag to move the view. It reads the
 * same pan/zoom the stage uses, so it never drifts from what is on screen.
 */
export function Minimap({
  content,
  container,
  pan,
  onPanChange,
}: {
  content: Size;
  container: Size;
  pan: { x: number; y: number };
  onPanChange: (p: { x: number; y: number }) => void;
}) {
  const locale = useLabelStore((s) => s.locale);
  const s = minimapStrings(locale);
  const draggingRef = useRef(false);
  const svgRef = useRef<SVGSVGElement>(null);

  const { size, scale } = minimapLayout(content, BOX);
  if (scale <= 0) return null;

  const view = clipToContent(viewportInContent(content, container, pan), content);
  const fits = contentFits(content, container);

  const jumpTo = (clientX: number, clientY: number) => {
    const el = svgRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const px = (clientX - rect.left) / scale;
    const py = (clientY - rect.top) / scale;
    onPanChange(panToContentPoint(content, px, py));
  };

  return (
    <div className="pointer-events-auto flex flex-col gap-1 rounded-lg border border-border bg-surface/95 p-1.5 shadow-sm backdrop-blur-sm">
      <div className="flex items-center justify-between gap-2 px-0.5">
        <span className="text-[9px] font-medium uppercase tracking-wide text-muted">{s.title}</span>
        {fits && <span className="text-[9px] text-muted">{s.allVisible}</span>}
      </div>
      <svg
        ref={svgRef}
        width={size.w}
        height={size.h}
        role="img"
        aria-label={s.hint}
        className="cursor-crosshair rounded-sm"
        onPointerDown={(e) => {
          e.preventDefault();
          e.currentTarget.setPointerCapture(e.pointerId);
          draggingRef.current = true;
          jumpTo(e.clientX, e.clientY);
        }}
        onPointerMove={(e) => {
          if (!draggingRef.current) return;
          jumpTo(e.clientX, e.clientY);
        }}
        onPointerUp={() => {
          draggingRef.current = false;
        }}
        onPointerCancel={() => {
          draggingRef.current = false;
        }}
        // The wheel belongs to the canvas zoom, never to this thumbnail.
        onWheel={(e) => e.stopPropagation()}
      >
        <rect x={0} y={0} width={size.w} height={size.h} fill="var(--color-surface-2)" rx={2} />
        <rect
          x={0.5}
          y={0.5}
          width={Math.max(0, size.w - 1)}
          height={Math.max(0, size.h - 1)}
          fill="var(--color-surface)"
          stroke="var(--color-border)"
          rx={2}
        />
        {view && (
          <rect
            x={view.x * scale}
            y={view.y * scale}
            width={Math.max(1, view.w * scale)}
            height={Math.max(1, view.h * scale)}
            fill="var(--color-accent)"
            fillOpacity={0.12}
            stroke="var(--color-accent)"
            strokeWidth={1}
            rx={1}
          />
        )}
      </svg>
    </div>
  );
}
