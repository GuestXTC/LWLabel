import { Group, Rect, Text } from "react-konva";
import { layoutPathText } from "@lwlabel/core/lib/pathTextLayout";
import { blockLineWidthDots } from "@lwlabel/core/lib/zebraTextLayout";
import { dotsToPx } from "@lwlabel/core/lib/coordinates";
import { useNodeDraggable } from "./hooks/useNodeDraggable";
import { useColorScheme } from "../../hooks/useColorScheme";
import { selectionHandlers, type KonvaObjectProps } from "./konvaObjectProps";
import { CAPTURE_CHROME } from "../../lib/canvasImage";

type PathLeaf = Extract<KonvaObjectProps["obj"], { type: "pathText" }>;
type Props = Omit<KonvaObjectProps, "obj"> & { obj: PathLeaf };

const DEFAULT_FAMILY = "'PrintLab ZPL', sans-serif";

export function PathTextObject({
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

  const measure = (ch: string, fontHeight: number): number =>
    blockLineWidthDots(ch, fontHeight, p.fontWidth ?? 0, p.fontId);

  const { glyphs, bounds } = layoutPathText(
    {
      content: p.content,
      fontHeight: p.fontHeight,
      fontWidth: p.fontWidth,
      radius: p.radius,
      centerX: p.centerX,
      centerY: p.centerY,
      startAngle: p.startAngle,
      clockwise: p.clockwise,
    },
    measure,
  );

  const originX = offsetX + dotsToPx(obj.x, scale, dpmm);
  const originY = offsetY + dotsToPx(obj.y, scale, dpmm);
  const localOx = dotsToPx(Math.round(bounds.x), scale, dpmm);
  const localOy = dotsToPx(Math.round(bounds.y), scale, dpmm);
  const widthPx = dotsToPx(Math.round(bounds.width), scale, dpmm);
  const heightPx = dotsToPx(Math.round(bounds.height), scale, dpmm);

  return (
    <Group id={obj.id}>
      <Group x={originX} y={originY}>
        {glyphs.map((g, i) => (
          <Text
            key={`${g.ch}-${i}`}
            x={dotsToPx(Math.round(g.x), scale, dpmm)}
            y={dotsToPx(Math.round(g.y), scale, dpmm)}
            rotation={g.angle}
            offsetX={0}
            offsetY={0}
            text={g.ch}
            fontFamily={DEFAULT_FAMILY}
            fontSize={Math.max(1, dotsToPx(p.fontHeight, scale, dpmm))}
            align="center"
            verticalAlign="middle"
            fill={p.reverse ? "#ffffff" : p.color ?? "#101114"}
            globalCompositeOperation={p.reverse ? "difference" : "source-over"}
            listening={false}
          />
        ))}
        {isSelected && (
          <Rect
            name={CAPTURE_CHROME}
            x={localOx}
            y={localOy}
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
        x={originX + localOx}
        y={originY + localOy}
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
