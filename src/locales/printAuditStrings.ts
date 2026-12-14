/**
 * Strings for the print audit dialog and the print-way labels around it
 * (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Print log', 'zh-hans': '打印日志', 'zh-hant': '列印日誌' },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  summaryFmt: { en: '{t} entries, {f} failed', 'zh-hans': '共 {t} 条，失败 {f} 条', 'zh-hant': '共 {t} 筆，失敗 {f} 筆' },
  refresh: { en: 'Refresh', 'zh-hans': '刷新', 'zh-hant': '重新整理' },
  exportCsv: { en: 'Export CSV', 'zh-hans': '导出 CSV', 'zh-hant': '匯出 CSV' },
  clear: { en: 'Clear', 'zh-hans': '清空', 'zh-hant': '清空' },
  empty: {
    en: 'No records yet. Every send, batch included, leaves one line here.',
    'zh-hans': '暂无记录。每次发送（含批量）都会在这里留一行。',
    'zh-hant': '尚無記錄。每次傳送（含批次）都會在這裡留一筆。',
  },
  confirmClear: {
    en: 'Clear the print log and every stored failed payload? This cannot be undone.',
    'zh-hans': '清空打印日志和所有留存的失败件？此操作不可撤销。',
    'zh-hant': '清空列印日誌和所有留存的失敗件？此操作無法復原。',
  },
  exported: { en: 'Exported', 'zh-hans': '已导出', 'zh-hant': '已匯出' },
  exportFailed: { en: 'Export failed', 'zh-hans': '导出失败', 'zh-hant': '匯出失敗' },
  cleared: { en: 'Cleared', 'zh-hans': '已清空', 'zh-hant': '已清空' },
  resend: { en: 'Resend', 'zh-hans': '重发', 'zh-hant': '重送' },
  resending: { en: 'Resending…', 'zh-hans': '重发中', 'zh-hant': '重送中' },
  resent: { en: 'Resent', 'zh-hans': '已重发', 'zh-hant': '已重送' },
  resendFailedFmt: { en: 'Resend failed: {e}', 'zh-hans': '重发失败：{e}', 'zh-hant': '重送失敗：{e}' },
  networkOnly: {
    en: 'Resending works for network targets only',
    'zh-hans': '仅支持网络通道重发',
    'zh-hant': '僅支援網路通道重送',
  },
  resultSent: { en: 'Sent', 'zh-hans': '成功', 'zh-hant': '成功' },
  resultRefused: { en: 'Port refused', 'zh-hans': '端口拒绝', 'zh-hant': '連接埠拒絕' },
  resultUnreachable: { en: 'Unreachable', 'zh-hans': '不可达', 'zh-hant': '無法連線' },
  resultError: { en: 'Send failed', 'zh-hans': '发送失败', 'zh-hant': '傳送失敗' },
  attemptsFmt: { en: '{n} attempts', 'zh-hans': '{n} 次', 'zh-hant': '{n} 次' },
  copiesFmt: { en: '×{n} copies', 'zh-hans': '×{n} 份', 'zh-hant': '×{n} 份' },
  noFile: { en: 'Unsaved design', 'zh-hans': '未保存设计', 'zh-hant': '未儲存設計' },
  noPath: { en: 'Not saved to disk', 'zh-hans': '未保存到文件', 'zh-hant': '未儲存到檔案' },
  colCopies: { en: 'Copies', 'zh-hans': '打印个数', 'zh-hant': '列印個數' },
  cmdSetZpl: { en: 'Command set: ZPL', 'zh-hans': '指令集：ZPL', 'zh-hant': '指令集：ZPL' },
  cmdSetTspl: {
    en: 'Command set: TSPL (raw image via Spooler)',
    'zh-hans': '指令集：TSPL（图像直发，走 Spooler RAW）',
    'zh-hant': '指令集：TSPL（影像直送，走 Spooler RAW）',
  },
  printedToSystem: {
    en: 'Handed to the system — pick this printer in the print dialog',
    'zh-hans': '已交给系统打印，请在打印对话框中选择该打印机',
    'zh-hant': '已交給系統列印，請在列印對話框選擇該印表機',
  },
  sentViaTspl: {
    en: 'Sent over TSPL, no print dialog needed',
    'zh-hans': '已用 TSPL 直发，无需打印对话框',
    'zh-hant': '已用 TSPL 直送，無需列印對話框',
  },
  groupPrinters: { en: 'Label printers', 'zh-hans': '标签打印机', 'zh-hant': '標籤印表機' },
  groupOthers: { en: 'Other', 'zh-hans': '其它', 'zh-hant': '其它' },
} satisfies Record<string, Tri>;

export type PrintAuditStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function printAuditStrings(locale: string): PrintAuditStrings {
  const out = {} as PrintAuditStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
