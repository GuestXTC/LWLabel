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
  modeVisual: { en: 'Visual', 'zh-hans': '可视化', 'zh-hant': '視覺化' },
  modeRaw: { en: 'SQL', 'zh-hans': '手写 SQL', 'zh-hant': '手寫 SQL' },
  rawPlaceholder: {
    en: 'SELECT sku, qty FROM items WHERE qty > 0 ORDER BY sku',
    'zh-hans': 'SELECT sku, qty FROM items WHERE qty > 0 ORDER BY sku',
    'zh-hant': 'SELECT sku, qty FROM items WHERE qty > 0 ORDER BY sku',
  },
  rawHint: {
    en: 'One read-only SELECT/WITH statement. JOINs, subqueries and aggregates are supported; writes and multiple statements are rejected.',
    'zh-hans': '仅支持单条只读 SELECT/WITH 语句，可使用 JOIN、子查询与聚合；写操作和多条语句会被拒绝。',
    'zh-hant': '僅支援單條唯讀 SELECT/WITH 語句，可使用 JOIN、子查詢與彙總；寫入操作與多條語句會被拒絕。',
  },
  testSql: { en: 'Test & extract fields', 'zh-hans': '测试语法并提取字段', 'zh-hant': '測試語法並擷取欄位' },
  testing: { en: 'Testing…', 'zh-hans': '测试中…', 'zh-hant': '測試中…' },
  fieldsFound: { en: 'Fields', 'zh-hans': '提取到字段', 'zh-hant': '擷取到欄位' },
  rawRequired: {
    en: 'Enter a SQL statement first.',
    'zh-hans': '请先输入 SQL 语句。',
    'zh-hant': '請先輸入 SQL 語句。',
  },
  rawLoad: { en: 'Run SQL & load', 'zh-hans': '执行 SQL 并载入', 'zh-hant': '執行 SQL 並載入' },
  offlineLabel: { en: 'When database is unreachable', 'zh-hans': '数据库断连时', 'zh-hant': '資料庫斷線時' },
  offlineAbort: { en: 'Abort and show an error', 'zh-hans': '立即中止并提示', 'zh-hant': '立即中止並提示' },
  offlineCache: {
    en: 'Continue with last cached result',
    'zh-hans': '使用上次缓存继续',
    'zh-hant': '使用上次快取繼續',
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