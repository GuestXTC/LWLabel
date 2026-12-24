/**
 * Strings for the open-file default zoom setting. en / 简 / 繁 with an
 * English fallback, matching the other feature-module string tables.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  label: {
    en: 'Default zoom when opening a file',
    'zh-hans': '打开文件时的默认缩放',
    'zh-hant': '開啟檔案時的預設縮放',
  },
  hint: {
    en: 'Applied each time a design file is opened. New blank labels still fit the window.',
    'zh-hans': '每次打开设计文件时应用；新建空白标签仍自动适应窗口。',
    'zh-hant': '每次開啟設計檔案時套用；新建空白標籤仍自動適應視窗。',
  },
  mode260: { en: '260% (default)', 'zh-hans': '260%（默认）', 'zh-hant': '260%（預設）' },
  mode300: { en: '300%', 'zh-hans': '300%', 'zh-hant': '300%' },
  mode100: { en: '100%', 'zh-hans': '100%', 'zh-hant': '100%' },
  modeFit: {
    en: 'Fit to canvas (90% of usable area)',
    'zh-hans': '自适应画布（受限边占可用区域 90%）',
    'zh-hant': '自動適應畫布（受限邊佔可用區域 90%）',
  },
} satisfies Record<string, Tri>;

export type OpenZoomStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function openZoomStrings(locale: string): OpenZoomStrings {
  const out = {} as Record<keyof typeof S, string>;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}