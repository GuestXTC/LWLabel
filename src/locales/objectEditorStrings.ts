/**
 * Strings for the table editor dialog and the table / text property cards
 * (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  // 表格编辑器（顶部「表格」按钮打开的对话框）
  editTable: { en: 'Edit table', 'zh-hans': '编辑表格', 'zh-hant': '編輯表格' },
  insertTable: { en: 'Insert table', 'zh-hans': '插入表格', 'zh-hant': '插入表格' },
  applyChanges: { en: 'Apply', 'zh-hans': '应用修改', 'zh-hant': '套用修改' },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  rows: { en: 'Rows', 'zh-hans': '行数', 'zh-hant': '列數' },
  cols: { en: 'Columns', 'zh-hans': '列数', 'zh-hant': '欄數' },
  cellW: { en: 'Cell width (mm)', 'zh-hans': '格宽 (mm)', 'zh-hant': '格寬 (mm)' },
  cellH: { en: 'Cell height (mm)', 'zh-hans': '格高 (mm)', 'zh-hant': '格高 (mm)' },
  fontSizePt: { en: 'Font size (pt)', 'zh-hans': '字号 (点)', 'zh-hant': '字級 (點)' },
  innerPt: { en: 'Inner line (pt)', 'zh-hans': '内线 (点)', 'zh-hant': '內線 (點)' },
  outerPt: { en: 'Outer frame (pt)', 'zh-hans': '外框 (点)', 'zh-hant': '外框 (點)' },
  blankCell: { en: 'Blank', 'zh-hans': '空格', 'zh-hant': '空格' },
  cellText: { en: 'Cell text', 'zh-hans': '单元格文字', 'zh-hant': '儲存格文字' },
  pickCell: { en: 'Select a cell first', 'zh-hans': '先选中一个单元格', 'zh-hant': '先選取一個儲存格' },
  align: { en: 'Alignment', 'zh-hans': '对齐', 'zh-hant': '對齊' },
  alignL: { en: 'Left', 'zh-hans': '左对齐', 'zh-hant': '靠左' },
  alignC: { en: 'Center', 'zh-hans': '居中', 'zh-hant': '置中' },
  alignR: { en: 'Right', 'zh-hans': '右对齐', 'zh-hant': '靠右' },
  colWidths: { en: 'Column width (mm) · left → right', 'zh-hans': '列宽 (mm) · 左 → 右', 'zh-hant': '欄寬 (mm) · 左 → 右' },
  rowHeights: { en: 'Row height (mm) · top → bottom', 'zh-hans': '行高 (mm) · 上 → 下', 'zh-hant': '列高 (mm) · 上 → 下' },
  colWidthN: { en: 'Column {i} width', 'zh-hans': '第 {i} 列宽', 'zh-hant': '第 {i} 欄寬' },
  rowHeightN: { en: 'Row {i} height', 'zh-hans': '第 {i} 行高', 'zh-hant': '第 {i} 列高' },
  merge: { en: 'Merge', 'zh-hans': '合并', 'zh-hant': '合併' },
  split: { en: 'Split', 'zh-hans': '拆分', 'zh-hant': '拆分' },
  mergeHint: {
    en: 'Drag across neighbouring cells and press Merge; select a merged block and press Split to undo. A merged block keeps the text of its top-left cell.',
    'zh-hans': '拖选相邻格子后点“合并”；选中合并块点“拆分”还原。合并块内文字取左上角那一格。',
    'zh-hant': '拖選相鄰格子後按「合併」；選取合併區塊後按「拆分」還原。合併區塊內的文字取左上角那一格。',
  },
  sizeFmt: { en: 'Table {r} × {c}', 'zh-hans': '表格 {r} × {c}', 'zh-hant': '表格 {r} × {c}' },
  noteMerged: { en: 'Merged', 'zh-hans': '已合并', 'zh-hant': '已合併' },
  noteSplit: { en: 'Split', 'zh-hans': '已拆分', 'zh-hant': '已拆分' },
  notePickTwo: {
    en: 'Select two or more adjacent cells first',
    'zh-hans': '先框选两个以上相邻单元格',
    'zh-hant': '先框選兩個以上相鄰儲存格',
  },
  notePickSplit: { en: 'Select a cell to split first', 'zh-hans': '先选中要拆分的单元格', 'zh-hant': '先選取要拆分的儲存格' },
  noteNoMerged: { en: 'No merged cells in the selection', 'zh-hans': '选区内没有合并单元格', 'zh-hant': '選取範圍內沒有合併儲存格' },
  noteHasMerged: {
    en: 'The selection contains merged cells and cannot be merged again',
    'zh-hans': '选区里含有已合并的单元格，无法再合并',
    'zh-hant': '選取範圍內含有已合併的儲存格，無法再合併',
  },

  // 右侧属性卡
  tableSection: { en: 'Table', 'zh-hans': '表格', 'zh-hant': '表格' },
  colWidthsFmt: { en: 'Column width ({u}) · left → right', 'zh-hans': '列宽 ({u}) · 左 → 右', 'zh-hant': '欄寬 ({u}) · 左 → 右' },
  rowHeightsFmt: { en: 'Row height ({u}) · top → bottom', 'zh-hans': '行高 ({u}) · 上 → 下', 'zh-hant': '列高 ({u}) · 上 → 下' },
  panelSizeFmt: {
    en: 'Table {r} × {c} · {w} × {h} {u}. Use the table button on the toolbar to edit cells and merges.',
    'zh-hans': '表格 {r} × {c} · {w} × {h} {u}；格子文字与合并请点顶部「表格」按钮。',
    'zh-hant': '表格 {r} × {c} · {w} × {h} {u}；儲存格文字與合併請按上方「表格」按鈕。',
  },
  bold: { en: 'Bold', 'zh-hans': '加粗', 'zh-hant': '粗體' },
  textColor: { en: 'Text color', 'zh-hans': '文字颜色', 'zh-hant': '文字顏色' },
  resetBlack: { en: 'Back to black', 'zh-hans': '还原黑色', 'zh-hant': '還原黑色' },
  symbols: { en: 'Symbols & special characters', 'zh-hans': '符号 / 字符映射', 'zh-hant': '符號 / 字元對應' },
  insertSymbol: { en: 'Insert {symbol}', 'zh-hans': '插入 {symbol}', 'zh-hant': '插入 {symbol}' },
  invisibleFound: {
    en: '{n} invisible character(s) found (zero-width / BOM / bidi controls)',
    'zh-hans': '检测到 {n} 个不可见字符（零宽 / BOM / 双向控制符）',
    'zh-hant': '偵測到 {n} 個不可見字元（零寬 / BOM / 雙向控制符）',
  },
  removeInvisible: { en: 'Remove invisible characters', 'zh-hans': '清除不可见字符', 'zh-hant': '清除不可見字元' },

  // 图标库插入的矢量图标属性卡
  iconSection: { en: 'Icon', 'zh-hans': '图标', 'zh-hant': '圖示' },
  strokeColor: { en: 'Stroke color', 'zh-hans': '线条颜色', 'zh-hant': '線條顏色' },
  strokeWidth: { en: 'Stroke width', 'zh-hans': '线宽', 'zh-hant': '線寬' },
  printColor: { en: 'Print color', 'zh-hans': '打印颜色', 'zh-hant': '列印顏色' },
  mergeRightCell: { en: 'Merge cell to the right', 'zh-hans': '合并右边单元格', 'zh-hant': '合併右邊儲存格' },
  mergeDownCell: { en: 'Merge cell below', 'zh-hans': '合并下方单元格', 'zh-hant': '合併下方儲存格' },
  splitMergedCell: { en: 'Split merged cells', 'zh-hans': '拆分合并单元格', 'zh-hant': '拆分合併儲存格' },
} satisfies Record<string, Tri>;

export type ObjectEditorStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function objectEditorStrings(locale: string): ObjectEditorStrings {
  const out = {} as ObjectEditorStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
