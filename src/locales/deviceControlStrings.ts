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
} satisfies Record<string, Tri>;

export type DeviceControlStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function deviceControlStrings(locale: string): DeviceControlStrings {
  const out = {} as DeviceControlStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}