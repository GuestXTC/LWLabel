import { describe, expect, it } from 'vitest';
import { exportXtcDoc, isXtcDoc, xtcDocToZpl } from './xtcDoc';

/** 旧 LabelGuestXTC 的 .xtc：JSON 工程，坐标毫米，元素列表在 elements。 */
const legacyDoc = {
  name: '测试标签',
  width: 50,
  height: 40,
  dpi: 203,
  elements: [
    {
      type: 'table',
      x: 1,
      y: 1,
      w: 48,
      h: 30,
      rows: 2,
      cols: 2,
      cells: { '0,0': '品名', '1,0': 'A', '1,1': 'B' },
      colRatios: [10, 30],
      rowRatios: [5, 5],
      merges: [{ r: 0, c: 0, rs: 1, cs: 2 }],
      borderWidth: 0.3,
      cellFontSize: 3,
    },
    {
      type: 'text',
      x: 2,
      y: 33,
      w: 40,
      h: 4,
      text: '苏州燃耀新材料',
      fontSize: 4,
      align: 'center',
      bold: false,
    },
  ],
};

describe('isXtcDoc', () => {
  it('认出旧工程，不把本应用设计当旧工程', () => {
    expect(isXtcDoc(legacyDoc)).toBe(true);
    expect(isXtcDoc({ pages: [], label: {} })).toBe(false);
    expect(isXtcDoc('{}')).toBe(false);
  });
});

describe('xtcDocToZpl', () => {
  it('毫米坐标按 203dpi 换成点，文字进 ZPL，表格单独带出', () => {
    const out = xtcDocToZpl(legacyDoc);
    expect(out.dpmm).toBe(8);
    expect(out.zpl).toContain('^PW400');
    expect(out.zpl).toContain('^LL320');
    expect(out.zpl).toContain('苏州燃耀新材料');
    // 表格不再摊成 ^GB 线条，而是作为一个表格对象带出
    expect(out.zpl).not.toContain('^GB');
    expect(out.tables).toHaveLength(1);
    expect(out.tables[0]!.props.cells.flat()).toContain('品名');
    expect(out.tables[0]!.props.merges).toEqual([{ r0: 0, c0: 0, r1: 0, c1: 1 }]);
    expect(out.zpl.endsWith('^XZ')).toBe(true);
  });
});

describe('exportXtcDoc', () => {
  it('写成旧工程的样子，再读回来内容不丢', () => {
    const label = { widthMm: 50, heightMm: 40, dpmm: 8 };
    const pages = [
      {
        objects: [
          { type: 'text', x: 80, y: 20, props: { content: '苏州燃耀新材料', fontHeight: 25, blockJustify: 'C' } },
          { type: 'box', x: 11, y: 9, props: { width: 380, height: 300, thickness: 2, filled: false } },
          {
            type: 'table',
            x: 11,
            y: 9,
            props: {
              rows: 2,
              cols: 2,
              cellW: 100,
              cellH: 40,
              colWidths: [120, 260],
              rowHeights: [40, 60],
              merges: [{ r: 0, c: 0, rs: 1, cs: 2 }],
              cells: [
                ['品名', ''],
                ['A', 'B'],
              ],
              lineWidth: 2,
              cellFontSize: 24,
            },
          },
        ],
      },
    ];
    const out = exportXtcDoc(label, pages, '测试');
    const doc: unknown = JSON.parse(out.json);
    expect(isXtcDoc(doc)).toBe(true);
    expect(out.skipped).toBe(0);
    const reopened = xtcDocToZpl(doc as typeof legacyDoc);
    expect(reopened.zpl).toContain('苏州燃耀新材料');
    expect(reopened.zpl).not.toContain('品名');
    expect(reopened.tables).toHaveLength(1);
    expect(reopened.tables[0]!.props.cells[0]?.[0]).toBe('品名');
  });
});
