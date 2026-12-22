import type { PropSpecs } from '../types/propSpec';
import type { ObjectTypeCore } from '../types/ObjectType';
import type { TransformContext } from '../types/ZplEmit';
import type { LabelObjectBase } from '../types/LabelObject';
import {
  colWidthsOf,
  rowHeightsOf,
  tableCellTexts,
  tableSegments,
  type CellAlign,
  type TableGeometrySpec,
  type TableMergeRect,
} from '../lib/tableGeometry';
import { fdField, resolveFontCmd } from './zplHelpers';

/** 表格对象（二次开发）：一个对象就是一整张表，网格线由渲染层手写画，
 *  内容由 props 决定，打印时按格逐个发 ^GB / ^A 命令。 */
export interface TableProps extends TableGeometrySpec {
  /** 字号（字符高），dots */
  cellFontSize: number;
  /** 单元格文字对齐 */
  align: CellAlign;
  /** 每格文字 rows × cols；合并块只认左上角那格 */
  cells: string[][];
  /** 单元格字体：两种写法互斥，与文字对象同一套解析 */
  fontId?: string;
  printerFontName?: string;
  /** 单元格粗体（从 .ddl/.xtc 还原的样式；ZPL 无法表达，仅画布/预览用） */
  bold?: boolean;
}

export const TABLE_PROP_SPECS: PropSpecs<TableProps> = {
  rows: { type: 'number', integer: true, min: 1, max: 30, scale: 'never' },
  cols: { type: 'number', integer: true, min: 1, max: 30, scale: 'never' },
  cellW: { type: 'number', integer: true, min: 2, scale: 'dots' },
  cellH: { type: 'number', integer: true, min: 2, scale: 'dots' },
  colWidths: { type: 'array' },
  rowHeights: { type: 'array' },
  lineWidth: { type: 'number', integer: true, min: 1, scale: 'dots' },
  outerLineWidth: { type: 'number', integer: true, min: 1, scale: 'dots' },
  merges: { type: 'array' },
  cellFontSize: { type: 'number', integer: true, min: 6, scale: 'dots' },
  align: { type: 'string', values: ['L', 'C', 'R'] },
  cells: { type: 'array' },
  fontId: { type: 'string' },
  printerFontName: { type: 'string' },
  bold: { type: 'boolean' },
};

/** 网格线换成 ^GB：横线是「长 × 线宽」，竖线是「线宽 × 长」。 */
function segmentZpl(x: number, y: number, spec: TableProps): string {
  const inner = Math.max(1, Math.round(spec.lineWidth));
  const outer = Math.max(1, Math.round(spec.outerLineWidth ?? spec.lineWidth));
  let out = '';
  for (const s of tableSegments(spec)) {
    const t = s.outer ? outer : inner;
    const len = Math.max(1, Math.round(s.length));
    const bx = Math.round(x + s.x);
    const by = Math.round(y + s.y);
    out += s.vertical
      ? `^FO${bx},${by}^GB${t},${len},${t},B,0^FS`
      : `^FO${bx},${by}^GB${len},${t},${t},B,0^FS`;
  }
  return out;
}

/** 单元格文字：^FO 落在格子左上，^FB 给块宽让固件自己居中。 */
function cellZpl(x: number, y: number, spec: TableProps, ctx?: { label?: { defaultFontId?: string } }): string {
  const fh = Math.max(1, Math.round(spec.cellFontSize));
  const justify = spec.align ?? 'C';
  const font = resolveFontCmd(
    {
      rotation: 'N',
      fontHeight: fh,
      fontWidth: 0,
      fontId: spec.fontId,
      printerFontName: spec.printerFontName,
    },
    ctx as never,
  );
  let out = '';
  for (const cell of tableCellTexts(spec)) {
    const by = Math.round(y + cell.y + Math.max(0, Math.round((cell.height - fh) / 2)));
    const bw = Math.max(1, Math.round(cell.width));
    out += `^FO${Math.round(x + cell.x)},${by}${font}^FB${bw},1,0,${justify}${fdField(cell.text)}`;
  }
  return out;
}

/** 缩放时按比例改逐列宽 / 逐行高（表格不存总宽，尺寸都由列行累加）。 */
function commitTransform(
  obj: LabelObjectBase & { props: TableProps },
  ctx: TransformContext,
): Partial<TableProps> {
  const { sx, sy, snap } = ctx;
  const colWidths = colWidthsOf(obj.props).map((w) => Math.max(2, snap(Math.round(w * sx))));
  const rowHeights = rowHeightsOf(obj.props).map((h) => Math.max(2, snap(Math.round(h * sy))));
  return { colWidths, rowHeights };
}

export const table: ObjectTypeCore<TableProps> = {
  label: 'Table',
  icon: '▤',
  zplCmd: '^GB',
  group: 'shape',
  propSpecs: TABLE_PROP_SPECS,
  defaultProps: {
    rows: 3,
    cols: 3,
    cellW: 60,
    cellH: 30,
    lineWidth: 2,
    outerLineWidth: 3,
    cellFontSize: 12,
    align: 'C',
    cells: [
      ['', '', ''],
      ['', '', ''],
      ['', '', ''],
    ],
    merges: [],
  },
  defaultSize: { widthMm: 60, heightMm: 24 },
  commitTransform,

  toZPL: (obj, ctx) =>
    segmentZpl(obj.x, obj.y, obj.props) + cellZpl(obj.x, obj.y, obj.props, ctx),
};

export type { TableMergeRect };
