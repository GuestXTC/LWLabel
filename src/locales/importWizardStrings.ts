/** Review-layer labels for the connect-data wizard. Kept out of the flat
 *  chrome dictionary (which every locale must satisfy) and falls back to
 *  English outside the three primary languages. */
export interface ImportWizardStrings {
  overview: string;
  rowsLabel: string;
  columnsLabel: string;
  mappedLabel: string;
  emptyLabel: string;
  rowsFmt: string;
  columnsFmt: string;
  mappedFmt: string;
  emptyCellsFmt: string;
  previewTitle: string;
  previewHintFmt: string;
  currentRow: string;
  useRow: string;
  emptyPreview: string;
  duplicateHeadersFmt: string;
  blankHeadersFmt: string;
  raggedRowsFmt: string;
  boundEmptyFmt: string;
  unmappedColsFmt: string;
  autoMap: string;
  autoMappedFmt: string;
  nothingToMap: string;
  typeNumber: string;
  typeDate: string;
  typeText: string;
  typeMixed: string;
  typeEmpty: string;
  mappedTag: string;
  unmappedTag: string;
  rowFmt: string;
  sampleNote: string;
}

export const IMPORT_WIZARD_STRINGS: Record<"en" | "zh-hans" | "zh-hant", ImportWizardStrings> = {
  en: {
    overview: "Data review",
    rowsLabel: "Rows",
    columnsLabel: "Columns",
    mappedLabel: "Mapped",
    emptyLabel: "Empty values",
    rowsFmt: "{n} rows",
    columnsFmt: "{n} columns",
    mappedFmt: "{n}/{of} mapped",
    emptyCellsFmt: "{n} empty cells",
    previewTitle: "Data preview",
    previewHintFmt: "First {n} rows; pick a row to open on when you finish.",
    currentRow: "Previewing",
    useRow: "Use this row after finish",
    emptyPreview: "No rows match the current CSV options.",
    duplicateHeadersFmt: "Duplicate column names: {names}",
    blankHeadersFmt: "{n} column(s) have no header name",
    raggedRowsFmt: "{n} row(s) have a different field count",
    boundEmptyFmt: "{n} empty value(s) in mapped columns",
    unmappedColsFmt: "{n} column(s) are not mapped to a variable",
    autoMap: "Auto-match fields",
    autoMappedFmt: "Matched {n} field(s).",
    nothingToMap: "Every variable already has a column.",
    typeNumber: "Number",
    typeDate: "Date",
    typeText: "Text",
    typeMixed: "Mixed",
    typeEmpty: "Empty",
    mappedTag: "Mapped",
    unmappedTag: "Unmapped",
    rowFmt: "Row {n}",
    sampleNote: "Types are inferred from the first 50 non-empty values.",
  },
  "zh-hans": {
    overview: "数据检查",
    rowsLabel: "行数",
    columnsLabel: "列数",
    mappedLabel: "已映射",
    emptyLabel: "空值",
    rowsFmt: "{n} 行",
    columnsFmt: "{n} 列",
    mappedFmt: "已映射 {n}/{of} 列",
    emptyCellsFmt: "{n} 个空值",
    previewTitle: "数据预览",
    previewHintFmt: "显示前 {n} 行；点选一行，完成后画布从该行预览。",
    currentRow: "正在预览",
    useRow: "完成后预览此行",
    emptyPreview: "当前 CSV 选项下没有数据行。",
    duplicateHeadersFmt: "重复列名：{names}",
    blankHeadersFmt: "{n} 列没有表头名称",
    raggedRowsFmt: "{n} 行的字段数与表头不一致",
    boundEmptyFmt: "已映射列中有 {n} 个空值",
    unmappedColsFmt: "还有 {n} 列没有绑定变量",
    autoMap: "自动匹配字段",
    autoMappedFmt: "已匹配 {n} 个字段。",
    nothingToMap: "每个变量都已经有对应列。",
    typeNumber: "数字",
    typeDate: "日期",
    typeText: "文本",
    typeMixed: "混合",
    typeEmpty: "空",
    mappedTag: "已映射",
    unmappedTag: "未映射",
    rowFmt: "第 {n} 行",
    sampleNote: "类型根据前 50 个非空值推断。",
  },
  "zh-hant": {
    overview: "資料檢查",
    rowsLabel: "列數",
    columnsLabel: "欄數",
    mappedLabel: "已對應",
    emptyLabel: "空值",
    rowsFmt: "{n} 列",
    columnsFmt: "{n} 欄",
    mappedFmt: "已對應 {n}/{of} 欄",
    emptyCellsFmt: "{n} 個空值",
    previewTitle: "資料預覽",
    previewHintFmt: "顯示前 {n} 列；點選一列，完成後畫布從該列預覽。",
    currentRow: "正在預覽",
    useRow: "完成後預覽此列",
    emptyPreview: "目前 CSV 選項下沒有資料列。",
    duplicateHeadersFmt: "重複欄名：{names}",
    blankHeadersFmt: "{n} 欄沒有表頭名稱",
    raggedRowsFmt: "{n} 列的欄位數與表頭不一致",
    boundEmptyFmt: "已對應欄位中有 {n} 個空值",
    unmappedColsFmt: "還有 {n} 欄沒有綁定變數",
    autoMap: "自動對應欄位",
    autoMappedFmt: "已對應 {n} 個欄位。",
    nothingToMap: "每個變數都已經有對應欄位。",
    typeNumber: "數字",
    typeDate: "日期",
    typeText: "文字",
    typeMixed: "混合",
    typeEmpty: "空",
    mappedTag: "已對應",
    unmappedTag: "未對應",
    rowFmt: "第 {n} 列",
    sampleNote: "類型依前 50 個非空值推斷。",
  },
};

export function importWizardStringsFor(locale: string): ImportWizardStrings {
  if (locale === "zh-hans" || locale === "zh-hant") return IMPORT_WIZARD_STRINGS[locale];
  return IMPORT_WIZARD_STRINGS.en;
}
