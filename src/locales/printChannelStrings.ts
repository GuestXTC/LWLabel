/**
 * Labels of the Windows-queue channel picker (v0.11 M4). Kept out of the flat
 * 40-language `chrome.ts` contract until v0.12 folds these dictionaries in;
 * anything but the three languages below falls back to English.
 */
export interface PrintChannelStrings {
  title: string;
  hint: string;
  channel: string;
  channelAuto: string;
  channelNative: string;
  channelRaw: string;
  channelGdi: string;
  profile: string;
  profileAuto: string;
  resolved: string;
  noProfile: string;
  gdiWindowsOnly: string;
}

export const PRINT_CHANNEL_STRINGS: Record<"en" | "zh-hans" | "zh-hant", PrintChannelStrings> = {
  en: {
    title: "Printer channel",
    hint: "How the queue is driven. Automatic reads the driver name against the built-in device table; pick one by hand when the queue reports a generic driver.",
    channel: "Channel",
    channelAuto: "Automatic (device table)",
    channelNative: "Native (ZPL/TSPL bytes)",
    channelRaw: "Raw (driver passthrough)",
    channelGdi: "GDI (render bitmap)",
    profile: "Device profile",
    profileAuto: "Automatic (match the queue)",
    resolved: "Resolved",
    noProfile: "No profile matched — the label is drawn through the driver.",
    gdiWindowsOnly: "The GDI channel is available on Windows only.",
  },
  "zh-hans": {
    title: "打印通道",
    hint: "标签怎样送到这台队列。自动按驱动名查内置设备表；队列报的是通用驱动时请手动指定。",
    channel: "通道",
    channelAuto: "自动（按设备表）",
    channelNative: "原生（ZPL/TSPL 指令）",
    channelRaw: "RAW（字节透传）",
    channelGdi: "GDI（渲染位图）",
    profile: "设备型号",
    profileAuto: "自动（按队列匹配）",
    resolved: "已匹配",
    noProfile: "没有匹配到设备型号 —— 走驱动位图打印。",
    gdiWindowsOnly: "GDI 通道仅在 Windows 上可用。",
  },
  "zh-hant": {
    title: "列印通道",
    hint: "標籤如何送到這台佇列。自動依驅動程式名稱查詢內建設備表；佇列回報的是通用驅動時請手動指定。",
    channel: "通道",
    channelAuto: "自動（依設備表）",
    channelNative: "原生（ZPL/TSPL 指令）",
    channelRaw: "RAW（位元組直通）",
    channelGdi: "GDI（點陣圖）",
    profile: "設備型號",
    profileAuto: "自動（依佇列比對）",
    resolved: "已比對",
    noProfile: "沒有比對到設備型號 —— 走驅動程式點陣圖列印。",
    gdiWindowsOnly: "GDI 通道僅在 Windows 上可用。",
  },
};

export function printChannelStringsFor(locale: string): PrintChannelStrings {
  if (locale === "zh-hans" || locale === "zh-hant") return PRINT_CHANNEL_STRINGS[locale];
  return PRINT_CHANNEL_STRINGS.en;
}
