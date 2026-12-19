/**
 * Strings for multi-label PDF imposition (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  "zh-hans": string;
  "zh-hant": string;
}

const S = {
  section: { en: "Imposition", "zh-hans": "多标签拼版", "zh-hant": "多標籤拼版" },
  enable: { en: "Tile labels on a sheet", "zh-hans": "把多个标签拼到大纸上", "zh-hant": "把多個標籤拼到大紙上" },
  sheet: { en: "Sheet", "zh-hans": "纸张", "zh-hant": "紙張" },
  a4Portrait: { en: "A4 portrait 210×297", "zh-hans": "A4 竖版 210×297", "zh-hant": "A4 直式 210×297" },
  a4Landscape: { en: "A4 landscape 297×210", "zh-hans": "A4 横版 297×210", "zh-hant": "A4 橫式 297×210" },
  a3Portrait: { en: "A3 portrait 297×420", "zh-hans": "A3 竖版 297×420", "zh-hant": "A3 直式 297×420" },
  letter: { en: "Letter 216×279", "zh-hans": "Letter 216×279", "zh-hant": "Letter 216×279" },
  custom: { en: "Custom size…", "zh-hans": "自定义尺寸…", "zh-hant": "自訂尺寸…" },
  widthMm: { en: "Width (mm)", "zh-hans": "宽度 (mm)", "zh-hant": "寬度 (mm)" },
  heightMm: { en: "Height (mm)", "zh-hans": "高度 (mm)", "zh-hant": "高度 (mm)" },
  margin: { en: "Margin (mm)", "zh-hans": "边距 (mm)", "zh-hant": "邊距 (mm)" },
  gap: { en: "Gap (mm)", "zh-hans": "间距 (mm)", "zh-hant": "間距 (mm)" },
  columns: { en: "Columns", "zh-hans": "列数", "zh-hant": "欄數" },
  auto: { en: "Auto", "zh-hans": "自动", "zh-hant": "自動" },
  allowRotate: { en: "Allow 90° rotation to fit more", "zh-hans": "允许旋转 90° 以省纸", "zh-hant": "允許旋轉 90° 以省紙" },
  optimize: { en: "Shrink margins/gaps when that adds a slot", "zh-hans": "边距/间距过宽时自动收紧以多排", "zh-hant": "邊距/間距過寬時自動收緊以多排" },
  summaryFmt: {
    en: "{cols}×{rows} · {per} per sheet · {sheets} sheet(s) · saves {saved} ({pct}%)",
    "zh-hans": "{cols} 列 × {rows} 行 · 每张 {per} 个 · 共 {sheets} 张 · 省 {saved} 张 ({pct}%)",
    "zh-hant": "{cols} 欄 × {rows} 列 · 每張 {per} 個 · 共 {sheets} 張 · 省 {saved} 張 ({pct}%)",
  },
  summaryEmpty: { en: "The label is larger than the sheet; export stays one label per page.", "zh-hans": "标签比纸张还大，将按每页一个标签导出。", "zh-hant": "標籤比紙張還大，將按每頁一個標籤匯出。" },
} satisfies Record<string, Tri>;

export type ImpositionStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === "zh-hans" ? entry["zh-hans"] : locale === "zh-hant" ? entry["zh-hant"] : entry.en;

export function impositionStrings(locale: string): ImpositionStrings {
  const out = {} as ImpositionStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}