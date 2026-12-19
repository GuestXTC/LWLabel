/**
 * Labels for the merged printer doctor (profile card, test page, calibration
 * wizard, diagnostics). Kept beside printChannelStrings until folded into the
 * 37-language dictionaries; other languages fall back to English.
 */
export interface PrinterDoctorStrings {
  title: string;
  subtitle: string;
  profile: string;
  noProfile: string;
  protocol: string;
  channel: string;
  calibrated: string;
  uncalibrated: string;
  calibrationNative: string;
  calibrationManual: string;
  actionTest: string;
  actionCalibrate: string;
  actionDiagnose: string;
  close: string;
  testTitle: string;
  testHint: string;
  widthMm: string;
  heightMm: string;
  dpi: string;
  previewAlt: string;
  printTest: string;
  printing: string;
  testSent: string;
  testUnsupported: string;
  testError: string;
  calTitle: string;
  calStepLoadTitle: string;
  calStepLoadHint: string;
  calRunNative: string;
  calRunningNative: string;
  calNativeSent: string;
  calNativeFailed: string;
  calManualHint: string;
  calSkipToMeasure: string;
  calStepMeasureTitle: string;
  calStepMeasureHint: string;
  calPrintPage: string;
  measuredLeft: string;
  measuredTop: string;
  calTargetMargin: string;
  calComputed: string;
  calSaveReprint: string;
  calReset: string;
  calSaved: string;
  calResetDone: string;
  back: string;
  diagTitle: string;
  diagRun: string;
  diagRunning: string;
  diagPass: string;
  diagWarn: string;
  diagFail: string;
  diagFixTest: string;
  diagFixCalibrate: string;
  diagFixProfile: string;
  checks: Record<
    "queue" | "network" | "profile" | "channel" | "calibration" | "override" | "status",
    { title: string; pass: string; warn: string; fail: string; info: string }
  >;
  conditions: Record<string, string>;
}

