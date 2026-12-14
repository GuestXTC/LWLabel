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
function text(dpmm: number, x: number, y: number, content: string, fontHeight: number): LabelObject {
  return leaf('text', x, y, { content, fontHeight: mm(dpmm, fontHeight), fontWidth: 0 });
}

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
