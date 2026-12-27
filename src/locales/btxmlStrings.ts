interface Tri { en: string; 'zh-hans': string; 'zh-hant': string }
const S = {
  title: { en: 'BTXML interchange', 'zh-hans': 'BTXML 导入/导出', 'zh-hant': 'BTXML 匯入/匯出' },
  exportBtn: { en: 'Export BTXML', 'zh-hans': '导出 BTXML', 'zh-hant': '匯出 BTXML' },
  importBtn: { en: 'Import BTXML', 'zh-hans': '导入 BTXML', 'zh-hant': '匯入 BTXML' },
  hint: {
    en: 'Exports a BTXML subset (Format/variables/objects + lossless payload) BarTender-compatible readers can inspect; import accepts LWLabel BTXML.',
    'zh-hans': '导出 BarTender 风格 BTXML 子集（Format/变量/对象 + 无损负载）；导入支持 LWLabel 导出的 BTXML。',
    'zh-hant': '匯出 BarTender 風格 BTXML 子集（Format/變數/物件 + 無損負載）；匯入支援 LWLabel 匯出的 BTXML。',
  },
  badFile: { en: 'Not a valid LWLabel BTXML file', 'zh-hans': '不是有效的 LWLabel BTXML 文件', 'zh-hant': '不是有效的 LWLabel BTXML 檔案' },
  noPayload: { en: 'BTXML has no LWLabel payload (foreign BarTender files are not imported yet)', 'zh-hans': 'BTXML 缺少 LWLabel 负载（暂不支持外部 BarTender 原文件）', 'zh-hant': 'BTXML 缺少 LWLabel 負載（暫不支援外部 BarTender 原檔案）' },
  exported: { en: 'BTXML exported', 'zh-hans': '已导出 BTXML', 'zh-hant': '已匯出 BTXML' },
  imported: { en: 'BTXML imported', 'zh-hans': '已导入 BTXML', 'zh-hant': '已匯入 BTXML' },
} satisfies Record<string, Tri>;
export type BtxmlStrings = Record<keyof typeof S, string>;
const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;
export function btxmlStrings(locale: string): BtxmlStrings {
  const out = {} as BtxmlStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}