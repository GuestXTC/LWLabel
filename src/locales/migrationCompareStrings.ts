/**
 * Strings for the migration comparison summary shown on imported ZPL.
 * en / 简 / 繁 with an English fallback.
 */
interface Tri {
  en: string;
  "zh-hans": string;
  "zh-hant": string;
}

const S = {
  title: { en: "Migration check", "zh-hans": "迁移对照", "zh-hant": "遷移對照" },
  kept: { en: "Kept", "zh-hans": "已保留", "zh-hant": "已保留" },
  converted: { en: "Converted", "zh-hans": "有损 / 已转换", "zh-hant": "有損 / 已轉換" },
  manual: { en: "Needs review", "zh-hans": "需人工处理", "zh-hant": "需人工處理" },
  objectsFmt: { en: "{n} objects", "zh-hans": "{n} 个对象", "zh-hant": "{n} 個物件" },
  findingsFmt: { en: "{n} findings", "zh-hans": "{n} 项", "zh-hant": "{n} 項" },
  clean: {
    en: "No compatibility issues found — ready to migrate.",
    "zh-hans": "未发现兼容性问题，可直接迁移。",
    "zh-hant": "未發現相容性問題，可直接遷移。",
  },
  hint: {
    en: "Summary first; see the item list below for the reason behind each finding.",
    "zh-hans": "先看总览；每条明细的原因与限制见下方列表。",
    "zh-hant": "先看總覽；每條明細的原因與限制見下方清單。",
  },
} satisfies Record<string, Tri>;

export type MigrationCompareStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === "zh-hans" ? entry["zh-hans"] : locale === "zh-hant" ? entry["zh-hant"] : entry.en;

export function migrationCompareStrings(locale: string): MigrationCompareStrings {
  const out = {} as MigrationCompareStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}