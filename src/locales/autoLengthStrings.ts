/**
 * Strings for auto label length and relative anchoring. en / 简 / 繁,
 * English fallback (same precedent as printConditionStrings).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  autoLength: { en: 'Auto label length', 'zh-hans': '自动标签长度', 'zh-hant': '自動標籤長度' },
  autoLengthHint: {
    en: 'Derive the label length from the content instead of a fixed height.',
    'zh-hans': '根据内容自动计算标签长度，不再使用固定高度。',
    'zh-hant': '根據內容自動計算標籤長度，不再使用固定高度。',
  },
  bottomMargin: { en: 'Bottom margin', 'zh-hans': '底部留白', 'zh-hant': '底部留白' },
  verticalAnchor: { en: 'Vertical anchor', 'zh-hans': '垂直锚点', 'zh-hant': '垂直錨點' },
  anchorTop: { en: 'Top', 'zh-hans': '顶部', 'zh-hant': '頂部' },
  anchorBottom: { en: 'Bottom', 'zh-hans': '底部', 'zh-hant': '底部' },
  bottomGap: { en: 'Gap from bottom', 'zh-hans': '距底边', 'zh-hant': '距底邊' },
} satisfies Record<string, Tri>;

export type AutoLengthStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function autoLengthStrings(locale: string): AutoLengthStrings {
  const out = {} as AutoLengthStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
