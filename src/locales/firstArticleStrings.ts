/**
 * Strings for the first-article (首件) verification dialog (en / 简 / 繁,
 * English fallback) so the feature does not need keys in all 37 locale files.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  menuLabel: { en: 'First-article check', 'zh-hans': '首件校验', 'zh-hant': '首件檢驗' },
  title: { en: 'First-article check', 'zh-hans': '首件校验', 'zh-hant': '首件檢驗' },
  subtitle: {
    en: 'Print one label, scan or type its barcode, and compare it with the current data row before running the batch.',
    'zh-hans': '批量打印前先打一张首件，扫描或输入首件上的条码/内容，与当前数据行核对。',
    'zh-hant': '批次列印前先印一張首件，掃描或輸入首件上的條碼/內容，與目前資料列核對。',
  },
  inputLabel: { en: 'Scan or type first-article value', 'zh-hans': '扫描或输入首件内容', 'zh-hant': '掃描或輸入首件內容' },
  placeholder: { en: 'Scan barcode or enter value…', 'zh-hans': '扫描条码或输入内容…', 'zh-hant': '掃描條碼或輸入內容…' },
  verify: { en: 'Verify', 'zh-hans': '校验', 'zh-hant': '檢驗' },
  rescan: { en: 'Scan next article', 'zh-hans': '校验下一张', 'zh-hant': '檢驗下一張' },
  emptyError: { en: 'Enter a value to compare.', 'zh-hans': '请输入要核对的内容。', 'zh-hant': '請輸入要核對的內容。' },
  nothing: { en: 'This design has no printable barcode, text, or variable value to verify.', 'zh-hans': '当前设计没有可校验的条码、文本或变量内容。', 'zh-hant': '目前設計沒有可檢驗的條碼、文字或變數內容。' },
  mismatchTitle: { en: 'Mismatch — do not run the batch', 'zh-hans': '不匹配，请勿批量打印', 'zh-hant': '不符合，請勿批次列印' },
  mismatchFmt: { en: 'Scanned: {scan}', 'zh-hans': '扫描值：{scan}', 'zh-hant': '掃描值：{scan}' },
  passedTitle: { en: 'First article passed', 'zh-hans': '首件校验通过', 'zh-hant': '首件檢驗通過' },
  passedFmt: { en: 'Matched {kind} · {value}', 'zh-hans': '已匹配{kind}：{value}', 'zh-hant': '已匹配{kind}：{value}' },
  staleHint: {
    en: 'The label or data changed after the last pass — verify the new first article again.',
    'zh-hans': '上次校验后标签或数据已变化，请重新校验首件。',
    'zh-hant': '上次檢驗後標籤或資料已變化，請重新檢驗首件。',
  },
  expectedHeading: { en: 'Expected on the current row', 'zh-hans': '当前数据行的预期内容', 'zh-hant': '目前資料列的預期內容' },
  barcodeHeading: { en: 'Barcodes', 'zh-hans': '条码', 'zh-hant': '條碼' },
  textHeading: { en: 'Text fields', 'zh-hans': '文本字段', 'zh-hant': '文字欄位' },
  fieldsHeading: { en: 'Variables', 'zh-hans': '变量', 'zh-hant': '變數' },
  kindBarcode: { en: ' barcode', 'zh-hans': '条码', 'zh-hant': '條碼' },
  kindText: { en: ' text', 'zh-hans': '文本', 'zh-hant': '文字' },
  kindVariable: { en: ' variable', 'zh-hans': '变量', 'zh-hant': '變數' },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  duplicateScanTitle: { en: 'Duplicate scan — this code was already checked in this session', 'zh-hans': '重码：该条码本次已校验过，请勿重复使用', 'zh-hant': '重複掃描：此條碼本次已檢驗過，請勿重複使用' },
  duplicateBatchTitle: { en: 'Duplicate barcodes detected in the dataset', 'zh-hans': '数据集中存在重码，请先处理后再批量打印', 'zh-hant': '資料集中存在重碼，請先處理後再批次列印' },
  duplicateBatchFmt: { en: '{value} · rows {rows}', 'zh-hans': '{value} · 第 {rows} 行', 'zh-hant': '{value} · 第 {rows} 行' },
  complianceBlocked: { en: 'GS1 / UDI validation failed — do not run the batch', 'zh-hans': 'GS1 / UDI 校验失败，请勿批量打印', 'zh-hant': 'GS1 / UDI 檢驗失敗，請勿批次列印' },
  hriLabel: { en: 'HRI', 'zh-hans': '人眼可读', 'zh-hant': '人眼可讀' },
  rowFmt: { en: 'Data row: {row}', 'zh-hans': '当前数据行：第 {row} 行', 'zh-hant': '目前資料列：第 {row} 行' },
  noData: { en: 'No dataset — using variable defaults', 'zh-hans': '未加载数据集，使用变量默认值', 'zh-hant': '未載入資料集，使用變數預設值' },
} satisfies Record<string, Tri>;

export type FirstArticleStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function firstArticleStrings(locale: string): FirstArticleStrings {
  const out = {} as FirstArticleStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}