const EN: PrinterDoctorStrings = {
  title: "Printer doctor",
  subtitle: "Built-in profile, test page, calibration and diagnostics for this device.",
  profile: "Profile",
  noProfile: "No profile matched — generic driver mode",
  protocol: "Protocol",
  channel: "Channel",
  calibrated: "Calibrated",
  uncalibrated: "Not calibrated",
  calibrationNative: "Native sensor calibration",
  calibrationManual: "Manual calibration + software offset",
  actionTest: "Test page",
  actionCalibrate: "One-click calibrate",
  actionDiagnose: "Diagnose",
  close: "Close",
  testTitle: "Diagnostic test page",
  testHint: "Printed 1:1 at the target head dots. The outer rule should sit 5 mm from each edge.",
  widthMm: "Width (mm)",
  heightMm: "Height (mm)",
  dpi: "DPI",
  previewAlt: "Test page preview",
  printTest: "Print test page",
  printing: "Printing…",
  testSent: "Test page sent. Check the border, ruler, pattern and corner marks.",
  testUnsupported: "This channel cannot send the test page.",
  testError: "Test page failed: {detail}",
  calTitle: "One-click calibration",
  calStepLoadTitle: "1. Load labels and calibrate media",
  calStepLoadHint: "Load at least two labels. Native calibration feeds labels to sense the gap and media length.",
  calRunNative: "Run sensor calibration",
  calRunningNative: "Calibrating…",
  calNativeSent: "Calibration command sent.",
  calNativeFailed: "Calibration command failed: {detail}",
  calManualHint: "Native calibration is unavailable here. Use the printer's feed/pause button procedure, then continue to the offset check.",
  calSkipToMeasure: "Continue to offset check",
  calStepMeasureTitle: "2. Measure and correct the offset",
  calStepMeasureHint: "Print the calibration page and measure from the label edge to the printed border (target 5 mm).",
  calPrintPage: "Print calibration page",
  measuredLeft: "Actual left border (mm)",
  measuredTop: "Actual top border (mm)",
  calTargetMargin: "The border is designed at {mm} mm from each edge.",
  calComputed: "New offset: X {x} mm, Y {y} mm",
  calSaveReprint: "Save and reprint",
  calReset: "Reset calibration",
  calSaved: "Calibration saved and the page was reprinted.",
  calResetDone: "Calibration reset to 0.",
  back: "Back",
  diagTitle: "Print diagnostics",
  diagRun: "Run diagnostics",
  diagRunning: "Checking…",
  diagPass: "All checks passed",
  diagWarn: "Usable with warnings",
  diagFail: "Problems found",
  diagFixTest: "Print test page",
  diagFixCalibrate: "Open calibration",
  diagFixProfile: "Choose a profile above",
  checks: {
    queue: { title: "Windows queue", pass: "Queue found", warn: "Queue check skipped", fail: "Queue not found", info: "" },
    network: { title: "Network link", pass: "TCP port reachable", warn: "Link not checked", fail: "Cannot reach the printer", info: "" },
    profile: { title: "Device profile", pass: "Profile matched", warn: "No profile matched; using generic mode", fail: "Profile invalid", info: "" },
    channel: { title: "Print channel", pass: "Channel resolved", warn: "Manual channel differs from the native protocol", fail: "Channel unavailable", info: "" },
    calibration: { title: "Calibration capability", pass: "Native sensor calibration supported", warn: "Manual calibration and software offset only", fail: "", info: "No calibration information" },
    override: { title: "Device calibration", pass: "Offset applied", warn: "", fail: "", info: "Not calibrated yet" },
    status: { title: "Printer status", pass: "Printer reports ready", warn: "No status reply — RAW output may still work", fail: "Printer reports a fault", info: "" },
  },
  conditions: {
    mediaOut: "Out of media",
    ribbonOut: "Out of ribbon",
    headOpen: "Printhead open",
    cutterFault: "Cutter fault",
    printheadOverTemperature: "Printhead over temperature",
    motorOverTemperature: "Motor over temperature",
    badPrintheadElement: "Bad printhead element",
    printheadDetectionError: "Printhead detection error",
    invalidFirmwareConfig: "Invalid firmware configuration",
    printheadThermistorOpen: "Printhead thermistor open",
    paused: "Paused",
    corruptRam: "Corrupt RAM",
    otherError: "Other error",
    needToCalibrateMedia: "Media calibration required",
    cleanPrinthead: "Clean printhead",
    replacePrinthead: "Replace printhead",
    otherWarning: "Other warning",
  },
};

