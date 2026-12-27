/**
 * Built-in industry starter templates. Each template is a pure factory that
 * returns a complete {@link DesignFile} ready to load into the editor, so the
 * catalog has no DOM dependency and behaves identically in the browser, the
 * bundled app and headless tests.
 *
 * Leaves are built through {@link leaf} from registry defaults (never hand-
 * copied props), which keeps a starter valid when a prop spec changes.
 */
import { getEntry } from '../registry';
import { newId } from './ids';
import type { LabelConfig } from '../types/LabelConfig';
import type { DesignFile } from './designFile';
import type { LabelObject } from '../types/Group';

export const STARTER_CATEGORIES = [
  'blank',
  'logistics',
  'retail',
  'food',
  'manufacturing',
  'chemical',
  'healthcare',
] as const;
export type StarterCategory = (typeof STARTER_CATEGORIES)[number];

/** mm -> dots for the template's density. */
const mm = (dpmm: number, value: number): number => Math.round(value * dpmm);

/** A leaf positioned at (x,y), seeded from the registry defaults with the
 *  given prop overrides and a fresh id. */
function leaf(type: string, x: number, y: number, overrides: Record<string, unknown> = {}): LabelObject {
  const entry = getEntry(type);
  if (!entry) throw new Error(`unknown starter type: ${type}`);
  return {
    id: newId(),
    type,
    x,
    y,
    rotation: 0,
    props: { ...entry.defaultProps, ...overrides },
  } as LabelObject;
}

/** Text shorthand: font width 0 means "derive from height". */
function text(
  dpmm: number,
  x: number,
  y: number,
  content: string,
  fontHeight: number,
  more: Record<string, unknown> = {},
): LabelObject {
  return leaf('text', x, y, { content, fontHeight: mm(dpmm, fontHeight), fontWidth: 0, ...more });
}

/** mm-coordinate helpers keep the catalog layouts readable; all geometry is
 *  converted to dots at the template's own density. */
const textAt = (
  d: number,
  xMm: number,
  yMm: number,
  content: string,
  heightMm: number,
  more: Record<string, unknown> = {},
): LabelObject => text(d, mm(d, xMm), mm(d, yMm), content, heightMm, more);

const boxAt = (
  d: number,
  xMm: number,
  yMm: number,
  widthMm: number,
  heightMm: number,
  more: Record<string, unknown> = {},
): LabelObject =>
  leaf('box', mm(d, xMm), mm(d, yMm), {
    width: mm(d, widthMm),
    height: mm(d, heightMm),
    ...more,
  });

const fillBoxAt = (
  d: number,
  xMm: number,
  yMm: number,
  widthMm: number,
  heightMm: number,
  more: Record<string, unknown> = {},
): LabelObject => boxAt(d, xMm, yMm, widthMm, heightMm, { filled: true, thickness: 2, ...more });

const ruleAt = (d: number, xMm: number, yMm: number, widthMm: number): LabelObject =>
  fillBoxAt(d, xMm, yMm, widthMm, 0.35, { height: mm(d, 0.35) });

const barAt = (
  d: number,
  xMm: number,
  yMm: number,
  content: string,
  heightMm: number,
  more: Record<string, unknown> = {},
): LabelObject =>
  leaf('code128', mm(d, xMm), mm(d, yMm), {
    content,
    height: mm(d, heightMm),
    ...more,
  });

const eanAt = (
  d: number,
  xMm: number,
  yMm: number,
  content: string,
  heightMm: number,
  more: Record<string, unknown> = {},
): LabelObject =>
  leaf('ean13', mm(d, xMm), mm(d, yMm), {
    content,
    height: mm(d, heightMm),
    ...more,
  });

const qrAt = (
  d: number,
  xMm: number,
  yMm: number,
  content: string,
  magnification = 4,
  more: Record<string, unknown> = {},
): LabelObject =>
  leaf('qrcode', mm(d, xMm), mm(d, yMm), {
    content,
    magnification,
    ...more,
  });

const dmAt = (
  d: number,
  xMm: number,
  yMm: number,
  content: string,
  dimension = 5,
  more: Record<string, unknown> = {},
): LabelObject =>
  leaf('datamatrix', mm(d, xMm), mm(d, yMm), {
    content,
    dimension,
    ...more,
  });

function design(
  widthMm: number,
  heightMm: number,
  dpmm: number,
  objects: LabelObject[],
): DesignFile {
  const label: LabelConfig = { widthMm, heightMm, dpmm };
  return {
    label,
    pages: [{ objects }],
    variables: [],
    columnMapping: null,
    dataSource: null,
    printForm: null,
  };
}

/** A bordered rectangle inset from every edge, the common outer frame. */
function outerFrame(dpmm: number, widthMm: number, heightMm: number, inset = 2): LabelObject {
  const w = mm(dpmm, widthMm - inset * 2);
  const h = mm(dpmm, heightMm - inset * 2);
  return leaf('box', mm(dpmm, inset), mm(dpmm, inset), { width: w, height: h });
}

export interface StarterTemplate {
  id: string;
  category: StarterCategory;
  /** Compliance standard this starter follows, if any (GS1, GHS, ...). */
  standard?: string;
  widthMm: number;
  heightMm: number;
  dpmm: number;
  build: () => DesignFile;
}

