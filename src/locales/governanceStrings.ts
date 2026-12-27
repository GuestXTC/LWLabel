interface Tri {
  en: string;
  "zh-hans": string;
  "zh-hant": string;
}

const S = {
  button: { en: "Governance", "zh-hans": "治理", "zh-hant": "治理" },
  title: { en: "Template governance", "zh-hans": "模板治理", "zh-hant": "範本治理" },
  close: { en: "Close", "zh-hans": "关闭", "zh-hant": "關閉" },
  refresh: { en: "Refresh", "zh-hans": "刷新", "zh-hant": "重新整理" },
  tabRoles: { en: "Roles", "zh-hans": "角色权限", "zh-hant": "角色權限" },
  tabAcl: { en: "Access control", "zh-hans": "访问控制", "zh-hant": "存取控制" },
  tabTokens: { en: "API tokens", "zh-hans": "API 令牌", "zh-hant": "API 權杖" },
  loading: { en: "Loading…", "zh-hans": "加载中…", "zh-hant": "載入中…" },
  configuredTokens: { en: "Configured token roles", "zh-hans": "已配置令牌角色", "zh-hant": "已設定權杖角色" },
  noConfiguredTokens: { en: "Only the admin token is configured.", "zh-hans": "当前仅配置了管理员令牌。", "zh-hant": "目前僅設定了管理員權杖。" },
  roleHeader: { en: "Role", "zh-hans": "角色", "zh-hant": "角色" },
  permissionsHeader: { en: "Permissions", "zh-hans": "权限", "zh-hant": "權限" },
  aclHint: {
    en: "Once any rule exists for a resource, only listed roles/users keep access. Admin always keeps full access.",
    "zh-hans": "资源一旦配置规则，仅列表中的角色/用户保留对应权限；管理员始终拥有全部权限。",
    "zh-hant": "資源一旦設定規則，僅清單中的角色／使用者保留對應權限；管理員始終擁有全部權限。",
  },
  resourceType: { en: "Type", "zh-hans": "类型", "zh-hant": "類型" },
  folder: { en: "Folder", "zh-hans": "文件夹", "zh-hant": "資料夾" },
  template: { en: "Template", "zh-hans": "模板", "zh-hant": "範本" },
  resourceId: { en: "Folder path or template id", "zh-hans": "文件夹路径或模板 ID", "zh-hant": "資料夾路徑或範本 ID" },
  principal: { en: "role:designer or user:alice", "zh-hans": "role:designer 或 user:alice", "zh-hant": "role:designer 或 user:alice" },
  permission: { en: "Permission", "zh-hans": "权限", "zh-hant": "權限" },
  read: { en: "Read", "zh-hans": "读取", "zh-hant": "讀取" },
  write: { en: "Write", "zh-hans": "写入", "zh-hant": "寫入" },
  review: { en: "Review", "zh-hans": "审核", "zh-hant": "審核" },
  addRule: { en: "Add rule", "zh-hans": "添加规则", "zh-hant": "新增規則" },
  remove: { en: "Remove", "zh-hans": "移除", "zh-hant": "移除" },
  noRules: { en: "No ACL rules yet — all authenticated roles keep their role permissions.", "zh-hans": "暂无 ACL 规则——所有已认证角色保留各自角色权限。", "zh-hant": "尚無 ACL 規則——所有已驗證角色保留各自角色權限。" },
  tokenName: { en: "Token name", "zh-hans": "令牌名称", "zh-hant": "權杖名稱" },
  tokenRole: { en: "Role", "zh-hans": "角色", "zh-hant": "角色" },
  tokenScopes: { en: "Scopes (comma separated, empty = all role permissions)", "zh-hans": "权限范围（逗号分隔，留空=角色全部权限）", "zh-hant": "權限範圍（逗號分隔，留空＝角色全部權限）" },
  tokenExpires: { en: "Expires at (ISO date, optional)", "zh-hans": "过期时间（ISO 日期，可选）", "zh-hant": "過期時間（ISO 日期，可選）" },
  createToken: { en: "Create token", "zh-hans": "创建令牌", "zh-hant": "建立權杖" },
  tokenRevealTitle: { en: "Copy this token now — it will not be shown again", "zh-hans": "请立即复制此令牌——之后不再显示", "zh-hant": "請立即複製此權杖——之後不再顯示" },
  copy: { en: "Copy", "zh-hans": "复制", "zh-hant": "複製" },
  copied: { en: "Copied", "zh-hans": "已复制", "zh-hant": "已複製" },
  rotate: { en: "Rotate", "zh-hans": "轮换", "zh-hant": "輪換" },
  revoke: { en: "Revoke", "zh-hans": "吊销", "zh-hant": "吊銷" },
  revoked: { en: "revoked", "zh-hans": "已吊销", "zh-hant": "已吊銷" },
  active: { en: "active", "zh-hans": "有效", "zh-hant": "有效" },
  neverUsed: { en: "never used", "zh-hans": "从未使用", "zh-hant": "從未使用" },
  noTokens: { en: "No server-issued API tokens.", "zh-hans": "尚无服务端签发的 API 令牌。", "zh-hant": "尚無伺服器簽發的 API 權杖。" },
  noPermission: { en: "This token cannot manage governance settings.", "zh-hans": "当前令牌无权管理治理设置。", "zh-hant": "目前權杖無權管理治理設定。" },
  failedFmt: { en: "Failed: {error}", "zh-hans": "操作失败：{error}", "zh-hant": "操作失敗：{error}" },
} satisfies Record<string, Tri>;

export type GovernanceStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === "zh-hans" ? entry["zh-hans"] : locale === "zh-hant" ? entry["zh-hant"] : entry.en;

export function governanceStrings(locale: string): GovernanceStrings {
  const out = {} as GovernanceStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}