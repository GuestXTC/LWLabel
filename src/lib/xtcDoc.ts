/**
 * 旧 LabelGuestXTC 的设计文件格式（.xtc 里的 JSON）。
 *
 * 事实依据：真实语料 `G:\2027年出货单` 里的 .xtc 全是这种 JSON——不是 `.ddl` 的
 * XML，而是旧应用的工程文件，坐标单位毫米、元素类型是 text/barcode/qrcode/
 * image/rect/ellipse/triangle/line/table。这里的两个函数把它和本应用互相转：
 *
 * - `xtcDocToZpl`：读旧工程 → 生成 `.ddl` XML → 交给 `ddlToZpl`，复用现成
 *   的毫米→点换算和文本/表格排布，保证「打开旧 .xtc」和「打开同源 .ddl」一致。
 * - `exportXtcDoc`：当前设计 → 旧工程 JSON，让旧应用也能打开我们存的 .xtc。
 */
import { ddlToZpl, type DdlTableObject, type DdlTextStyle } from './ddlImport';

type P = Record<string, unknown>;

interface XtcElement extends P {
  type: string;
  x: number;
  y: number;
  w: number;
  h: number;
  rotation?: number;
  zvalue?: number;
  name?: string;
}

export interface XtcDoc {
  name?: string;
  width: number;
  height: number;
  dpi?: number;
  elements: XtcElement[];
  [k: string]: unknown;
}

const num = (v: unknown, d = 0): number => {
  const n = Number(v);
  return Number.isFinite(n) ? n : d;
};

const esc = (s: string) =>
  s
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');

const a = (k: string, v: string | number | boolean | undefined) =>
  v === undefined ? '' : ` ${k}="${esc(typeof v === 'boolean' ? String(v) : String(v))}"`;

const at = (arr: readonly number[], i: number) => arr[i] ?? 0;

const round = (n: number, d = 3) => Math.round(n * 10 ** d) / 10 ** d;

const textList = (values: string[]) =>
  `<textlist>${values
    .map(
      (v) =>
        `<text${a('value', v)} currentdata="1" month="0" addorsub="0" promptname="" hour="0" promptindex="0" year="0" interval="1" second="0" timeformat="0" datasource="0" repeat="1" sharefieldname="" keyinput="0" memory="0" day="0" dateformat="0" minute="0"/>`,
    )
    .join('')}</textlist>`;

/** 旧工程里表格的列宽/行高（毫米，绝对值）。 */
function ratios(e: XtcElement, key: 'colRatios' | 'rowRatios', count: number, span: number): number[] {
  const raw = Array.isArray(e[key]) ? (e[key] as number[]) : [];
  const out: number[] = [];
  for (let i = 0; i < count; i++) {
    const v = Number(raw[i]);
    out.push(Number.isFinite(v) && v > 0 ? v : span / count);
  }
  return out;
}

interface Merge {
  r: number;
  c: number;
  rs: number;
  cs: number;
}

function mergeOf(merges: Merge[], r: number, c: number): Merge | undefined {
  return merges.find((m) => r >= m.r && r < m.r + m.rs && c >= m.c && c < m.c + m.cs);
}

