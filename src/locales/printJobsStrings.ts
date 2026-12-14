/**
 * Labels of the print-log panel. Kept out of `chrome.ts` (a flat 40-language
 * contract) until v0.12 folds the panel dictionaries in; anything but the three
 * languages below falls back to English.
 */
export interface PrintJobsStrings {
  title: string;
  subtitle: string;
  all: string;
  sent: string;
  failed: string;
  queued: string;
  status: string;
  printer: string;
  channel: string;
  template: string;
  operator: string;
  at: string;
  source: string;
  local: string;
  server: string;
  payload: string;
  error: string;
  copies: string;
  data: string;
  detail: string;
  reprint: string;
  reprintOfFmt: string;
  reprintNoPayload: string;
  localNoPayload: string;
  loading: string;
  empty: string;
  refresh: string;
  importLocal: string;
  importedFmt: string;
  exportCsv: string;
  close: string;
  noServer: string;
  unauthorized: string;
  unreachable: string;
  reprintDoneFmt: string;
  select: string;
  selectAll: string;
  clearSelection: string;
  selectedFmt: string;
  bulkReprint: string;
  bulkDoneFmt: string;
  bulkBlockedFmt: string;
}

const en: PrintJobsStrings = {
  title: "Print log",
  subtitle: "Every send from this machine and from the server; a failed one can be sent again.",
  all: "All statuses",
  sent: "Sent",
  failed: "Failed",
  queued: "Queued",
  status: "Status",
  printer: "Printer",
  channel: "Channel",
  template: "Template",
  operator: "Operator",
  at: "Time",
  source: "Source",
  local: "This machine",
  server: "Server",
  payload: "Payload",
  error: "Error",
  copies: "Copies",
  data: "Data snapshot",
  detail: "Detail",
  reprint: "Reprint",
  reprintOfFmt: "reprint of {id}",
  reprintNoPayload: "This job has no printable payload; reprint from the source that produced it.",
  localNoPayload: "A local record keeps no payload, so it cannot be reprinted here.",
  loading: "Loading…",
  empty: "No print records yet.",
  refresh: "Refresh",
  importLocal: "Copy local records in",
  importedFmt: "Imported {imported}, skipped {skipped}",
  exportCsv: "Export CSV",
  close: "Close",
  noServer: "No server connected; showing this machine's records only.",
  unauthorized: "The server rejected the token; set it in printer settings.",
  unreachable: "The server is out of reach; showing this machine's records only.",
  reprintDoneFmt: "Reprinted as job {id}",
  select: "Select",
  selectAll: "Select all",
  clearSelection: "Clear selection",
  selectedFmt: "{n} selected",
  bulkReprint: "Reprint selected",
  bulkDoneFmt: "Reprinted {done} jobs",
  bulkBlockedFmt: "{blocked} selected rows cannot be reprinted",
};

const zhHans: PrintJobsStrings = {
  title: "打印记录",
  subtitle: "本机与服务端的每一次打印都在这里；失败的可以直接重打。",
  all: "全部状态",
  sent: "已发送",
  failed: "失败",
  queued: "排队中",
  status: "状态",
  printer: "打印机",
  channel: "通道",
  template: "模板",
  operator: "操作员",
  at: "时间",
  source: "来源",
  local: "本机",
  server: "服务端",
  payload: "载荷",
  error: "错误",
  copies: "份数",
  data: "数据快照",
  detail: "详情",
  reprint: "重打",
  reprintOfFmt: "重打自 {id}",
  reprintNoPayload: "这条任务没有可打印的载荷，请从产生它的来源重打。",
  localNoPayload: "本机记录不含载荷，无法在这里重打。",
  loading: "加载中…",
  empty: "暂无打印记录。",
  refresh: "刷新",
  importLocal: "回填本机记录",
  importedFmt: "已回填 {imported} 条，跳过 {skipped} 条",
  exportCsv: "导出 CSV",
  close: "关闭",
  noServer: "未连接服务器，只显示本机记录。",
  unauthorized: "服务器拒绝了令牌，请在打印机设置中填写。",
  unreachable: "连不上服务器，只显示本机记录。",
  reprintDoneFmt: "已重打为任务 {id}",
  select: "选择",
  selectAll: "全选",
  clearSelection: "清除选择",
  selectedFmt: "已选 {n} 项",
  bulkReprint: "重打所选",
  bulkDoneFmt: "已重打 {done} 条任务",
  bulkBlockedFmt: "有 {blocked} 项无法重打",
};

const zhHant: PrintJobsStrings = {
  title: "列印記錄",
  subtitle: "本機與伺服器的每一次列印都在這裡；失敗的可以直接重印。",
  all: "全部狀態",
  sent: "已傳送",
  failed: "失敗",
  queued: "排隊中",
  status: "狀態",
  printer: "印表機",
  channel: "通道",
  template: "範本",
  operator: "操作員",
  at: "時間",
  source: "來源",
  local: "本機",
  server: "伺服器",
  payload: "載荷",
  error: "錯誤",
  copies: "份數",
  data: "資料快照",
  detail: "詳情",
  reprint: "重印",
  reprintOfFmt: "重印自 {id}",
  reprintNoPayload: "這筆任務沒有可列印的載荷，請從產生它的來源重印。",
  localNoPayload: "本機記錄不含載荷，無法在這裡重印。",
  loading: "載入中…",
  empty: "尚無列印記錄。",
  refresh: "重新整理",
  importLocal: "回填本機記錄",
  importedFmt: "已回填 {imported} 筆，略過 {skipped} 筆",
  exportCsv: "匯出 CSV",
  close: "關閉",
  noServer: "未連線伺服器，只顯示本機記錄。",
  unauthorized: "伺服器拒絕了權杖，請在印表機設定中填寫。",
  unreachable: "連不上伺服器，只顯示本機記錄。",
  reprintDoneFmt: "已重印為任務 {id}",
  select: "選擇",
  selectAll: "全選",
  clearSelection: "清除選擇",
  selectedFmt: "已選 {n} 項",
  bulkReprint: "重印所選",
  bulkDoneFmt: "已重印 {done} 筆任務",
  bulkBlockedFmt: "有 {blocked} 項無法重印",
};

export function printJobsStringsFor(locale: string): PrintJobsStrings {
  if (locale === "zh-hans") return zhHans;
  if (locale === "zh-hant") return zhHant;
  return en;
}
