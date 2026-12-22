/**
 * `.ddl` 标签文件（旧 `.xtc` 同源）导入：把 XML 转成一段 ZPL，
 * 交给既有的 ZPL 导入管线落到设计对象上。
 *
 * 为什么走 ZPL 而不是直接造对象：图片要过 ^GFA、条码要过 ^BY/^BC/^BQ、
 * 文字要过 ^FB，这些转换既有导入器已经全部做过并测过；先拼 ZPL 再导入，
 * 等于复用同一套已验证的解析，无需在这里重造一遍属性映射。
 *
 * 格式事实（来自 2027 出货单里 3329 个真实文件的统计）：
 *  - 根元素 <DLabel …>，<paper w/h=毫米>，drawobj 平铺在 <labelobjects> 下；
 *  - itemtype 1=线、2=矩形/椭圆、5=文本、6=图片、8=条码/二维码、12=表格；
 *  - 坐标 l/t 与尺寸 w/h 都是毫米，1589 个文件里 itemtype 5 占九成。
 */

const ENTITIES: Record<string, string> = {
  '&quot;': '"',
  '&apos;': "'",
  '&lt;': '<',
  '&gt;': '>',
  '&amp;': '&',
};

function decodeEntities(s: string): string {
  return s.replace(/&(?:quot|apos|lt|gt|amp|#\d+|#x[0-9a-fA-F]+);/g, (m) => {
    const named = ENTITIES[m];
    if (named !== undefined) return named;
    const code = m.startsWith('&#x') ? parseInt(m.slice(3, -1), 16) : parseInt(m.slice(2, -1), 10);
    return Number.isFinite(code) ? String.fromCodePoint(code) : m;
  });
}

/** 属性表；大小写统一成小写键，值已解实体。 */
function attrs(source: string): Record<string, string> {
  const out: Record<string, string> = {};
  const re = /([A-Za-z_][\w:.-]*)\s*=\s*("[^"]*"|'[^']*')/g;
  for (const m of source.matchAll(re)) {
    const key = m[1];
    const raw = m[2];
    if (key && raw) out[key.toLowerCase()] = decodeEntities(raw.slice(1, -1));
  }
  return out;
}

import { DPMM_VALUES } from '@lwlabel/core/types/LabelConfig';
import { emTopToZplAnchorY } from '@lwlabel/core/lib/labelGeometry/textPositionTransforms';

const num = (v: string | undefined, fallback = 0): number => {
  const n = parseFloat(v ?? '');
  return Number.isFinite(n) ? n : fallback;
};

/** `.ddl` 的 printerdpi 换成 LWLabel 用的每毫米点数。缺省或换算不出可用档位时
 *  返回 0，交给调用方用 8 点/毫米兜底——把 0 当成 1 dpmm 画出来只会更糟。 */
export function dpmmFromDpi(dpi: number): number {
  const known = { 203: 8, 300: 12, 600: 24 } as Record<number, number>;
  if (!Number.isFinite(dpi) || dpi <= 0) return 0;
  const dpmm = known[dpi] ?? Math.max(1, Math.round(dpi / 25.4));
  return (DPMM_VALUES as readonly number[]).includes(dpmm) ? dpmm : 0;
}

/** 内容嗅探：不看扩展名，只看是不是 `.ddl` XML。 */
export function isDdlDocument(text: string): boolean {
  const head = text.replace(/^\uFEFF/, '').slice(0, 4096);
  return /<DLabel\b/.test(head) && /<paper\b/.test(text);
}

/** ^FD 数据里 ^ 与 ~ 是转义前缀，必须自身转义。 */
function fdEscape(s: string): string {
  return s.replace(/\^/g, '^^').replace(/~/g, '^~');
}

/** `.ddl` 的对齐码：0 左、1/4 居中、2 右、3 两端。 */
function justifyOf(code: string | undefined): 'L' | 'C' | 'R' {
  switch (code) {
    case '2': return 'R';
    case '1':
    case '4':
    case '3': return 'C';
    default: return 'L';
  }
}