/** 旧工程 JSON → `.ddl` XML。数字都是毫米，直接写进属性，单位交给下游换算。 */
export function xtcDocToDdlXml(doc: XtcDoc): string {
  const dpi = num(doc.dpi, 203) || 203;
  const L: string[] = [];
  L.push("<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>");
  L.push('<DLabel source="pc" version="3.2.5" previewimage="">');
  L.push(` <paper${a('h', round(num(doc.height, 60)))}${a('w', round(num(doc.width, 100)))}${a('printerdpi', dpi)} rotate="0" bgcolor="#ffffff">`);
  L.push('  <labelobjects>');

  const els = (doc.elements ?? []).slice().sort((x, y) => num(x.zvalue) - num(y.zvalue));
  els.forEach((e, idx) => {
    const z = idx + 1;
    const base =
      `${a('lock', Boolean(e.locked))}${a('h', round(num(e.h)))}${a('l', round(num(e.x)))}` +
      `${a('rotate', num(e.rotation))}${a('colorflag', '0')}${a('t', round(num(e.y)))}` +
      `${a('w', round(num(e.w)))}${a('zvalue', z)}`;

    if (e.type === 'text') {
      const align = String(e.align ?? 'left');
      const alignment = align === 'center' ? '4' : align === 'right' ? '2' : align === 'justify' || align === 'distribute' ? '3' : '0';
      const fontSize = num(e.fontSize, 5);
      L.push(
        `<drawobj${base}${a('fontfamily', String(e.fontFamily ?? '微软雅黑'))}` +
          `${a('fontsize', Math.round(fontSize / 0.35))}${a('fontbold', !!e.bold)}${a('fontitalic', !!e.italic)}` +
          `${a('fontunderline', !!e.underline)}${a('fontstrikeout', !!e.strike)}${a('fontletterspacing', 0)}` +
          `${a('alignment', alignment)}${a('itemtype', '5')}${a('ellipse', false)}${a('blackground', !!e.inverse)}` +
          `${a('currentdata', '1')}${a('datasource', '0')}${a('hormirror', false)}${a('linespacing', 0)}` +
          `${a('stretch', 100)}${a('textlength', 0)}${a('startposition', 0)}${a('interval', 1)}` +
          `${a('fontcolor', String(e.color ?? ''))}${a('fontsizemm', fontSize)}>`,
      );
      L.push(`    ${textList(String(e.text ?? '').split('\n'))}`);
      L.push('   </drawobj>');
      return;
    }

    if (e.type === 'barcode' || e.type === 'qrcode') {
      L.push(
        `<drawobj${base}${a('itemtype', '8')}${a('barcodetype', e.type === 'qrcode' ? 'QR_CODE' : String(e.format ?? 'CODE128'))}` +
          `${a('level', String(e.ec ?? 'M'))}${a('datasource', '0')}${a('currentdata', '1')}${a('repeat', 1)}` +
          `${a('characterset', '0')}${a('density', '0.5')}${a('encodemode', 'ANSI')}` +
          `${a('addbarcode', false)}${a('hidelanding', false)}${a('symbolversion', '3')}>` +
          `${textList([String(e.value ?? '')])}</drawobj>`,
      );
      return;
    }

    if (e.type === 'line') {
      const length = Math.hypot(num(e.w), num(e.h));
      const deg = (Math.atan2(num(e.h), num(e.w)) * 180) / Math.PI;
      L.push(
        `<drawobj${base}${a('itemtype', '1')}${a('linestartx', round(num(e.x)))}${a('linestarty', round(num(e.y)))}` +
          `${a('linelength', round(length))}${a('linedegree', round(deg, 6))}${a('linetype', '0')}` +
          `${a('linewidth', round(num(e.strokeWidth, 0.4)))}></drawobj>`,
      );
      return;
    }

    if (e.type === 'rect' || e.type === 'ellipse' || e.type === 'triangle' || e.type === 'blackout') {
      const black = e.type === 'blackout';
      const fill = String(e.fill ?? 'transparent');
      const filled = black || (fill !== '' && fill !== 'transparent');
      L.push(
        `<drawobj${base}${a('itemtype', '2')}${a('radius', e.type === 'ellipse' ? '1' : '0')}${a('linetype', '0')}` +
          `${a('linewidth', round(num(e.strokeWidth, 0.4)))}${a('pattern', '0')}` +
          `${a('colorflag', filled ? '1' : '0')}${a('blackout', filled ? '1' : '0')}></drawobj>`,
      );
      return;
    }

    if (e.type === 'table' || e.type === 'excel') {
      const rows = Math.max(1, Math.round(num(e.rows, 1)));
      const cols = Math.max(1, Math.round(num(e.cols, 1)));
      const colW = ratios(e, 'colRatios', cols, Math.max(1, num(e.w)));
      const rowH = ratios(e, 'rowRatios', rows, Math.max(1, num(e.h)));
      const xs = [0];
      const ys = [0];
      for (let c = 0; c < cols; c++) xs.push(at(xs, c) + at(colW, c));
      for (let r = 0; r < rows; r++) ys.push(at(ys, r) + at(rowH, r));
      const merges = (Array.isArray(e.merges) ? (e.merges as Merge[]) : []).map((m) => ({
        r: Math.round(num(m.r)),
        c: Math.round(num(m.c)),
        rs: Math.max(1, Math.round(num(m.rs, 1))),
        cs: Math.max(1, Math.round(num(m.cs, 1))),
      }));
      const cells = (e.cells && typeof e.cells === 'object' ? e.cells : {}) as Record<string, unknown>;
      const datas: string[] = [];
      for (let r = 0; r < rows; r++) {
        const rowCells: string[] = [];
        for (let c = 0; c < cols; c++) {
          const mg = mergeOf(merges, r, c);
          const origin = mg && mg.r === r && mg.c === c;
          const spanned = mg && !origin;
          const cellW = round(at(xs, c + 1) - at(xs, c));
          const cellH = round(at(ys, r + 1) - at(ys, r));
          const text = spanned ? '' : String(cells[`${r},${c}`] ?? '');
          rowCells.push(
            JSON.stringify({
              alignment: 1,
              blackGround: false,
              crossColumns: origin ? mg.cs : spanned ? 0 : 1,
              crossRows: origin ? mg.rs : spanned ? 0 : 1,
              fontFamily: String(e.cellFontFamily ?? e.fontFamily ?? '微软雅黑'),
              fontSize: num(e.cellFontSize, 3.15) / 0.35,
              fontBold: !!e.cellFontBold,
              fontItalic: false,
              itemScaleWidth: cellW,
              itemScaleHeight: cellH,
              itemCombineScaleWidth: origin ? round(at(xs, c + mg.cs) - at(xs, c)) : cellW,
              itemCombineScaleHeight: origin ? round(at(ys, r + mg.rs) - at(ys, r)) : cellH,
              textList: [{ text, sourcetext: text }],
            }),
          );
        }
        datas.push('{"datas":[' + rowCells.join(',') + ']}');
      }
      L.push(
        `<drawobj${base}${a('itemtype', '12')}${a('row', rows)}${a('column', cols)}` +
          `${a('tablelinewidth', round(num(e.borderWidth, 0.3)))}${a('cellfontsize', round(num(e.cellFontSize, 3)))}` +
          `${a('cellcolor', String(e.cellColor ?? '#111111'))}${a('cellfontfamily', String(e.cellFontFamily ?? 'Microsoft YaHei'))}` +
          `${a('formDataJson', '[' + datas.join(',') + ']')}></drawobj>`,
      );
      return;
    }
    // 图片（src 是 dataURL，画布要异步解码）与分组对象：跳过，不阻断其余对象。
  });

  L.push('  </labelobjects>');
  L.push('  <sharedfields><fieldlist/></sharedfields>');
  L.push(' </paper>');
  L.push('</DLabel>');
  return L.join('\r\n');
}

