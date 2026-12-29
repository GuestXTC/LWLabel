/**
 * Strings for the variable-formula UI, hand-written in the three languages this
 * fork maintains (same rule as `shapeNames` / `serverStrings`): every other
 * locale falls back to English rather than carrying a machine translation of a
 * DSL help text that would age badly.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  toggleAria: {
    en: 'Toggle formula',
    'zh-hans': '切换为公式',
    'zh-hant': '切換為公式',
  },
  valueMode: {
    en: 'Plain value (cell or default)',
    'zh-hans': '普通值（列或默认值）',
    'zh-hant': '普通值（欄或預設值）',
  },
  formulaLabel: {
    en: 'Formula',
    'zh-hans': '公式',
    'zh-hant': '公式',
  },
  formulaPlaceholder: {
    en: 'concat(SKU, "-", Batch)',
    'zh-hans': 'concat(料号, "-", 批次)',
    'zh-hant': 'concat(料號, "-", 批次)',
  },
  formulaHint: {
    en: 'Functions: date, time, dateAdd, dateDiff, parseDate, formatDate, dayOfYear, weekOfYear, dayOfWeek, concat, upper, lower, trim, len, substr, left, right, pad, replace, if, round. Reference other variables by name. Chinese dates: yyyy年M月d日; uppercase numerals: YYYY年LL月DD日; month letters: ML (A-L) / MX (skips I, O); Julian: J (YYDDD) / JJ (YYYYDDD); 12-hour clock: hh/h with A/a.',
    'zh-hans': '函数：date、time、dateAdd、dateDiff、parseDate、formatDate、dayOfYear、weekOfYear、dayOfWeek、concat、upper、lower、trim、len、substr、left、right、pad、replace、if、round。用变量名引用其它变量。中文日期：yyyy年M月d日；大写中文数字：YYYY年LL月DD日；月份字母码：ML（A-L）/ MX（跳过 I、O）；儒略日：J（YYDDD）/ JJ（YYYYDDD）；12 小时制：hh/h + A/a。',
    'zh-hant': '函式：date、time、dateAdd、dateDiff、parseDate、formatDate、dayOfYear、weekOfYear、dayOfWeek、concat、upper、lower、trim、len、substr、left、right、pad、replace、if、round。用變數名引用其它變數。中文日期：yyyy年M月d日；大寫中文數字：YYYY年LL月DD日；月份字母碼：ML（A-L）/ MX（跳過 I、O）；儒略日：J（YYDDD）/ JJ（YYYYDDD）；12 小時制：hh/h + A/a。',
  },
  datePalette: {
    en: 'Insert date function',
    'zh-hans': '插入日期函数',
    'zh-hant': '插入日期函式',
  },
  fnToday: { en: 'Today', 'zh-hans': '今天', 'zh-hant': '今天' },
  fnChineseDate: { en: 'Chinese date', 'zh-hans': '中文日期', 'zh-hant': '中文日期' },
  fnAddDays: { en: 'Add days', 'zh-hans': '加天数', 'zh-hant': '加天數' },
  fnExpiry: { en: 'Expiry (+180d)', 'zh-hans': '有效期（+180天）', 'zh-hant': '有效期（+180天）' },
  fnDiff: { en: 'Days between', 'zh-hans': '相差天数', 'zh-hant': '相差天數' },
  fnDayOfYear: { en: 'Day of year', 'zh-hans': '年内序号', 'zh-hant': '年內序號' },
  formulaError: {
    en: 'Formula error: {error}',
    'zh-hans': '公式错误：{error}',
    'zh-hant': '公式錯誤：{error}',
  },
  formulaResult: {
    en: 'Result: {value}',
    'zh-hans': '结果：{value}',
    'zh-hant': '結果：{value}',
  },
  formulaFallsBack: {
    en: 'Falls back to the default value when the formula fails.',
    'zh-hans': '公式出错时回退为默认值。',
    'zh-hant': '公式出錯時回退為預設值。',
  },
} satisfies Record<string, Tri>;

export type FormulaStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

/** Resolves every formula-UI string for `locale`, falling back to English. */
export function formulaStrings(locale: string): FormulaStrings {
  const out = {} as FormulaStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