/** 估算一行文字的宽度（点）。`.ddl` 的文字可以超出自己的框，用 ^FB 会被
 *  截断，所以居中/右对齐改为按估算宽度平移 ^FO，而不是交给固件换行。
 *  中日韩按方块字（字高≈字宽），西文按 0.52 倍高，空格再窄一点。 */
export function estimateTextWidthDots(content: string, fontHeightDots: number): number {
  let sum = 0;
  for (const ch of content) {
    if (ch === ' ') sum += fontHeightDots * 0.3;
    else if (/[\u2e80-\u9fff\uf900-\ufaff\uff00-\uffef\u3000-\u303f]/.test(ch)) sum += fontHeightDots;
    else sum += fontHeightDots * 0.52;
  }
  return Math.round(sum);
}

/** 文本样式（字体族/粗细）：ZPL 的 ^A 表达不了，导入后按顺序补回文字对象。 */
export interface DdlTextStyle {
  fontFamily?: string;
  bold?: boolean;
}

/** 表格：不写进 ZPL（否则会变成一堆 ^GB 线条对象），单独交给调用方
 *  建成一个原生表格对象，位置与尺寸都是 dots。 */
export interface DdlTableObject {
  x: number;
  y: number;
  /** 单元格里最常见的字族 / 粗细，导入时解析成本机字体。 */
  fontFamily?: string;
  bold?: boolean;
  props: {
    rows: number;
    cols: number;
    cellW: number;
    cellH: number;
    colWidths: number[];
    rowHeights: number[];
    lineWidth: number;
    outerLineWidth: number;
    merges: { r0: number; c0: number; r1: number; c1: number }[];
    cellFontSize: number;
    align: 'C';
    cells: string[][];
  };
}

export interface DdlToZplResult {
  zpl: string;
  /** 纸宽/纸高（毫米），用于给导入后的 labelConfig 兜底。 */
  widthMm: number;
  heightMm: number;
  dpmm: number;
  /** 转换时跳过的对象数（图片解码失败之类），调用方可以提示。 */
  skipped: number;
  /** 表格对象：导入时补成原生表格，而不是散落的线条。 */
  tables: DdlTableObject[];
  /** 与 zpl 中文本字段发出顺序一一对应的字体信息。 */
  textStyles: DdlTextStyle[];
}

function mostCommon<T>(values: readonly T[]): T | undefined {
  const counts = new Map<string, { value: T; count: number }>();
  for (const v of values) {
    const key = `${typeof v}:${String(v)}`;
    const hit = counts.get(key);
    if (hit) hit.count += 1;
    else counts.set(key, { value: v, count: 1 });
  }
  let best: { value: T; count: number } | undefined;
  for (const entry of counts.values()) {
    if (!best || entry.count > best.count) best = entry;
  }
  return best?.value;
}

interface DrawObject {
  attrs: Record<string, string>;
  body: string;
}

/** 抽出所有 drawobj：属性串 + 元素体（自闭合时为空）。 */
function drawObjects(xml: string): DrawObject[] {
  const out: DrawObject[] = [];
  const re = /<drawobj\b([^>]*?)(\/>|>([\s\S]*?)<\/drawobj>)/g;
  for (const m of xml.matchAll(re)) {
    out.push({ attrs: attrs(m[1] ?? ''), body: m[3] ?? '' });
  }
  return out;
}

/** 文本对象里的 <text value="…"/> 逐个取出来再拼接。 */
function textValues(body: string, objAttrs: Record<string, string>): string {
  const values: string[] = [];
  for (const m of body.matchAll(/<text\b([^>]*?)\/?>/g)) {
    const a = attrs(m[1] ?? '');
    if (a['value'] != null) values.push(a['value']);
  }
  if (!values.length && objAttrs['value'] != null) values.push(objAttrs['value'] ?? '');
  return values.join('');
}

/** 表格：`.ddl` 把每格几何塞进 formDataJson（已实体转义的 JSON）。 */
interface TableCell {
  text: string;
  cellW: number;
  cellH: number;
  spanCols: number;
  spanRows: number;
  fontFamily: string;
  fontSize: number;
  bold: boolean;
}

