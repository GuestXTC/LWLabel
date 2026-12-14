/**
 * Strings for the "fit to block width" action (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  fitToBlock: {
    en: 'Fit to block width',
    'zh-hans': '适应块宽',
    'zh-hant': '適應塊寬',
  },
  fitHint: {
    en: 'Shrinks the font until every line fits the block width.',
    'zh-hans': '自动缩小字号，直到每一行都放进块宽。',
    'zh-hant': '自動縮小字號，直到每一行都放進塊寬。',
  },
  fitImpossible: {
    en: 'Block too narrow even at the smallest size.',
    'zh-hans': '块宽太窄，最小字号也放不下。',
    'zh-hant': '塊寬太窄，最小字號也放不下。',
  },
} satisfies Record<string, Tri>;

export type TextFitStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function textFitStrings(locale: string): TextFitStrings {
  const out = {} as TextFitStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
