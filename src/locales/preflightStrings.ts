/**
 * Labels of the pre-press check dialog. Kept out of `chrome.ts` (a flat
 * 40-language contract) until v0.12 folds the panel dictionaries in; anything
 * but the three languages below falls back to English.
 */
export interface PreflightStrings {
  title: string;
  subtitle: string;
  errors: string;
  warnings: string;
  empty: string;
  jump: string;
  close: string;
  blockedHint: string;
  warnHint: string;
  skipped: string;
  failed: string;
  checking: string;
  tagField: string;
  tagSize: string;
  tagOffLabel: string;
  tagBarcode: string;
  tagResolution: string;
  tagCapability: string;
  tagOther: string;
  continuePrint: string;
  fixFmt: string;
  fixing: string;
  fixedFmt: string;
  fixNone: string;
  fixRemaining: string;
  backToEdit: string;
  cancelPrint: string;
}

export const PREFLIGHT_STRINGS: Record<"en" | "zh-hans" | "zh-hant", PreflightStrings> = {
  en: {
    title: "Before printing",
    subtitle: "What the printer would get wrong with this design",
    errors: "Errors — printing is blocked",
    warnings: "Warnings — printing can go ahead",
    empty: "Nothing to report.",
    jump: "Show in canvas",
    close: "Close",
    blockedHint: "Fix the errors below, then print again.",
    warnHint: "Print again to send anyway.",
    skipped: "No server connected, so the pre-press check was skipped.",
    failed: "The server could not answer the pre-press check.",
    checking: "Checking the design…",
    tagField: "Field",
    tagSize: "Size",
    tagOffLabel: "Off the label",
    tagBarcode: "Barcode",
    tagResolution: "Resolution",
    tagCapability: "Capability",
    tagOther: "Other",
    continuePrint: "Continue printing",
    fixFmt: "Auto-fix {n}",
    fixing: "Fixing…",
    fixedFmt: "Moved {n} object(s) back inside the label.",
    fixNone: "Nothing can be fixed automatically.",
    fixRemaining: "Remaining issues need a manual edit.",
    backToEdit: "Back to edit",
    cancelPrint: "Cancel print",
  },
  "zh-hans": {
    title: "打印前校验",
    subtitle: "这份设计送到打印机会出的问题",
    errors: "错误 — 已阻断打印",
    warnings: "警告 — 可以继续打印",
    empty: "没有发现问题。",
    jump: "在画布中定位",
    close: "关闭",
    blockedHint: "先修正下列错误，再重新打印。",
    warnHint: "再次打印即可继续发送。",
    skipped: "未连接服务端，已跳过打印前校验。",
    failed: "服务端未能完成校验。",
    checking: "正在校验设计…",
    tagField: "字段",
    tagSize: "尺寸",
    tagOffLabel: "越界",
    tagBarcode: "条码",
    tagResolution: "分辨率",
    tagCapability: "能力",
    tagOther: "其它",
    continuePrint: "继续打印",
    fixFmt: "一键修复 {n} 项",
    fixing: "正在修复…",
    fixedFmt: "已把 {n} 个对象移回标签内。",
    fixNone: "没有可自动修复的问题。",
    fixRemaining: "剩余问题需要手动修改。",
    backToEdit: "返回修改",
    cancelPrint: "取消打印",
  },
  "zh-hant": {
    title: "列印前檢查",
    subtitle: "這份設計送到印表機會出的問題",
    errors: "錯誤 — 已阻擋列印",
    warnings: "警告 — 可以繼續列印",
    empty: "沒有發現問題。",
    jump: "在畫布中定位",
    close: "關閉",
    blockedHint: "先修正下列錯誤，再重新列印。",
    warnHint: "再次列印即可繼續送出。",
    skipped: "未連線伺服器，已略過列印前檢查。",
    failed: "伺服器未能完成檢查。",
    checking: "正在檢查設計…",
    tagField: "欄位",
    tagSize: "尺寸",
    tagOffLabel: "越界",
    tagBarcode: "條碼",
    tagResolution: "解析度",
    tagCapability: "能力",
    tagOther: "其它",
    continuePrint: "繼續列印",
    fixFmt: "一鍵修復 {n} 項",
    fixing: "正在修復…",
    fixedFmt: "已把 {n} 個物件移回標籤內。",
    fixNone: "沒有可自動修復的問題。",
    fixRemaining: "剩餘問題需要手動修改。",
    backToEdit: "返回修改",
    cancelPrint: "取消列印",
  },
};

/** Falls back to English for the languages the dictionary does not carry yet. */
export function preflightStringsFor(locale: string): PreflightStrings {
  if (locale === "zh-hans" || locale === "zh-hant") return PREFLIGHT_STRINGS[locale];
  return PREFLIGHT_STRINGS.en;
}
