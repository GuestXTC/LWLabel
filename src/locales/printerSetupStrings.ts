/**
 * Strings for the first-run printer setup wizard. en / 简 / 繁 with English
 * fallback, same precedent as welcomeStrings.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Quick printer setup', 'zh-hans': '打印机快速设置', 'zh-hant': '印表機快速設定' },
  subtitle: {
    en: 'Pick a printer and a label size, then print a test page to confirm it feeds paper correctly.',
    'zh-hans': '选好打印机和标签纸，打印一张测试页确认出纸正常。',
    'zh-hant': '選好印表機與標籤紙，列印一張測試頁確認出紙正常。',
  },
  printerHeading: { en: '1 · Choose a printer', 'zh-hans': '1 · 选择打印机', 'zh-hant': '1 · 選擇印表機' },
  printerHint: {
    en: 'Local print queues are detected automatically. Printer missing? Check its power and USB cable, then rescan.',
    'zh-hans': '已自动检测本机打印队列；找不到打印机时，请检查电源与 USB 连接后重新检测。',
    'zh-hant': '已自動偵測本機列印佇列；找不到印表機時，請檢查電源與 USB 連線後重新偵測。',
  },
  refresh: { en: 'Rescan', 'zh-hans': '重新检测', 'zh-hant': '重新偵測' },
  detecting: { en: 'Scanning…', 'zh-hans': '正在检测…', 'zh-hant': '正在偵測…' },
  noPrinters: { en: 'No local printers found', 'zh-hans': '没有检测到本地打印机', 'zh-hant': '沒有偵測到本機印表機' },
  noPrintersHint: {
    en: 'Turn the printer on and connect it over USB. Once the system finishes installing the driver, click Rescan.',
    'zh-hans': '请打开打印机电源并连接 USB，等系统安装好驱动后点「重新检测」。',
    'zh-hant': '請開啟印表機電源並連接 USB，等系統安裝好驅動後點「重新偵測」。',
  },
  printerError: { en: 'Could not list printers: {detail}', 'zh-hans': '读取打印机列表失败：{detail}', 'zh-hant': '讀取印表機清單失敗：{detail}' },
  profileLabel: { en: 'Model preset', 'zh-hans': '机型预设', 'zh-hant': '機型預設' },
  profileAuto: { en: 'Auto-detect', 'zh-hans': '自动识别', 'zh-hant': '自動識別' },
  profileAutoOption: { en: 'Auto-detect (recommended)', 'zh-hans': '自动识别（推荐）', 'zh-hant': '自動識別（推薦）' },
  profileResolving: { en: 'Identifying…', 'zh-hans': '正在识别…', 'zh-hant': '正在識別…' },
  profileDetected: { en: 'Detected: {profile}', 'zh-hans': '已识别：{profile}', 'zh-hant': '已識別：{profile}' },
  profileNone: {
    en: 'No matching model — prints through the system queue (GDI).',
    'zh-hans': '未匹配到机型档案，将按通用系统打印（GDI）发送。',
    'zh-hant': '未匹配到機型檔案，將按通用系統列印（GDI）傳送。',
  },
  profileNoPrinter: { en: 'Select a printer to identify its model.', 'zh-hans': '选择打印机后自动识别机型。', 'zh-hant': '選擇印表機後自動識別機型。' },
  protocolTSPL: { en: 'TSPL label printer', 'zh-hans': 'TSPL 标签机', 'zh-hant': 'TSPL 標籤機' },
  protocolZPL: { en: 'ZPL label printer', 'zh-hans': 'ZPL 标签机', 'zh-hant': 'ZPL 標籤機' },
  protocolRaster: { en: 'System print (GDI)', 'zh-hans': '系统打印（GDI）', 'zh-hant': '系統列印（GDI）' },
  channelLabel: { en: 'Channel', 'zh-hans': '发送通道', 'zh-hant': '傳送通道' },
  channelAuto: { en: 'Auto', 'zh-hans': '自动', 'zh-hant': '自動' },
  channelNative: { en: 'Native', 'zh-hans': '原生', 'zh-hant': '原生' },
  channelRaw: { en: 'RAW', 'zh-hans': 'RAW', 'zh-hant': 'RAW' },
  channelGdi: { en: 'GDI', 'zh-hans': 'GDI', 'zh-hant': 'GDI' },
  paperHeading: { en: '2 · Label paper preset', 'zh-hans': '2 · 标签纸预设', 'zh-hant': '2 · 標籤紙預設' },
  paperHint: {
    en: 'Pick a common size — the test page prints at this size. You can also enter a custom width and height.',
    'zh-hans': '选择常用尺寸，测试页会按这个尺寸出纸；也可以手动填写宽高。',
    'zh-hant': '選擇常用尺寸，測試頁會按此尺寸出紙；也可以手動填寫寬高。',
  },
  width: { en: 'Width (mm)', 'zh-hans': '宽 (mm)', 'zh-hant': '寬 (mm)' },
  height: { en: 'Height (mm)', 'zh-hans': '高 (mm)', 'zh-hant': '高 (mm)' },
  customSize: { en: 'Custom', 'zh-hans': '自定义尺寸', 'zh-hant': '自訂尺寸' },
  invalidSize: {
    en: 'Width and height must be {min}–{max} mm.',
    'zh-hans': '宽高需在 {min}–{max} mm 之间。',
    'zh-hant': '寬高需在 {min}–{max} mm 之間。',
  },
  tooWide: {
    en: 'This printer prints up to {max} mm wide; a {width} mm label may be clipped.',
    'zh-hans': '该机型最大打印宽度 {max} mm，{width} mm 的标签可能被裁切。',
    'zh-hant': '此機型最大列印寬度 {max} mm，{width} mm 的標籤可能被裁切。',
  },
  testHeading: { en: '3 · Print a test page', 'zh-hans': '3 · 打印测试页', 'zh-hant': '3 · 列印測試頁' },
  testHint: {
    en: 'Sends the built-in diagnostic label to verify the connection, media size and density.',
    'zh-hans': '发送内置诊断标签，确认连接、纸张尺寸与浓度。',
    'zh-hant': '傳送內建診斷標籤，確認連線、紙張尺寸與濃度。',
  },
  printTest: { en: 'Print test page', 'zh-hans': '打印测试页', 'zh-hant': '列印測試頁' },
  printing: { en: 'Sending…', 'zh-hans': '正在发送…', 'zh-hant': '正在傳送…' },
  testSent: {
    en: 'Sent to {printer}. Check that a label came out clearly.',
    'zh-hans': '已发送到 {printer}，请查看出纸是否清晰。',
    'zh-hant': '已傳送到 {printer}，請查看出紙是否清晰。',
  },
  testError: { en: 'Send failed: {detail}', 'zh-hans': '发送失败：{detail}', 'zh-hant': '傳送失敗：{detail}' },
  testUnsupported: {
    en: 'This channel cannot print the test page — try another channel.',
    'zh-hans': '当前通道不支持测试页，请换一个发送通道。',
    'zh-hant': '目前通道不支援測試頁，請換一個傳送通道。',
  },
  applyPaper: {
    en: 'Create a blank label at this size when done',
    'zh-hans': '完成后按所选尺寸新建空白标签',
    'zh-hant': '完成後按所選尺寸新建空白標籤',
  },
  previewAlt: { en: 'Test page preview', 'zh-hans': '测试页预览', 'zh-hant': '測試頁預覽' },
  openSettings: { en: 'Open full printer settings', 'zh-hans': '打开完整打印设置', 'zh-hant': '開啟完整列印設定' },
  skip: { en: 'Later', 'zh-hans': '稍后再说', 'zh-hant': '稍後再說' },
  done: { en: 'Done', 'zh-hans': '完成', 'zh-hant': '完成' },
  doneAndStart: { en: 'Done, start designing', 'zh-hans': '完成，开始设计', 'zh-hant': '完成，開始設計' },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
} satisfies Record<string, Tri>;

export type PrinterSetupStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function printerSetupStrings(locale: string): PrinterSetupStrings {
  const out = {} as PrinterSetupStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
