interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  contrastWarning: {
    en: 'Barcode on a dark/printable background: black bars will merge into the background. Keep a white background behind the symbol (no inverse barcode).',
    'zh-hans': '条码位于深色/会打印的背景上：黑色条空会与背景融在一起，影响识读。请为条码保留白底（不支持反白条码）。',
    'zh-hant': '條碼位於深色/會列印的背景上：黑色條空會與背景融在一起，影響識讀。請為條碼保留白底（不支援反白條碼）。',
  },
  hriStandalone: { en: 'Independent HRI font (separate text)', 'zh-hans': '使用独立 HRI 字体（独立文本）', 'zh-hant': '使用獨立 HRI 字體（獨立文字）' },
  hriRaw: { en: 'Show raw content value', 'zh-hans': '显示原始值（不按编码值）', 'zh-hant': '顯示原始值（不按編碼值）' },
  hriShowCheck: { en: 'Show check digit in HRI', 'zh-hans': 'HRI 显示校验位', 'zh-hant': 'HRI 顯示校驗位' },
  hriFontHeight: { en: 'HRI font height (dots)', 'zh-hans': 'HRI 字体高度（点）', 'zh-hant': 'HRI 字體高度（點）' },
  eciUtf8: { en: 'Chinese ECI (UTF-8)', 'zh-hans': '中文 ECI（UTF-8）', 'zh-hant': '中文 ECI（UTF-8）' },
  eciUtf8Hint: {
    en: 'Explicitly sets ^CI28 UTF-8 for this symbol so Chinese payloads carry a UTF-8 ECI; uncheck to encode with the printer default and restore UTF-8 afterwards.',
    'zh-hans': '为该条码显式设置 ^CI28 UTF-8，使中文内容携带 UTF-8 ECI；取消勾选则按打印机默认代码页编码，打印后恢复 UTF-8。',
    'zh-hant': '為該條碼顯式設定 ^CI28 UTF-8，使中文內容攜帶 UTF-8 ECI；取消勾選則依印表機預設碼頁編碼，列印後恢復 UTF-8。',
  },
  normalizeItf14: { en: 'Normalize to ITF-14', 'zh-hans': '一键规范为 ITF-14', 'zh-hant': '一鍵規範為 ITF-14' },
  itf14Hint: {
    en: 'Pads GTIN-8/12/13 to 14 digits, strips separators and recomputes the GS1 check digit.',
    'zh-hans': '自动去除分隔符、补齐 14 位并重算 GS1 校验位（支持 8/12/13/14 位 GTIN）。',
    'zh-hant': '自動去除分隔符、補齊 14 位並重算 GS1 校驗位（支援 8/12/13/14 位 GTIN）。',
  },
  itf14Invalid: {
    en: 'Enter 8, 12, 13 or 14 digits to normalize.',
    'zh-hans': '请输入 8/12/13/14 位数字后再规范。',
    'zh-hant': '請輸入 8/12/13/14 位數字後再規範。',
  },
  itf14Valid: { en: 'Valid ITF-14', 'zh-hans': 'ITF-14 有效', 'zh-hant': 'ITF-14 有效' },
  code39FullAscii: { en: 'Extended Code 39 (Full ASCII)', 'zh-hans': 'Code 39 扩展模式（Full ASCII）', 'zh-hant': 'Code 39 擴充模式（Full ASCII）' },
  code39FullAsciiHint: {
    en: 'Encodes ASCII 0-127 automatically (lower-case, punctuation and control characters use Code 39 escape pairs). HRI still shows the readable text.',
    'zh-hans': '自动把 ASCII 0-127 转义为 Code 39 双字符组合（小写、标点和控制字符均可编码），HRI 仍显示可读原文。',
    'zh-hant': '自動把 ASCII 0-127 轉義為 Code 39 雙字元組合（小寫、標點與控制字元皆可編碼），HRI 仍顯示可讀原文。',
  },
  code39ShowStartStop: {
    en: 'Show start/stop asterisks in HRI',
    'zh-hans': 'HRI 中显示起止星号',
    'zh-hant': 'HRI 中顯示起止星號',
  },
  qrMask: { en: 'QR mask pattern', 'zh-hans': 'QR 掩码模式', 'zh-hant': 'QR 遮罩模式' },
  qrMaskAuto: { en: 'Auto', 'zh-hans': '自动', 'zh-hant': '自動' },
  qrMaskHint: {
    en: 'Manual mask 0-7 applies to the preview and rotated GFA output; plain ^BQ lets the printer choose automatically.',
    'zh-hans': '掩码 0–7 作用于预览与旋转 ^GFA 输出；未旋转的 ^BQ 由打印机自动选择掩码。',
    'zh-hant': '遮罩 0–7 作用於預覽與旋轉 ^GFA 輸出；未旋轉的 ^BQ 由印表機自動選擇遮罩。',
  },
} satisfies Record<string, Tri>;

export type BarcodeStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function barcodeStrings(locale: string): BarcodeStrings {
  const out = {} as BarcodeStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}