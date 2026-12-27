/** Strings for the global serial counter manager dialog. en / 简 / 繁. */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Serial number counters', 'zh-hans': '序列号计数器', 'zh-hant': '序號計數器' },
  hint: {
    en: 'Inspect and reset resume counters for every serial field in this label.',
    'zh-hans': '集中查看并重置当前标签中所有序列字段的续打计数器。',
    'zh-hant': '集中檢視並重設目前標籤中所有序號欄位的續打計數器。',
  },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  empty: {
    en: 'No serial fields in this label yet. Turn on serial mode for a text or barcode field first.',
    'zh-hans': '当前标签还没有序列字段。请先在文本或条码字段中开启序列模式。',
    'zh-hant': '目前標籤還沒有序號欄位。請先在文字或條碼欄位中開啟序號模式。',
  },
  field: { en: 'Field', 'zh-hans': '字段', 'zh-hant': '欄位' },
  current: { en: 'Last printed', 'zh-hans': '上次打印值', 'zh-hant': '上次列印值' },
  next: { en: 'Next value', 'zh-hans': '下次打印值', 'zh-hant': '下次列印值' },
  none: { en: 'Not started', 'zh-hans': '尚未开始', 'zh-hant': '尚未開始' },
  page: { en: 'Page {n}', 'zh-hans': '第 {n} 页', 'zh-hant': '第 {n} 頁' },
  set: { en: 'Apply', 'zh-hans': '设为基准', 'zh-hant': '設為基準' },
  reset: { en: 'Reset', 'zh-hans': '重置', 'zh-hant': '重設' },
  resetAll: { en: 'Reset all', 'zh-hans': '全部重置', 'zh-hant': '全部重設' },
  resetAllConfirm: {
    en: 'Reset every serial counter in this label? The next print will start again from each field\u2019s seed.',
    'zh-hans': '要重置当前标签的全部序列计数器吗？下次打印会从各字段的起始值重新开始。',
    'zh-hant': '要重設目前標籤的全部序號計數器嗎？下次列印會從各欄位的起始值重新開始。',
  },
  resetAllDone: { en: 'Reset all', 'zh-hans': '全部重置', 'zh-hant': '全部重設' },
  cancel: { en: 'Cancel', 'zh-hans': '取消', 'zh-hant': '取消' },
  invalidValue: { en: 'Enter a whole number', 'zh-hans': '请输入整数', 'zh-hant': '請輸入整數' },
  activeCount: { en: '{n} with counters', 'zh-hans': '{n} 个已计数', 'zh-hant': '{n} 個已計數' },
} satisfies Record<string, Tri>;

export type SerialCounterStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function serialCounterStrings(locale: string): SerialCounterStrings {
  const out = {} as SerialCounterStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}