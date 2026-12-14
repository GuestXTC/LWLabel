/**
 * Strings for the canvas navigator (minimap). en / 简 / 繁 with English
 * fallback, same precedent as canvasMenuStrings.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Navigator', 'zh-hans': '小地图', 'zh-hant': '小地圖' },
  hint: {
    en: 'Click or drag to move the view.',
    'zh-hans': '点击或拖动可移动视图。',
    'zh-hant': '點擊或拖曳可移動檢視。',
  },
  show: { en: 'Show navigator', 'zh-hans': '显示小地图', 'zh-hant': '顯示小地圖' },
  hide: { en: 'Hide navigator', 'zh-hans': '隐藏小地图', 'zh-hant': '隱藏小地圖' },
  allVisible: { en: 'Whole label visible', 'zh-hans': '整页可见', 'zh-hant': '整頁可見' },
} satisfies Record<string, Tri>;

export type MinimapStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function minimapStrings(locale: string): MinimapStrings {
  const out = {} as MinimapStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
