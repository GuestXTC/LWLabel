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
  rangeLabel: { en: 'Records', 'zh-hans': '记录区间', 'zh-hant': '記錄區間' },
  rangeStart: { en: 'From #', 'zh-hans': '起始行', 'zh-hant': '起始列' },
  rangeEnd: { en: 'To #', 'zh-hans': '结束行', 'zh-hant': '結束列' },
  skipLabel: { en: 'Skip first', 'zh-hans': '跳过前', 'zh-hant': '略過前' },
  skipUnit: { en: 'rows', 'zh-hans': '行', 'zh-hant': '列' },
  dedupeColumn: { en: 'De-duplicate by', 'zh-hans': '去重列', 'zh-hant': '去重欄' },
  dedupeNone: { en: 'No de-duplication', 'zh-hans': '不去重', 'zh-hant': '不去重' },
  copiesColumn: { en: 'Copies from column', 'zh-hans': '每记录份数列', 'zh-hant': '每記錄份數欄' },
  copiesNone: { en: 'One copy per record', 'zh-hans': '每条记录 1 份', 'zh-hant': '每筆記錄 1 份' },
  copiesHeader: { en: 'Copies', 'zh-hans': '份数', 'zh-hant': '份數' },
  copiesFmt: { en: '×{n}', 'zh-hans': '×{n}', 'zh-hant': '×{n}' },
  totalCopiesFmt: {
    en: 'Batch prints {total} labels for {n} selected records',
    'zh-hans': '批量将打印 {n} 条记录，共 {total} 张标签',
    'zh-hant': '批次將列印 {n} 筆記錄，共 {total} 張標籤',
  },
  savedFilterLabel: { en: 'Saved view', 'zh-hans': '已存筛选', 'zh-hant': '已存篩選' },
  savedFilterPlaceholder: { en: 'Choose a saved view…', 'zh-hans': '选择已保存的筛选…', 'zh-hant': '選擇已儲存的篩選…' },
  filterNamePlaceholder: { en: 'View name', 'zh-hans': '筛选名称', 'zh-hant': '篩選名稱' },
  saveFilter: { en: 'Save view', 'zh-hans': '保存筛选', 'zh-hant': '儲存篩選' },
  deleteFilter: { en: 'Delete', 'zh-hans': '删除', 'zh-hant': '刪除' },
  filterSavedFmt: { en: 'Saved view “{name}”.', 'zh-hans': '已保存筛选“{name}”。', 'zh-hant': '已儲存篩選「{name}」。' },
} satisfies Record<string, Tri>;

export type DatasetBrowserStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function datasetBrowserStrings(locale: string): DatasetBrowserStrings {
  const out = {} as DatasetBrowserStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}