const ZH_HANS: PrinterDoctorStrings = {
  title: "打印机医生",
  subtitle: "这台设备的设备档案、测试页、一键校准和打印诊断。",
  profile: "设备档案",
  noProfile: "未匹配档案 —— 通用驱动模式",
  protocol: "协议",
  channel: "通道",
  calibrated: "已校准",
  uncalibrated: "未校准",
  calibrationNative: "支持原生传感器校准",
  calibrationManual: "手动校准 + 软件偏移",
  actionTest: "测试页",
  actionCalibrate: "一键校准",
  actionDiagnose: "打印诊断",
  close: "关闭",
  testTitle: "诊断测试页",
  testHint: "按目标打印头点数 1:1 输出；外框距标签四边应为 5 mm。",
  widthMm: "宽 (mm)",
  heightMm: "高 (mm)",
  dpi: "分辨率",
  previewAlt: "测试页预览",
  printTest: "打印测试页",
  printing: "打印中…",
  testSent: "测试页已发送。检查边框、刻度、图案和四角标记。",
  testUnsupported: "当前通道无法发送测试页。",
  testError: "测试页打印失败：{detail}",
  calTitle: "一键校准",
  calStepLoadTitle: "1. 装好标签并校准走纸",
  calStepLoadHint: "装入至少两张标签。原生校准会走纸检测间隙和纸张长度。",
  calRunNative: "运行传感器校准",
  calRunningNative: "校准中…",
  calNativeSent: "校准指令已发送。",
  calNativeFailed: "校准指令发送失败：{detail}",
  calManualHint: "当前机型或通道不支持原生校准。请按打印机走纸/暂停键操作，然后继续做偏移校准。",
  calSkipToMeasure: "继续偏移校准",
  calStepMeasureTitle: "2. 测量并修正偏移",
  calStepMeasureHint: "打印校准页，用尺子量标签左边/上边到打印边框的距离（目标 5 mm）。",
  calPrintPage: "打印校准页",
  measuredLeft: "实际左边框距离 (mm)",
  measuredTop: "实际上边框距离 (mm)",
  calTargetMargin: "边框设计在距四边 {mm} mm 处。",
  calComputed: "新偏移：X {x} mm，Y {y} mm",
  calSaveReprint: "保存并复打",
  calReset: "重置校准",
  calSaved: "校准已保存，已重新打印校准页。",
  calResetDone: "校准已重置为 0。",
  back: "返回",
  diagTitle: "打印诊断",
  diagRun: "运行诊断",
  diagRunning: "检查中…",
  diagPass: "检查通过",
  diagWarn: "可用，但有警告",
  diagFail: "发现问题",
  diagFixTest: "打印测试页",
  diagFixCalibrate: "打开校准",
  diagFixProfile: "在上方选择设备档案",
  checks: {
    queue: { title: "Windows 队列", pass: "队列存在", warn: "跳过队列检查", fail: "没有找到打印队列", info: "" },
    network: { title: "网络链路", pass: "TCP 端口可连接", warn: "未检查链路", fail: "无法连接打印机", info: "" },
    profile: { title: "设备档案", pass: "已匹配档案", warn: "未匹配档案，使用通用模式", fail: "档案无效", info: "" },
    channel: { title: "打印通道", pass: "通道可用", warn: "手动通道与原生协议不一致", fail: "通道不可用", info: "" },
    calibration: { title: "校准能力", pass: "支持原生传感器校准", warn: "仅支持手动校准和软件偏移", fail: "", info: "没有校准信息" },
    override: { title: "设备校准", pass: "已应用偏移", warn: "", fail: "", info: "尚未校准" },
    status: { title: "打印机状态", pass: "打印机报告就绪", warn: "没有状态回读，RAW 仍可能正常打印", fail: "打印机报告异常", info: "" },
  },
  conditions: {
    mediaOut: "缺纸/缺标签",
    ribbonOut: "缺碳带",
    headOpen: "打印头未合上",
    cutterFault: "切刀故障",
    printheadOverTemperature: "打印头过热",
    motorOverTemperature: "电机过热",
    badPrintheadElement: "打印头发热元件损坏",
    printheadDetectionError: "打印头检测错误",
    invalidFirmwareConfig: "固件配置无效",
    printheadThermistorOpen: "打印头热敏电阻开路",
    paused: "已暂停",
    corruptRam: "内存损坏",
    otherError: "其他错误",
    needToCalibrateMedia: "需要校准介质",
    cleanPrinthead: "请清洁打印头",
    replacePrinthead: "请更换打印头",
    otherWarning: "其他警告",
  },
};