const catalog: StarterTemplate[] = [
  // ── General ───────────────────────────────────────────────────────────────
  {
    id: 'blank',
    category: 'blank',
    widthMm: 60,
    heightMm: 40,
    dpmm: 8,
    build: () => design(60, 40, 8, []),
  },
  {
    id: 'basic-barcode',
    category: 'blank',
    widthMm: 80,
    heightMm: 50,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 50, d, [
        text(d, mm(d, 4), mm(d, 4), '产品名称', 5),
        leaf('code128', mm(d, 4), mm(d, 14), { content: 'ABC-123456', height: mm(d, 12) }),
        text(d, mm(d, 4), mm(d, 38), 'SN-0001', 4),
      ]);
    },
  },
  {
    id: 'basic-qr',
    category: 'blank',
    widthMm: 50,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(50, 40, d, [
        outerFrame(d, 50, 40),
        textAt(d, 3, 3, '二维码标签', 4.2, { bold: true }),
        textAt(d, 3, 11, '扫码查看详情', 3.2),
        textAt(d, 3, 18, '编号：QR-0001', 3),
        textAt(d, 3, 25, '更新：2026-12-18', 2.8),
        qrAt(d, 33, 5, 'https://example.com/tag/QR-0001', 5),
      ]);
    },
  },
  {
    id: 'name-badge',
    category: 'blank',
    widthMm: 80,
    heightMm: 50,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 50, d, [
        outerFrame(d, 80, 50),
        fillBoxAt(d, 3, 3, 74, 10, { rounding: 2 }),
        textAt(d, 6, 5.5, 'NAME BADGE · 员工工牌', 4.2, { reverse: true }),
        textAt(d, 4, 17, '姓名：李四', 7, { bold: true }),
        textAt(d, 4, 29, '部门：生产部', 3.6),
        textAt(d, 4, 35, '工号：EMP-0012', 3.2),
        barAt(d, 47, 27, 'EMP-0012', 11),
      ]);
    },
  },
  {
    id: 'address-label',
    category: 'blank',
    widthMm: 80,
    heightMm: 50,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 50, d, [
        outerFrame(d, 80, 50),
        textAt(d, 4, 4, '收件信息', 4, { bold: true }),
        ruleAt(d, 4, 10, 72),
        textAt(d, 4, 13, '收件人：王五  138****0000', 3.2),
        textAt(d, 4, 19, '地址：苏州市工业园区星湖街 88 号', 3.0),
        barAt(d, 4, 29, 'SF1234567890', 10),
        textAt(d, 4, 43, '订单：SO-20261218', 2.8),
      ]);
    },
  },
  {
    id: 'inventory-count',
    category: 'blank',
    widthMm: 50,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(50, 30, d, [
        outerFrame(d, 50, 30),
        textAt(d, 3, 3, '盘点标签', 4, { bold: true }),
        textAt(d, 3, 10, '区域：A-01', 3.0),
        textAt(d, 3, 16, '数量：100', 2.9),
        eanAt(d, 23, 8, '690123456789', 8),
      ]);
    },
  },
  {
    id: 'warranty-label',
    category: 'blank',
    widthMm: 60,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 30, d, [
        outerFrame(d, 60, 30),
        textAt(d, 3, 3, '保修标签', 4, { bold: true }),
        textAt(d, 3, 9, '购买：2026-12-18', 2.8),
        textAt(d, 3, 14, '保修至：2027-12-18', 2.8),
        barAt(d, 3, 20, 'SN-20261218', 6),
      ]);
    },
  },
  {
    id: 'multi-barcode',
    category: 'blank',
    widthMm: 80,
    heightMm: 50,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 50, d, [
        outerFrame(d, 80, 50),
        textAt(d, 4, 3, '双条码标签', 4, { bold: true }),
        textAt(d, 4, 10, '料号：A-100', 3),
        barAt(d, 4, 15, 'A-100', 8),
        ruleAt(d, 4, 27, 72),
        textAt(d, 4, 29, '批次：20261218', 3),
        barAt(d, 4, 34, '20261218', 8),
      ]);
    },
  },

  // ── Logistics & warehousing ───────────────────────────────────────────────
  {
    id: 'shipping-sscc',
    category: 'logistics',
    standard: 'GS1 SSCC',
    widthMm: 100,
    heightMm: 150,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 150, d, [
        outerFrame(d, 100, 150),
        text(d, mm(d, 5), mm(d, 5), '物流单元标签', 6),
        text(d, mm(d, 5), mm(d, 16), '收件人：某某公司', 4),
        text(d, mm(d, 5), mm(d, 24), '地址：苏州市工业园区', 3.5),
        leaf('code128', mm(d, 5), mm(d, 40), { content: '00123456789012345678', height: mm(d, 18) }),
        text(d, mm(d, 5), mm(d, 62), 'SSCC: 00123456789012345678', 4),
        leaf('qrcode', mm(d, 5), mm(d, 90), { content: 'https://example.com/track/123' }),
      ]);
    },
  },
  {
    id: 'carton-box',
    category: 'logistics',
    widthMm: 100,
    heightMm: 100,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 100, d, [
        outerFrame(d, 100, 100),
        text(d, mm(d, 5), mm(d, 6), '外箱标签', 6),
        text(d, mm(d, 5), mm(d, 18), '料号：MAT-001', 4),
        text(d, mm(d, 5), mm(d, 26), '数量：100 PCS', 4),
        text(d, mm(d, 5), mm(d, 34), '批次：20261213', 4),
        leaf('code128', mm(d, 5), mm(d, 50), { content: 'MAT-001', height: mm(d, 16) }),
      ]);
    },
  },
  {
    id: 'pallet-label',
    category: 'logistics',
    standard: 'GS1-128',
    widthMm: 150,
    heightMm: 100,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(150, 100, d, [
        outerFrame(d, 150, 100),
        textAt(d, 5, 5, '托盘标签 / PALLET', 7, { bold: true }),
        ruleAt(d, 5, 14, 140),
        textAt(d, 5, 17, 'SSCC: 00123456789012345678', 4),
        textAt(d, 5, 24, '品项：MAT-001 × 120 PCS', 4),
        textAt(d, 5, 31, '批次：LOT-20261218', 4),
        barAt(d, 5, 40, '00123456789012345678', 18, { gs1: true }),
        textAt(d, 5, 64, '收货地：苏州 DC-01', 3.5),
        textAt(d, 5, 72, '毛重：320 kg', 3.2),
        textAt(d, 5, 79, '托盘号：PLT-0001', 3.2),
        qrAt(d, 120, 64, 'PALLET-0001', 6),
      ]);
    },
  },
  {
    id: 'fragile-label',
    category: 'logistics',
    widthMm: 100,
    heightMm: 70,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 70, d, [
        outerFrame(d, 100, 70),
        fillBoxAt(d, 5, 5, 90, 14),
        textAt(d, 8, 8, '易碎品 · FRAGILE', 7, { reverse: true, bold: true }),
        textAt(d, 6, 25, '小心轻放，禁止堆压', 5, { bold: true }),
        textAt(d, 6, 34, '勿摔 · 防潮 · 向上', 4),
        barAt(d, 6, 45, 'FRAGILE-001', 12),
        qrAt(d, 76, 37, 'FRAGILE-001', 5),
      ]);
    },
  },
  {
    id: 'return-label',
    category: 'logistics',
    widthMm: 100,
    heightMm: 80,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 80, d, [
        outerFrame(d, 100, 80),
        textAt(d, 5, 5, '退货标签 / RETURN', 5.5, { bold: true }),
        ruleAt(d, 5, 13, 90),
        textAt(d, 5, 16, 'RMA：RMA-20261218', 4),
        textAt(d, 5, 23, '订单：SO-20261218', 3.5),
        textAt(d, 5, 29, '退回原因：包装破损', 3.5),
        barAt(d, 5, 38, 'RMA-20261218', 13),
        qrAt(d, 72, 34, 'https://example.com/return/RMA-20261218', 5),
        textAt(d, 5, 58, '请贴上外箱并保持标签完整', 3.0),
        textAt(d, 5, 65, '截止日期：2027-01-18', 3.0),
      ]);
    },
  },
  {
    id: 'bin-label',
    category: 'logistics',
    widthMm: 80,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 40, d, [
        outerFrame(d, 80, 40),
        fillBoxAt(d, 3, 3, 74, 10, { rounding: 2 }),
        textAt(d, 5, 5.5, '库位标签', 4, { reverse: true, bold: true }),
        textAt(d, 4, 16, 'A区-03排-02层-05位', 4.2, { bold: true }),
        textAt(d, 4, 25, 'LOC: A-03-02-05', 3.2),
        qrAt(d, 63, 14, 'A-03-02-05', 4),
        barAt(d, 4, 31, 'A-03-02-05', 5),
      ]);
    },
  },
  {
    id: 'cold-chain-label',
    category: 'logistics',
    widthMm: 100,
    heightMm: 80,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 80, d, [
        outerFrame(d, 100, 80),
        textAt(d, 5, 5, '冷链运输标签', 5.5, { bold: true }),
        textAt(d, 5, 14, '温度范围：2°C ~ 8°C', 4.5, { bold: true }),
        textAt(d, 5, 23, '装箱日期：2026-12-18', 3.5),
        textAt(d, 5, 30, '有效期至：2026-12-25', 3.5),
        textAt(d, 5, 37, '批号：CC-0001', 3.5),
        barAt(d, 5, 46, 'CC-0001', 12),
        qrAt(d, 74, 38, 'CC-0001|2-8C', 5),
        textAt(d, 5, 66, '保持冷藏 · 请勿冷冻', 3.5),
      ]);
    },
  },
  {
    id: 'waybill-label',
    category: 'logistics',
    widthMm: 100,
    heightMm: 130,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 130, d, [
        outerFrame(d, 100, 130),
        textAt(d, 5, 5, '快递面单 / EXPRESS', 6, { bold: true }),
        ruleAt(d, 5, 14, 90),
        textAt(d, 5, 17, '收件：王五 138****0000', 4),
        textAt(d, 5, 24, '地址：苏州市工业园区星湖街 88 号', 3.2),
        ruleAt(d, 5, 31, 90),
        textAt(d, 5, 34, '寄件：某某公司', 3.6),
        textAt(d, 5, 40, '地址：上海市浦东新区世纪大道 100 号', 3.0),
        textAt(d, 5, 54, '分拣码：SZX-021', 8, { bold: true }),
        barAt(d, 5, 67, 'SZX-021-0001', 18),
        qrAt(d, 68, 66, 'https://example.com/waybill/SZX-021-0001', 6),
        textAt(d, 5, 95, '件数：1 / 1  重量：2.5 kg', 3.2),
        textAt(d, 5, 104, '备注：请本人签收', 3.0),
      ]);
    },
  },

  // ── Retail ────────────────────────────────────────────────────────────────
  {
    id: 'price-tag',
    category: 'retail',
    widthMm: 40,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(40, 30, d, [
        outerFrame(d, 40, 30),
        text(d, mm(d, 3), mm(d, 3), '商品名称', 3.5),
        text(d, mm(d, 3), mm(d, 9), '￥99.00', 6),
        leaf('code128', mm(d, 3), mm(d, 18), { content: '6901234567890', height: mm(d, 8) }),
      ]);
    },
  },
  {
    id: 'shelf-label',
    category: 'retail',
    widthMm: 70,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(70, 30, d, [
        outerFrame(d, 70, 30),
        text(d, mm(d, 3), mm(d, 3), '规格：500g', 3.5),
        text(d, mm(d, 3), mm(d, 9), '￥12.50', 5),
        leaf('qrcode', mm(d, 45), mm(d, 4), { content: 'P-0001' }),
      ]);
    },
  },
  {
    id: 'jewelry-tag',
    category: 'retail',
    widthMm: 25,
    heightMm: 40,
    dpmm: 12,
    build: () => {
      const d = 12;
      return design(25, 40, d, [
        outerFrame(d, 25, 40, 1.5),
        text(d, mm(d, 2), mm(d, 3), '珠宝', 3),
        leaf('code128', mm(d, 2), mm(d, 12), { content: 'J0001', height: mm(d, 8) }),
        text(d, mm(d, 2), mm(d, 28), '￥888', 3.5),
      ]);
    },
  },
  {
    id: 'promo-tag',
    category: 'retail',
    widthMm: 60,
    heightMm: 45,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 45, d, [
        outerFrame(d, 60, 45),
        fillBoxAt(d, 3, 3, 20, 10, { rounding: 2 }),
        textAt(d, 6, 5.3, '特价', 4.8, { reverse: true, bold: true }),
        textAt(d, 26, 5, 'SALE', 4.2, { bold: true }),
        textAt(d, 3, 15, '商品名称', 3.9),
        textAt(d, 3, 21, '￥29.90', 8, { bold: true }),
        textAt(d, 3, 31, '原价 ￥49.90', 2.8),
        eanAt(d, 3, 36, '690123456789', 5.5),
      ]);
    },
  },
  {
    id: 'qr-price-tag',
    category: 'retail',
    widthMm: 50,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(50, 40, d, [
        outerFrame(d, 50, 40),
        textAt(d, 3, 3, '扫码购', 4.5, { bold: true }),
        textAt(d, 3, 11, '全脂纯牛奶', 3.6),
        textAt(d, 3, 17, '￥6.50', 7, { bold: true }),
        textAt(d, 3, 27, '净含量 250ml', 2.8),
        textAt(d, 3, 32, '6901234567892', 2.6),
        qrAt(d, 31, 10, 'https://example.com/p/6901234567892', 4),
      ]);
    },
  },
  {
    id: 'apparel-tag',
    category: 'retail',
    widthMm: 40,
    heightMm: 70,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(40, 70, d, [
        outerFrame(d, 40, 70),
        textAt(d, 3, 4, '品牌名', 4, { bold: true }),
        ruleAt(d, 3, 11, 34),
        textAt(d, 3, 14, '款式：休闲衬衫', 3.0),
        textAt(d, 3, 21, '尺码：L', 3.2),
        textAt(d, 3, 27, '颜色：藏青', 3.2),
        textAt(d, 3, 36, '￥199.00', 6, { bold: true }),
        eanAt(d, 3, 47, '690123456789', 10),
        textAt(d, 3, 62, '款号：AP-2026', 2.8),
      ]);
    },
  },
  {
    id: 'barcode-shelf-tag',
    category: 'retail',
    widthMm: 90,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(90, 40, d, [
        outerFrame(d, 90, 40),
        textAt(d, 4, 3, '商品名称：每日坚果 750g', 3.8, { bold: true }),
        textAt(d, 4, 11, '规格：750g（30 包）', 3.0),
        textAt(d, 4, 17, '￥59.90', 7, { bold: true }),
        qrAt(d, 72, 4, 'https://example.com/p/NUT-750', 4),
        barAt(d, 4, 25, '6901234567892', 9),
        textAt(d, 52, 26, 'SKU: NUT-750', 2.8),
        textAt(d, 52, 31, '保质期：12 个月', 2.8),
      ]);
    },
  },
  {
    id: 'discount-label',
    category: 'retail',
    widthMm: 50,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(50, 30, d, [
        outerFrame(d, 50, 30),
        fillBoxAt(d, 3, 3, 18, 10, { rounding: 2 }),
        textAt(d, 6, 5.5, '7折', 4.6, { reverse: true, bold: true }),
        textAt(d, 23, 5, '-30%', 6, { bold: true }),
        textAt(d, 3, 16, '商品名称', 3.6),
        textAt(d, 3, 22, '现价 ￥69.30', 3.6),
      ]);
    },
  },

  // ── Food & beverage ───────────────────────────────────────────────────────
  {
    id: 'food-date',
    category: 'food',
    widthMm: 60,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 40, d, [
        outerFrame(d, 60, 40),
        text(d, mm(d, 4), mm(d, 4), '食品标签', 5),
        text(d, mm(d, 4), mm(d, 12), '生产日期：2026-12-13', 3.5),
        text(d, mm(d, 4), mm(d, 18), '保质期：12 个月', 3.5),
        leaf('qrcode', mm(d, 38), mm(d, 22), { content: 'F-0001' }),
      ]);
    },
  },
  {
    id: 'nutrition-facts',
    category: 'food',
    standard: 'GB 28050',
    widthMm: 60,
    heightMm: 80,
    dpmm: 8,
    build: () => {
      const d = 8;
      const rows = ['营养成分表', '能量  1000 kJ', '蛋白质  5 g', '脂肪  10 g', '碳水  20 g', '钠  200 mg'];
      return design(60, 80, d, [
        outerFrame(d, 60, 80),
        ...rows.map((r, i) => text(d, mm(d, 4), mm(d, 4 + i * 10), r, i === 0 ? 4.5 : 3.2)),
      ]);
    },
  },
  {
    id: 'food-ingredients',
    category: 'food',
    standard: 'GB 7718',
    widthMm: 70,
    heightMm: 90,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(70, 90, d, [
        outerFrame(d, 70, 90),
        textAt(d, 4, 4, '配料表 / INGREDIENTS', 4.8, { bold: true }),
        ruleAt(d, 4, 11, 62),
        textAt(d, 4, 14, '品名：原味燕麦片', 3.6),
        textAt(d, 4, 21, '配料：燕麦、谷物、食用盐', 3.2),
        textAt(d, 4, 27, '净含量：500g', 3.3),
        ruleAt(d, 4, 34, 62),
        textAt(d, 4, 37, '生产日期：2026-12-18', 3.0),
        textAt(d, 4, 43, '保质期：12 个月', 3.0),
        textAt(d, 4, 49, '贮存条件：阴凉干燥处', 3.0),
        textAt(d, 4, 55, '执行标准：QB/T 0000', 2.8),
        textAt(d, 4, 61, '生产商：某某食品有限公司', 2.8),
        textAt(d, 4, 67, '地址：苏州市工业园区', 2.8),
        textAt(d, 4, 73, '电话：0512-00000000', 2.8),
        barAt(d, 4, 79, '6901234567892', 6),
      ]);
    },
  },
  {
    id: 'allergen-label',
    category: 'food',
    widthMm: 60,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 40, d, [
        outerFrame(d, 60, 40),
        textAt(d, 4, 3, '过敏原提示', 4.8, { bold: true }),
        textAt(d, 4, 11, '含：坚果、乳制品、大豆', 3.4),
        textAt(d, 4, 18, '可能含微量花生制品', 3.0),
        textAt(d, 4, 24, '生产批号：AL-0001', 2.8),
        qrAt(d, 42, 8, 'https://example.com/allergen/AL-0001', 3),
      ]);
    },
  },
  {
    id: 'thermal-date',
    category: 'food',
    widthMm: 60,
    heightMm: 50,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 50, d, [
        outerFrame(d, 60, 50),
        textAt(d, 4, 3, '生鲜称重标签', 4.5, { bold: true }),
        textAt(d, 4, 10, '品名：精选牛肉', 3.6),
        ruleAt(d, 4, 17, 52),
        textAt(d, 4, 20, '单价：￥68.00 / kg', 3.2),
        textAt(d, 4, 26, '重量：0.500 kg', 3.2),
        textAt(d, 4, 32, '总价：￥34.00', 4.6, { bold: true }),
        barAt(d, 4, 40, '202612180001', 6),
      ]);
    },
  },
  {
    id: 'beverage-label',
    category: 'food',
    widthMm: 80,
    heightMm: 50,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 50, d, [
        outerFrame(d, 80, 50),
        textAt(d, 4, 4, '气泡水 / SPARKLING', 5, { bold: true }),
        textAt(d, 4, 13, '口味：白桃', 3.8),
        textAt(d, 4, 20, '净含量：330ml', 3.4),
        textAt(d, 4, 26, '生产日期：2026-12-18', 3.0),
        barAt(d, 4, 34, '6901234567892', 8),
        qrAt(d, 59, 24, 'https://example.com/drink/peach', 4),
        textAt(d, 4, 45, '冰镇饮用更佳', 2.8),
      ]);
    },
  },
  {
    id: 'bakery-label',
    category: 'food',
    widthMm: 60,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 40, d, [
        outerFrame(d, 60, 40),
        textAt(d, 4, 4, '烘焙标签', 4.5, { bold: true }),
        textAt(d, 4, 11, '品名：全麦吐司', 3.4),
        textAt(d, 4, 17, '烘烤日期：2026-12-18', 3.0),
        textAt(d, 4, 23, '最佳食用至：2026-12-21', 3.0),
        qrAt(d, 44, 4, 'https://example.com/bakery/0001', 3),
        textAt(d, 4, 30, '净含量：300g', 3.0),
      ]);
    },
  },
  {
    id: 'frozen-food-label',
    category: 'food',
    widthMm: 80,
    heightMm: 60,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 60, d, [
        outerFrame(d, 80, 60),
        fillBoxAt(d, 3, 3, 74, 11, { rounding: 2 }),
        textAt(d, 6, 5.7, '冷冻食品 · FROZEN', 5, { reverse: true, bold: true }),
        textAt(d, 4, 18, '品名：速冻水饺', 4.2, { bold: true }),
        textAt(d, 4, 26, '净含量：500g', 3.5),
        textAt(d, 4, 32, '储存条件：-18°C 以下冷冻', 3.2),
        textAt(d, 4, 38, '生产日期：2026-12-18', 3.0),
        textAt(d, 4, 44, '保质期至：2027-12-18', 3.0),
        barAt(d, 4, 49, '6901234567892', 5),
      ]);
    },
  },

  // ── Manufacturing & assets ────────────────────────────────────────────────
  {
    id: 'asset-tag',
    category: 'manufacturing',
    widthMm: 50,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(50, 30, d, [
        outerFrame(d, 50, 30),
        text(d, mm(d, 4), mm(d, 3), '固定资产', 4),
        leaf('qrcode', mm(d, 4), mm(d, 10), { content: 'AST-000001' }),
        text(d, mm(d, 26), mm(d, 14), 'AST-000001', 3.5),
      ]);
    },
  },
  {
    id: 'product-sn',
    category: 'manufacturing',
    widthMm: 70,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(70, 40, d, [
        outerFrame(d, 70, 40),
        text(d, mm(d, 4), mm(d, 4), '产品铭牌', 5),
        text(d, mm(d, 4), mm(d, 12), '型号：X-100', 3.5),
        leaf('code128', mm(d, 4), mm(d, 20), { content: 'SN-0001', height: mm(d, 10) }),
      ]);
    },
  },
  {
    id: 'inspection-label',
    category: 'manufacturing',
    widthMm: 60,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 30, d, [
        outerFrame(d, 60, 30),
        textAt(d, 3, 3, '质检合格', 5, { bold: true }),
        fillBoxAt(d, 44, 3, 12, 8, { rounding: 2 }),
        textAt(d, 46, 4.6, 'PASS', 3.0, { reverse: true }),
        ruleAt(d, 3, 12, 54),
        textAt(d, 3, 15, '检验员：QC-03', 3.0),
        textAt(d, 3, 21, '日期：2026-12-18', 2.8),
        qrAt(d, 45, 14, 'QC-PASS-0001', 3),
      ]);
    },
  },
  {
    id: 'maintenance-label',
    category: 'manufacturing',
    widthMm: 60,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 40, d, [
        outerFrame(d, 60, 40),
        textAt(d, 3, 3, '设备保养标签', 4.5, { bold: true }),
        ruleAt(d, 3, 10, 54),
        textAt(d, 3, 13, '设备：CNC-01', 3.4),
        textAt(d, 3, 19, '上次保养：2026-11-18', 2.8),
        textAt(d, 3, 25, '下次保养：2027-02-18', 2.8),
        textAt(d, 3, 32, '负责人：张工', 3.0),
        qrAt(d, 45, 13, 'https://example.com/maint/CNC-01', 3),
      ]);
    },
  },
  {
    id: 'calibration-label',
    category: 'manufacturing',
    widthMm: 50,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(50, 30, d, [
        outerFrame(d, 50, 30),
        textAt(d, 3, 3, '校准标签', 4.2, { bold: true }),
        textAt(d, 3, 9.5, '编号：CAL-0001', 3.0),
        textAt(d, 3, 15, '校准：2026-12-18', 2.7),
        textAt(d, 3, 20.5, '有效期至：2027-12-18', 2.7),
        qrAt(d, 37, 4, 'CAL-0001', 3),
      ]);
    },
  },
  {
    id: 'pcb-trace-label',
    category: 'manufacturing',
    widthMm: 40,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(40, 30, d, [
        outerFrame(d, 40, 30),
        textAt(d, 2.5, 2.5, 'PCB 追溯', 4, { bold: true }),
        textAt(d, 2.5, 8.5, '型号：MB-X1', 2.8),
        textAt(d, 2.5, 13.5, '批次：', 2.6),
        textAt(d, 2.5, 18.5, 'LOT-261218', 2.5),
        textAt(d, 2.5, 24, 'SN: 0001', 2.5),
        dmAt(d, 27, 7, 'MBX1-LOT261218-0001', 4),
      ]);
    },
  },
  {
    id: 'warranty-seal',
    category: 'manufacturing',
    widthMm: 100,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 30, d, [
        outerFrame(d, 100, 30),
        textAt(d, 4, 4, '防拆封条 · VOID IF REMOVED', 4.2, { bold: true }),
        textAt(d, 4, 12, '撕毁无效 / SN-000001', 3.2),
        barAt(d, 52, 9, 'SN-000001', 10),
      ]);
    },
  },
  {
    id: 'warehouse-asset',
    category: 'manufacturing',
    widthMm: 90,
    heightMm: 50,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(90, 50, d, [
        outerFrame(d, 90, 50),
        fillBoxAt(d, 3, 3, 84, 11, { rounding: 2 }),
        textAt(d, 6, 5.6, '设备铭牌 / NAMEPLATE', 5, { reverse: true, bold: true }),
        textAt(d, 4, 18, '型号：X-100', 4, { bold: true }),
        textAt(d, 4, 25, '额定电压：220V  功率：1.5kW', 3.0),
        textAt(d, 4, 31, '出厂编号：SN-20261218', 3.0),
        barAt(d, 4, 38, 'SN-20261218', 7),
        qrAt(d, 68, 30, 'SN-20261218', 4),
      ]);
    },
  },

  // ── Chemical compliance ───────────────────────────────────────────────────
  {
    id: 'ghs-chemical',
    category: 'chemical',
    standard: 'GHS',
    widthMm: 100,
    heightMm: 120,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 120, d, [
        outerFrame(d, 100, 120),
        text(d, mm(d, 5), mm(d, 5), '化学品标签', 6),
        text(d, mm(d, 5), mm(d, 16), '危险：易燃液体', 4.5),
        leaf('qrcode', mm(d, 5), mm(d, 28), { content: 'GHS-001' }),
        text(d, mm(d, 40), mm(d, 30), '警示词：危险', 4),
        text(d, mm(d, 5), mm(d, 70), '远离明火，密闭保存', 3.5),
      ]);
    },
  },
  {
    id: 'ghs-small',
    category: 'chemical',
    standard: 'GHS',
    widthMm: 50,
    heightMm: 60,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(50, 60, d, [
        outerFrame(d, 50, 60),
        textAt(d, 3, 3, 'GHS 警示标签', 4, { bold: true }),
        textAt(d, 3, 10, '危险', 8, { bold: true }),
        textAt(d, 3, 21, '易燃液体', 4),
        textAt(d, 3, 28, '蒸气可燃', 3.2),
        textAt(d, 3, 34, '远离热源与明火', 3.0),
        textAt(d, 3, 40, '品名：清洗剂 A', 2.9),
        qrAt(d, 31, 39, 'GHS-A-001', 3),
        textAt(d, 3, 50, '批号：GHS-0001', 2.8),
      ]);
    },
  },
  {
    id: 'ghs-secondary',
    category: 'chemical',
    standard: 'GHS',
    widthMm: 80,
    heightMm: 100,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 100, d, [
        outerFrame(d, 80, 100),
        fillBoxAt(d, 3, 3, 74, 13, { rounding: 2 }),
        textAt(d, 6, 6, 'GHS 二次容器标签', 5, { reverse: true, bold: true }),
        textAt(d, 4, 20, '品名：工业乙醇', 4.2, { bold: true }),
        textAt(d, 4, 28, '危险等级：易燃液体 类别 2', 3.3),
        textAt(d, 4, 35, '警示词：危险', 4),
        textAt(d, 4, 43, '危险性说明：高度易燃液体和蒸气', 3.0),
        textAt(d, 4, 50, '防范说明：远离热源、火花、明火', 2.9),
        textAt(d, 4, 57, '保持容器密闭，接地防静电', 2.9),
        textAt(d, 4, 64, '应急：皮肤接触用大量清水冲洗', 2.9),
        qrAt(d, 58, 70, 'https://example.com/sds/ethanol', 3),
        barAt(d, 4, 75, 'ETH-20261218', 9),
        textAt(d, 4, 90, '供应商：某某化工', 2.8),
        textAt(d, 50, 90, '日期：2026-12-18', 2.8),
      ]);
    },
  },
  {
    id: 'hazardous-waste',
    category: 'chemical',
    widthMm: 100,
    heightMm: 100,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 100, d, [
        outerFrame(d, 100, 100),
        textAt(d, 5, 5, '危险废物标签', 6, { bold: true }),
        ruleAt(d, 5, 14, 90),
        textAt(d, 5, 18, '废物名称：废有机溶剂', 3.6),
        textAt(d, 5, 25, '废物代码：900-000-01', 3.4),
        textAt(d, 5, 32, '危险特性：T 毒性 / I 易燃', 3.4),
        textAt(d, 5, 39, '产生单位：某某公司', 3.2),
        textAt(d, 5, 45, '产生日期：2026-12-18', 3.2),
        textAt(d, 5, 51, '联系人：环保部 0512-00000000', 3.0),
        barAt(d, 5, 60, 'HW-20261218-001', 14),
        qrAt(d, 68, 60, 'https://example.com/waste/HW-20261218-001', 4),
        textAt(d, 5, 84, '贮存要求：密闭、防渗漏、通风', 3.0),
        textAt(d, 5, 91, '处置单位：某某环保', 3.0),
      ]);
    },
  },
  {
    id: 'nfpa-diamond',
    category: 'chemical',
    standard: 'NFPA 704',
    widthMm: 80,
    heightMm: 80,
    dpmm: 8,
    build: () => {
      const d = 8;
      const hazards = [
        { x: 5, label: '健康', value: '1' },
        { x: 29, label: '可燃', value: '3' },
        { x: 53, label: '反应', value: '0' },
      ];
      return design(80, 80, d, [
        outerFrame(d, 80, 80),
        textAt(d, 4, 4, 'NFPA 704 危险等级', 4.5, { bold: true }),
        ...hazards.flatMap((h) => [
          boxAt(d, h.x, 14, 22, 21, { thickness: mm(d, 0.4) }),
          textAt(d, h.x + 2, 16, h.label, 3.0),
          textAt(d, h.x + 6, 23, h.value, 9, { bold: true }),
        ]),
        textAt(d, 5, 40, '健康：1（轻微刺激）', 3.2),
        textAt(d, 5, 46, '可燃：3（可被点燃）', 3.2),
        textAt(d, 5, 52, '反应：0（稳定）', 3.2),
        textAt(d, 5, 58, '特殊危害：无', 3.2),
        textAt(d, 5, 66, '品名：乙醇 / CAS 64-17-5', 3.0),
      ]);
    },
  },
  {
    id: 'chemical-inventory',
    category: 'chemical',
    widthMm: 70,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(70, 40, d, [
        outerFrame(d, 70, 40),
        textAt(d, 3, 3, '化学品库存标签', 4.5, { bold: true }),
        textAt(d, 3, 10, '品名：丙酮', 3.4),
        textAt(d, 3, 16, 'CAS：67-64-1', 3.2),
        textAt(d, 3, 22, '库存：25 L', 3.2),
        qrAt(d, 53, 10, 'CHEM-67-64-1', 4),
        barAt(d, 3, 29, 'CHEM-0001', 6),
        textAt(d, 40, 29, '批号：B-261218', 2.6),
      ]);
    },
  },
  {
    id: 'flammable-storage',
    category: 'chemical',
    widthMm: 80,
    heightMm: 50,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 50, d, [
        outerFrame(d, 80, 50),
        fillBoxAt(d, 3, 3, 74, 12, { rounding: 2 }),
        textAt(d, 6, 5.7, '易燃品 · FLAMMABLE', 5.2, { reverse: true, bold: true }),
        textAt(d, 4, 19, '品名：异丙醇', 4, { bold: true }),
        textAt(d, 4, 26, '储存温度：5~30°C', 3.2),
        textAt(d, 4, 32, '远离火源 · 禁止吸烟', 3.4, { bold: true }),
        textAt(d, 4, 38, '最大储量：50 L', 3.0),
        qrAt(d, 62, 28, 'FLAM-IPA-001', 4),
      ]);
    },
  },
  {
    id: 'sds-qr-label',
    category: 'chemical',
    widthMm: 60,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 40, d, [
        outerFrame(d, 60, 40),
        textAt(d, 3, 3, 'SDS 安全数据表', 4.2, { bold: true }),
        textAt(d, 3, 10, '品名：氢氧化钠溶液', 3.0),
        textAt(d, 3, 16, 'CAS：1310-73-2', 3.0),
        textAt(d, 3, 22, '扫描查看完整 SDS', 2.8),
        qrAt(d, 39, 5, 'https://example.com/sds/naoh', 4),
        textAt(d, 3, 29, '应急电话：0512-00000000', 2.6),
        textAt(d, 3, 34, '批号：SDS-0001', 2.8),
      ]);
    },
  },

  // ── Healthcare & pharma ───────────────────────────────────────────────────
  {
    id: 'pharma-label',
    category: 'healthcare',
    widthMm: 60,
    heightMm: 50,
    dpmm: 12,
    build: () => {
      const d = 12;
      return design(60, 50, d, [
        outerFrame(d, 60, 50),
        text(d, mm(d, 4), mm(d, 4), '药品标签', 4),
        text(d, mm(d, 4), mm(d, 12), '批号：20261213', 3),
        text(d, mm(d, 4), mm(d, 18), '有效期：2028-12', 3),
        leaf('code128', mm(d, 4), mm(d, 26), { content: '8690000000001', height: mm(d, 10) }),
      ]);
    },
  },
  {
    id: 'patient-wristband',
    category: 'healthcare',
    widthMm: 250,
    heightMm: 25,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(250, 25, d, [
        outerFrame(d, 250, 25),
        text(d, mm(d, 4), mm(d, 4), '患者：张三', 4),
        text(d, mm(d, 70), mm(d, 4), '床号：12', 4),
        leaf('code128', mm(d, 120), mm(d, 4), { content: 'PAT-000001', height: mm(d, 14) }),
      ]);
    },
  },
  {
    id: 'udi-label',
    category: 'healthcare',
    standard: 'UDI',
    widthMm: 70,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(70, 40, d, [
        outerFrame(d, 70, 40),
        textAt(d, 4, 4, '医疗器械唯一标识', 4.2, { bold: true }),
        textAt(d, 4, 11, '品名：一次性注射器', 3.0),
        textAt(d, 4, 17, '型号：5ml', 2.8),
        textAt(d, 4, 23, '批号：LOT-0001', 2.8),
        textAt(d, 4, 29, '有效期：2028-12-18', 2.8),
        dmAt(d, 48, 12, '01069012345678921726121810LOT0001', 4, { gs1: true }),
        textAt(d, 46, 32, '(01)06901234567892', 2.1),
        textAt(d, 46, 35, '(17)261218 (10)LOT0001', 2.1),
      ]);
    },
  },
  {
    id: 'udi-gs1-datamatrix',
    category: 'healthcare',
    standard: 'GS1 UDI',
    widthMm: 70,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(70, 40, d, [
        outerFrame(d, 70, 40),
        textAt(d, 3, 3, 'UDI 医疗器械唯一标识', 3.8, { bold: true }),
        textAt(d, 3, 9.5, '品名：一次性注射器 5ml', 2.8),
        textAt(d, 3, 15, '批号：LOT0001', 2.8),
        textAt(d, 3, 20, '有效期：2027-02-01', 2.8),
        dmAt(d, 43, 8, '010690123456789217270201\u001d10LOT0001\u001d21SER0001', 4, { gs1: true }),
        textAt(d, 3, 30, '(01)06901234567892 (17)270201', 2.0),
        textAt(d, 3, 34, '(10)LOT0001 (21)SER0001', 2.0),
      ]);
    },
  },
  {
    id: 'gs1-batch-expiry',
    category: 'manufacturing',
    standard: 'GS1-128',
    widthMm: 70,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(70, 40, d, [
        outerFrame(d, 70, 40),
        textAt(d, 3, 3, '批次 / 有效期标签', 3.8, { bold: true }),
        textAt(d, 3, 10, '品名：工业乙醇 25L', 2.8),
        barAt(d, 3, 16, '01069012345678921727020110LOT0001', 12, { gs1: true }),
        textAt(d, 3, 31, '(01)06901234567892 (17)270201 (10)LOT0001', 2.0),
      ]);
    },
  },
  {
    id: 'gs1-sscc-pallet',
    category: 'logistics',
    standard: 'GS1 SSCC',
    widthMm: 100,
    heightMm: 60,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 60, d, [
        outerFrame(d, 100, 60),
        textAt(d, 4, 4, '物流单元标签 · SSCC', 4.4, { bold: true }),
        textAt(d, 4, 11, '发货方：某某制造有限公司', 3.0),
        textAt(d, 4, 17, '收货方：某某仓储中心', 3.0),
        barAt(d, 4, 24, '00306141411234567891', 18, { gs1: true }),
        textAt(d, 4, 45, '(00)306141411234567891', 2.5),
        textAt(d, 4, 51, '件数：12 箱 · 毛重：86 kg', 2.8),
        qrAt(d, 82, 44, 'https://example.com/sscc/00306141411234567891', 3),
      ]);
    },
  },
  {
    id: 'syringe-label',
    category: 'healthcare',
    widthMm: 50,
    heightMm: 25,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(50, 25, d, [
        outerFrame(d, 50, 25),
        textAt(d, 2.5, 2.5, '注射器配制标签', 4, { bold: true }),
        textAt(d, 2.5, 8, '药名：某某注射液', 2.9),
        textAt(d, 2.5, 13, '浓度：5 mg/mL', 2.9),
        textAt(d, 2.5, 18, '配制：2026-12-18', 2.4),
        qrAt(d, 40, 8, 'SYR-0001', 3),
      ]);
    },
  },
  {
    id: 'specimen-label',
    category: 'healthcare',
    widthMm: 60,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 40, d, [
        outerFrame(d, 60, 40),
        textAt(d, 3, 3, '检验标本标签', 4.2, { bold: true }),
        ruleAt(d, 3, 10, 54),
        textAt(d, 3, 13, '患者：张三  男 45 岁', 3.0),
        textAt(d, 3, 19, '标本：静脉血', 3.0),
        textAt(d, 3, 25, '采样：2026-12-18 09:30', 2.8),
        barAt(d, 3, 32, 'SP261218001', 5),
      ]);
    },
  },
  {
    id: 'blood-bag-label',
    category: 'healthcare',
    widthMm: 80,
    heightMm: 60,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(80, 60, d, [
        outerFrame(d, 80, 60),
        fillBoxAt(d, 3, 3, 74, 12, { rounding: 2 }),
        textAt(d, 6, 5.6, '血液标签 / BLOOD', 5, { reverse: true, bold: true }),
        textAt(d, 4, 19, '血型：A 型 Rh(D) 阳性', 4.5, { bold: true }),
        textAt(d, 4, 27, '血量：400 mL', 3.6),
        textAt(d, 4, 34, '采集：2026-12-18', 3.2),
        textAt(d, 4, 40, '有效期至：2027-01-15', 3.2),
        barAt(d, 4, 47, 'BLD-20261218-001', 6),
        qrAt(d, 63, 33, 'BLD-20261218-001', 4),
      ]);
    },
  },
  {
    id: 'sterile-label',
    category: 'healthcare',
    widthMm: 60,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 30, d, [
        outerFrame(d, 60, 30),
        textAt(d, 3, 3, '灭菌标签 STERILE', 4.2, { bold: true }),
        textAt(d, 3, 10, '灭菌批号：ST-0001', 3.0),
        textAt(d, 3, 16, '灭菌日期：2026-12-18', 2.8),
        textAt(d, 3, 22, '失效日期：2027-12-18', 2.8),
        qrAt(d, 46, 9, 'ST-0001', 3),
      ]);
    },
  },
  {
    id: 'medication-bin-label',
    category: 'healthcare',
    widthMm: 60,
    heightMm: 40,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 40, d, [
        outerFrame(d, 60, 40),
        textAt(d, 3, 3, '药品货架标签', 4.5, { bold: true }),
        textAt(d, 3, 10, '药品：阿莫西林胶囊', 3.4),
        textAt(d, 3, 17, '规格：0.25g × 24 粒', 3.0),
        textAt(d, 3, 23, '储存：避光、干燥处', 3.0),
        qrAt(d, 45, 8, 'MED-AMOX-025', 3),
        barAt(d, 3, 31, 'MED-0001', 5),
      ]);
    },
  },
  // ── GS1 / industry code pack ─────────────────────────────────────────────
  {
    id: 'eu-fmd-datamatrix',
    category: 'healthcare',
    standard: 'EU FMD · GS1 DataMatrix',
    widthMm: 60,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 30, d, [
        outerFrame(d, 60, 30),
        textAt(d, 4, 3.5, 'EU FMD 药品标签', 3.8, { bold: true }),
        textAt(d, 4, 11, '品名：阿莫西林胶囊', 3.0),
        textAt(d, 4, 17, '批号：LOT9  有效期：2031-12', 2.6),
        dmAt(d, 40, 7, '010950110153000321SN123456\u001d10LOT9\u001d17271231', 4, { gs1: true }),
      ]);
    },
  },
  {
    id: 'china-drug-trace-label',
    category: 'healthcare',
    standard: '药品追溯码（20 位）',
    widthMm: 60,
    heightMm: 25,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 25, d, [
        outerFrame(d, 60, 25),
        textAt(d, 3, 3, '药品追溯码', 3.4, { bold: true }),
        textAt(d, 3, 9.5, '81234567890123456789', 3.4),
        barAt(d, 3, 16, '81234567890123456789', 5),
      ]);
    },
  },
  {
    id: 'pti-produce-case',
    category: 'food',
    standard: 'PTI · GS1 DataMatrix',
    widthMm: 100,
    heightMm: 60,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(100, 60, d, [
        outerFrame(d, 100, 60),
        textAt(d, 4, 4, '农产品周转箱标签 PTI', 4.6, { bold: true }),
        textAt(d, 4, 14, 'GTIN：09501101530003', 3.2),
        textAt(d, 4, 21, '批号：LOT1', 3.2),
        textAt(d, 4, 28, '件数：24', 3.2),
        textAt(d, 4, 35, '采收日期：2026-12-20', 3.0),
        dmAt(d, 72, 12, '010950110153000310LOT1\u001d3724', 4, { gs1: true }),
      ]);
    },
  },
  {
    id: 'dpm-datamatrix',
    category: 'manufacturing',
    standard: 'DPM · GS1 DataMatrix',
    widthMm: 30,
    heightMm: 20,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(30, 20, d, [
        textAt(d, 2, 2, 'DPM 直接打标', 2.6, { bold: true }),
        dmAt(d, 2, 7, '(01)09501101530003(21)SN123456', 2, { gs1: true, quality: 200 }),
        textAt(d, 15, 8, 'SN123456', 2.2),
        textAt(d, 15, 12.5, '0.254 mm 模块', 2.0),
      ]);
    },
  },
  {
    id: 'hibc-lic-label',
    category: 'healthcare',
    standard: 'ANSI/HIBC 2.6 · HIBC LIC',
    widthMm: 60,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 30, d, [
        outerFrame(d, 60, 30),
        textAt(d, 4, 3.5, 'HIBC LIC 医疗标签', 3.8, { bold: true }),
        textAt(d, 4, 10.5, '批号：10X3  有效期：2020-015', 2.8),
        barAt(d, 4, 17, '+A99912345/$$52001510X33', 7),
      ]);
    },
  },
  {
    id: 'hibc-pas-label',
    category: 'healthcare',
    standard: 'ANSI/HIBC 5.0 · HIBC PAS',
    widthMm: 60,
    heightMm: 30,
    dpmm: 8,
    build: () => {
      const d = 8;
      return design(60, 30, d, [
        outerFrame(d, 60, 30),
        textAt(d, 4, 3.5, 'HIBC PAS 医务应用码', 3.6, { bold: true }),
        textAt(d, 4, 11, '位置：E', 2.8),
        textAt(d, 4, 17, 'U9C 83416F / Z 34H159', 2.8),
        dmAt(d, 39, 8, '+/EU9C83416F/Z34H159$', 4),
      ]);
    },
  },
];

/** All starters, in catalog order. */
export const STARTER_TEMPLATES: readonly StarterTemplate[] = catalog;

/** Look up a starter by id. */
export function getStarter(id: string): StarterTemplate | undefined {
  return catalog.find((t) => t.id === id);
}

/** Starters for one category, in catalog order. */
export function startersByCategory(category: StarterCategory): readonly StarterTemplate[] {
  return catalog.filter((t) => t.category === category);
}