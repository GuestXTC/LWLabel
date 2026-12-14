/**
 * Strings for the path (arc) text panel. en / 简 / 繁, English fallback
 * (same precedent as printConditionStrings).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  hint: {
    en: 'Bends text along a circular arc. The rotated glyphs are rasterised to one graphic for printing.',
    'zh-hans': '让文字沿圆弧排列；打印时旋转后的字符会栅格化为一张图形。',
    'zh-hant': '讓文字沿圓弧排列；列印時旋轉後的字元會柵格化為一張圖形。',
  },
  content: { en: 'Text', 'zh-hans': '文字', 'zh-hant': '文字' },
  fontHeight: { en: 'Font height', 'zh-hans': '字号', 'zh-hant': '字號' },
  fontWidth: { en: 'Font width', 'zh-hans': '字宽', 'zh-hant': '字寬' },
  radius: { en: 'Arc radius', 'zh-hans': '圆弧半径', 'zh-hant': '圓弧半徑' },
  centerX: { en: 'Center X', 'zh-hans': '圆心 X', 'zh-hant': '圓心 X' },
  centerY: { en: 'Center Y', 'zh-hans': '圆心 Y', 'zh-hant': '圓心 Y' },
  startAngle: { en: 'Start angle', 'zh-hans': '起始角度', 'zh-hant': '起始角度' },
  clockwise: { en: 'Clockwise', 'zh-hans': '顺时针', 'zh-hant': '順時針' },
  reverse: { en: 'Reverse print', 'zh-hans': '反白打印', 'zh-hant': '反白列印' },
  color: { en: 'Colour', 'zh-hans': '颜色', 'zh-hant': '顏色' },
} satisfies Record<string, Tri>;

export type PathTextStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function pathTextStrings(locale: string): PathTextStrings {
  const out = {} as PathTextStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
