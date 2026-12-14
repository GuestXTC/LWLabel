/**
 * Strings for the autosave-recovery banner (en / 简 / 繁, English fallback for
 * the rest — same rule as `shapeNames`).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  foundFmt: {
    en: 'Recovered autosave from {time} ({n} objects)',
    'zh-hans': '发现 {time} 的自动备份（{n} 个对象）',
    'zh-hant': '發現 {time} 的自動備份（{n} 個物件）',
  },
  restore: {
    en: 'Restore',
    'zh-hans': '恢复',
    'zh-hant': '恢復',
  },
  discard: {
    en: 'Discard',
    'zh-hans': '丢弃',
    'zh-hant': '丟棄',
  },
  hint: {
    en: 'The app keeps a snapshot every few seconds; restore it if the last session closed unexpectedly.',
    'zh-hans': '应用每隔几秒保存一次快照；上次异常退出时可在这里恢复。',
    'zh-hant': '應用每隔幾秒儲存一次快照；上次異常結束時可在這裡恢復。',
  },
} satisfies Record<string, Tri>;

export type AutosaveStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function autosaveStrings(locale: string): AutosaveStrings {
  const out = {} as AutosaveStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