/** 判断一份 JSON 是不是旧应用的工程文件（而不是本应用的设计文件）。 */
export function isXtcDoc(value: unknown): value is XtcDoc {
  if (!value || typeof value !== 'object') return false;
  const d = value as XtcDoc & { elements?: unknown; pages?: unknown };
  return Array.isArray(d.elements) && !Array.isArray(d.pages) && typeof d.width === 'number' && typeof d.height === 'number';
}

/** 旧工程 → ZPL + 该用的 dpmm（表格单独带出，导入时建成原生表格对象）。 */
export function xtcDocToZpl(doc: XtcDoc): {
  zpl: string;
  dpmm: number;
  skipped: number;
  tables: DdlTableObject[];
  textStyles: DdlTextStyle[];
} {
  const xml = xtcDocToDdlXml(doc);
  const converted = ddlToZpl(xml);
  return {
    zpl: converted.zpl,
    dpmm: converted.dpmm,
    skipped: converted.skipped,
    tables: converted.tables,
    textStyles: converted.textStyles,
  };
}

interface DesignObj {
  type: string;
  x: number;
  y: number;
  props?: object;
  locked?: boolean;
  includeInExport?: boolean;
}

interface DesignPage {
  objects?: readonly DesignObj[];
}

interface DesignLabel {
  widthMm: number;
  heightMm: number;
  dpmm: number;
}

