/**
 * Strings for the print statistics view (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  open: { en: 'Statistics', 'zh-hans': '统计', 'zh-hant': '統計' },
  title: { en: 'Print statistics', 'zh-hans': '打印统计', 'zh-hant': '列印統計' },
  today: { en: 'Today', 'zh-hans': '今天', 'zh-hant': '今天' },
  week: { en: 'Last 7 days', 'zh-hans': '近 7 天', 'zh-hant': '近 7 天' },
  month: { en: 'Last 30 days', 'zh-hans': '近 30 天', 'zh-hant': '近 30 天' },
  all: { en: 'All time', 'zh-hans': '全部', 'zh-hant': '全部' },
  total: { en: 'Jobs', 'zh-hans': '作业数', 'zh-hant': '作業數' },
  sent: { en: 'Sent', 'zh-hans': '成功', 'zh-hant': '成功' },
  failed: { en: 'Failed', 'zh-hans': '失败', 'zh-hant': '失敗' },
  copies: { en: 'Labels', 'zh-hans': '标签份数', 'zh-hant': '標籤份數' },
  byDay: { en: 'By day', 'zh-hans': '按日期', 'zh-hant': '按日期' },
  byPrinter: { en: 'By printer', 'zh-hans': '按打印机', 'zh-hant': '按印表機' },
  byTemplate: { en: 'By template', 'zh-hans': '按模板', 'zh-hant': '按模板' },
  byOperator: { en: 'By operator', 'zh-hans': '按操作员', 'zh-hant': '按操作員' },
  byChannel: { en: 'By channel', 'zh-hans': '按通道', 'zh-hant': '按通道' },
  loading: { en: 'Loading…', 'zh-hans': '加载中…', 'zh-hant': '載入中…' },
  empty: { en: 'No jobs in this range.', 'zh-hans': '这个时间段没有打印记录。', 'zh-hant': '這個時間段沒有列印記錄。' },
  key: { en: 'Group', 'zh-hans': '分组', 'zh-hant': '分組' },
  groupTotal: { en: 'Jobs', 'zh-hans': '作业', 'zh-hant': '作業' },
} satisfies Record<string, Tri>;

export type PrintStatsStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function printStatsStrings(locale: string): PrintStatsStrings {
  const out = {} as PrintStatsStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
