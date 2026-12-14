/**
 * Strings for the label background (colour fill + print toggle). en / 简 / 繁,
 * English fallback, same precedent as autoLengthStrings.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  background: { en: 'Background', 'zh-hans': '背景', 'zh-hant': '背景' },
  backgroundHint: {
    en: 'Fill the whole label. A dark colour prints as a solid block; light colours stay paper.',
    'zh-hans': '铺满整张标签。深色会打印成实心底色，浅色保持纸张原色。',
    'zh-hant': '鋪滿整張標籤。深色會列印成實心底色，淺色保持紙張原色。',
  },
  pickColor: { en: 'Background colour', 'zh-hans': '背景颜色', 'zh-hant': '背景顏色' },
  printBackground: { en: 'Print background', 'zh-hans': '打印背景', 'zh-hant': '列印背景' },
  clear: { en: 'Clear', 'zh-hans': '清除', 'zh-hant': '清除' },
} satisfies Record<string, Tri>;

export type BackgroundStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function backgroundStrings(locale: string): BackgroundStrings {
  const out = {} as BackgroundStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
