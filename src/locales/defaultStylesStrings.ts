/**
 * Strings for the document default-styles control. en / 简 / 繁, English
 * fallback, same precedent as backgroundStrings.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  defaultStyles: {
    en: 'Default shape styles',
    'zh-hans': '默认图形样式',
    'zh-hant': '預設圖形樣式',
  },
  defaultStylesHint: {
    en: 'New boxes, lines and shapes inherit these thickness and colour.',
    'zh-hans': '新建的方框、线条和图形会继承这里的线宽与颜色。',
    'zh-hant': '新建的方框、線條和圖形會繼承這裡的線寬與顏色。',
  },
  thickness: { en: 'Line thickness', 'zh-hans': '线宽', 'zh-hant': '線寬' },
  color: { en: 'Colour', 'zh-hans': '颜色', 'zh-hant': '顏色' },
  black: { en: 'Black', 'zh-hans': '黑色', 'zh-hant': '黑色' },
  white: { en: 'White', 'zh-hans': '白色', 'zh-hant': '白色' },
  reset: { en: 'Reset', 'zh-hans': '还原', 'zh-hant': '還原' },
} satisfies Record<string, Tri>;

export type DefaultStylesStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function defaultStylesStrings(locale: string): DefaultStylesStrings {
  const out = {} as DefaultStylesStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
