/**
 * Strings for the print-time data form: designer dialog and the runtime
 * input step shown before the output dialog. en / 简 / 繁, English fallback
 * (same precedent as dbQueryStrings).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  // Designer
  title: { en: 'Print-time data form', 'zh-hans': '打印数据表单', 'zh-hant': '列印資料表單' },
  hint: {
    en: 'Build a zero-code input form. Each field feeds one variable; answers apply to this print only.',
    'zh-hans': '零代码搭建输入表单，每个字段绑定一个变量，答案只作用于本次打印。',
    'zh-hant': '零程式碼搭建輸入表單，每個欄位綁定一個變數，答案只作用於本次列印。',
  },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  addField: { en: 'Add field', 'zh-hans': '添加字段', 'zh-hant': '新增欄位' },
  pickVariable: { en: 'Select a variable', 'zh-hans': '选择变量', 'zh-hant': '選擇變數' },
  fieldType: { en: 'Control', 'zh-hans': '控件类型', 'zh-hant': '控件類型' },
  typeText: { en: 'Text', 'zh-hans': '文本', 'zh-hant': '文字' },
  typeNumber: { en: 'Number', 'zh-hans': '数字', 'zh-hant': '數字' },
  typeDate: { en: 'Date', 'zh-hans': '日期', 'zh-hant': '日期' },
  typeSelect: { en: 'Dropdown', 'zh-hans': '下拉选择', 'zh-hant': '下拉選單' },
  typeCheckbox: { en: 'Checkbox', 'zh-hans': '勾选框', 'zh-hant': '勾選框' },
  typeScanner: { en: 'Scanner', 'zh-hans': '扫码输入', 'zh-hant': '掃碼輸入' },
  required: { en: 'Required', 'zh-hans': '必填', 'zh-hant': '必填' },
  dependsOn: { en: 'Show only when', 'zh-hans': '条件显示：依赖字段', 'zh-hant': '條件顯示：依賴欄位' },
  dependsNone: { en: 'Always visible', 'zh-hans': '始终显示', 'zh-hant': '始終顯示' },
  showWhen: { en: 'Equals value', 'zh-hans': '等于值', 'zh-hant': '等於值' },
  clearAfterPrint: { en: 'Clear after print', 'zh-hans': '打印后清空', 'zh-hant': '列印後清空' },
  optionsByValue: {
    en: 'Linked options (value: option1 | option2 per line)',
    'zh-hans': '联动选项（每行：值: 选项1 | 选项2）',
    'zh-hant': '聯動選項（每行：值: 選項1 | 選項2）',
  },
  optionsByValueHint: {
    en: 'Leave empty to use the plain option list. Matches the dependency field value.',
    'zh-hans': '留空则使用普通选项列表；左侧值匹配依赖字段的当前值。',
    'zh-hant': '留空則使用一般選項清單；左側值符合依賴欄位的目前值。',
  },
  options: { en: 'Options (one per line)', 'zh-hans': '选项（每行一个）', 'zh-hant': '選項（每行一個）' },
  placeholder: { en: 'Placeholder text', 'zh-hans': '占位提示', 'zh-hant': '佔位提示' },
  remove: { en: 'Remove', 'zh-hans': '删除', 'zh-hant': '刪除' },
  moveUp: { en: 'Move up', 'zh-hans': '上移', 'zh-hant': '上移' },
  moveDown: { en: 'Move down', 'zh-hans': '下移', 'zh-hant': '下移' },
  emptyVariables: {
    en: 'Create a variable first, then add it to the form.',
    'zh-hans': '请先创建变量，再把它加入表单。',
    'zh-hant': '請先建立變數，再把它加入表單。',
  },
  noAvailable: {
    en: 'Every variable is already on the form.',
    'zh-hans': '所有变量都已加入表单。',
    'zh-hant': '所有變數都已加入表單。',
  },
  fieldsCount: { en: 'fields', 'zh-hans': '个字段', 'zh-hant': '個欄位' },
  // Runtime step
  runtimeTitle: { en: 'Print data', 'zh-hans': '打印数据', 'zh-hant': '列印資料' },
  runtimeHint: {
    en: 'Enter the values for this print job.',
    'zh-hans': '填写本次打印要使用的数据。',
    'zh-hant': '填寫本次列印要使用的資料。',
  },
  continue: { en: 'Continue', 'zh-hans': '继续', 'zh-hant': '繼續' },
  requiredError: { en: 'This field is required.', 'zh-hans': '此项必填。', 'zh-hant': '此項必填。' },
  openDesigner: { en: 'Print form', 'zh-hans': '打印表单', 'zh-hant': '列印表單' },
} satisfies Record<string, Tri>;

export type PrintFormStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function printFormStrings(locale: string): PrintFormStrings {
  const out = {} as PrintFormStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