const ZH_HANT: PrinterDoctorStrings = {
  ...ZH_HANS,
  title: "印表機醫生",
  subtitle: "這台裝置的裝置檔案、測試頁、一鍵校準與列印診斷。",
  profile: "裝置檔案",
  noProfile: "未符合檔案 —— 通用驅動模式",
  protocol: "協定",
  channel: "通道",
  calibrated: "已校準",
  uncalibrated: "未校準",
  calibrationNative: "支援原生感測器校準",
  calibrationManual: "手動校準 + 軟體偏移",
  actionTest: "測試頁",
  actionCalibrate: "一鍵校準",
  actionDiagnose: "列印診斷",
  close: "關閉",
  testTitle: "診斷測試頁",
  testHint: "依目標列印頭點數 1:1 輸出；外框距標籤四邊應為 5 mm。",
  widthMm: "寬 (mm)",
  heightMm: "高 (mm)",
  dpi: "解析度",
  previewAlt: "測試頁預覽",
  printTest: "列印測試頁",
  printing: "列印中…",
  testSent: "測試頁已送出。檢查邊框、刻度、圖案和四角標記。",
  testUnsupported: "目前通道無法送出測試頁。",
  testError: "測試頁列印失敗：{detail}",
  calTitle: "一鍵校準",
  calStepLoadTitle: "1. 裝好標籤並校準走紙",
  calStepLoadHint: "裝入至少兩張標籤。原生校準會走紙偵測間隙和紙張長度。",
  calRunNative: "執行感測器校準",
  calRunningNative: "校準中…",
  calNativeSent: "校準指令已送出。",
  calNativeFailed: "校準指令送出失敗：{detail}",
  calManualHint: "目前機型或通道不支援原生校準。請按印表機走紙/暫停鍵操作，然後繼續做偏移校準。",
  calSkipToMeasure: "繼續偏移校準",
  calStepMeasureTitle: "2. 量測並修正偏移",
  calStepMeasureHint: "列印校準頁，用尺量標籤左邊/上邊到列印邊框的距離（目標 5 mm）。",
  calPrintPage: "列印校準頁",
  measuredLeft: "實際左邊框距離 (mm)",
  measuredTop: "實際上邊框距離 (mm)",
  calTargetMargin: "邊框設計在距四邊 {mm} mm 處。",
  calComputed: "新偏移：X {x} mm，Y {y} mm",
  calSaveReprint: "儲存並重印",
  calReset: "重設校準",
  calSaved: "校準已儲存，已重新列印校準頁。",
  calResetDone: "校準已重設為 0。",
  back: "返回",
  diagTitle: "列印診斷",
  diagRun: "執行診斷",
  diagRunning: "檢查中…",
  diagPass: "檢查通過",
  diagWarn: "可用，但有警告",
  diagFail: "發現問題",
  diagFixTest: "列印測試頁",
  diagFixCalibrate: "開啟校準",
  diagFixProfile: "在上方選擇裝置檔案",
  checks: {
    ...ZH_HANS.checks,
    queue: { title: "Windows 佇列", pass: "佇列存在", warn: "略過佇列檢查", fail: "找不到列印佇列", info: "" },
    network: { title: "網路鏈路", pass: "TCP 連接埠可連線", warn: "未檢查鏈路", fail: "無法連線印表機", info: "" },
    profile: { title: "裝置檔案", pass: "已符合檔案", warn: "未符合檔案，使用通用模式", fail: "檔案無效", info: "" },
    channel: { title: "列印通道", pass: "通道可用", warn: "手動通道與原生協定不一致", fail: "通道不可用", info: "" },
    calibration: { title: "校準能力", pass: "支援原生感測器校準", warn: "僅支援手動校準和軟體偏移", fail: "", info: "沒有校準資訊" },
    override: { title: "裝置校準", pass: "已套用偏移", warn: "", fail: "", info: "尚未校準" },
    status: { title: "印表機狀態", pass: "印表機回報就緒", warn: "沒有狀態回讀，RAW 仍可能正常列印", fail: "印表機回報異常", info: "" },
  },
};

export const PRINTER_DOCTOR_STRINGS: Record<"en" | "zh-hans" | "zh-hant", PrinterDoctorStrings> = {
  en: EN,
  "zh-hans": ZH_HANS,
  "zh-hant": ZH_HANT,
};

export function printerDoctorStringsFor(locale: string): PrinterDoctorStrings {
  if (locale === "zh-hans" || locale === "zh-hant") return PRINTER_DOCTOR_STRINGS[locale];
  return PRINTER_DOCTOR_STRINGS.en;
}

export function fillDoctor(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (all, key: string) => (key in values ? String(values[key]) : all));
}
