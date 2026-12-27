import { Group, Rect, Text } from "react-konva";
import { layoutRichText } from "@lwlabel/core/lib/richTextLayout";
import { blockLineWidthDots } from "@lwlabel/core/lib/zebraTextLayout";
import { dotsToPx } from "@lwlabel/core/lib/coordinates";
import { useNodeDraggable } from "./hooks/useNodeDraggable";
import { useColorScheme } from "../../hooks/useColorScheme";
import { selectionHandlers, type KonvaObjectProps } from "./konvaObjectProps";
import { CAPTURE_CHROME } from "../../lib/canvasImage";

type RichLeaf = Extract<KonvaObjectProps["obj"], { type: "richText" }>;
type Props = Omit<KonvaObjectProps, "obj"> & { obj: RichLeaf };

const DEFAULT_FAMILY = "'PrintLab ZPL', sans-serif";

export function RichTextObject({
  obj,
  scale,
  dpmm,
  offsetX,
  offsetY,
  isSelected,
  onSelect,
  dragHandlers,
}: Props) {
  const p = obj.props;
  const colors = useColorScheme();
  const draggable = useNodeDraggable(obj);

  const measure = (
    text: string,
    style: { fontHeight: number; fontWidth: number; fontId?: string },
  ): number => blockLineWidthDots(text, style.fontHeight, style.fontWidth, style.fontId);

  const layout = layoutRichText(
    p.runs,
    {
      fontHeight: p.fontHeight,
      fontWidth: p.fontWidth,
      rotation: p.rotation,
      align: p.align,
      lineSpacing: p.lineSpacing,
      blockWidth: p.blockWidth,
    },
    measure,
  );

  const originX = offsetX + dotsToPx(obj.x, scale, dpmm);
  const originY = offsetY + dotsToPx(obj.y, scale, dpmm);
  const widthPx = dotsToPx(layout.width, scale, dpmm);
  const heightPx = dotsToPx(layout.height, scale, dpmm);

  return (
    <Group id={obj.id}>
      <Group x={originX} y={originY}>
        {layout.lines.flatMap((line) => {
          const segs = line.segments.flatMap((seg) => {
            const segY = dotsToPx(line.y + seg.yOffset, scale, dpmm);
            const segW = measure(seg.text, seg);
            const fill = p.reverse ? "#ffffff" : seg.color ?? p.color ?? "#101114";
            const textNode = (
              <Text
                key={`${line.y}-${seg.runId}-${seg.x}`}
                x={dotsToPx(seg.x, scale, dpmm)}
                y={segY}
                width={dotsToPx(segW, scale, dpmm)}
                text={seg.text}
                fontFamily={DEFAULT_FAMILY}
                fontSize={Math.max(1, dotsToPx(seg.fontHeight, scale, dpmm))}
                fontStyle={seg.bold ? (seg.italic ? "bold italic" : "bold") : seg.italic ? "italic" : "normal"}
                fill={fill}
                globalCompositeOperation={p.reverse ? "difference" : "source-over"}
                listening={false}
              />
            );
            if (!seg.underline) return [textNode];
            const underline = (
              <Rect
                key={`${line.y}-${seg.runId}-${seg.x}-ul`}
                x={dotsToPx(seg.x, scale, dpmm)}
                y={dotsToPx(line.y + seg.yOffset + seg.fontHeight + 1, scale, dpmm)}
                width={Math.max(1, dotsToPx(segW, scale, dpmm))}
                height={Math.max(1, dotsToPx(1, scale, dpmm))}
                fill={fill}
                globalCompositeOperation={p.reverse ? "difference" : "source-over"}
                listening={false}
              />
            );
            return [textNode, underline];
          });
          return segs;
        })}
        {isSelected && (
          <Rect
            name={CAPTURE_CHROME}
            x={0}
            y={0}
            width={widthPx}
            height={heightPx}
            stroke={colors.selection}
            strokeWidth={1}
            listening={false}
          />
        )}
      </Group>
      {/* Transparent hit area: carries selection + whole-object drag. */}
      <Rect
        x={originX}
        y={originY}
        width={Math.max(widthPx, 1)}
        height={Math.max(heightPx, 1)}
        fill="transparent"
        draggable={draggable}
        {...selectionHandlers(onSelect)}
        {...dragHandlers}
      />
    </Group>
  );
}
