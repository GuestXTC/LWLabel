/**
 * Strings for RFID encoding and cutter / peel-off controls (en / 简 / 繁).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  rfidHeading: { en: 'Tag encoding (^RF)', 'zh-hans': '标签写入（^RF）', 'zh-hant': '標籤寫入（^RF）' },
  rfidEnable: { en: 'Encode tag data on every label', 'zh-hans': '每张标签写入 RFID 数据', 'zh-hant': '每張標籤寫入 RFID 資料' },
  rfidHint: {
    en: 'Sends ^RF with the data field followed by ^FD and ^FS. Data may reference variables as «name».',
    'zh-hans': '生成 ^RF 及紧随的 ^FD 数据与 ^FS；数据中可用变量「名称」。',
    'zh-hant': '產生 ^RF 及緊隨的 ^FD 資料與 ^FS；資料中可用變數「名稱」。',
  },
  rfidOperation: { en: 'Operation', 'zh-hans': '操作', 'zh-hant': '操作' },
  rfidOpW: { en: 'Write (W)', 'zh-hans': '写入（W）', 'zh-hant': '寫入（W）' },
  rfidOpL: { en: 'Write and lock (L)', 'zh-hans': '写入并锁定（L）', 'zh-hant': '寫入並鎖定（L）' },
  rfidFormat: { en: 'Data format', 'zh-hans': '数据格式', 'zh-hant': '資料格式' },
  rfidFormatH: { en: 'Hex (H)', 'zh-hans': '十六进制（H）', 'zh-hant': '十六進位（H）' },
  rfidFormatA: { en: 'ASCII (A)', 'zh-hans': 'ASCII（A）', 'zh-hant': 'ASCII（A）' },
  rfidFormatE: { en: 'EPC (E)', 'zh-hans': 'EPC（E）', 'zh-hant': 'EPC（E）' },
  rfidBank: { en: 'Memory bank', 'zh-hans': '存储区', 'zh-hant': '儲存區' },
  bankE: { en: 'EPC (auto PC)', 'zh-hans': 'EPC（自动 PC）', 'zh-hant': 'EPC（自動 PC）' },
  bankA: { en: 'EPC', 'zh-hans': 'EPC', 'zh-hant': 'EPC' },
  bank0: { en: 'Reserved', 'zh-hans': '保留区', 'zh-hant': '保留區' },
  bank1: { en: 'EPC', 'zh-hans': 'EPC', 'zh-hant': 'EPC' },
  bank2: { en: 'TID', 'zh-hans': 'TID', 'zh-hant': 'TID' },
  bank3: { en: 'User', 'zh-hans': '用户区', 'zh-hant': '使用者區' },
  rfidBlock: { en: 'Starting block', 'zh-hans': '起始块', 'zh-hant': '起始塊' },
  rfidLength: { en: 'Byte count', 'zh-hans': '字节数', 'zh-hant': '位元組數' },
  rfidData: { en: 'Data', 'zh-hans': '写入数据', 'zh-hant': '寫入資料' },
  rfidDataPlaceholder: { en: 'e.g. 00112233 or «epc»', 'zh-hans': '如 00112233 或 «epc»', 'zh-hant': '如 00112233 或 «epc»' },
  rfidPreview: { en: 'Generated command', 'zh-hans': '生成指令', 'zh-hant': '產生指令' },
  cutterHeading: { en: 'Cutter and peel-off control', 'zh-hans': '切刀与剥离控制', 'zh-hant': '切刀與剝離控制' },
  prepeel: { en: 'Prepeel the next label (^MM mode, Y)', 'zh-hans': '预剥离下一张（^MM 模式, Y）', 'zh-hant': '預剝離下一張（^MM 模式, Y）' },
  prepeelHint: {
    en: 'Requires a peel-off mode (V) and hardware with a dispenser. The next label is presented before printing.',
    'zh-hans': '需选择剥离模式（V）并配备剥离器；打印前先把下一张标签预先剥离到取标位。',
    'zh-hant': '需選擇剝離模式（V）並配備剝離器；列印前先把下一張標籤預先剝離到取標位。',
  },
  cutAfterVoid: { en: 'Cut after voided RFID label (^PQ …, Y)', 'zh-hans': 'RFID 作废后切刀切离（^PQ …, Y）', 'zh-hant': 'RFID 作廢後切刀切離（^PQ …, Y）' },
  cutAfterVoidHint: {
    en: 'In cutter mode (D), a label whose RFID write failed is cut away and reprinted when set to Yes.',
    'zh-hans': '切刀模式（D）下，RFID 写入失败的标签会被切离并按设定重打（设为 Y 时由打印机切离作废标签）。',
    'zh-hant': '切刀模式（D）下，RFID 寫入失敗的標籤會被切離並依設定重打（設為 Y 時由印表機切離作廢標籤）。',
  },
  cutterHint: {
    en: 'Mode T = tear, V = peel, D = cutter, K = kiosk. Set the print mode above before enabling these options.',
    'zh-hans': '模式 T=撕纸、V=剥离、D=切刀、K=自助；请先在上方选择打印模式再勾选。',
    'zh-hant': '模式 T=撕紙、V=剝離、D=切刀、K=自助；請先在上方選擇列印模式再勾選。',
  },
  capCutterOff: {
    en: 'This printer profile does not declare a cutter. Cut mode and cut-after-void are disabled for safety.',
    'zh-hans': '当前打印机档案未声明切刀能力，切刀模式与作废切离已停用，避免损坏设备。',
    'zh-hant': '目前印表機檔案未宣告切刀能力，切刀模式與作廢切離已停用，避免損壞裝置。',
  },
  capPeelerOff: {
    en: 'This printer profile does not declare a peel-off unit. Prepeel is disabled.',
    'zh-hans': '当前打印机档案未声明剥离器能力，预剥离已停用。',
    'zh-hant': '目前印表機檔案未宣告剝離器能力，預剝離已停用。',
  },
  capRfidOff: {
    en: 'This printer profile does not declare RFID encoding. Tag settings stay visible for reference but cannot be edited for this device.',
    'zh-hans': '当前打印机档案未声明 RFID 编码能力；标签写入设置仅作参考，已锁定编辑。',
    'zh-hant': '目前印表機檔案未宣告 RFID 編碼能力；標籤寫入設定僅供參考，已鎖定編輯。',
  },
  fontAliasName: {
    en: 'Printer font alias (^CW)',
    'zh-hans': '打印机字体别名（^CW）',
    'zh-hant': '印表機字型別名（^CW）',
  },
  fontAliasNone: {
    en: 'No alias',
    'zh-hans': '不设别名',
    'zh-hant': '不設別名',
  },
  fontAliasHint: {
    en: 'Lets ^A<alias> fields call this downloaded font; use a slot no resident font occupies.',
    'zh-hans': '让 ^A<别名> 字段直接调用这款已下载字体；请避开打印机原有字体占用的槽位。',
    'zh-hant': '讓 ^A<別名> 欄位直接呼叫這款已下載字型；請避開印表機原有字型佔用的槽位。',
  },
  bitmapCompression: {
    en: 'Compress bitmaps on the wire (:Z64:)',
    'zh-hans': '传输时压缩位图（:Z64:）',
    'zh-hant': '傳輸時壓縮點陣圖（:Z64:）',
  },
  bitmapCompressionHint: {
    en: 'Converts inline ^GFA hex into Zebra zlib+base64 before sending to the local print queue. Saved ZPL and previews stay unchanged; use only with printers that support :Z64:.',
    'zh-hans': '发送到本机打印队列前，把内联 ^GFA 十六进制转为 Zebra zlib+base64 压缩格式；保存的 ZPL 与预览保持不变，仅用于支持 :Z64: 的打印机。',
    'zh-hant': '傳送至本機列印佇列前，把內嵌 ^GFA 十六進位轉為 Zebra zlib+base64 壓縮格式；儲存的 ZPL 與預覽保持不變，僅用於支援 :Z64: 的印表機。',
  },
  langProbeTitle: {
    en: 'Language probe',
    'zh-hans': '语言探测',
    'zh-hant': '語言探測',
  },
  langProbeZpl: {
    en: 'answered as ZPL (~HI)',
    'zh-hans': '应答为 ZPL（~HI）',
    'zh-hant': '應答為 ZPL（~HI）',
  },
  langProbeTspl: {
    en: 'answered as TSPL (~!T)',
    'zh-hans': '应答为 TSPL（~!T）',
    'zh-hant': '應答為 TSPL（~!T）',
  },
  langProbeUnknown: {
    en: 'no clear ZPL/TSPL identification reply',
    'zh-hans': '未获得明确的 ZPL/TSPL 识别应答',
    'zh-hant': '未獲得明確的 ZPL/TSPL 識別應答',
  },
} satisfies Record<string, Tri>;

export type DeviceControlStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function deviceControlStrings(locale: string): DeviceControlStrings {
  const out = {} as DeviceControlStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}