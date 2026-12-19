/**
 * Strings for the dataset browser / batch row selection (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Browse data', 'zh-hans': '浏览与筛选数据', 'zh-hant': '瀏覽與篩選資料' },
  open: { en: 'Browse / select rows', 'zh-hans': '浏览 / 选择行', 'zh-hant': '瀏覽 / 選擇列' },
  searchPlaceholder: {
    en: 'Search all columns (space separates terms)…',
    'zh-hans': '搜索所有列（空格分隔多个关键词）…',
    'zh-hant': '搜尋所有欄（空格分隔多個關鍵詞）…',
  },
  sortColumn: { en: 'Sort column', 'zh-hans': '排序', 'zh-hant': '排序' },
  sortNone: { en: 'No sorting', 'zh-hans': '不排序', 'zh-hant': '不排序' },
  asc: { en: 'Ascending', 'zh-hans': '升序', 'zh-hant': '升序' },
  desc: { en: 'Descending', 'zh-hans': '降序', 'zh-hant': '降序' },
  rowsFmt: { en: '{shown} / {total} rows', 'zh-hans': '{shown} / {total} 行', 'zh-hant': '{shown} / {total} 列' },
  selectedFmt: {
    en: '{n} / {total} selected',
    'zh-hans': '已选 {n} / {total} 行',
    'zh-hant': '已選 {n} / {total} 列',
  },
  selectAllVisible: { en: 'Select all matching rows', 'zh-hans': '全选当前结果', 'zh-hant': '全選目前結果' },
  clearVisible: { en: 'Clear matching rows', 'zh-hans': '取消当前结果', 'zh-hant': '取消目前結果' },
  preview: { en: 'Preview row', 'zh-hans': '预览此行', 'zh-hant': '預覽此列' },
  active: { en: 'Current', 'zh-hans': '当前', 'zh-hant': '目前' },
  apply: { en: 'Apply selection ({n})', 'zh-hans': '应用选择（{n} 行）', 'zh-hant': '套用選擇（{n} 列）' },
  resetAll: { en: 'Use all rows', 'zh-hans': '恢复全部行', 'zh-hant': '恢復全部列' },
  cancel: { en: 'Cancel', 'zh-hans': '取消', 'zh-hant': '取消' },
  selectAtLeastOne: {
    en: 'Select at least one row to apply a subset.',
    'zh-hans': '至少选择一行后才能应用子集。',
    'zh-hant': '至少選擇一列後才能套用子集。',
  },
  empty: { en: 'No matching rows.', 'zh-hans': '没有匹配的行。', 'zh-hant': '沒有符合的列。' },
  pageFmt: { en: 'Page {page} / {pages}', 'zh-hans': '第 {page} / {pages} 页', 'zh-hant': '第 {page} / {pages} 頁' },
  prevPage: { en: 'Previous page', 'zh-hans': '上一页', 'zh-hant': '上一頁' },
  nextPage: { en: 'Next page', 'zh-hans': '下一页', 'zh-hant': '下一頁' },
  subsetHint: {
    en: 'Batch print and batch export use only the selected rows. Single-label preview still uses the full dataset.',
    'zh-hans': '批量打印与批量导出只使用选中的行；画布逐行预览仍使用完整数据。',
    'zh-hant': '批次列印與批次匯出只使用選取的列；畫布逐列預覽仍使用完整資料。',
  },
  allRows: { en: 'All rows', 'zh-hans': '全部行', 'zh-hant': '全部列' },
  subsetActiveFmt: {
    en: 'Batch uses {n} / {total} selected rows',
    'zh-hans': '批量打印使用 {n} / {total} 行',
    'zh-hant': '批次列印使用 {n} / {total} 列',
  },
} satisfies Record<string, Tri>;

export type DatasetBrowserStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function datasetBrowserStrings(locale: string): DatasetBrowserStrings {
  const out = {} as DatasetBrowserStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}