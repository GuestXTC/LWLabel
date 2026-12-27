/** Strings for the line stroke-pattern controls (en / zh-hans / zh-hant,
 *  English fallback for other locales, same rule as imageStrings). */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  lineStyle: {
    en: 'Stroke style',
    'zh-hans': '线型',
    'zh-hant': '線型',
  },
  solid: {
    en: 'Solid',
    'zh-hans': '实线',
    'zh-hant': '實線',
  },
  dashed: {
    en: 'Dashed',
    'zh-hans': '虚线',
    'zh-hant': '虛線',
  },
  dotted: {
    en: 'Dotted',
    'zh-hans': '点线',
    'zh-hant': '點線',
  },
  dashLength: {
    en: 'Dash length',
    'zh-hans': '线段长度',
    'zh-hant': '線段長度',
  },
  gapLength: {
    en: 'Gap length',
    'zh-hans': '间隔长度',
    'zh-hant': '間隔長度',
  },
  hint: {
    en: 'Dashed and dotted strokes are split into native ^GB/^GD segments, so they print on any ZPL printer without a graphic.',
    'zh-hans': '虚线/点线按原生 ^GB/^GD 分段输出，任何 ZPL 打印机都能直接打印，无需位图。',
    'zh-hant': '虛線/點線按原生 ^GB/^GD 分段輸出，任何 ZPL 印表機都能直接列印，無需點陣圖。',
  },
} satisfies Record<string, Tri>;

export type LineStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function lineStrings(locale: string): LineStrings {
  const out = {} as LineStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}