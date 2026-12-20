/**
 * Labels for the "my server" settings section (v0.12). Kept apart from
 * `chrome.ts` like the template drawer strings, so adding the section does not
 * demand a block in all 36 chrome languages at once; a language without a block
 * reads English.
 */
import type { ChromeLocale } from "./chrome";

export interface ServerStrings {
  heading: string;
  intro: string;
  urlLabel: string;
  urlPlaceholder: string;
  urlHint: string;
  tokenLabel: string;
  tokenHint: string;
  save: string;
  saved: string;
  test: string;
  testing: string;
  testOkFmt: string;
  testFailFmt: string;
  clear: string;
  invalid: string;
  auditHeading: string;
  auditHint: string;
  auditRefresh: string;
  auditLoading: string;
  auditEmpty: string;
  auditFilterAll: string;
  auditFilterTemplates: string;
  auditFilterPrints: string;
  auditCountFmt: string;
  auditNoServer: string;
  auditUnauthorized: string;
  auditUnreachable: string;
  auditErrorFmt: string;
  auditRoleAdmin: string;
  auditRoleViewer: string;
  auditActions: Record<string, string>;
}

const en: ServerStrings = {
  heading: "My server",
  intro: "Each install can point at a server of its own. The address stays on this computer; the token goes to the system credential store.",
  urlLabel: "Server address",
  urlPlaceholder: "http://192.168.1.10:8787",
  urlHint: "Host and port are enough — /api/v1 is added. Empty means the address this build shipped with, if any.",
  tokenLabel: "Access token",
  tokenHint: "The same token the server printer way uses. Leave empty to keep the stored one.",
  save: "Save",
  saved: "Saved",
  test: "Test connection",
  testing: "Testing…",
  testOkFmt: "Connected · server {version}",
  testFailFmt: "No answer: {reason}",
  clear: "Clear",
  invalid: "That is not an http(s) address.",
  auditHeading: "Roles & audit",
  auditHint: "Serve one screen with a read-only token (LWLABEL_READONLY_TOKEN): it can browse templates and print history but cannot write. This log records template and print changes and needs the admin token.",
  auditRefresh: "Refresh audit",
  auditLoading: "Loading…",
  auditEmpty: "No audited operations yet.",
  auditFilterAll: "All",
  auditFilterTemplates: "Templates",
  auditFilterPrints: "Printing",
  auditCountFmt: "Showing {shown} of {total}",
  auditNoServer: "No server is configured.",
  auditUnauthorized: "The server refused the token.",
  auditUnreachable: "The server is out of reach.",
  auditErrorFmt: "Audit failed: {e}",
  auditRoleAdmin: "admin",
  auditRoleViewer: "viewer",
  auditActions: {
    "template.create": "Template created",
    "template.update": "Template updated",
    "template.archive": "Template archived",
    "template.version": "Version saved",
    "template.rollback": "Version rolled back",
    "template.publish": "Template published",
    "template.submit": "Submitted for review",
    "template.approve": "Approved template",
    "template.reject": "Sent back for changes",
    "template.comment": "Comment added",
    "template.comment.resolve": "Comment resolved/reopened",
    "print.send": "Print sent",
    "print.reprint": "Reprinted",
    "print.import": "Print log imported",
  },
};

