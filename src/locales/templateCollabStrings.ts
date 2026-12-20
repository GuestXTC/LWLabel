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
} satisfies Record<string, Tri>;

export type TemplateCollabStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === "zh-hans" ? entry["zh-hans"] : locale === "zh-hant" ? entry["zh-hant"] : entry.en;

export function templateCollabStrings(locale: string): TemplateCollabStrings {
  const out = {} as TemplateCollabStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}