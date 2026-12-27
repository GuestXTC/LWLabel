/**
 * Strings for the template review / comment panel. en / 简 / 繁 with English
 * fallback, same precedent as printConditionStrings.
 */
interface Tri {
  en: string;
  "zh-hans": string;
  "zh-hant": string;
}

const S = {
  title: { en: "Team review", "zh-hans": "团队评审", "zh-hant": "團隊評審" },
  hint: {
    en: "Submit a draft for review, discuss a version, and keep decisions on record.",
    "zh-hans": "提交草稿给同事审核、围绕版本留言讨论，审核结论随模板保留。",
    "zh-hant": "提交草稿給同事審核、圍繞版本留言討論，審核結論隨範本保留。",
  },
  submit: { en: "Submit for review", "zh-hans": "提交审核", "zh-hant": "提交審核" },
  approve: { en: "Approve & publish", "zh-hans": "通过并发布", "zh-hant": "通過並發佈" },
  reject: { en: "Send back", "zh-hans": "退回修改", "zh-hant": "退回修改" },
  notePlaceholder: {
    en: "Review note or comment (optional for review actions)…",
    "zh-hans": "审核说明或评论（提交审核/退回时可留空）…",
    "zh-hant": "審核說明或評論（提交審核／退回時可留空）…",
  },
  postComment: { en: "Post comment", "zh-hans": "发表评论", "zh-hant": "發表評論" },
  loading: { en: "Loading comments…", "zh-hans": "正在加载评论…", "zh-hant": "正在載入評論…" },
  empty: { en: "No comments yet.", "zh-hans": "还没有评论。", "zh-hant": "還沒有評論。" },
  resolved: { en: "Resolved", "zh-hans": "已解决", "zh-hant": "已解決" },
  resolve: { en: "Mark resolved", "zh-hans": "标记已解决", "zh-hant": "標記已解決" },
  reopen: { en: "Reopen", "zh-hans": "重新打开", "zh-hant": "重新開啟" },
  lockedHint: {
    en: "In review: editing and new versions are locked until it is approved or sent back.",
    "zh-hans": "审核中：通过或退回前，不能修改或新增版本。",
    "zh-hant": "審核中：通過或退回前，不能修改或新增版本。",
  },
  noServer: { en: "No server is configured.", "zh-hans": "没有配置服务器。", "zh-hant": "沒有設定伺服器。" },
  unauthorized: { en: "The server refused the token.", "zh-hans": "服务器拒绝了令牌。", "zh-hant": "伺服器拒絕了權杖。" },
  unreachable: { en: "The server is out of reach.", "zh-hans": "服务器连不上。", "zh-hant": "伺服器連不上。" },
  errorFmt: { en: "Failed: {error}", "zh-hans": "操作失败：{error}", "zh-hant": "操作失敗：{error}" },
  lockTitle: { en: "Checkout", "zh-hans": "签出锁", "zh-hant": "簽出鎖" },
  unlocked: { en: "Available for editing", "zh-hans": "未签出，可编辑", "zh-hant": "未簽出，可編輯" },
  lockedByFmt: { en: "Checked out by {holder}", "zh-hans": "已由 {holder} 签出", "zh-hant": "已由 {holder} 簽出" },
  checkout: { en: "Check out", "zh-hans": "签出编辑", "zh-hant": "簽出編輯" },
  checkin: { en: "Check in", "zh-hans": "签入释放", "zh-hant": "簽入釋放" },
  lockNotePlaceholder: { en: "Checkout note (optional)", "zh-hans": "签出说明（可选）", "zh-hant": "簽出說明（可選）" },
  envTitle: { en: "Promotion", "zh-hans": "环境晋级", "zh-hant": "環境晉級" },
  envDev: { en: "Promote to Dev", "zh-hans": "晋级 Dev", "zh-hant": "晉級 Dev" },
  envQa: { en: "Promote to QA", "zh-hans": "晋级 QA", "zh-hant": "晉級 QA" },
  envProd: { en: "Promote to Prod", "zh-hans": "晋级 Prod", "zh-hant": "晉級 Prod" },
  envNotPromoted: { en: "not promoted", "zh-hans": "未晋级", "zh-hant": "未晉級" },
  reviewHistoryTitle: { en: "Approval trail", "zh-hans": "审批记录", "zh-hant": "審批記錄" },
  noReviews: { en: "No review events yet.", "zh-hans": "暂无审批记录。", "zh-hant": "暫無審批記錄。" },
  actionSubmit: { en: "submitted", "zh-hans": "提交审核", "zh-hant": "提交審核" },
  actionApprove: { en: "approved", "zh-hans": "通过", "zh-hant": "通過" },
  actionReject: { en: "sent back", "zh-hans": "退回", "zh-hant": "退回" },
  serverRoleFmt: { en: "role: {role}", "zh-hans": "角色：{role}", "zh-hant": "角色：{role}" },
  signTitle: { en: "Electronic signature", "zh-hans": "电子签名", "zh-hant": "電子簽名" },
  signHint: {
    en: "Evidence only: signer identity, meaning, reason and content hash are recorded in the audit chain.",
    "zh-hans": "仅作合规证据：记录签署人、含义、原因与内容哈希，并写入审计链。",
    "zh-hant": "僅作合規證據：記錄簽署人、含義、原因與內容雜湊，並寫入審計鏈。",
  },
  signMeaning: { en: "Meaning", "zh-hans": "签署含义", "zh-hant": "簽署含義" },
  meaningApproved: { en: "Approved", "zh-hans": "批准", "zh-hant": "批准" },
  meaningReviewed: { en: "Reviewed", "zh-hans": "已审核", "zh-hant": "已審核" },
  meaningReleased: { en: "Released", "zh-hans": "放行", "zh-hant": "放行" },
  meaningAcknowledged: { en: "Acknowledged", "zh-hans": "知悉确认", "zh-hant": "知悉確認" },
  signReasonPlaceholder: { en: "Reason for signing (required)", "zh-hans": "签署原因（必填）", "zh-hant": "簽署原因（必填）" },
  signConfirmPlaceholder: {
    en: "Re-enter current token or signing password",
    "zh-hans": "再次输入当前令牌或签名密码",
    "zh-hant": "再次輸入目前權杖或簽名密碼",
  },
  signButton: { en: "Sign", "zh-hans": "签名", "zh-hant": "簽名" },
  signedNotice: { en: "Signature recorded.", "zh-hans": "电子签名已记录。", "zh-hant": "電子簽名已記錄。" },
} satisfies Record<string, Tri>;

export type TemplateCollabStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === "zh-hans" ? entry["zh-hans"] : locale === "zh-hant" ? entry["zh-hant"] : entry.en;

export function templateCollabStrings(locale: string): TemplateCollabStrings {
  const out = {} as TemplateCollabStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}