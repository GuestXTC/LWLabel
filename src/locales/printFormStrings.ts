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
  typeSignature: { en: 'Signature pad', 'zh-hans': '手写签名', 'zh-hant': '手寫簽名' },
  typeImage: { en: 'Image upload', 'zh-hans': '图片上传', 'zh-hant': '圖片上傳' },
  typeQuantity: { en: 'Print quantity', 'zh-hans': '打印份数', 'zh-hant': '列印份數' },
  typeStartSerial: { en: 'Start serial', 'zh-hans': '起始流水号', 'zh-hant': '起始流水號' },
  typePrinter: { en: 'Printer', 'zh-hans': '打印机选择', 'zh-hant': '印表機選擇' },
  builtinHeading: { en: 'Built-in print controls', 'zh-hans': '内置打印控件', 'zh-hant': '內建列印控制項' },
  builtinHint: {
    en: 'Add quantity, start serial or printer picker to the form so the operator finishes in one window.',
    'zh-hans': '把打印份数、起始流水号或打印机选择放进表单，操作员在一个窗口填完即可打印。',
    'zh-hant': '把列印份數、起始流水號或印表機選擇放進表單，操作員在一個視窗填完即可列印。',
  },
  builtinNone: { en: 'No built-in controls on this form yet.', 'zh-hans': '尚未添加内置控件。', 'zh-hant': '尚未新增內建控制項。' },
  triggerLabel: { en: 'When to show the form', 'zh-hans': '表单弹出时机', 'zh-hant': '表單彈出時機' },
  triggerOnce: { en: 'Once per print job (batch shares answers)', 'zh-hans': '每次打印作业前只弹一次（整批共用输入）', 'zh-hant': '每次列印作業前只彈一次（整批共用輸入）' },
  triggerPerRecord: { en: 'Before every record (enter flow data row by row)', 'zh-hans': '每条记录前弹一次（逐条录入流水数据）', 'zh-hant': '每條記錄前彈一次（逐條錄入流水資料）' },
  triggerPerRecordHint: {
    en: 'Batch rows are asked one by one; each row prints with its own answers.',
    'zh-hans': '批量打印时会按勾选的记录逐条弹出，每条记录按本次填写的内容打印。',
    'zh-hant': '批次列印時會按勾選的記錄逐條彈出，每條記錄按本次填寫的內容列印。',
  },
  recordProgress: { en: 'Record {current} / {total}', 'zh-hans': '第 {current} / {total} 条记录', 'zh-hant': '第 {current} / {total} 條記錄' },
  keepCurrentPrinter: { en: 'Keep current printer', 'zh-hans': '保持当前打印机', 'zh-hant': '保持目前印表機' },
  printerLocal: { en: 'Local printer', 'zh-hans': '本机打印机', 'zh-hant': '本機印表機' },
  printerUsb: { en: 'USB printer', 'zh-hans': 'USB 打印机', 'zh-hant': 'USB 印表機' },
  printerServer: { en: 'Server printer', 'zh-hans': '服务器打印机', 'zh-hant': '伺服器印表機' },
  startSerialPlaceholder: {
    en: 'Leave empty to continue from template state',
    'zh-hans': '留空则按模板状态继续',
    'zh-hant': '留空則依範本狀態繼續',
  },
  invalidNumberError: {
    en: 'Please enter a valid non-negative integer.',
    'zh-hans': '请输入有效的整数。',
    'zh-hant': '請輸入有效的整數。',
  },
  fieldStep: { en: 'Step', 'zh-hans': '所在步骤', 'zh-hant': '所在步驟' },
  fieldStepHint: { en: 'Step 1 shows first; larger numbers come later.', 'zh-hans': '步骤数字小的先显示，相同步骤显示在同一页。', 'zh-hant': '步驟數字小的先顯示，相同步驟顯示在同一頁。' },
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
  next: { en: 'Next', 'zh-hans': '下一步', 'zh-hant': '下一步' },
  back: { en: 'Back', 'zh-hans': '上一步', 'zh-hant': '上一步' },
  stepOf: { en: 'Step {current} of {total}', 'zh-hans': '第 {current} / {total} 步', 'zh-hant': '第 {current} / {total} 步' },
  requiredError: { en: 'This field is required.', 'zh-hans': '此项必填。', 'zh-hant': '此項必填。' },
  invalidImageError: { en: 'Please provide a valid image or signature.', 'zh-hans': '请提供有效的图片或签名。', 'zh-hant': '請提供有效的圖片或簽名。' },
  signatureHint: { en: 'Sign here with mouse, finger or stylus', 'zh-hans': '请在此用鼠标、手指或手写笔签名', 'zh-hant': '請在此用滑鼠、手指或手寫筆簽名' },
  signatureClear: { en: 'Clear signature', 'zh-hans': '清除签名', 'zh-hant': '清除簽名' },
  imageChoose: { en: 'Choose image', 'zh-hans': '选择图片', 'zh-hant': '選擇圖片' },
  imageClear: { en: 'Remove image', 'zh-hans': '移除图片', 'zh-hant': '移除圖片' },
  imageTooLarge: { en: 'Image is too large (max 2 MB).', 'zh-hans': '图片过大（最大 2 MB）。', 'zh-hant': '圖片過大（最大 2 MB）。' },
  scanHint: { en: 'Scan and press Enter to jump to the next field.', 'zh-hans': '扫码后按回车会自动跳到下一项。', 'zh-hant': '掃碼後按 Enter 會自動跳到下一項。' },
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
