import { useEffect, useRef, useState, type CSSProperties } from "react";
import { useLabelStore, selectRenderDesignLabel } from "../../store/labelStore";
import { dotsToPx } from "@lwlabel/core/lib/coordinates";
import { getTextRenderMetrics } from "@lwlabel/core/lib/labelGeometry/textRenderMetrics";
import { ZPL_FONT_HEIGHT_TO_CSS_RATIO } from "@lwlabel/core/lib/labelGeometry/textPositionTransforms";
import { resolveTextMode, type TextProps } from "@lwlabel/core/registry/text";
import type { LeafObject } from "@lwlabel/core/registry";

type TextFieldObj = LeafObject & { type: "text"; props: TextProps };

export interface InlineTextEditorProps {
  obj: TextFieldObj;
  /** Object footprint in container px (already includes ruler/pan offsets). */
  rect: { x: number; y: number; width: number; height: number };
  scale: number;
  dpmm: number;
  viewRotation: number;
  viewCenter: { x: number; y: number };
  onCommit: (content: string) => void;
  onCancel: () => void;
}

const ZPL_ROTATION_DEG: Record<TextProps["rotation"], number> = {
  N: 0,
  R: 90,
  I: 180,
  B: 270,
};

/**
 * 画布上的就地文字输入框：双击文字对象时盖在文字原位，直接输入即可改内容。
 * 单行文字回车/失焦提交、Esc 取消；多行（^FB/^TB）回车换行，Ctrl/Cmd+回车提交。
 */
export function InlineTextEditor({
  obj,
  rect,
  scale,
  dpmm,
  viewRotation,
  viewCenter,
  onCommit,
  onCancel,
}: InlineTextEditorProps) {
  const label = useLabelStore(selectRenderDesignLabel);
  const [value, setValue] = useState(() => obj.props.content ?? "");
  const areaRef = useRef<HTMLTextAreaElement | null>(null);
  const finishedRef = useRef(false);

  const metrics = getTextRenderMetrics(obj, undefined, label);
  const cssFontSize = Math.max(
    metrics
      ? metrics.fontSizeDots != null
        ? dotsToPx(metrics.fontSizeDots, scale, dpmm)
        : dotsToPx(obj.props.fontHeight, scale, dpmm) / ZPL_FONT_HEIGHT_TO_CSS_RATIO
      : rect.height,
    11,
  );

  const finish = (commit: boolean) => {
    if (finishedRef.current) return;
    finishedRef.current = true;
    if (commit) onCommit(value);
    else onCancel();
  };

  useEffect(() => {
    const el = areaRef.current;
    if (!el) return;
    const raf = requestAnimationFrame(() => {
      el.focus();
      el.select();
    });
    return () => cancelAnimationFrame(raf);
    // Only focus once per mounted editor instance.
  }, []);

  const multiline = resolveTextMode(obj.props) !== "normal" || value.includes("\n");
  const rotationDeg = ZPL_ROTATION_DEG[obj.props.rotation] ?? 0;
  const quarterTurn = rotationDeg === 90 || rotationDeg === 270;
  const cx = rect.x + rect.width / 2;
  const cy = rect.y + rect.height / 2;
  const baseW = Math.max(quarterTurn ? rect.height : rect.width, 48);
  const baseH = Math.max(quarterTurn ? rect.width : rect.height, cssFontSize * 1.25, 22);
  // Grow the box while typing so long content stays readable instead of
  // scrolling inside a tiny footprint (capped so it doesn't cover the label).
  const width = multiline
    ? baseW
    : Math.min(520, Math.max(baseW, value.length * cssFontSize * 0.78 + 16));
  const textColor = obj.props.reverse ? "#111111" : (obj.props.color ?? "#111111");
  const bold = metrics?.fontStyle === "bold";
  const background = label.backgroundColor || "#ffffff";

  // One overlay layer carries the canvas view rotation around the label center
  // so the editor stays glued to the object after rotating the view.
  const containerStyle: CSSProperties =
    viewRotation === 0
      ? { position: "absolute", inset: 0, zIndex: 15, pointerEvents: "none" }
      : {
          position: "absolute",
          inset: 0,
          zIndex: 15,
          pointerEvents: "none",
          transform: `rotate(${viewRotation}deg)`,
          transformOrigin: `${viewCenter.x}px ${viewCenter.y}px`,
        };

  return (
    <div style={containerStyle}>
      <textarea
        ref={areaRef}
        value={value}
        spellCheck={false}
        autoComplete="off"
        aria-label="Edit text"
        onChange={(e) => setValue(e.target.value)}
        onBlur={() => finish(true)}
        onKeyDown={(e) => {
          e.stopPropagation();
          if (e.nativeEvent.isComposing) return;
          if (e.key === "Escape") {
            e.preventDefault();
            finish(false);
            return;
          }
          if (e.key === "Enter") {
            if (multiline && !(e.ctrlKey || e.metaKey)) return;
            e.preventDefault();
            finish(true);
          }
        }}
        onMouseDown={(e) => e.stopPropagation()}
        onDoubleClick={(e) => e.stopPropagation()}
        style={{
          position: "absolute",
          left: rotationDeg === 0 ? rect.x : cx - width / 2,
          top: cy - baseH / 2,
          width,
          height: baseH,
          boxSizing: "border-box",
          margin: 0,
          padding: "0 1px",
          border: "2px solid var(--color-accent, #6366f1)",
          borderRadius: 3,
          outline: "none",
          boxShadow: "0 0 0 3px var(--color-accent-dim, rgba(99,102,241,0.18))",
          background,
          color: textColor,
          fontSize: cssFontSize,
          fontFamily: metrics?.fontFamily ?? "sans-serif",
          fontWeight: bold ? 700 : 400,
          fontStyle: "normal",
          lineHeight: 1.05,
          textAlign: "left",
          whiteSpace: multiline ? "pre-wrap" : "pre",
          overflow: "hidden",
          resize: "none",
          pointerEvents: "auto",
          transform: rotationDeg === 0 ? undefined : `rotate(${rotationDeg}deg)`,
          transformOrigin: "center center",
          caretColor: "var(--color-accent, #6366f1)",
        }}
      />
    </div>
  );
}