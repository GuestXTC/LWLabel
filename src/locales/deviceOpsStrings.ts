/**
 * Strings for the device operations panel (en / 简 / 繁).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  open: { en: 'Device ops', 'zh-hans': '设备运维', 'zh-hant': '裝置維運' },
  title: { en: 'Consumables and device health', 'zh-hans': '耗材与设备健康', 'zh-hant': '耗材與裝置健康' },
  printed: { en: 'Labels printed', 'zh-hans': '累计打印', 'zh-hant': '累計列印' },
  fromLog: { en: 'From local print log', 'zh-hans': '取自本地打印日志', 'zh-hant': '取自本地列印日誌' },
  labelsRemaining: { en: 'Labels left on roll', 'zh-hans': '标签卷余量', 'zh-hant': '標籤卷餘量' },
  ribbonRemaining: { en: 'Ribbon left', 'zh-hans': '碳带余量', 'zh-hant': '碳帶餘量' },
  headLife: { en: 'Printhead life', 'zh-hans': '打印头寿命', 'zh-hant': '列印頭壽命' },
  headRemaining: { en: 'labels left', 'zh-hans': '张剩余', 'zh-hant': '張剩餘' },
  costPerLabel: { en: 'Cost per label', 'zh-hans': '单张成本', 'zh-hant': '單張成本' },
  totalCost: { en: 'Total cost', 'zh-hans': '累计成本', 'zh-hant': '累計成本' },
  profile: { en: 'Consumable profile', 'zh-hans': '耗材档案', 'zh-hant': '耗材檔案' },
  labelRollCount: { en: 'Labels per roll', 'zh-hans': '每卷张数', 'zh-hant': '每卷張數' },
  labelRollCost: { en: 'Cost per label roll', 'zh-hans': '每卷标签成本', 'zh-hant': '每卷標籤成本' },
  ribbonLengthM: { en: 'Ribbon length (m)', 'zh-hans': '碳带长度（米）', 'zh-hant': '碳帶長度（公尺）' },
  ribbonCost: { en: 'Cost per ribbon', 'zh-hans': '每卷碳带成本', 'zh-hant': '每卷碳帶成本' },
  pitchMm: { en: 'Ribbon mm per label', 'zh-hans': '每张耗带（毫米）', 'zh-hant': '每張耗帶（毫米）' },
  headLifeLabels: { en: 'Printhead rated life (labels)', 'zh-hans': '打印头额定寿命（张）', 'zh-hant': '列印頭額定壽命（張）' },
  baseline: { en: 'Baseline count', 'zh-hans': '起始计数', 'zh-hant': '起始計數' },
  currency: { en: 'Currency', 'zh-hans': '币种', 'zh-hant': '幣種' },
  save: { en: 'Save profile', 'zh-hans': '保存档案', 'zh-hant': '儲存檔案' },
  saved: { en: 'Saved', 'zh-hans': '已保存', 'zh-hant': '已儲存' },
  remote: { en: 'Remote printer status', 'zh-hans': '远程状态', 'zh-hant': '遠端狀態' },
  remoteQuery: { en: 'Query printer', 'zh-hans': '查询打印机', 'zh-hant': '查詢印表機' },
  remoteUnavailable: { en: 'Set a printer target first.', 'zh-hans': '请先配置打印目标。', 'zh-hant': '請先設定列印目標。' },
  odometer: { en: 'Printer odometer', 'zh-hans': '打印机累计计数', 'zh-hant': '印表機累計計數' },
  printheadReading: { en: 'Printhead reading', 'zh-hans': '打印头读数', 'zh-hant': '列印頭讀數' },
  alerts: { en: 'Maintenance alerts', 'zh-hans': '维护提醒', 'zh-hant': '維護提醒' },
  maintenanceInfo: { en: 'Maintenance info', 'zh-hans': '维护信息', 'zh-hant': '維護資訊' },
  none: { en: 'None', 'zh-hans': '无', 'zh-hant': '無' },
  queue: { en: 'Local queue and recent jobs', 'zh-hans': '本地队列与最近作业', 'zh-hant': '本機佇列與最近作業' },
  queueEmpty: { en: 'Queue is idle.', 'zh-hans': '队列空闲。', 'zh-hant': '佇列閒置。' },
  recentJobs: { en: 'Recent jobs', 'zh-hans': '最近作业', 'zh-hant': '最近作業' },
  noJobs: { en: 'No recent jobs.', 'zh-hans': '暂无打印记录。', 'zh-hant': '暫無列印記錄。' },
  raw: { en: 'Raw reply', 'zh-hans': '原始回复', 'zh-hant': '原始回覆' },
} satisfies Record<string, Tri>;

export type DeviceOpsStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function deviceOpsStrings(locale: string): DeviceOpsStrings {
  const out = {} as DeviceOpsStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}