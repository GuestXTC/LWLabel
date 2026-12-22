import { describe, it, expect } from 'vitest';
import { ddlToZpl, dpmmFromDpi, isDdlDocument } from './ddlImport';
import { classifyLabelFile } from './openLabelFile';
import { importZplText } from '@lwlabel/core/lib/zplImportService';

const wrap = (paper: string, objects: string) => `<?xml version='1.0' encoding='UTF-8' standalone='yes' ?>
<DLabel source="pc" version="3.2.5" previewimage="">
 <paper ${paper}>
  <labelobjects>
${objects}
  </labelobjects>
  <sharedfields><fieldlist/></sharedfields>
 </paper>
</DLabel>`;

 const text = (attrs: string, value: string, tail = 'alignment="4" fontfamily="微软雅黑" fontsize="14"') => `   <drawobj ${attrs} itemtype="5" ${tail}>
    <textlist><text value="${value}" /></textlist>
   </drawobj>`;

describe('isDdlDocument / classifyLabelFile', () => {
  it('recognises .ddl XML and routes it to the ddl branch', () => {
    const xml = wrap('w="100" h="70" printerdpi="203"', '');
    expect(isDdlDocument(xml)).toBe(true);
    expect(classifyLabelFile(xml)).toBe('ddl');
  });

  it('leaves plain ZPL and JSON alone', () => {
    expect(classifyLabelFile('^XA^FDx^FS^XZ')).toBe('zpl');
    expect(classifyLabelFile('{"version":1}')).toBe('design');
  });

  it('ignores an XML file that is not a .ddl label', () => {
    expect(isDdlDocument('<?xml version="1.0"?><svg/>')).toBe(false);
  });
});

describe('dpmmFromDpi', () => {
  it('maps the three label-printer resolutions', () => {
    expect(dpmmFromDpi(203)).toBe(8);
    expect(dpmmFromDpi(300)).toBe(12);
    expect(dpmmFromDpi(600)).toBe(24);
  });

  // 0/负数/换算不到档位的 dpi 不能当成 1 dpmm：交回调用方用 8 兜底。
  it('returns 0 for a missing or unsupported resolution', () => {
    expect(dpmmFromDpi(0)).toBe(0);
    expect(dpmmFromDpi(-300)).toBe(0);
    expect(dpmmFromDpi(100)).toBe(0);
  });
});

