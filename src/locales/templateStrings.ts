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
  inReview: string;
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
  localTab: string;
  cloudTab: string;
  localChooseDir: string;
  localChangeDir: string;
  localDirHint: string;
  localNoDir: string;
  localUnsupported: string;
  localEmpty: string;
  localSelectHint: string;
  localSaveCurrent: string;
  localUploadToCloud: string;
  localUploading: string;
  localUploadedFmt: string;
  localUploadInvalidFile: string;
  localSavedFmt: string;
  localReadFailedFmt: string;
  localWriteFailedFmt: string;
  localDirFailedFmt: string;
  localOverwriteConfirm: string;
  localInvalidName: string;
  localFolderPlaceholder: string;
  localRelativePath: string;
  modified: string;
  lockedHint: string;
  unlockDraft: string;
  compareCurrent: string;
  diffSame: string;
  diffSummaryFmt: string;
  diffClose: string;
  variants: string;
  createVariant: string;
  variantWidth: string;
  variantHeight: string;
  variantCreate: string;
  variantCreatedFmt: string;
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
  inReview: "in review",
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
  localTab: "Local templates",
  cloudTab: "Cloud templates",
  localChooseDir: "Choose template folder",
  localChangeDir: "Change folder",
  localDirHint: "Reads .lw / .json designs in this folder and its subfolders.",
  localNoDir: "No template folder chosen yet. Pick a local folder and its .lw / .json designs will appear here.",
  localUnsupported: "This browser cannot read or write local folders. Use the desktop app or Chrome / Edge.",
  localEmpty: "No templates in this folder yet. Save the current design as the first one.",
  localSelectHint: "Select a template to open it, upload it to the cloud library, or overwrite it with the current design.",
  localSaveCurrent: "Save current design to this template",
  localUploadToCloud: "Upload to cloud templates",
  localUploading: "Uploading…",
  localUploadedFmt: "Uploaded to cloud templates: {name}",
  localUploadInvalidFile: "Could not upload: only a valid LWLabel template (a .lw / .json label design up to 4 MB, with a real label size and at least one page) can be uploaded. Open legacy .ddl / .xtc or other files on the canvas and save them as .lw first.",
  localSavedFmt: "Saved to {path}",
  localReadFailedFmt: "Could not read the template: {message}",
  localWriteFailedFmt: "Could not write the template: {message}",
  localDirFailedFmt: "Could not use that folder: {message}",
  localOverwriteConfirm: "{name} already exists in this folder. Overwrite it?",
  localInvalidName: "Enter a template name.",
  localFolderPlaceholder: "Subfolder, e.g. /shipping (optional)",
  localRelativePath: "Relative path",
  modified: "Modified",
  lockedHint: "Approved templates are locked. Switch back to draft to edit.",
  unlockDraft: "Switch to draft",
  compareCurrent: "Compare with current",
  diffSame: "The two versions are identical.",
  diffSummaryFmt: "v{from} → v{to}: +{added} added · -{removed} removed · {changed} changed · {label} label · {vars} variable changes",
  diffClose: "Close diff",
  variants: "Size variants",
  createVariant: "Create size variant",
  variantWidth: "Width (mm)",
  variantHeight: "Height (mm)",
  variantCreate: "Create variant",
  variantCreatedFmt: "Created variant {label}",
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
  inReview: "审核中",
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
  localTab: "本地模板",
  cloudTab: "云端模板",
  localChooseDir: "选择模板目录",
  localChangeDir: "更换目录",
  localDirHint: "读取此目录及子目录中的 .lw / .json 设计文件",
  localNoDir: "还没有选择模板目录。选择一个本地文件夹后，其中的 .lw / .json 设计文件会显示在这里。",
  localUnsupported: "当前浏览器不支持读写本地目录，请使用桌面版或 Chrome / Edge。",
  localEmpty: "这个目录里还没有模板。把当前设计存成第一个吧。",
  localSelectHint: "选择一个模板，可以打开它、上传到云端模板，或用当前设计覆盖它。",
  localSaveCurrent: "保存当前设计到此模板",
  localUploadToCloud: "上传到云端模板",
  localUploading: "上传中…",
  localUploadedFmt: "已上传到云端模板：{name}",
  localUploadInvalidFile: "无法上传：仅支持有效的 LWLabel 标签模板（不超过 4 MB 的 .lw / .json 设计文件，需包含有效的标签尺寸和至少一个页面）。旧版 .ddl / .xtc 或其他文件请先在画布中打开，再另存为 .lw。",
  localSavedFmt: "已保存到 {path}",
  localReadFailedFmt: "读取模板失败：{message}",
  localWriteFailedFmt: "保存模板失败：{message}",
  localDirFailedFmt: "无法使用该目录：{message}",
  localOverwriteConfirm: "目录里已经有 {name}，要覆盖它吗？",
  localInvalidName: "请输入模板名称。",
  localFolderPlaceholder: "子目录，例如 /箱贴（可留空）",
  localRelativePath: "相对路径",
  modified: "修改时间",
  lockedHint: "已发布模板已锁定，转回草稿后才能修改。",
  unlockDraft: "转回草稿",
  compareCurrent: "与当前对比",
  diffSame: "两个版本内容相同。",
  diffSummaryFmt: "v{from} → v{to}：新增 {added} · 删除 {removed} · 修改 {changed} · 标签项 {label} · 变量变更 {vars}",
  diffClose: "关闭对比",
  variants: "多尺寸变体",
  createVariant: "创建尺寸变体",
  variantWidth: "宽 (mm)",
  variantHeight: "高 (mm)",
  variantCreate: "创建变体",
  variantCreatedFmt: "已创建变体 {label}",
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
  inReview: "審核中",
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
  localTab: "本機範本",
  cloudTab: "雲端範本",
  localChooseDir: "選擇範本目錄",
  localChangeDir: "更換目錄",
  localDirHint: "讀取此目錄及子目錄中的 .lw / .json 設計檔",
  localNoDir: "還沒有選擇範本目錄。選擇一個本機資料夾後，其中的 .lw / .json 設計檔會顯示在這裡。",
  localUnsupported: "目前瀏覽器不支援讀寫本機目錄，請使用桌面版或 Chrome / Edge。",
  localEmpty: "這個目錄裡還沒有範本。把目前設計存成第一個吧。",
  localSelectHint: "選擇一個範本，可以開啟它、上傳到雲端範本，或用目前設計覆蓋它。",
  localSaveCurrent: "儲存目前設計到此範本",
  localUploadToCloud: "上傳到雲端範本",
  localUploading: "上傳中…",
  localUploadedFmt: "已上傳到雲端範本：{name}",
  localUploadInvalidFile: "無法上傳：僅支援有效的 LWLabel 標籤範本（不超過 4 MB 的 .lw / .json 設計檔，需包含有效的標籤尺寸和至少一個頁面）。舊版 .ddl / .xtc 或其他檔案請先在畫布中開啟，再另存為 .lw。",
  localSavedFmt: "已儲存到 {path}",
  localReadFailedFmt: "讀取範本失敗：{message}",
  localWriteFailedFmt: "儲存範本失敗：{message}",
  localDirFailedFmt: "無法使用該目錄：{message}",
  localOverwriteConfirm: "目錄裡已經有 {name}，要覆蓋它嗎？",
  localInvalidName: "請輸入範本名稱。",
  localFolderPlaceholder: "子目錄，例如 /箱貼（可留空）",
  localRelativePath: "相對路徑",
  modified: "修改時間",
  lockedHint: "已發布範本已鎖定，轉回草稿後才能修改。",
  unlockDraft: "轉回草稿",
  compareCurrent: "與目前版本對比",
  diffSame: "兩個版本內容相同。",
  diffSummaryFmt: "v{from} → v{to}：新增 {added} · 刪除 {removed} · 修改 {changed} · 標籤項 {label} · 變數變更 {vars}",
  diffClose: "關閉對比",
  variants: "多尺寸變體",
  createVariant: "建立尺寸變體",
  variantWidth: "寬 (mm)",
  variantHeight: "高 (mm)",
  variantCreate: "建立變體",
  variantCreatedFmt: "已建立變體 {label}",
};

const byLocale: Partial<Record<ChromeLocale, TemplateStrings>> = {
  "zh-hans": zhHans,
  "zh-hant": zhHant,
};

export function templateStringsFor(locale: string): TemplateStrings {
  return byLocale[locale as ChromeLocale] ?? en;
}

export const templateStringsAnchor = en;
