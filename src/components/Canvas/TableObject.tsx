import { Fragment, useRef, useState } from "react";
import { Group, Rect, Shape } from "react-konva";
import type Konva from "konva";
import { dotsToPx, pxToDots } from "@lwlabel/core/lib/coordinates";
import { colOffsets, colWidthsOf, rowHeightsOf, rowOffsets, tableCellTexts, tableSize } from "@lwlabel/core/lib/tableGeometry";
import type { TableProps } from "@lwlabel/core/registry/table";
import { builtinFontFamily } from "@lwlabel/core/lib/customFonts";
import { getFontFamily } from "@lwlabel/core/lib/fontCache";
import { CAPTURE_CHROME } from "../../lib/canvasImage";
import { useFontCacheVersion } from "../../hooks/useFontCacheVersion";

import { selectionHandlers } from "./konvaObjectProps";

/** 命中条宽度（px）：细线不好抓，给 10px。 */
const HIT = 10;
const BAR = 3;
const MIN_CELL_DOTS = 2;

interface TableLabelObject {
  id: string;
  x: number;
  y: number;
  props: TableProps;
}

interface Props {
  obj: TableLabelObject;
  x: number;
  y: number;
  scale: number;
  dpmm: number;
  draggable: boolean;
  isSelected: boolean;
  color: string;
  onSelect: (add: boolean) => void;
  onChange: (changes: { props?: Partial<TableProps> }) => void;
  handleDragMove?: (e: Konva.KonvaEventObject<DragEvent>) => void;
  handleDragEnd?: (e: Konva.KonvaEventObject<DragEvent>) => void;
}

/** 拖分隔线时的本地预览：带上签名，外部几何一变就自动作废，省掉 effect。 */
interface Live {
  sig: string;
  props: TableProps;
}

/** 一次分隔线拖动的起始快照。必须冻结起始几何：否则预览里线一动，
 *  下一帧又按新位置算增量，数值越滚越大，松手那帧反而落到零，几何就弹回去。 */
interface DividerDrag {
  axis: "col" | "row";
  index: number;
  /** 起始时这条线在组内的像素位置 */
  linePx: number;
  /** 起始时相邻两格的尺寸（dots） */
  sizes: number[];
}

function geometrySig(p: TableProps): string {
  return `${p.cols}|${p.rows}|${(p.colWidths ?? []).join(",")}|${(p.rowHeights ?? []).join(",")}`;
}

/**
 * 表格对象 = 一张表（一个 leaf）。
 *
 * 网格线与格子文字都由 `sceneFunc` 在 canvas 2D 上按几何一次画完
 * （`beginPath` + `moveTo/lineTo` + `stroke`，文字用 `fillText`），
 * 与参考实现 `label-studio/src/js/app.js` 的 `drawTable` 同一套画法：
 * 合并块内部的分隔线不画，合并块只画左上角那一格的文字。
 * 选中后，内部分隔线上长出抓手，可直接拖列宽/行高。
 */