function tableCells(formDataJson: string, rows: number, cols: number): TableCell[][] {
  const grid: TableCell[][] = Array.from({ length: rows }, () =>
    Array.from({ length: cols }, () => ({
      text: '',
      cellW: 0,
      cellH: 0,
      spanCols: 1,
      spanRows: 1,
      fontFamily: '',
      fontSize: 0,
      bold: false,
    })),
  );
  if (!formDataJson) return grid;
  let parsed: unknown;
  try {
    parsed = JSON.parse(formDataJson);
  } catch {
    return grid;
  }
  if (!Array.isArray(parsed)) return grid;
  parsed.slice(0, rows).forEach((row, r) => {
    const datas = (row as { datas?: unknown[] })?.datas;
    if (!Array.isArray(datas)) return;
    datas.slice(0, cols).forEach((cell, c) => {
      const data = (cell ?? {}) as Record<string, unknown>;
      const list = Array.isArray(data['textList']) ? (data['textList'] as Record<string, unknown>[]) : [];
      const text = list.map((t) => String(t['text'] ?? '')).join('');
      const spanCols = Math.max(1, Math.round(num(String(data['crossColumns'] ?? 1), 1)));
      const spanRows = Math.max(1, Math.round(num(String(data['crossRows'] ?? 1), 1)));
      const w = num(String(data['itemScaleWidth'] ?? data['itemCombineScaleWidth'] ?? 0));
      const h = num(String(data['itemScaleHeight'] ?? data['itemCombineScaleHeight'] ?? 0));
      const fontFamily = typeof data['fontFamily'] === 'string' ? data['fontFamily'].trim() : '';
      const fontSize = num(String(data['fontSize'] ?? 0));
      const bold = data['fontBold'] === true || String(data['fontBold'] ?? '').toLowerCase() === 'true';
      const row = grid[r];
      if (row) row[c] = { text, cellW: w, cellH: h, spanCols, spanRows, fontFamily, fontSize, bold };
    });
  });
  return grid;
}

/**
 * Konva Text 把字体的 fontBoundingBox 中线对齐到行框中线，而原 DDL 软件是按
 * 字形实际墨迹在 drawobj 框内居中。两者对常见中文字体的差值约为固定的 em
 * 比例（Canvas TextMetrics 实测：微软雅黑 4.5%、宋体 -0.5%、等线 -2% 等）；
 * 导入时从 EM-top 里扣掉该差值，避免字整体偏上/偏下。
 */
function fontInkCenterOffsetEm(fontFamily: string): number {
  const f = fontFamily.toLowerCase();
  if (/yahei|微软雅黑|msyh/.test(f)) return 0.045;
  if (/simsun|nsimsun|宋体/.test(f)) return -0.005;
  if (/dengxian|等线/.test(f)) return -0.02;
  if (/kaiti|楷体/.test(f)) return 0.02;
  if (/fangsong|仿宋/.test(f)) return 0.01;
  return 0;
}

function textEmTopDots(a: Record<string, string>, fontMm: number, dpmm: number): number {
  const top = num(a['t']);
  const height = Math.abs(num(a['h']));
  const offset = fontInkCenterOffsetEm(a['fontfamily'] ?? '') * fontMm;
  return Math.round((top + Math.max(0, (height - fontMm) / 2) - offset) * dpmm);
}

/**
 * 把 `.ddl` XML 转成 ZPL。
 * 内嵌图片（itemtype 6）要靠 canvas 解码，同步路径里做不了，直接跳过后计入
 * skipped；真实语料里 3329 个文件没有一张内嵌图，故不做异步化。
 */
