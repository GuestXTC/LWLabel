/** Strings for external template migration (batch dialog, open-file guidance). en / 简 / 繁. */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Migrate external templates', 'zh-hans': '迁移外部模板', 'zh-hant': '遷移外部範本' },
  hint: {
    en: 'Batch import BarTender BTXML/XML, ZPL, EPL, DDL, legacy XTC and LWLabel files. Every file gets a kept / converted / needs-review report before you open it.',
    'zh-hans': '批量导入 BarTender BTXML/XML、ZPL、EPL、DDL、旧 XTC 与 LWLabel 文件，每个文件先给出“保留 / 已转换 / 需人工确认”三栏报告，再决定是否打开。',
    'zh-hant': '批次匯入 BarTender BTXML/XML、ZPL、EPL、DDL、舊 XTC 與 LWLabel 檔案，每個檔案先給出「保留 / 已轉換 / 需人工確認」三欄報告，再決定是否開啟。',
  },
  chooseFiles: { en: 'Choose files', 'zh-hans': '选择文件', 'zh-hant': '選擇檔案' },
  dropHint: {
    en: 'or drop template files here',
    'zh-hans': '也可以把模板文件拖到这里',
    'zh-hant': '也可以把範本檔案拖到這裡',
  },
  supportedFormats: {
    en: 'Supported: .btxml .xml .zpl .prn .epl .ddl .xtc .lw .json — .btw / .nlbl are diagnosed with export guidance instead of being parsed.',
    'zh-hans': '支持：.btxml .xml .zpl .prn .epl .ddl .xtc .lw .json；.btw / .nlbl 不解析，只给出导出转换指引。',
    'zh-hant': '支援：.btxml .xml .zpl .prn .epl .ddl .xtc .lw .json；.btw / .nlbl 不解析，只給出匯出轉換指引。',
  },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  empty: {
    en: 'No files yet. Pick or drop templates to preview the migration report.',
    'zh-hans': '还没有文件。选择或拖入模板即可预览迁移报告。',
    'zh-hant': '還沒有檔案。選擇或拖入範本即可預覽遷移報告。',
  },
  remove: { en: 'Remove', 'zh-hans': '移除', 'zh-hant': '移除' },
  open: { en: 'Open in editor', 'zh-hans': '打开到编辑器', 'zh-hant': '開啟到編輯器' },
  openAllReady: { en: 'Open ready files', 'zh-hans': '打开全部可迁移文件', 'zh-hant': '開啟全部可遷移檔案' },
  clear: { en: 'Clear list', 'zh-hans': '清空列表', 'zh-hant': '清空列表' },
  statusReady: { en: 'Ready', 'zh-hans': '可导入', 'zh-hant': '可匯入' },
  statusReview: { en: 'Needs review', 'zh-hans': '含需人工确认项', 'zh-hant': '含需人工確認項' },
  statusBlocked: { en: 'Cannot import', 'zh-hans': '不可直接导入', 'zh-hant': '不可直接匯入' },
  objectsFmt: { en: '{n} objects', 'zh-hans': '{n} 个对象', 'zh-hant': '{n} 個物件' },
  sizeFmt: {
    en: '{w} × {h} mm · {d} dpmm',
    'zh-hans': '{w} × {h} mm · {d} dpmm',
    'zh-hant': '{w} × {h} mm · {d} dpmm',
  },
  previewTitle: { en: 'Converted preview', 'zh-hans': '转换结果预览', 'zh-hant': '轉換結果預覽' },
  previewEmpty: { en: 'Nothing to preview', 'zh-hans': '暂无可预览内容', 'zh-hant': '暫無可預覽內容' },
  previewObjects: { en: 'Objects', 'zh-hans': '对象清单', 'zh-hant': '物件清單' },
  previewMore: { en: '+{n} more', 'zh-hans': '还有 {n} 项', 'zh-hant': '還有 {n} 項' },
  pageFmt: { en: 'Page {n}', 'zh-hans': '第 {n} 页', 'zh-hant': '第 {n} 頁' },
  openSummary: {
    en: 'Migrated: {objects} objects, {manual} item(s) need review.',
    'zh-hans': '已迁移：{objects} 个对象，{manual} 项需人工确认。',
    'zh-hant': '已遷移：{objects} 個物件，{manual} 項需人工確認。',
  },
  openSummaryManual: {
    en: 'Migrated with {manual} item(s) needing review. Check the migration report.',
    'zh-hans': '已迁移，其中 {manual} 项需人工确认，请打开“迁移外部模板”核对报告。',
    'zh-hant': '已遷移，其中 {manual} 項需人工確認，請開啟「遷移外部範本」核對報告。',
  },
  // Guidance for formats we deliberately do not parse
  btwTitle: { en: 'BarTender .btw is a proprietary binary', 'zh-hans': 'BarTender .btw 是私有二进制格式', 'zh-hant': 'BarTender .btw 是私有二進位格式' },
  btwHint: {
    en: 'LWLabel does not parse .btw binaries. In BarTender export the template as BTXML, ZPL, PDF or a PNG image and migrate that file instead.',
    'zh-hans': 'LWLabel 不解析 .btw 二进制。请在 BarTender 中把模板导出为 BTXML、ZPL、PDF 或 PNG 图片，再用导出的文件迁移。',
    'zh-hant': 'LWLabel 不解析 .btw 二進位。請在 BarTender 中把範本匯出為 BTXML、ZPL、PDF 或 PNG 圖片，再用匯出的檔案遷移。',
  },
  nlblTitle: { en: 'NiceLabel .nlbl is a proprietary template', 'zh-hans': 'NiceLabel .nlbl 是私有模板格式', 'zh-hant': 'NiceLabel .nlbl 是私有範本格式' },
  nlblHint: {
    en: 'NiceLabel .nlbl templates are not parsed. In NiceLabel export the label as ZPL (or a PDF/PNG proof) and migrate that file instead.',
    'zh-hans': 'NiceLabel .nlbl 模板不解析。请在 NiceLabel 中把标签导出为 ZPL（或 PDF/PNG 样张），再用导出的文件迁移。',
    'zh-hant': 'NiceLabel .nlbl 範本不解析。請在 NiceLabel 中把標籤匯出為 ZPL（或 PDF/PNG 樣張），再用匯出的檔案遷移。',
  },
  niceLabelDataTitle: { en: 'NiceLabel print data XML', 'zh-hans': 'NiceLabel 打印数据 XML', 'zh-hant': 'NiceLabel 列印資料 XML' },
  niceLabelDataHint: {
    en: 'This XML is NiceLabel print data (variables, {n} field(s)), not a layout template. Its values can drive LWLabel variables, but geometry must come from a ZPL/BTXML/design export.',
    'zh-hans': '这是 NiceLabel 的打印数据 XML（含 {n} 个变量字段），不是版式模板。其数据可作为 LWLabel 变量数据源，但版式仍需来自 ZPL/BTXML/设计文件导出。',
    'zh-hant': '這是 NiceLabel 的列印資料 XML（含 {n} 個變數欄位），不是版式範本。其資料可作為 LWLabel 變數資料來源，但版式仍需來自 ZPL/BTXML/設計檔匯出。',
  },
  niceLabelTemplateTitle: { en: 'NiceLabel XML template', 'zh-hans': 'NiceLabel XML 模板', 'zh-hant': 'NiceLabel XML 範本' },
  niceLabelTemplateHint: {
    en: 'Private NiceLabel template XML is not mapped without a verified sample. Export ZPL or BTXML from NiceLabel, or supply a sample for a reviewed mapping.',
    'zh-hans': 'NiceLabel 私有模板 XML 在没有真实样例前不做猜测映射。请从 NiceLabel 导出 ZPL 或 BTXML，或提供样例后再做受控映射。',
    'zh-hant': 'NiceLabel 私有範本 XML 在沒有真實樣例前不做猜測映射。請從 NiceLabel 匯出 ZPL 或 BTXML，或提供樣例後再做受控映射。',
  },
  unrecognizedXml: {
    en: 'Unrecognized XML: only LWLabel BTXML, the BarTender BTXML subset, ZPL and design files can be migrated.',
    'zh-hans': '无法识别的 XML：仅支持 LWLabel BTXML、BarTender BTXML 常用子集、ZPL 与设计文件。',
    'zh-hant': '無法識別的 XML：僅支援 LWLabel BTXML、BarTender BTXML 常用子集、ZPL 與設計檔。',
  },
  noObjects: {
    en: 'No importable objects were found (unsupported types are listed in the report).',
    'zh-hans': '没有可导入的对象（不支持的类型已列在报告中）。',
    'zh-hant': '沒有可匯入的物件（不支援的類型已列在報告中）。',
  },
  badFile: {
    en: 'This file could not be read.',
    'zh-hans': '无法读取该文件。',
    'zh-hant': '無法讀取該檔案。',
  },
  readError: { en: 'Read failed', 'zh-hans': '读取失败', 'zh-hant': '讀取失敗' },
  btXmlNoPayload: {
    en: 'BTXML has no LWLabel payload and no supported objects.',
    'zh-hans': 'BTXML 缺少 LWLabel 负载，也没有支持的对象。',
    'zh-hant': 'BTXML 缺少 LWLabel 負載，也沒有支援的物件。',
  },
} satisfies Record<string, Tri>;

export type MigrationStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function migrationStrings(locale: string): MigrationStrings {
  const out = {} as MigrationStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}

/** Localized guidance for a proprietary binary template file name, or null when it is a supported format. */
export function unsupportedExternalMessage(fileName: string, locale: string): string | null {
  const lower = fileName.toLowerCase();
  const t = migrationStrings(locale);
  const sep = locale.startsWith('zh') ? '：' : ': ';
  if (lower.endsWith('.btw')) return `${t.btwTitle}${sep}${t.btwHint}`;
  if (lower.endsWith('.nlbl')) return `${t.nlblTitle}${sep}${t.nlblHint}`;
  return null;
}