export function TableObject({
  obj,
  x,
  y,
  scale,
  dpmm,
  draggable,
  isSelected,
  color,
  onSelect,
  onChange,
  handleDragMove,
  handleDragEnd,
}: Props) {
  const p = obj.props;
  const sig = geometrySig(p);
  const [live, setLive] = useState<Live | null>(null);
  const spec: TableProps = live && live.sig === sig ? live.props : p;
  // 系统字体异步载入完成后要重画，否则表格文字一直停在回退字体。
  const fontVersion = useFontCacheVersion();

  const drag = useRef<DividerDrag | null>(null);

  const xs = colOffsets(spec);
  const ys = rowOffsets(spec);
  const size = tableSize(spec);

  const widthPx = Math.max(dotsToPx(size.width, scale, dpmm), 1);
  const heightPx = Math.max(dotsToPx(size.height, scale, dpmm), 1);
  const innerPx = Math.max(dotsToPx(spec.lineWidth, scale, dpmm), 1);
  const outerPx = Math.max(dotsToPx(spec.outerLineWidth ?? spec.lineWidth, scale, dpmm), 1);
  const fontPx = Math.max(dotsToPx(spec.cellFontSize, scale, dpmm), 4);

  const setCursor = (cursor: string) => {
    const container = document.querySelector<HTMLDivElement>(".konvajs-content");
    if (container) container.style.cursor = cursor;
  };

  /** 按下分隔线：抄下当时的几何，后续增量都相对它算。
   *  这里不能顺手 select：那会触发一次 store 更新与重渲染，把进行中的拖拽掐掉。 */
  const beginDivider = (axis: "col" | "row", index: number) => () => {
    drag.current = {
      axis,
      index,
      linePx: dotsToPx((axis === "col" ? xs : ys)[index] ?? 0, scale, dpmm),
      sizes: (axis === "col" ? colWidthsOf(p) : rowHeightsOf(p)).slice(),
    };
  };

  /** 拖动中：按「指针相对起始线」的位移改相邻两格；松手才落库。 */
  const moveDivider = (e: Konva.KonvaEventObject<DragEvent>) => {
    const st = drag.current;
    if (!st) return;
    const node = e.target;
    const posPx = st.axis === "col" ? node.x() : node.y();
    // 不把抓手钉回原位：Konva 在 dragend 会把节点放回起始点，那样最后一次
    // 读到的位移会归零，松手等于什么都没改（这就是以前「拉了又跳回去」）。
    const deltaPx = posPx + HIT / 2 - st.linePx;
    const sizes = st.sizes.slice();
    const before = sizes[st.index - 1] ?? 0;
    const after = sizes[st.index] ?? 0;
    let delta = Math.round(pxToDots(deltaPx, scale, dpmm));
    delta = Math.min(delta, after - MIN_CELL_DOTS);
    delta = Math.max(delta, MIN_CELL_DOTS - before);

    if (e.type === "dragend") {
      drag.current = null;
      setLive(null);
      if (delta === 0) return;
      sizes[st.index - 1] = before + delta;
      sizes[st.index] = after - delta;
      onChange({ props: st.axis === "col" ? { colWidths: sizes } : { rowHeights: sizes } });
      return;
    }
    if (delta === 0) {
      setLive(null);
      return;
    }
    sizes[st.index - 1] = before + delta;
    sizes[st.index] = after - delta;
    setLive({
      sig,
      props: st.axis === "col" ? { ...spec, colWidths: sizes } : { ...spec, rowHeights: sizes },
    });
  };

  /** 一次画完整张表：所有网格线合在一条 path 里，再逐块写文字。 */
  const drawTable = (ctx: Konva.Context, geo: TableProps) => {
    const cachedFamily = geo.printerFontName ? getFontFamily(geo.printerFontName) : undefined;
    const builtin = builtinFontFamily(geo.fontId);
    const fontFamily = cachedFamily ?? builtin ?? "'PrintLab ZPL', sans-serif";
    const fontWeight = geo.bold || !(cachedFamily || builtin) ? "bold" : "normal";
    const px = (dots: number) => dotsToPx(dots, scale, dpmm);
    const cx = colOffsets(geo);
    const cy = rowOffsets(geo);
    /** 每段线是否被合并块吃掉（合并块内部的线不画）。 */
    const hLineMerged = (r: number, c: number) => {
      for (const m of geo.merges) {
        if (m.c0 === c && r > m.r0 && r <= m.r1) return true;
      }
      return false;
    };
    const vLineMerged = (r: number, c: number) => {
      for (const m of geo.merges) {
        if (m.r0 === r && c > m.c0 && c <= m.c1) return true;
      }
      return false;
    };

    ctx.save();
    ctx.strokeStyle = "#000000";
    ctx.fillStyle = "#000000";
    ctx.lineCap = "butt";

    // 竖线：第 c 条竖线，从 r 行画到 r+1 行，跳过合并块内部
    for (let c = 0; c <= geo.cols; c += 1) {
      const t = c === 0 || c === geo.cols ? outerPx : innerPx;
      const xx = px(cx[c] ?? 0) + t / 2;
      for (let r = 0; r < geo.rows; r += 1) {
        if (vLineMerged(r, c)) continue;
        ctx.beginPath();
        ctx.lineWidth = t;
        ctx.moveTo(xx, px(cy[r] ?? 0));
        ctx.lineTo(xx, px(cy[r + 1] ?? 0));
        ctx.stroke();
      }
    }
    // 横线：第 r 条横线，从 c 列画到 c+1 列，跳过合并块内部
    for (let r = 0; r <= geo.rows; r += 1) {
      const t = r === 0 || r === geo.rows ? outerPx : innerPx;
      const yy = px(cy[r] ?? 0) + t / 2;
      for (let c = 0; c < geo.cols; c += 1) {
        if (hLineMerged(r, c)) continue;
        ctx.beginPath();
        ctx.lineWidth = t;
        ctx.moveTo(px(cx[c] ?? 0), yy);
        ctx.lineTo(px(cx[c + 1] ?? 0), yy);
        ctx.stroke();
      }
    }

    // 文字：合并块只画左上角，空白格不画
    ctx.font = `${fontWeight} ${fontPx}px ${fontFamily}`;
    // 原软件按字形实际墨迹在格子里垂直居中。canvas 的 middle 基线对齐的是
    // 字体 EM 框中点，微软雅黑等 CJK 字形墨迹会比它高约 0.14em；改为读取
    // 实际墨迹上升/下降高度算基线，保证各系统字体都居中。
    const probe = ctx.measureText("国");
    const hasInkBox =
      typeof probe.actualBoundingBoxAscent === "number" &&
      typeof probe.actualBoundingBoxDescent === "number" &&
      probe.actualBoundingBoxAscent + probe.actualBoundingBoxDescent > 0;
    ctx.textBaseline = hasInkBox ? "alphabetic" : "middle";
    ctx.textAlign = geo.align === "L" ? "left" : geo.align === "R" ? "right" : "center";
    for (const t of tableCellTexts(geo)) {
      const leftPx = px(t.x);
      const boxW = px(t.width);
      const boxH = px(t.height);
      const tx =
        geo.align === "L" ? leftPx + 1 : geo.align === "R" ? leftPx + boxW - 1 : leftPx + boxW / 2;
      const centerY = px(t.y) + boxH / 2;
      if (!hasInkBox) {
        ctx.fillText(t.text, tx, centerY);
        continue;
      }
      const m = ctx.measureText(t.text);
      const asc = m.actualBoundingBoxAscent ?? probe.actualBoundingBoxAscent;
      const desc = m.actualBoundingBoxDescent ?? probe.actualBoundingBoxDescent;
      ctx.fillText(t.text, tx, centerY + (asc - desc) / 2);
    }
    ctx.restore();
  };

  return (
    <Group
      id={obj.id}
      x={x}
      y={y}
      draggable={draggable}
      {...selectionHandlers(onSelect)}
      onDragMove={handleDragMove}
      onDragEnd={handleDragEnd}
    >
      {/* 整张表：网格线 + 格子文字，一次 sceneFunc 画完 */}
      <Shape
        key={fontVersion}
        width={widthPx}
        height={heightPx}
        listening={false}
        sceneFunc={(ctx) => drawTable(ctx, spec)}
      />

      {/* 整块命中区：点表格任意位置（含空格子）都能选中并拖动这张表 */}
      <Rect width={widthPx} height={heightPx} fill="rgba(0,0,0,0.001)" />

      {isSelected && (
        <>
          <Rect
            name={CAPTURE_CHROME}
            width={widthPx}
            height={heightPx}
            stroke={color}
            strokeWidth={1.5}
            strokeScaleEnabled={false}
            dash={[6, 4]}
            listening={false}
          />
          {/* 内部竖线抓手：左右拖改列宽 */}
          {xs
            .map((v, index) => ({ v, index }))
            .filter(({ index }) => index > 0 && index < spec.cols)
            .map(({ v, index }) => {
              const linePx = dotsToPx(v, scale, dpmm);
              return (
                <Fragment key={`ch-${index}`}>
                  <Rect
                    x={linePx - BAR / 2}
                    y={0}
                    width={BAR}
                    height={heightPx}
                    fill={color}
                    opacity={0.6}
                    listening={false}
                  />
                  <Rect
                    x={linePx - HIT / 2}
                    y={0}
                    width={HIT}
                    height={heightPx}
                    fill="rgba(0,0,0,0.001)"
                    draggable
                    onMouseEnter={() => setCursor("col-resize")}
                    onMouseLeave={() => setCursor("default")}
                    onDragStart={(e) => {
                      e.cancelBubble = true;
                      beginDivider("col", index)();
                      setCursor("col-resize");
                    }}
                    onDragMove={moveDivider}
                    onDragEnd={(e) => {
                      moveDivider(e);
                      setCursor("default");
                    }}
                  />
                </Fragment>
              );
            })}
          {/* 内部横线抓手：上下拖改行高 */}
          {ys
            .map((v, index) => ({ v, index }))
            .filter(({ index }) => index > 0 && index < spec.rows)
            .map(({ v, index }) => {
              const linePx = dotsToPx(v, scale, dpmm);
              return (
                <Fragment key={`rh-${index}`}>
                  <Rect
                    x={0}
                    y={linePx - BAR / 2}
                    width={widthPx}
                    height={BAR}
                    fill={color}
                    opacity={0.6}
                    listening={false}
                  />
                  <Rect
                    x={0}
                    y={linePx - HIT / 2}
                    width={widthPx}
                    height={HIT}
                    fill="rgba(0,0,0,0.001)"
                    draggable
                    onMouseEnter={() => setCursor("row-resize")}
                    onMouseLeave={() => setCursor("default")}
                    onDragStart={(e) => {
                      e.cancelBubble = true;
                      beginDivider("row", index)();
                      setCursor("row-resize");
                    }}
                    onDragMove={moveDivider}
                    onDragEnd={(e) => {
                      moveDivider(e);
                      setCursor("default");
                    }}
                  />
                </Fragment>
              );
            })}
        </>
      )}
    </Group>
  );
}