const zhHans: ServerStrings = {
  heading: "我的服务器",
  intro: "每台电脑可以连自己的服务器。地址只存在本机，令牌存进系统凭据库。",
  urlLabel: "服务器地址",
  urlPlaceholder: "http://192.168.1.10:8787",
  urlHint: "填主机和端口即可，会自动补 /api/v1；留空则用这个版本自带的地址（如果有）。",
  tokenLabel: "访问令牌",
  tokenHint: "与「服务器」打印方式共用同一个令牌。留空表示保留已存的令牌。",
  save: "保存",
  saved: "已保存",
  test: "测试连接",
  testing: "正在连接…",
  testOkFmt: "连接成功 · 服务器 {version}",
  testFailFmt: "连不上：{reason}",
  clear: "清除",
  invalid: "这不是一个 http(s) 地址。",
  auditHeading: "权限与审计",
  auditHint: "可为看板或车间屏单独设置只读令牌（LWLABEL_READONLY_TOKEN）：可浏览模板与打印记录，但不能修改。这里记录模板与打印的写操作，需要管理员令牌才能查看。",
  auditRefresh: "刷新审计",
  auditLoading: "加载中…",
  auditEmpty: "还没有审计记录。",
  auditFilterAll: "全部",
  auditFilterTemplates: "模板",
  auditFilterPrints: "打印",
  auditCountFmt: "显示 {shown} / 共 {total} 条",
  auditNoServer: "还没有配置服务器。",
  auditUnauthorized: "服务器拒绝了令牌。",
  auditUnreachable: "连不上服务器。",
  auditErrorFmt: "读取审计失败：{e}",
  auditRoleAdmin: "管理员",
  auditRoleViewer: "只读",
  auditActions: {
    "template.create": "创建模板",
    "template.update": "修改模板",
    "template.archive": "归档模板",
    "template.version": "保存版本",
    "template.rollback": "回滚版本",
    "template.publish": "发布模板",
    "template.submit": "提交审核",
    "template.approve": "审核通过",
    "template.reject": "退回修改",
    "template.comment": "添加评论",
    "template.comment.resolve": "评论标记解决/重开",
    "print.send": "发送打印",
    "print.reprint": "补打",
    "print.import": "导入打印记录",
  },
};

const zhHant: ServerStrings = {
  heading: "我的伺服器",
  intro: "每台電腦可以連自己的伺服器。位址只存在本機，權杖存進系統憑證庫。",
  urlLabel: "伺服器位址",
  urlPlaceholder: "http://192.168.1.10:8787",
  urlHint: "填主機和連接埠即可，會自動補 /api/v1；留空則用這個版本自帶的位址（如果有）。",
  tokenLabel: "存取權杖",
  tokenHint: "與「伺服器」列印方式共用同一個權杖。留空表示保留已存的權杖。",
  save: "儲存",
  saved: "已儲存",
  test: "測試連線",
  testing: "正在連線…",
  testOkFmt: "連線成功 · 伺服器 {version}",
  testFailFmt: "連不上：{reason}",
  clear: "清除",
  invalid: "這不是一個 http(s) 位址。",
  auditHeading: "權限與稽核",
  auditHint: "可為看板或車間螢幕單獨設定唯讀權杖（LWLABEL_READONLY_TOKEN）：可瀏覽範本與列印紀錄，但不能修改。這裡記錄範本與列印的寫入操作，需要管理員權杖才能查看。",
  auditRefresh: "重新整理稽核",
  auditLoading: "載入中…",
  auditEmpty: "還沒有稽核紀錄。",
  auditFilterAll: "全部",
  auditFilterTemplates: "範本",
  auditFilterPrints: "列印",
  auditCountFmt: "顯示 {shown} / 共 {total} 筆",
  auditNoServer: "還沒有設定伺服器。",
  auditUnauthorized: "伺服器拒絕了權杖。",
  auditUnreachable: "連不上伺服器。",
  auditErrorFmt: "讀取稽核失敗：{e}",
  auditRoleAdmin: "管理員",
  auditRoleViewer: "唯讀",
  auditActions: {
    "template.create": "建立範本",
    "template.update": "修改範本",
    "template.archive": "封存範本",
    "template.version": "儲存版本",
    "template.rollback": "回滾版本",
    "template.publish": "發佈範本",
    "template.submit": "提交審核",
    "template.approve": "審核通過",
    "template.reject": "退回修改",
    "template.comment": "新增評論",
    "template.comment.resolve": "評論標記解決/重開",
    "print.send": "傳送列印",
    "print.reprint": "補印",
    "print.import": "匯入列印紀錄",
  },
};

const byLocale: Partial<Record<ChromeLocale, ServerStrings>> = {
  "zh-hans": zhHans,
  "zh-hant": zhHant,
};

export function serverStringsFor(locale: string): ServerStrings {
  return byLocale[locale as ChromeLocale] ?? en;
}

export const serverStringsAnchor = en;
