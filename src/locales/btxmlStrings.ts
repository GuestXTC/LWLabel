interface Tri { en: string; 'zh-hans': string; 'zh-hant': string }
const S = {
  title: { en: 'XML script interchange', 'zh-hans': 'XML 脚本导入/导出', 'zh-hant': 'XML 腳本匯入/匯出' },
  exportBtn: { en: 'Export XML script', 'zh-hans': '导出 XML 脚本', 'zh-hant': '匯出 XML 腳本' },
  importBtn: { en: 'Import XML script', 'zh-hans': '导入 XML 脚本', 'zh-hant': '匯入 XML 腳本' },
  hint: {
    en: 'Exports LWLabel XML script (LWLabelDocument schema: design, variables, elements + lossless payload). Import accepts files exported by LWLabel; legacy BTXML files exported by older versions are still readable.',
    'zh-hans': '导出 LWLabel 自有 XML 脚本（LWLabelDocument 架构：版面、变量、元素 + 无损负载）；导入支持 LWLabel 导出的文件，并兼容旧版本导出的 BTXML 文件。',
    'zh-hant': '匯出 LWLabel 自有 XML 腳本（LWLabelDocument 架構：版面、變數、元素 + 無損負載）；匯入支援 LWLabel 匯出的檔案，並相容舊版本匯出的 BTXML 檔案。',
  },
  badFile: { en: 'Not a valid LWLabel XML script file', 'zh-hans': '不是有效的 LWLabel XML 脚本文件', 'zh-hant': '不是有效的 LWLabel XML 腳本檔案' },
  noPayload: { en: 'XML script has no LWLabel payload (external template files are handled by the migration importer)', 'zh-hans': 'XML 脚本缺少 LWLabel 负载（外部模板请使用模板迁移导入）', 'zh-hant': 'XML 腳本缺少 LWLabel 負載（外部模板請使用模板遷移匯入）' },
  exported: { en: 'XML script exported', 'zh-hans': '已导出 XML 脚本', 'zh-hant': '已匯出 XML 腳本' },
  imported: { en: 'XML script imported', 'zh-hans': '已导入 XML 脚本', 'zh-hant': '已匯入 XML 腳本' },
} satisfies Record<string, Tri>;
export type BtxmlStrings = Record<keyof typeof S, string>;
const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;
export function btxmlStrings(locale: string): BtxmlStrings {
  const out = {} as BtxmlStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
