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
};

const byLocale: Partial<Record<ChromeLocale, ServerStrings>> = {
  "zh-hans": zhHans,
  "zh-hant": zhHant,
};

export function serverStringsFor(locale: string): ServerStrings {
  return byLocale[locale as ChromeLocale] ?? en;
}

export const serverStringsAnchor = en;
