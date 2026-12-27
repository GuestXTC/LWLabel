/** Strings for per-side box border widths (en / zh-hans / zh-hant). */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  edgeWidths: {
    en: 'Per-side border widths',
    'zh-hans': '四边独立线宽',
    'zh-hant': '四邊獨立線寬',
  },
  edgeTop: {
    en: 'Top',
    'zh-hans': '上边',
    'zh-hant': '上邊',
  },
  edgeRight: {
    en: 'Right',
    'zh-hans': '右边',
    'zh-hant': '右邊',
  },
  edgeBottom: {
    en: 'Bottom',
    'zh-hans': '下边',
    'zh-hant': '下邊',
  },
  edgeLeft: {
    en: 'Left',
    'zh-hans': '左边',
    'zh-hant': '左邊',
  },
  edgeHint: {
    en: '0 hides that side. Four native ^GB bars are emitted; rounding is ignored in this mode, and filled boxes keep a single uniform fill.',
    'zh-hans': '填 0 隐藏该边。输出为 4 条原生 ^GB 实心条；此模式忽略圆角，实心矩形仍按统一填充输出。',
    'zh-hant': '填 0 隱藏該邊。輸出為 4 條原生 ^GB 實心條；此模式忽略圓角，實心矩形仍按統一填充輸出。',
  },
} satisfies Record<string, Tri>;

export type BoxStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function boxStrings(locale: string): BoxStrings {
  const out = {} as BoxStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}