const BARCODE_1D: Record<string, string> = {
  code128: 'CODE128',
  code39: 'CODE39',
  code93: 'CODE93',
  code11: 'CODE11',
  ean13: 'EAN13',
  ean8: 'EAN8',
  upca: 'UPCA',
  upce: 'UPCE',
  interleaved2of5: 'ITF',
  industrial2of5: '2OF5',
  standard2of5: '2OF5',
  codabar: 'CODABAR',
  msi: 'MSI',
  plessey: 'PLESSEY',
  gs1databar: 'GS1DATABAR',
  planet: 'PLANET',
  postal: 'POSTNET',
};

/** 当前设计 → 旧应用工程 JSON（.xtc）。只写第一页：旧格式一张纸一个文件。 */
export function exportXtcDoc(
  label: DesignLabel,
  pages: readonly DesignPage[],
  name: string,
): { json: string; skipped: number } {
  const dpmm = label.dpmm > 0 ? label.dpmm : 8;
  const mm = (dots: number) => round(dots / dpmm);
  let skipped = 0;
  const elements: XtcElement[] = [];
  let seq = 0;
  const id = () => `el_${(seq++).toString(36).padStart(4, '0')}`;

  for (const obj of pages[0]?.objects ?? []) {
    if (obj.includeInExport === false) continue;
    if (!obj.props) {
      skipped += 1;
      continue;
    }
    const p = obj.props as P;
    const common = {
      id: id(),
      x: mm(obj.x),
      y: mm(obj.y),
      rotation: num(p['rotation']),
      zvalue: elements.length + 1,
      locked: obj.locked ?? false,
      hidden: false,
    };

    if (obj.type === 'text') {
      const fontSize = mm(Math.max(6, num(p['fontHeight'], 30)));
      const justify = String(p['blockJustify'] ?? 'L');
      elements.push({
        ...common,
        type: 'text',
        name: String(p['content'] ?? '文本').slice(0, 20),
        w: mm(num(p['blockWidth'], 0)) || 40,
        h: mm(Math.max(6, num(p['fontHeight'], 30))) * Math.max(1, num(p['blockLines'], 1)),
        text: String(p['content'] ?? ''),
        fontFamily: 'Microsoft YaHei',
        fontSize,
        bold: !!p['bold'],
        italic: false,
        underline: false,
        strike: false,
        inverse: !!p['reverse'],
        letterSpacing: 0,
        lineSpacing: 1.15,
        color: '#111111',
        align: justify === 'C' ? 'center' : justify === 'R' ? 'right' : 'left',
        contentType: 'static',
        scale: 100,
      });
      continue;
    }

    if (obj.type === 'line') {
      const length = mm(Math.max(1, num(p['length'], 100)));
      const angle = (num(p['angle']) * Math.PI) / 180;
      elements.push({
        ...common,
        type: 'line',
        name: '线条',
        w: round(length * Math.cos(angle)),
        h: round(length * Math.sin(angle)),
        stroke: '#111111',
        strokeWidth: round(Math.max(0.2, num(p['thickness'], 2) / dpmm)),
      });
      continue;
    }

    if (obj.type === 'box' || obj.type === 'ellipse') {
      const filled = p['filled'] === true;
      elements.push({
        ...common,
        type: obj.type === 'ellipse' ? 'ellipse' : filled ? 'blackout' : 'rect',
        name: obj.type === 'ellipse' ? '椭圆' : filled ? '区域反黑' : '矩形',
        w: mm(Math.max(1, num(p['width'], 1))),
        h: mm(Math.max(1, num(p['height'], 1))),
        fill: filled ? '#000000' : 'transparent',
        stroke: '#111111',
        strokeWidth: round(Math.max(0.2, num(p['thickness'], 2) / dpmm)),
        radius: 0,
      });
      continue;
    }

    if (obj.type === 'qrcode') {
      const side = mm(20 * dpmm);
      elements.push({
        ...common,
        type: 'qrcode',
        name: '二维码',
        w: side,
        h: side,
        value: String(p['content'] ?? ''),
        ec: String(p['errorCorrection'] ?? 'M'),
        symbolVersion: 'auto',
        charset: 'ANSI',
        textPosition: 'none',
      });
      continue;
    }

    if (BARCODE_1D[obj.type]) {
      elements.push({
        ...common,
        type: 'barcode',
        name: '一维码',
        w: 60,
        h: mm(Math.max(8, num(p['height'], 40))),
        value: String(p['content'] ?? ''),
        format: BARCODE_1D[obj.type],
        displayValue: !!p['printInterpretation'],
        lineColor: '#111111',
        textPosition: p['printInterpretationAbove'] ? 'top' : 'bottom',
        moduleWidth: Math.max(1, Math.round(num(p['moduleWidth'], 2))),
        textGap: 0,
      });
      continue;
    }

    if (obj.type === 'table') {
      const rows = Math.max(1, Math.round(num(p['rows'], 1)));
      const cols = Math.max(1, Math.round(num(p['cols'], 1)));
      const colWidths = Array.isArray(p['colWidths']) ? (p['colWidths'] as number[]) : [];
      const rowHeights = Array.isArray(p['rowHeights']) ? (p['rowHeights'] as number[]) : [];
      const fallbackW = num(p['cellW'], 40);
      const fallbackH = num(p['cellH'], 20);
      const colRatios: number[] = [];
      for (let c = 0; c < cols; c++) colRatios.push(mm(Math.max(1, Number(colWidths[c]) || fallbackW)));
      const rowRatios: number[] = [];
      for (let r = 0; r < rows; r++) rowRatios.push(mm(Math.max(1, Number(rowHeights[r]) || fallbackH)));
      const cells: Record<string, string> = {};
      const raw = (Array.isArray(p['cells']) ? (p['cells'] as string[][]) : []) ?? [];
      for (let r = 0; r < rows; r++) {
        for (let c = 0; c < cols; c++) {
          const t = raw[r]?.[c];
          if (t) cells[`${r},${c}`] = t;
        }
      }
      const merges = (Array.isArray(p['merges']) ? (p['merges'] as Merge[]) : []).map((m) => ({
        r: Math.round(num(m.r)),
        c: Math.round(num(m.c)),
        rs: Math.max(1, Math.round(num(m.rs, 1))),
        cs: Math.max(1, Math.round(num(m.cs, 1))),
      }));
      const totalW = colRatios.reduce((s, v) => s + v, 0);
      const totalH = rowRatios.reduce((s, v) => s + v, 0);
      elements.push({
        ...common,
        type: 'table',
        name: '表格',
        w: round(totalW),
        h: round(totalH),
        rows,
        cols,
        cells,
        colRatios,
        rowRatios,
        merges,
        borderWidth: round(Math.max(0.2, num(p['lineWidth'], 2) / dpmm)),
        borderColor: '#111111',
        cellFontSize: mm(Math.max(6, num(p['cellFontSize'], 12))),
        cellColor: '#111111',
        cellFontFamily: 'Microsoft YaHei',
        fontFamily: 'Microsoft YaHei',
        fontSize: mm(Math.max(6, num(p['cellFontSize'], 12))),
        color: '#111111',
        align: 'center',
      });
      continue;
    }

    // 图片对象没有可内嵌的 dataURL，`.ddl`/旧工程里也放不下：跳过并计数。
    skipped += 1;
  }

  const doc: XtcDoc = {
    name,
    width: round(label.widthMm),
    height: round(label.heightMm),
    dpi: Math.round(dpmm * 25.4),
    elements,
  };
  return { json: JSON.stringify(doc, null, 2), skipped };
}