export function ddlToZpl(xml: string, opts?: { dpmmFallback?: number }): DdlToZplResult {
  const clean = xml.replace(/^\uFEFF/, '');
  const paperMatch = /<paper\b([^>]*)>/.exec(clean);
  const paper = paperMatch ? attrs(paperMatch[1] ?? '') : {};
  const widthMm = Math.min(500, Math.max(5, num(paper['w'] ?? paper['width'], 100)));
  const heightMm = Math.min(500, Math.max(5, num(paper['h'] ?? paper['height'], 60)));
  const dpi = num(paper['printerdpi'], 203) || 203;
  const dpmm = dpmmFromDpi(dpi) || opts?.dpmmFallback || 8;
  const dots = (mm: number) => Math.round(mm * dpmm);

  const lines: string[] = ['^XA', `^PW${dots(widthMm)}`, `^LL${dots(heightMm)}`, '^CI28'];
  let skipped = 0;
  const tables: DdlTableObject[] = [];
  const textStyles: DdlTextStyle[] = [];

  const objects = drawObjects(clean).sort(
    (a, b) => num(a.attrs['zvalue']) - num(b.attrs['zvalue']),
  );

  for (const obj of objects) {
    const a = obj.attrs;
    const type = a['itemtype'];
    const x = dots(num(a['l']));
    const y = dots(num(a['t']));
    const w = dots(Math.abs(num(a['w'])));
    const h = dots(Math.abs(num(a['h'])));
    const lineDots = Math.max(1, Math.round(num(a['linewidth'], 0.3) * dpmm));

    if (type === '5') {
      const content = textValues(obj.body, a);
      if (!content) continue;
      const fontMm = a['fontsizemm'] ? num(a['fontsizemm']) : num(a['fontsize'], 10) * 0.35;
      const fh = Math.max(6, dots(fontMm));
      const justify = justifyOf(a['alignment']);
      // 不用 ^FB：它会按框宽换行并裁掉溢出的字，而 `.ddl` 的文字是可以超出框的。
      // 居中/右对齐改成按估算宽度平移左上角。
      let fieldX = x;
      if (justify !== 'L' && w > 0) {
        const textW = estimateTextWidthDots(content, fh);
        const slack = w - textW;
        fieldX = x + (justify === 'C' ? Math.round(slack / 2) : Math.round(slack));
      }
      // 原软件把一行字在 drawobj 的 l/t/w/h 框内垂直居中：框 4.5mm、9pt 字
      // 3.15mm 时上下各留约 0.67mm。直接拿 t 当 EM-top 会让字贴到框顶（偏上
      // 约 0.2×字高），所以先算居中后的 EM-top，再修正系统字体的墨迹偏移。
      const textTopY = textEmTopDots(a, fontMm, dpmm);
      let field = `^FO${fieldX},${Math.round(emTopToZplAnchorY(textTopY, fh))}^A0N,${fh},0`;
      if (a['blackground'] === 'true') field = `${field}^FR`;
      const fontFamily = (a['fontfamily'] ?? '').trim();
      const bold = (a['fontbold'] ?? '').toLowerCase() === 'true' || a['fontbold'] === '1';
      textStyles.push({ fontFamily: fontFamily || undefined, bold: bold || undefined });
      lines.push(`${field}^FD${fdEscape(content)}^FS`);
      continue;
    }

    if (type === '1') {
      // `.ddl` 线：起点 + 长度 + 角度（度），只存毫米。
      const sx = dots(num(a['linestartx'] ?? a['l']));
      const sy = dots(num(a['linestarty'] ?? a['t']));
      const len = Math.max(1, dots(num(a['linelength'], num(a['w'], 0))));
      const deg = ((num(a['linedegree']) % 360) + 360) % 360;
      const snap = (v: number) => (Math.abs(v) < 0.5 || Math.abs(v - 360) < 0.5 ? 0 : Math.abs(v - 90) < 0.5 ? 90 : v);
      const angle = snap(deg);
      if (angle === 0) lines.push(`^FO${sx},${sy}^GB${len},${lineDots},${lineDots},B,0^FS`);
      else if (angle === 90) lines.push(`^FO${sx},${sy}^GB${lineDots},${len},${lineDots},B,0^FS`);
      else {
        const dx = Math.round(len * Math.cos((angle * Math.PI) / 180));
        const dy = Math.round(len * Math.sin((angle * Math.PI) / 180));
        lines.push(`^FO${sx},${sy}^GD${Math.abs(dx) || lineDots},${Math.abs(dy) || lineDots},${lineDots},B,R^FS`);
      }
      continue;
    }

    if (type === '2') {
      if (w < 1 && h < 1) continue;
      // 只有 blackout="1" 才是实心块。colorflag 在真实语料里从不出现（600 个样本中
      // 一次 colorflag>0 都没有），拿它判定填充会把整块空心框涂成黑，直接忽略。
      const filled = a['blackout'] === '1';
      const ellipse = num(a['radius']) > 0;
      const thickness = filled ? Math.min(w || lineDots, h || lineDots) : lineDots;
      const rounding = ellipse ? 8 : 0;
      lines.push(`^FO${x},${y}^GB${Math.max(1, w)},${Math.max(1, h)},${Math.max(1, thickness)},B,${rounding}^FS`);
      continue;
    }

    if (type === '8') {
      const content = textValues(obj.body, a);
      if (!content) continue;
      const bt = (a['barcodetype'] ?? 'CODE128').toUpperCase();
      if (bt.includes('QR')) {
        // 模块数按内容估一版 QR（21 + 4*版本），再用元素尺寸反推点大小。
        const version = Math.min(20, Math.max(1, Math.ceil((content.length - 14) / 10)));
        const modules = 21 + 4 * version;
        const side = Math.min(w || 100, h || 100);
        const mag = Math.max(1, Math.min(10, Math.round(side / modules) || 2));
        lines.push(`^FO${x},${y}^BQN,2,${mag}^FDLA,${fdEscape(content)}^FS`);
      } else {
        const bh = Math.max(8, h || 40);
        const cmd =
          bt.includes('EAN13') ? `^BEN,${bh},Y` :
          bt.includes('EAN8') ? `^B8N,${bh},Y` :
          bt.includes('UPC') ? `^BUN,${bh},Y` :
          bt.includes('39') ? `^B3N,N,${bh},Y,N` :
          bt.includes('ITF') || bt.includes('2OF5') ? `^B2N,${bh},Y,N` :
          bt.includes('CODABAR') ? `^BKN,${bh},Y,N` :
          `^BCN,${bh},Y,N,N`;
        lines.push(`^FO${x},${y}^BY2,3,${bh}${cmd}^FD${fdEscape(content)}^FS`);
      }
      continue;
    }

    if (type === '6') {
      // 内嵌图需要 canvas 解码（异步），打开路径是同步的：这里只记数，
      // 其余对象照常转换，用户看到的是"图没带过来"，而不是整页打不开。
      skipped += 1;
      continue;
    }

    if (type === '12') {
      const rows = Math.max(1, Math.min(30, Math.round(num(a['row'], 1))));
      const cols = Math.max(1, Math.min(30, Math.round(num(a['column'], 1))));
      const cells = tableCells(a['formdatajson'] ?? '', rows, cols);
      const cellAt = (r: number, c: number): TableCell =>
        cells[r]?.[c] ?? {
          text: '',
          cellW: 0,
          cellH: 0,
          spanCols: 1,
          spanRows: 1,
          fontFamily: '',
          fontSize: 0,
          bold: false,
        };
      const border = Math.max(1, Math.round(num(a['tablelinewidth'], 0.3) * dpmm));
      const flatCells = cells.flat();
      const rootCellFont = num(a['cellfontsize'], 0);
      const cellFontPt = mostCommon(flatCells.map((cell) => cell.fontSize).filter((v) => v > 0));
      const cellFont = Math.max(
        6,
        rootCellFont > 0 ? dots(rootCellFont) : dots(cellFontPt ? cellFontPt * 0.35 : 3.5),
      );
      const tableFontFamily =
        mostCommon(flatCells.map((cell) => cell.fontFamily).filter((v) => v !== '')) ??
        (a['cellfontfamily'] ?? '').trim();
      const tableBold = mostCommon(flatCells.filter((cell) => cell.text).map((cell) => cell.bold)) ?? false;

      // 列宽：只统计不跨列的格子，再按合并格把宽度摊到它覆盖的那几列。
      const colW: number[] = [];
      for (let c = 0; c < cols; c += 1) {
        let sum = 0;
        for (let r = 0; r < rows; r += 1) {
          const cell = cellAt(r, c);
          if (cell.spanCols === 1) sum += cell.cellW;
        }
        colW.push(sum > 0 ? sum : 0);
      }
      for (let r = 0; r < rows; r += 1) {
        for (let c = 0; c < cols; c += 1) {
          const cell = cellAt(r, c);
          if (cell.spanCols > 1 && cell.cellW > 0) {
            const share = cell.cellW / cell.spanCols;
            for (let k = 0; k < cell.spanCols && c + k < cols; k += 1) {
              colW[c + k] = Math.max(colW[c + k] ?? 0, share);
            }
          }
        }
      }
      const fallbackCol = cols > 0 ? (w / dpmm) / cols : 10;
      for (let c = 0; c < cols; c += 1) if (!colW[c]) colW[c] = fallbackCol;
      const colTotal = colW.reduce((sum, v) => sum + v, 0);
      const scaleW = colTotal > 0 ? w / dpmm / colTotal : 1;
      const colEdges: number[] = [0];
      for (const cw of colW) colEdges.push((colEdges[colEdges.length - 1] ?? 0) + cw * scaleW);

      const fallbackRow = rows > 0 ? (h || 200) / rows / dpmm : 10;
      const rowEdges: number[] = [0];
      for (let r = 0; r < rows; r += 1) {
        const cell = cellAt(r, 0);
        const rh = cell.cellH > 0 ? cell.cellH : fallbackRow;
        rowEdges.push((rowEdges[rowEdges.length - 1] ?? 0) + rh);
      }

      // 建一张原生表格对象：网格线由表格渲染/导出自己算，合并格靠 merges 表达。
      const colWidths = colEdges
        .slice(1)
        .map((e, i) => Math.max(2, Math.round((e - (colEdges[i] ?? 0)) * dpmm)));
      const rowHeights = rowEdges
        .slice(1)
        .map((e, i) => Math.max(2, Math.round((e - (rowEdges[i] ?? 0)) * dpmm)));
      const merges: DdlTableObject['props']['merges'] = [];
      const texts: string[][] = [];
      for (let r = 0; r < rows; r += 1) {
        const rowText: string[] = [];
        for (let c = 0; c < cols; c += 1) {
          const cell = cellAt(r, c);
          if (cell.spanCols > 1 || cell.spanRows > 1) {
            merges.push({
              r0: r,
              c0: c,
              r1: Math.min(rows - 1, r + cell.spanRows - 1),
              c1: Math.min(cols - 1, c + cell.spanCols - 1),
            });
          }
          rowText.push(cell.text);
        }
        texts.push(rowText);
      }
      tables.push({
        x,
        y,
        fontFamily: tableFontFamily || undefined,
        bold: tableBold || undefined,
        props: {
          rows,
          cols,
          cellW: colWidths[0] ?? 60,
          cellH: rowHeights[0] ?? 30,
          colWidths,
          rowHeights,
          lineWidth: border,
          outerLineWidth: border,
          merges,
          cellFontSize: cellFont,
          align: 'C',
          cells: texts,
        },
      });
      continue;
    }

    // 未知对象里如果带文字就保留成文本，避免整页空白。
    const fallback = textValues(obj.body, a);
    if (fallback) {
      const fontMm = a['fontsizemm'] ? num(a['fontsizemm']) : num(a['fontsize'], 3) * 0.35;
      const fh = Math.max(6, dots(fontMm));
      const textTopY = textEmTopDots(a, fontMm, dpmm);
      const fontFamily = (a['fontfamily'] ?? '').trim();
      const bold = (a['fontbold'] ?? '').toLowerCase() === 'true' || a['fontbold'] === '1';
      textStyles.push({ fontFamily: fontFamily || undefined, bold: bold || undefined });
      lines.push(`^FO${x},${Math.round(emTopToZplAnchorY(textTopY, fh))}^A0N,${fh},0^FD${fdEscape(fallback)}^FS`);
    } else {
      skipped += 1;
    }
  }

  lines.push('^XZ');
  return { zpl: lines.join('\n'), widthMm, heightMm, dpmm, skipped, tables, textStyles };
}
