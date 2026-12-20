/**
 * Strings for the conditional-print builder card. en / 简 / 繁, English
 * fallback (same precedent as printFormStrings).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Conditional print', 'zh-hans': '条件打印', 'zh-hant': '條件列印' },
  hint: {
    en: 'Print this object only when the rules below hold for the current variable values.',
    'zh-hans': '仅当下列规则对当前变量值成立时，才打印此对象。',
    'zh-hant': '僅當下列規則對目前變數值成立時，才列印此物件。',
  },
  enable: { en: 'Add condition', 'zh-hans': '添加条件', 'zh-hant': '新增條件' },
  clear: { en: 'Remove condition', 'zh-hans': '移除条件', 'zh-hant': '移除條件' },
  matchAll: { en: 'Match all (AND)', 'zh-hans': '满足全部（且）', 'zh-hant': '符合全部（且）' },
  matchAny: { en: 'Match any (OR)', 'zh-hans': '满足任一（或）', 'zh-hant': '符合任一（或）' },
  variable: { en: 'Variable', 'zh-hans': '变量', 'zh-hant': '變數' },
  value: { en: 'Value', 'zh-hans': '比较值', 'zh-hant': '比較值' },
  removeRule: { en: 'Remove rule', 'zh-hans': '删除规则', 'zh-hant': '刪除規則' },
  addRule: { en: 'Add rule', 'zh-hans': '添加规则', 'zh-hant': '新增規則' },
  noVariables: {
    en: 'Create a variable first to build a condition.',
    'zh-hans': '请先创建变量，再设置条件。',
    'zh-hant': '請先建立變數，再設定條件。',
  },
  // Operators
  opEmpty: { en: 'is empty', 'zh-hans': '为空', 'zh-hant': '為空' },
  opNotEmpty: { en: 'is not empty', 'zh-hans': '不为空', 'zh-hant': '不為空' },
  opEquals: { en: 'equals', 'zh-hans': '等于', 'zh-hant': '等於' },
  opNotEquals: { en: 'does not equal', 'zh-hans': '不等于', 'zh-hant': '不等於' },
  opContains: { en: 'contains', 'zh-hans': '包含', 'zh-hant': '包含' },
  opNotContains: { en: 'does not contain', 'zh-hans': '不包含', 'zh-hant': '不包含' },
  opGt: { en: 'is greater than', 'zh-hans': '大于', 'zh-hant': '大於' },
  opGte: { en: 'is greater than or equal', 'zh-hans': '大于等于', 'zh-hant': '大於等於' },
  opLt: { en: 'is less than', 'zh-hans': '小于', 'zh-hant': '小於' },
  opLte: { en: 'is less than or equal', 'zh-hans': '小于等于', 'zh-hant': '小於等於' },
  // Advanced expression script
  modeRules: { en: 'Rules', 'zh-hans': '规则', 'zh-hant': '規則' },
  modeExpression: { en: 'Expression script', 'zh-hans': '表达式脚本', 'zh-hant': '表達式指令碼' },
  expressionLabel: { en: 'Condition expression', 'zh-hans': '条件表达式', 'zh-hant': '條件表達式' },
  expressionHint: {
    en: 'Reads variable names directly. Example: notEmpty(批号) && (qty >= 10 || matches(客户, "^VIP")). Invalid or blank expressions fail closed (do not print).',
    'zh-hans': '直接用变量名写条件，例如：notEmpty(批号) && (qty >= 10 || matches(客户, "^VIP"))。空白或语法错误的表达式按“不打印”处理。',
    'zh-hant': '直接用變數名寫條件，例如：notEmpty(批號) && (qty >= 10 || matches(客戶, "^VIP"))。空白或語法錯誤的表達式按「不列印」處理。',
  },
  expressionFunctions: {
    en: 'Functions: empty, notEmpty, len, contains, startsWith, endsWith, matches, upper, lower · Operators: && || ! == != > >= < <= ( )',
    'zh-hans': '函数：empty、notEmpty、len、contains、startsWith、endsWith、matches、upper、lower · 运算符：&& || ! == != > >= < <= 和括号',
    'zh-hant': '函式：empty、notEmpty、len、contains、startsWith、endsWith、matches、upper、lower · 運算子：&& || ! == != > >= < <= 與括號',
  },
  expressionResultPrint: {
    en: 'Current defaults: prints',
    'zh-hans': '按当前默认值：会打印',
    'zh-hant': '依目前預設值：會列印',
  },
  expressionResultSkip: {
    en: 'Current defaults: skipped',
    'zh-hans': '按当前默认值：不打印',
    'zh-hant': '依目前預設值：不列印',
  },
  expressionErrorFmt: {
    en: 'Expression error: {error}',
    'zh-hans': '表达式错误：{error}',
    'zh-hant': '表達式錯誤：{error}',
  },
} satisfies Record<string, Tri>;

export type PrintConditionStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

const OP_KEYS: Record<string, keyof typeof S> = {
  empty: 'opEmpty',
  notEmpty: 'opNotEmpty',
  equals: 'opEquals',
  notEquals: 'opNotEquals',
  contains: 'opContains',
  notContains: 'opNotContains',
  gt: 'opGt',
  gte: 'opGte',
  lt: 'opLt',
  lte: 'opLte',
};

export function printConditionStrings(locale: string): PrintConditionStrings {
  const out = {} as PrintConditionStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}

/** Localized label for an operator id. */
export function printConditionOpLabel(op: string, locale: string): string {
  const key = OP_KEYS[op];
  return key ? pick(S[key], locale) : op;
}
