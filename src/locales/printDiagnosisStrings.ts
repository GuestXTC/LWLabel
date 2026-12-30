import type { PrintDiagnosisKind } from "../lib/printDiagnosis";

interface Tri {
  en: string;
  "zh-hans": string;
  "zh-hant": string;
}

const S = {
  title: { en: "Diagnosis", "zh-hans": "失败诊断", "zh-hant": "失敗診斷" },
  openDoctor: { en: "Open printer doctor", "zh-hans": "打开打印机医生", "zh-hant": "開啟印表機醫生" },
} satisfies Record<string, Tri>;

const KINDS: Record<PrintDiagnosisKind, { title: Tri; hint: Tri }> = {
  auth: {
    title: { en: "The server refused the request", "zh-hans": "服务器拒绝了请求", "zh-hant": "伺服器拒絕了請求" },
    hint: {
      en: "Check the token under Settings → My server; a read-only token cannot write templates or send print jobs.",
      "zh-hans": "到「设置 → 我的服务器」检查令牌；只读令牌不能修改模板或发送打印。",
      "zh-hant": "到「設定 → 我的伺服器」檢查權杖；唯讀權杖不能修改範本或傳送列印。",
    },
  },
  usb: {
    title: { en: "USB access was denied", "zh-hans": "USB 访问被拒绝", "zh-hant": "USB 存取被拒絕" },
    hint: {
      en: "Grant access again on the USB tab of the print dialog, or switch to the system print channel.",
      "zh-hans": "在打印对话框的 USB 标签页重新授权，或改用系统打印驱动通道。",
      "zh-hant": "在列印對話框的 USB 分頁重新授權，或改用系統列印驅動通道。",
    },
  },
  payload: {
    title: { en: "The label data is too large", "zh-hans": "标签数据过大", "zh-hant": "標籤資料過大" },
    hint: {
      en: "Lower the resolution or split the batch into smaller jobs, then retry.",
      "zh-hans": "降低分辨率或拆分批量任务后重试。",
      "zh-hant": "降低解析度或拆分批次任務後重試。",
    },
  },
  template: {
    title: { en: "Template state conflict", "zh-hans": "模板状态冲突", "zh-hant": "範本狀態衝突" },
    hint: {
      en: "Refresh the template library; approved or archived templates must be unlocked first.",
      "zh-hans": "刷新模板库；已发布或归档的模板需要先解锁或恢复为草稿。",
      "zh-hant": "重新整理範本庫；已發佈或封存的範本需要先解鎖或恢復為草稿。",
    },
  },
  paper: {
    title: { en: "Paper or ribbon problem", "zh-hans": "纸张或耗材异常", "zh-hant": "紙張或耗材異常" },
    hint: {
      en: "Check whether the labels or ribbon ran out, clear any jam, close the print head, then retry.",
      "zh-hans": "检查标签纸、碳带是否用完或卡纸，合上打印头后重试。",
      "zh-hant": "檢查標籤紙、碳帶是否用完或卡紙，合上列印頭後重試。",
    },
  },
  spooler: {
    title: { en: "System print queue is unavailable", "zh-hans": "系统打印队列不可用", "zh-hant": "系統列印佇列不可用" },
    hint: {
      en: "Make sure the Windows Print Spooler service is running, clear stuck jobs, then retry.",
      "zh-hans": "确认 Windows 的 Print Spooler 服务正在运行，清空卡住的任务后重试。",
      "zh-hant": "確認 Windows 的 Print Spooler 服務正在執行，清空卡住的任務後重試。",
    },
  },
  refused: {
    title: { en: "The printer refused the connection", "zh-hans": "打印机拒绝连接", "zh-hant": "印表機拒絕連線" },
    hint: {
      en: "Check that the printer is on with the right IP and port (RAW network printing commonly uses port 9100), and that the firewall allows it.",
      "zh-hans": "确认打印机已开机、IP 和端口正确（ZPL 网络打印常用 9100），并检查防火墙是否拦截。",
      "zh-hant": "確認印表機已開機、IP 和連接埠正確（ZPL 網路列印常用 9100），並檢查防火牆是否攔截。",
    },
  },
  unreachable: {
    title: { en: "Printer not reachable", "zh-hans": "找不到打印机", "zh-hant": "找不到印表機" },
    hint: {
      en: "Check the cable / Wi-Fi and the IP address; make sure the computer and printer are on the same network.",
      "zh-hans": "检查网线/Wi-Fi、IP 地址是否变化，确认电脑与打印机在同一网段。",
      "zh-hant": "檢查網路線/Wi-Fi、IP 位址是否變更，確認電腦與印表機在同一網段。",
    },
  },
  busy: {
    title: { en: "The printer is busy", "zh-hans": "打印机正忙", "zh-hant": "印表機正忙" },
    hint: {
      en: "Wait for the current job to finish, or check whether another program is holding the printer.",
      "zh-hans": "等待当前任务完成，或检查是否有其他程序占用打印机。",
      "zh-hant": "等待目前任務完成，或檢查是否有其他程式佔用印表機。",
    },
  },
  unknown: {
    title: { en: "Print failed", "zh-hans": "打印失败", "zh-hant": "列印失敗" },
    hint: {
      en: "Check the connection and media, then retry; if it still fails, open Printer doctor and run diagnostics.",
      "zh-hans": "检查打印机连接和纸张后重试；仍失败时打开「打印机医生」运行诊断。",
      "zh-hant": "檢查印表機連線和紙張後重試；仍失敗時開啟「印表機醫生」執行診斷。",
    },
  },
};

export interface PrintDiagnosisStrings {
  title: string;
  openDoctor: string;
  kinds: Record<PrintDiagnosisKind, { title: string; hint: string }>;
}

const pick = (entry: Tri, locale: string): string =>
  locale === "zh-hans" ? entry["zh-hans"] : locale === "zh-hant" ? entry["zh-hant"] : entry.en;

export function printDiagnosisStrings(locale: string): PrintDiagnosisStrings {
  const kinds = {} as Record<PrintDiagnosisKind, { title: string; hint: string }>;
  for (const kind of Object.keys(KINDS) as PrintDiagnosisKind[]) {
    kinds[kind] = { title: pick(KINDS[kind].title, locale), hint: pick(KINDS[kind].hint, locale) };
  }
  return { title: pick(S.title, locale), openDoctor: pick(S.openDoctor, locale), kinds };
}