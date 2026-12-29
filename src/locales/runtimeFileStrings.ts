interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}
const S = {
  title: { en: 'Data file for this print run', 'zh-hans': '本次打印的数据文件', 'zh-hant': '本次列印的資料檔' },
  desc: {
    en: 'Pick the file for today. Column mapping is kept, so there is no need to re-map.',
    'zh-hans': '选择今天要打印的数据文件；列映射保持不变，无需重新映射。',
    'zh-hant': '選擇今天要列印的資料檔；欄位對應保持不變，無需重新對應。',
  },
  current: { en: 'Current', 'zh-hans': '当前文件', 'zh-hant': '目前檔案' },
  pick: { en: 'Choose file…', 'zh-hans': '选择数据文件…', 'zh-hant': '選擇資料檔…' },
  useCurrent: { en: 'Use current data', 'zh-hans': '沿用当前数据', 'zh-hant': '沿用目前資料' },
  loading: { en: 'Loading…', 'zh-hans': '载入中…', 'zh-hant': '載入中…' },
  sheet: { en: 'Worksheet / range', 'zh-hans': '工作表 / 区域', 'zh-hant': '工作表 / 範圍' },
  load: { en: 'Load and continue', 'zh-hans': '载入并继续', 'zh-hant': '載入並繼續' },
  headerMismatch: {
    en: 'The file columns do not match the saved column mapping. Pick a file with the same columns.',
    'zh-hans': '该文件的列与已保存的列映射不一致，请选择列结构相同的文件。',
    'zh-hant': '此檔案的欄位與已儲存的欄位對應不一致，請選擇欄位結構相同的檔案。',
  },
  readFailed: { en: 'Could not read data: {error}', 'zh-hans': '读取数据失败：{error}', 'zh-hant': '讀取資料失敗：{error}' },
  noSheet: { en: 'This workbook has no readable sheet.', 'zh-hans': '该工作簿没有可读取的工作表。', 'zh-hant': '此活頁簿沒有可讀取的工作表。' },
} satisfies Record<string, Tri>;
export type RuntimeFileStrings = Record<keyof typeof S, string>;
const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;
export function runtimeFileStrings(locale: string): RuntimeFileStrings {
  const out = {} as RuntimeFileStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}