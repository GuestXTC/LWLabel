/**
 * Strings for the server-table query conditions (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Query conditions (optional)', 'zh-hans': '查询条件（可选）', 'zh-hant': '查詢條件（可選）' },
  column: { en: 'Column', 'zh-hans': '列名', 'zh-hant': '欄名' },
  op: { en: 'Operator', 'zh-hans': '条件', 'zh-hant': '條件' },
  value: { en: 'Value', 'zh-hans': '值', 'zh-hant': '值' },
  eq: { en: 'equals', 'zh-hans': '等于', 'zh-hant': '等於' },
  ne: { en: 'not equals', 'zh-hans': '不等于', 'zh-hant': '不等於' },
  contains: { en: 'contains', 'zh-hans': '包含', 'zh-hant': '包含' },
  add: { en: 'Add condition', 'zh-hans': '添加条件', 'zh-hant': '新增條件' },
  remove: { en: 'Remove', 'zh-hans': '删除', 'zh-hant': '刪除' },
  orderBy: { en: 'Sort column', 'zh-hans': '排序列', 'zh-hant': '排序列' },
  direction: { en: 'Direction', 'zh-hans': '方向', 'zh-hant': '方向' },
  asc: { en: 'Ascending', 'zh-hans': '升序', 'zh-hant': '升序' },
  desc: { en: 'Descending', 'zh-hans': '降序', 'zh-hant': '降序' },
  limit: { en: 'Rows', 'zh-hans': '行数', 'zh-hant': '列數' },
  hint: {
    en: 'Column names are checked against the live table; values are bound, never spliced into SQL.',
    'zh-hans': '列名会按实际表头校验，值以参数绑定传入，不会拼进 SQL。',
    'zh-hant': '欄名會按實際表頭校驗，值以參數綁定傳入，不會拼進 SQL。',
  },
} satisfies Record<string, Tri>;

export type DbQueryStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function dbQueryStrings(locale: string): DbQueryStrings {
  const out = {} as DbQueryStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
