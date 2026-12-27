/**
 * Strings for the GS1 / industry code pack modal (Composite, HIBC, EU FMD,
 * China drug trace, PTI, DPM) and the runtime AI dictionary updater.
 */
interface Tri {
  en: string;
  "zh-hans": string;
  "zh-hant": string;
}

const S = {
  menuLabel: { en: "Industry codes", "zh-hans": "行业编码包", "zh-hant": "行業編碼包" },
  title: { en: "GS1 & industry code pack", "zh-hans": "GS1 与行业编码包", "zh-hant": "GS1 與行業編碼包" },
  subtitle: {
    en: "Composite symbols, HIBC, EU FMD, China drug trace, PTI, DPM presets and AI dictionary updates.",
    "zh-hans": "Composite 组合码、HIBC、欧盟 FMD、中国药品追溯码、PTI、DPM 小尺寸预设与 AI 字典更新。",
    "zh-hant": "Composite 組合碼、HIBC、歐盟 FMD、中國藥品追溯碼、PTI、DPM 小尺寸預設與 AI 字典更新。",
  },
  close: { en: "Close", "zh-hans": "关闭", "zh-hant": "關閉" },
  tabProfiles: { en: "Industry codes", "zh-hans": "行业码", "zh-hant": "行業碼" },
  tabCatalog: { en: "AI catalog update", "zh-hans": "AI 字典更新", "zh-hant": "AI 字典更新" },
  preview: { en: "Preview", "zh-hans": "实时预览", "zh-hant": "即時預覽" },
  payload: { en: "Encoded payload", "zh-hans": "编码载荷", "zh-hant": "編碼载荷" },
  hri: { en: "Human-readable", "zh-hans": "人眼可读（HRI）", "zh-hant": "人眼可讀（HRI）" },
  errorsTitle: { en: "Errors", "zh-hans": "错误", "zh-hant": "錯誤" },
  warningsTitle: { en: "Warnings", "zh-hans": "提示", "zh-hant": "提示" },
  exportSvg: { en: "Export SVG", "zh-hans": "导出 SVG", "zh-hant": "匯出 SVG" },
  exportPng: { en: "Export PNG", "zh-hans": "导出 PNG", "zh-hant": "匯出 PNG" },
  applySelected: { en: "Apply to selected barcode", "zh-hans": "应用到选中条码", "zh-hant": "套用到選中條碼" },
  insertBarcode: { en: "Insert barcode", "zh-hans": "插入到画布", "zh-hant": "插入到畫布" },
  applied: { en: "Applied to the selected barcode.", "zh-hans": "已应用到选中条码。", "zh-hant": "已套用到選中條碼。" },
  inserted: { en: "Barcode inserted on the canvas.", "zh-hans": "已在画布中插入条码。", "zh-hant": "已在畫布中插入條碼。" },
  exportOnlyHint: {
    en: "GS1 Composite has no native ZPL symbol — export SVG/PNG and place it on the label as an image.",
    "zh-hans": "GS1 Composite 没有原生 ZPL 指令，请导出 SVG/PNG 作为图片放到标签上。",
    "zh-hant": "GS1 Composite 沒有原生 ZPL 指令，請匯出 SVG/PNG 作為圖片放到標籤上。",
  },
  noSelection: { en: "No barcode selected.", "zh-hans": "当前未选中条码对象。", "zh-hant": "目前未選中條碼物件。" },
  selectedFmt: { en: "Selected: {type} — {hint}", "zh-hans": "当前选中：{type} — {hint}", "zh-hant": "目前選中：{type} — {hint}" },
  compatibleHint: {
    en: "content can be applied (existing GS1 flag is kept where the carrier supports it)",
    "zh-hans": "可写入内容（载体支持时保留 GS1 模式）",
    "zh-hant": "可寫入內容（載體支援時保留 GS1 模式）",
  },
  incompatibleFmt: {
    en: "selected object ({type}) is not a supported carrier for this profile",
    "zh-hans": "选中对象（{type}）不是该模板支持的条码载体",
    "zh-hant": "選中物件（{type}）不是該範本支援的條碼載體",
  },
  disabledHint: { en: "No preview available — fix the input errors first.", "zh-hans": "暂无预览——请先修正输入错误。", "zh-hant": "暫無預覽——請先修正輸入錯誤。" },
  compositeProfile: { en: "Linear carrier", "zh-hans": "线性码制", "zh-hant": "線性碼制" },
  linearComponent: { en: "Linear component", "zh-hans": "线性码内容", "zh-hant": "線性碼內容" },
  compositeComponent: { en: "Composite 2D component", "zh-hans": "二维组合部分", "zh-hant": "二維組合部分" },
  lic: { en: "LIC (4 chars, letter first)", "zh-hans": "LIC 厂商码（4 位，首字符为字母）", "zh-hant": "LIC 廠商碼（4 位，首字元為字母）" },
  pcn: { en: "PCN (product / catalog number)", "zh-hans": "PCN 产品编号", "zh-hant": "PCN 產品編號" },
  uom: { en: "UOM (unit of measure digit)", "zh-hans": "UOM 计量单位（0-9）", "zh-hant": "UOM 計量單位（0-9）" },
  expiryFormat: { en: "Expiry format", "zh-hans": "有效期格式", "zh-hant": "有效期格式" },
  expiry: { en: "Expiry", "zh-hans": "有效期", "zh-hant": "有效期" },
  lot: { en: "Lot / batch", "zh-hans": "批号", "zh-hant": "批號" },
  noneOption: { en: "None", "zh-hans": "无", "zh-hant": "無" },
  pasWhere: { en: "Where flag (1-3 chars)", "zh-hans": "Where 位置标志（1-3 位）", "zh-hant": "Where 位置旗標（1-3 位）" },
  pasFields: { en: "What / data fields", "zh-hans": "What 标志与数据", "zh-hant": "What 旗標與資料" },
  what: { en: "What", "zh-hans": "What 标志", "zh-hant": "What 旗標" },
  data: { en: "Data", "zh-hans": "数据", "zh-hant": "資料" },
  addField: { en: "Add field", "zh-hans": "添加字段", "zh-hant": "新增欄位" },
  removeField: { en: "Remove", "zh-hans": "移除", "zh-hant": "移除" },
  gtin: { en: "GTIN (14 digits)", "zh-hans": "GTIN（14 位）", "zh-hant": "GTIN（14 位）" },
  serial: { en: "Serial number", "zh-hans": "序列号", "zh-hant": "序號" },
  batch: { en: "Batch / lot", "zh-hans": "批号", "zh-hant": "批號" },
  traceCode: { en: "20-digit drug trace code", "zh-hans": "20 位药品追溯码", "zh-hant": "20 位藥品追溯碼" },
  ptiQuantity: { en: "Item count (AI 37)", "zh-hans": "件数（AI 37）", "zh-hant": "件數（AI 37）" },
  dpmPreset: { en: "DPM preset", "zh-hans": "DPM 预设", "zh-hant": "DPM 預設" },
  content: { en: "Content", "zh-hans": "编码内容", "zh-hant": "編碼內容" },
  catalogTitle: { en: "GS1 AI dictionary update", "zh-hans": "GS1 AI 字典更新", "zh-hant": "GS1 AI 字典更新" },
  catalogDesc: {
    en: "Import a newer AI dictionary snapshot (JSON) without reinstalling. Every entry is validated atomically before it is applied; invalid files change nothing.",
    "zh-hans": "导入更新版 GS1 AI 字典快照（JSON），无需重装程序。所有条目先整体校验后再生效，任何错误都不会改动当前字典。",
    "zh-hant": "匯入更新版 GS1 AI 字典快照（JSON），無需重新安裝。所有條目先整體校驗後才生效，任何錯誤都不會改動目前字典。",
  },
  bundledFmt: {
    en: "Bundled catalog: {source} · {entries} AIs",
    "zh-hans": "内置字典：{source} · {entries} 条 AI",
    "zh-hant": "內建字典：{source} · {entries} 條 AI",
  },
  overlayActiveFmt: {
    en: "Custom overlay active: version {version} · {entries} entries · fingerprint {fingerprint}",
    "zh-hans": "已启用自定义字典：版本 {version} · {entries} 条 · 指纹 {fingerprint}",
    "zh-hant": "已啟用自訂字典：版本 {version} · {entries} 條 · 指紋 {fingerprint}",
  },
  overlayInactive: {
    en: "Custom overlay: not active (using bundled catalog).",
    "zh-hans": "自定义字典：未启用（正在使用内置字典）。",
    "zh-hant": "自訂字典：未啟用（正在使用內建字典）。",
  },
  importFile: { en: "Choose JSON file", "zh-hans": "选择 JSON 文件", "zh-hant": "選擇 JSON 檔" },
  importPaste: { en: "…or paste the update JSON here", "zh-hans": "……也可以直接粘贴更新 JSON", "zh-hant": "……也可以直接貼上更新 JSON" },
  validateApply: { en: "Validate & apply", "zh-hans": "校验并应用", "zh-hant": "校驗並套用" },
  resetCatalog: { en: "Restore bundled catalog", "zh-hans": "恢复内置字典", "zh-hant": "還原內建字典" },
  exportTemplate: { en: "Download template", "zh-hans": "下载模板", "zh-hant": "下載範本" },
  catalogAppliedFmt: { en: "Applied {entries} AI entries (version {version}).", "zh-hans": "已应用 {entries} 条 AI 条目（版本 {version}）。", "zh-hant": "已套用 {entries} 條 AI 條目（版本 {version}）。" },
  catalogResetDone: { en: "Bundled AI catalog restored.", "zh-hans": "已恢复内置 AI 字典。", "zh-hant": "已還原內建 AI 字典。" },
  catalogNotes: { en: "Validation notes", "zh-hans": "校验说明", "zh-hant": "校驗說明" },
  pComposite: { en: "GS1 Composite", "zh-hans": "GS1 组合码", "zh-hant": "GS1 組合碼" },
  pHibcLic: { en: "HIBC LIC", "zh-hans": "HIBC 医疗标签码", "zh-hant": "HIBC 醫療標籤碼" },
  pHibcPas: { en: "HIBC PAS", "zh-hans": "HIBC 医务应用码", "zh-hant": "HIBC 醫務應用碼" },
  pEuFmd: { en: "EU FMD", "zh-hans": "欧盟 FMD 药品码", "zh-hant": "歐盟 FMD 藥品碼" },
  pCnTrace: { en: "China drug trace", "zh-hans": "中国药品追溯码", "zh-hant": "中國藥品追溯碼" },
  pPti: { en: "PTI produce", "zh-hans": "PTI 农产品追溯", "zh-hant": "PTI 農產品追溯" },
  pDpm: { en: "DPM presets", "zh-hans": "DPM 小尺寸预设", "zh-hant": "DPM 小尺寸預設" },
  gs1Checkbox: { en: "GS1 element string", "zh-hans": "GS1 元素串", "zh-hant": "GS1 元素串" },
  dpmmFmt: { en: "Label density: {dpmm} dots/mm", "zh-hans": "当前标签密度：{dpmm} 点/毫米", "zh-hant": "目前標籤密度：{dpmm} 點/毫米" },
} satisfies Record<string, Tri>;

export type IndustryStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === "zh-hans" ? entry["zh-hans"] : locale === "zh-hant" ? entry["zh-hant"] : entry.en;

export function industryStrings(locale: string): IndustryStrings {
  const out = {} as IndustryStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}