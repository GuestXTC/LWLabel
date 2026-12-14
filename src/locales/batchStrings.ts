/**
 * Extra strings for multi-selection batch property editing. en / 简 / 繁 with
 * English fallback, same precedent as canvasMenuStrings; the lock / hide rows
 * reuse the fully translated properties strings.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  batchTitle: { en: 'Batch edit', 'zh-hans': '批量编辑', 'zh-hant': '批次編輯' },
  width: { en: 'Width', 'zh-hans': '宽度', 'zh-hant': '寬度' },
  height: { en: 'Height', 'zh-hans': '高度', 'zh-hant': '高度' },
  sizeUnsupported: {
    en: 'Size applies to shapes and graphics only',
    'zh-hans': '宽度/高度仅对图形类对象生效',
    'zh-hant': '寬度/高度僅對圖形類物件生效',
  },
  show: { en: 'Show', 'zh-hans': '显示', 'zh-hant': '顯示' },
  hide: { en: 'Hide', 'zh-hans': '隐藏', 'zh-hant': '隱藏' },
} satisfies Record<string, Tri>;

export type BatchStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function batchStrings(locale: string): BatchStrings {
  const out = {} as BatchStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