describe('ddlToZpl', () => {
  it('emits label size and a text field in printer dots', () => {
    const xml = wrap(
      'w="100" h="70" printerdpi="203"',
      text('l="10" t="5" w="80" h="6"', '苏州正亚新材料'),
    );
    const r = ddlToZpl(xml);
    expect(r.widthMm).toBe(100);
    expect(r.heightMm).toBe(70);
    expect(r.dpmm).toBe(8);
    const zpl = r.zpl;
    expect(zpl).toContain('^PW800');
    expect(zpl).toContain('^LL560');
    // 原软件把字在 drawobj 框（t=5..11mm）内垂直居中：fontsize 14 → 4.9mm 字高，
      // EM-top=5+(6-4.9)/2=5.55mm；微软雅黑 Konva 行框比墨迹中线高 0.045em，再扣
      // 0.2205mm → 5.3295mm → 43 dots；^FO 加 round(0.154×39)=6 → 49。
    expect(zpl).toContain(',49^A0N,39,0');
    // fontsize 14 → 4.9mm → 39 dots
    expect(zpl).toContain('^A0N,39,0');
    // 居中靠按估算字宽平移 ^FO（7 个方块字 ≈ 273 点，80mm 框 640 点 → 左移居中 +184）
    expect(zpl).toContain('^FO264,49');
    // 不再用会按框宽裁字的 ^FB
    expect(zpl).not.toContain('^FB');
    expect(zpl).toContain('^FD苏州正亚新材料^FS');
    expect(r.skipped).toBe(0);
  });

  it('escapes caret and tilde in field data', () => {
    const xml = wrap(
      'w="50" h="40" printerdpi="203"',
      text('l="1" t="1" w="40" h="5"', 'A^B~C'),
    );
    expect(ddlToZpl(xml).zpl).toContain('^FDA^^B^~C^FS');
  });

  it('turns a zero-degree line into a thin box', () => {
    const xml = wrap(
      'w="100" h="70" printerdpi="203"',
      '<drawobj l="3.26" t="17.54" w="92.94" h="0" itemtype="1" linestartx="3.26" linestarty="17.54" linelength="92.94" linedegree="0" linewidth="2"/>',
    );
    const zpl = ddlToZpl(xml).zpl;
    // 92.94mm → 743 dots, 2mm line → 16 dots
    expect(zpl).toContain('^FO26,140^GB744,16,16,B,0^FS');
  });

  it('turns a table into a native table object instead of loose lines', () => {
    const formData = JSON.stringify([
      { datas: [{ textList: [{ text: '型号' }], crossColumns: 1, crossRows: 1, itemScaleWidth: 40, itemScaleHeight: 8 }] },
      { datas: [{ textList: [{ text: 'YY-5006' }], crossColumns: 1, crossRows: 1, itemScaleWidth: 40, itemScaleHeight: 8 }] },
    ]).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const xml = wrap(
      'w="100" h="70" printerdpi="203"',
      `   <drawobj l="5" t="5" w="40" h="16" itemtype="12" row="2" column="1" tablelinewidth="0.3" formDataJson="${formData}"/>`,
    );
    const converted = ddlToZpl(xml);
    // 表格不再写进 ZPL：否则会被解析成一堆线条 / 文本对象。
    expect(converted.zpl).not.toContain('^GB');
    expect(converted.zpl).not.toContain('^FD型号');
    expect(converted.tables).toHaveLength(1);
    const table = converted.tables[0]!;
    expect(table.x).toBe(40);
    expect(table.y).toBe(40);
    expect(table.props.rows).toBe(2);
    expect(table.props.cols).toBe(1);
    expect(table.props.cells).toEqual([['型号'], ['YY-5006']]);
    // 40mm 宽 / 1 列 → 320 点，16mm 高 / 2 行 → 每行 64 点
    expect(table.props.colWidths).toEqual([320]);
    expect(table.props.rowHeights).toEqual([64, 64]);
  });

  it('keeps merged cells as merges on the table object', () => {
    const formData = JSON.stringify([
      { datas: [{ textList: [{ text: '' }], crossColumns: 2, crossRows: 1, itemScaleWidth: 40, itemScaleHeight: 8 }] },
      { datas: [{ textList: [{ text: 'a' }], crossColumns: 1, crossRows: 1, itemScaleWidth: 20, itemScaleHeight: 8 }, { textList: [{ text: 'b' }], crossColumns: 1, crossRows: 1, itemScaleWidth: 20, itemScaleHeight: 8 }] },
    ]).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const xml = wrap(
      'w="100" h="70" printerdpi="203"',
      `   <drawobj l="5" t="5" w="40" h="16" itemtype="12" row="2" column="2" tablelinewidth="0.3" formDataJson="${formData}"/>`,
    );
    const table = ddlToZpl(xml).tables[0]!;
    expect(table.props.cols).toBe(2);
    expect(table.props.merges).toEqual([{ r0: 0, c0: 0, r1: 0, c1: 1 }]);
  });

  it('encodes a QR field with a magnification fit to the box', () => {
    const xml = wrap(
      'w="50" h="40" printerdpi="203"',
      `   <drawobj l="30" t="10" w="20" h="20" itemtype="8" barcodetype="QR_CODE" level="M"><textlist><text value="ABC123" /></textlist></drawobj>`,
    );
    const zpl = ddlToZpl(xml).zpl;
    expect(zpl).toContain('^BQN,2,6^FDLA,ABC123^FS');
  });

  it('vertically centers text inside its box and imports at the centered y', () => {
    const xml = wrap(
      'w="100" h="70" printerdpi="203"',
      `${text('l="10" t="5" w="80" h="6"', '型号：YY-5006')}
   <drawobj l="3.26" t="17.54" w="92.94" h="0" itemtype="1" linestartx="3.26" linestarty="17.54" linelength="92.94" linedegree="0" linewidth="2"/>`,
    );
    const converted = ddlToZpl(xml);
    const imported = importZplText(converted.zpl, converted.dpmm);
    const objects = imported.pages[0]?.objects ?? [];
    const textObj = objects.find((o) => o.type === 'text' && (o.props as { content?: string }).content?.includes('YY-5006'));
    expect(textObj).toBeDefined();
    // 文字在 t=5mm / h=6mm 的框内垂直居中并扣除微软雅黑 0.045em 墨迹偏移：
    // fontsize 14 → 4.9mm 字高，EM-top=5+(6-4.9)/2-0.045×4.9=5.3295mm → ^FO 49，
    // 回读模型 y=49-0.154×39≈42.99。
    expect(textObj!.y).toBeCloseTo(42.99, 1);
    expect(objects.some((o) => o.type === 'line')).toBe(true);
    expect(imported.labelConfig.widthMm).toBe(100);
    expect(imported.labelConfig.heightMm).toBe(70);
  });

  it('keeps the font family and weight metadata for text and table cells', () => {
    const formData = JSON.stringify([
      {
        datas: [
          {
            textList: [{ text: '10-20g' }],
            crossColumns: 1,
            crossRows: 1,
            itemScaleWidth: 40,
            itemScaleHeight: 8,
            fontFamily: '微软雅黑',
            fontSize: 9,
            fontBold: false,
          },
        ],
      },
    ]).replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
    const xml = wrap(
      'w="57" h="40" printerdpi="203"',
      `${text('l="4" t="2" w="40" h="5"', '苏州市越阳', 'alignment="4" fontfamily="宋体" fontsize="9" fontbold="true"')}
   <drawobj l="1" t="1" w="53" h="37" itemtype="12" row="1" column="1" tablelinewidth="0.3" formDataJson="${formData}"/>`,
    );
    const converted = ddlToZpl(xml);
    expect(converted.textStyles[0]).toEqual({ fontFamily: '宋体', bold: true });
    expect(converted.tables[0]!.fontFamily).toBe('微软雅黑');
    expect(converted.tables[0]!.bold).toBeUndefined();
    // fontSize 9 → 9*0.35mm → 3.15mm → 25 dots（不再用过大的根 fallback 3.5mm=28）
    expect(converted.tables[0]!.props.cellFontSize).toBe(25);
  });
});
