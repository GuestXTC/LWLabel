import { Group, Rect } from "react-konva";
import { CAPTURE_CHROME } from "../../lib/canvasImage";
import { ACROSS_GAP, type AcrossLayoutPx } from "./acrossLayout";
import { PAPER_SHADOW } from "./paperShadow";

interface Props {
  across: AcrossLayoutPx;
  /** Left edge of the sheet in px. */
  linerX: number;
  /** Top edge of the sheet in px. */
  linerY: number;
  width: number;
  height: number;
  background: string;
}

interface GapRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** The spaces between label cells, horizontally and vertically, leaving the sheet margins out. */
function gapRects(labels: AcrossLayoutPx["labels"]): GapRect[] {
  const gaps: GapRect[] = [];
  const rowKeys = [...new Set(labels.map((l) => `${l.y}:${l.height}`))];
  for (const key of rowKeys) {
    const row = labels.filter((l) => `${l.y}:${l.height}` === key).sort((a, b) => a.x - b.x);
    for (let i = 1; i < row.length; i++) {
      const prev = row[i - 1];
      const next = row[i];
      if (!prev || !next) continue;
      const from = prev.x + prev.width;
      if (next.x > from) gaps.push({ x: from, y: prev.y, width: next.x - from, height: prev.height });
    }
  }
  const colKeys = [...new Set(labels.map((l) => `${l.x}:${l.width}`))];
  for (const key of colKeys) {
    const col = labels.filter((l) => `${l.x}:${l.width}` === key).sort((a, b) => a.y - b.y);
    for (let i = 1; i < col.length; i++) {
      const prev = col[i - 1];
      const next = col[i];
      if (!prev || !next) continue;
      const from = prev.y + prev.height;
      if (next.y > from) gaps.push({ x: prev.x, y: from, width: prev.width, height: next.y - from });
    }
  }
  return gaps;
}

/** Splits the sheet paper into its label cells, leaving margins and gaps canvas-coloured. */
export function AcrossPaper({ across, linerX, linerY, width, height, background }: Props) {
  const labels = across.labels.map((l) => ({ x: linerX + l.x, y: linerY + l.y, width: l.width, height: l.height }));
  const gaps = gapRects(across.labels).map((g) => ({
    x: linerX + g.x,
    y: linerY + g.y,
    width: g.width,
    height: g.height,
  }));
  return (
    <Group name={CAPTURE_CHROME} listening={false}>
      {/* Paper backdrop: margins and gaps show this instead of the label cells. */}
      <Rect x={linerX} y={linerY} width={width} height={height} fill={background} />
      {labels.map((rect) => (
        <Rect key={`${rect.x}:${rect.y}`} {...rect} fill="white" {...PAPER_SHADOW} />
      ))}
      {gaps.map((rect) => (
        <Rect
          key={`gap:${rect.x}:${rect.y}`}
          name={ACROSS_GAP}
          {...rect}
          fill={background}
        />
      ))}
      {/* A second pass, so the shadow of one label does not fall on the next. */}
      {labels.map((rect) => (
        <Rect key={`${rect.x}:${rect.y}:top`} {...rect} fill="white" />
      ))}
    </Group>
  );
}