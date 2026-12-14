/**
 * Labels for the template drawer (v0.11). Kept apart from `chrome.ts` so adding
 * a panel does not demand a block in all 36 chrome languages at once; a
 * language without a block reads English. Folding these into `ChromeStrings`
 * is a v0.12 task, once the wording has settled.
 */
import type { ChromeLocale } from "./chrome";

export interface TemplateStrings {
  title: string;
  searchPlaceholder: string;
  refresh: string;
  empty: string;
  loading: string;
  noServer: string;
  unauthorized: string;
  unreachable: string;
  name: string;
  size: string;
  version: string;
  status: string;
  open: string;
  saveVersion: string;
  importFromFile: string;
  importDesignOnly: string;
  newFromCurrent: string;
  publish: string;
  archive: string;
  rollback: string;
  versions: string;
  current: string;
  draft: string;
  approved: string;
  archived: string;
  namePlaceholder: string;
  folderPlaceholder: string;
  create: string;
  cancel: string;
  close: string;
  openReplaces: string;
  versionSavedFmt: string;
  archiveConfirm: string;
  cloudUnlinked: string;
  cloudLinkedFmt: string;
  cloudSyncedHint: string;
  cloudChangedHint: string;
  cloudSync: string;
  cloudUnlink: string;
  cloudConflict: string;
}

const en: TemplateStrings = {
  title: "Template library",
  searchPlaceholder: "Search templates…",
  refresh: "Refresh",
  empty: "No templates yet. Save the current design as the first one.",
  loading: "Loading…",
  noServer: "No server is set on this computer, so there is no template library to reach. Add one under Settings → App → My server.",
  unauthorized: "The server refused the token. Set it where the printers are configured.",
  unreachable: "The server is out of reach.",
  name: "Name",
  size: "Size",
  version: "Version",
  status: "Status",
  open: "Open",
  saveVersion: "Save as new version",
  importFromFile: "From file…",
  importDesignOnly: "A saved design or raw ZPL can be imported here. .ddl and legacy .xtc files must be opened on the canvas first, then saved as a new version.",
  newFromCurrent: "New template from current design",
  publish: "Publish",
  archive: "Archive",
  rollback: "Roll back to this version",
  versions: "Versions",
  current: "current",
  draft: "draft",
  approved: "approved",
  archived: "archived",
  namePlaceholder: "Template name",
  folderPlaceholder: "Folder, e.g. /shipping",
  create: "Create",
  cancel: "Cancel",
  close: "Close",
  openReplaces: "Opening a template replaces the current design on the canvas.",
  versionSavedFmt: "Saved v{version}",
  archiveConfirm: "Archive this template? Its versions stay for the print log.",
  cloudUnlinked: "This design is not linked to a cloud template yet.",
  cloudLinkedFmt: "Linked to {name} · v{version}",
  cloudSyncedHint: "Up to date with the cloud.",
  cloudChangedHint: "The canvas has changes not saved to the cloud.",
  cloudSync: "Sync now",
  cloudUnlink: "Unlink",
  cloudConflict: "The cloud copy moved on (or the name is taken). Refresh the list, then try again.",
};

const zhHans: TemplateStrings = {
  title: "模板库",
  searchPlaceholder: "搜索模板…",
  refresh: "刷新",
  empty: "还没有模板。把当前设计存成第一个吧。",
  loading: "加载中…",
  noServer: "这台电脑还没有设置服务器，模板库不可用。可在 设置 → 应用 → 我的服务器 里填写。",
  unauthorized: "服务器拒绝了令牌，请到打印机配置里重新填写。",
  unreachable: "服务器连不上。",
  name: "名称",
  size: "尺寸",
  version: "版本",
  status: "状态",
  open: "打开",
  saveVersion: "另存为新版本",
  importFromFile: "从文件…",
  importDesignOnly: "可导入本应用设计文件或原始 ZPL 文本；.ddl 与旧版 .xtc 请先在画布中打开，再另存为新版本。",
  newFromCurrent: "用当前设计新建模板",
  publish: "发布",
  archive: "归档",
  rollback: "回滚到该版本",
  versions: "版本历史",
  current: "当前",
  draft: "草稿",
  approved: "已发布",
  archived: "已归档",
  namePlaceholder: "模板名称",
  folderPlaceholder: "目录，例如 /箱贴",
  create: "创建",
  cancel: "取消",
  close: "关闭",
  openReplaces: "打开模板会替换画布上的当前设计。",
  versionSavedFmt: "已保存 v{version}",
  archiveConfirm: "归档这个模板？版本记录会保留给打印日志。",
  cloudUnlinked: "当前设计还没有关联云端模板。",
  cloudLinkedFmt: "已关联 {name} · v{version}",
  cloudSyncedHint: "与云端一致。",
  cloudChangedHint: "画布有改动尚未同步到云端。",
  cloudSync: "立即同步",
  cloudUnlink: "解除关联",
  cloudConflict: "云端副本已更新（或名称已占用）。请先刷新列表再试。",
};

const zhHant: TemplateStrings = {
  title: "範本庫",
  searchPlaceholder: "搜尋範本…",
  refresh: "重新整理",
  empty: "還沒有範本。把目前設計存成第一個吧。",
  loading: "載入中…",
  noServer: "這台電腦還沒有設定伺服器，範本庫不可用。可在 設定 → 應用 → 我的伺服器 裡填寫。",
  unauthorized: "伺服器拒絕了權杖，請到印表機設定裡重新填寫。",
  unreachable: "伺服器連不上。",
  name: "名稱",
  size: "尺寸",
  version: "版本",
  status: "狀態",
  open: "開啟",
  saveVersion: "另存為新版本",
  importFromFile: "從檔案…",
  importDesignOnly: "可匯入本應用程式設計檔或原始 ZPL 文字；.ddl 與舊版 .xtc 請先在畫布中開啟，再另存為新版本。",
  newFromCurrent: "用目前設計新增範本",
  publish: "發佈",
  archive: "封存",
  rollback: "回滾到該版本",
  versions: "版本歷史",
  current: "目前",
  draft: "草稿",
  approved: "已發佈",
  archived: "已封存",
  namePlaceholder: "範本名稱",
  folderPlaceholder: "目錄，例如 /箱貼",
  create: "建立",
  cancel: "取消",
  close: "關閉",
  openReplaces: "開啟範本會取代畫布上的目前設計。",
  versionSavedFmt: "已儲存 v{version}",
  archiveConfirm: "封存這個範本？版本記錄會保留給列印日誌。",
  cloudUnlinked: "目前設計還沒有關聯雲端範本。",
  cloudLinkedFmt: "已關聯 {name} · v{version}",
  cloudSyncedHint: "與雲端一致。",
  cloudChangedHint: "畫布有改動尚未同步到雲端。",
  cloudSync: "立即同步",
  cloudUnlink: "解除關聯",
  cloudConflict: "雲端副本已更新（或名稱已佔用）。請先重新整理清單再試。",
};

const byLocale: Partial<Record<ChromeLocale, TemplateStrings>> = {
  "zh-hans": zhHans,
  "zh-hant": zhHant,
};

export function templateStringsFor(locale: string): TemplateStrings {
  return byLocale[locale as ChromeLocale] ?? en;
}

export const templateStringsAnchor = en;
