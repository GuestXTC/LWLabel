/**
 * Strings for variable input-mode switcher and multi-piece composite template
 * editor. en / 简 / 繁 with English fallback.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  inputMode: { en: 'Input source', 'zh-hans': '输入方式', 'zh-hant': '輸入方式' },
  modeConstant: { en: 'Constant', 'zh-hans': '常量', 'zh-hant': '常數' },
  modeManual: { en: 'Manual', 'zh-hans': '手动', 'zh-hant': '手動' },
  modeDatabase: { en: 'Database', 'zh-hans': '数据库', 'zh-hant': '資料庫' },
  modeDatabaseUnavailable: {
    en: 'Connect data first to bind a column.',
    'zh-hans': '请先连接数据，再选择数据库列。',
    'zh-hant': '請先連接資料，再選擇資料庫欄。',
  },
  column: { en: 'Column', 'zh-hans': '数据列', 'zh-hant': '資料欄' },
  composite: { en: 'Composite', 'zh-hans': '组合', 'zh-hant': '組合' },
  compositeEdit: { en: 'Edit composite', 'zh-hans': '编辑组合', 'zh-hant': '編輯組合' },
  compositeClear: { en: 'Clear composite', 'zh-hans': '清除组合', 'zh-hant': '清除組合' },
  compositeEmpty: { en: 'No composite segments yet.', 'zh-hans': '还没有组合片段。', 'zh-hant': '尚未有組合片段。' },
  compositeDialogTitle: {
    en: 'Multi-piece composite template',
    'zh-hans': '多子串组合模板',
    'zh-hant': '多子串組合模板',
  },
  compositeHint: {
    en: 'Join fixed text and variables in order. Each piece can have its own transform pipeline.',
    'zh-hans': '按顺序拼接固定文本与变量，每个片段可单独设置变换。',
    'zh-hant': '依序拼接固定文字與變數，每個片段可單獨設定轉換。',
  },
  segmentLiteral: { en: 'Text', 'zh-hans': '固定文本', 'zh-hant': '固定文字' },
  segmentVariable: { en: 'Variable', 'zh-hans': '变量', 'zh-hant': '變數' },
  literalText: { en: 'Text content', 'zh-hans': '文本内容', 'zh-hant': '文字內容' },
  variableName: { en: 'Variable', 'zh-hans': '变量', 'zh-hant': '變數' },
  addLiteral: { en: 'Add text piece', 'zh-hans': '添加文本片段', 'zh-hant': '新增文字片段' },
  addVariable: { en: 'Add variable piece', 'zh-hans': '添加变量片段', 'zh-hant': '新增變數片段' },
  moveUp: { en: 'Move up', 'zh-hans': '上移', 'zh-hant': '上移' },
  moveDown: { en: 'Move down', 'zh-hans': '下移', 'zh-hant': '下移' },
  remove: { en: 'Remove', 'zh-hans': '删除', 'zh-hant': '刪除' },
  transforms: { en: 'Transforms', 'zh-hans': '变换', 'zh-hant': '轉換' },
  addTransform: { en: 'Add transform', 'zh-hans': '添加变换', 'zh-hant': '新增轉換' },
  cancel: { en: 'Cancel', 'zh-hans': '取消', 'zh-hant': '取消' },
  save: { en: 'Save', 'zh-hans': '保存', 'zh-hant': '儲存' },
  preview: { en: 'Preview', 'zh-hans': '预览', 'zh-hant': '預覽' },
  formulaFallback: {
    en: 'Direct composite evaluation (no formula conversion needed).',
    'zh-hans': '直接组合求值，无需转换成公式。',
    'zh-hant': '直接組合求值，無需轉換成公式。',
  },
  tfTrim: { en: 'Trim spaces', 'zh-hans': '去首尾空格', 'zh-hant': '去首尾空白' },
  tfUpper: { en: 'Uppercase', 'zh-hans': '转大写', 'zh-hant': '轉大寫' },
  tfLower: { en: 'Lowercase', 'zh-hans': '转小写', 'zh-hant': '轉小寫' },
  tfReplace: { en: 'Replace text', 'zh-hans': '替换文本', 'zh-hant': '取代文字' },
  tfPad: { en: 'Pad', 'zh-hans': '补位', 'zh-hant': '補位' },
  tfSubstr: { en: 'Substring', 'zh-hans': '截取', 'zh-hant': '截取' },
  tfPrefix: { en: 'Add prefix', 'zh-hans': '加前缀', 'zh-hant': '加前綴' },
  tfSuffix: { en: 'Add suffix', 'zh-hans': '加后缀', 'zh-hant': '加後綴' },
  tfFind: { en: 'Find', 'zh-hans': '查找', 'zh-hant': '尋找' },
  tfReplaceWith: { en: 'Replace with', 'zh-hans': '替换为', 'zh-hant': '取代為' },
  tfLength: { en: 'Length', 'zh-hans': '长度', 'zh-hant': '長度' },
  tfFill: { en: 'Fill char', 'zh-hans': '填充字符', 'zh-hant': '填充字元' },
  tfSide: { en: 'Side', 'zh-hans': '方向', 'zh-hant': '方向' },
  tfStart: { en: 'Start index', 'zh-hans': '起始位置', 'zh-hant': '起始位置' },
  tfText: { en: 'Text', 'zh-hans': '文本', 'zh-hant': '文字' },
  tfLeft: { en: 'Left', 'zh-hans': '左侧', 'zh-hant': '左側' },
  tfRight: { en: 'Right', 'zh-hans': '右侧', 'zh-hant': '右側' },
} satisfies Record<string, Tri>;

export type VariableDetailStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function variableDetailStrings(locale: string): VariableDetailStrings {
  const out = {} as VariableDetailStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}