interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  scheduleMode: { en: 'Software serial schedule', 'zh-hans': '软件序号调度', 'zh-hant': '軟體序號排程' },
  scheduleHint: {
    en: 'Expands the job in software for rollover, skipped suffixes and resume; overrides firmware ^SN/^SF while enabled.',
    'zh-hans': '启用后在软件中展开作业，支持回绕、跳号与断号续打，并替代打印机固件 ^SN/^SF。',
    'zh-hant': '啟用後在軟體中展開作業，支援回繞、跳號與斷號續打，並替代印表機韌體 ^SN/^SF。',
  },
  copiesMode: { en: 'Copies behavior', 'zh-hans': '份数规则', 'zh-hant': '份數規則' },
  perSerial: { en: 'Same serial for all copies', 'zh-hans': '同一序号重复打印份数', 'zh-hant': '同一序號重複列印份數' },
  perCopy: { en: 'Advance every copy', 'zh-hans': '每份递增一个序号', 'zh-hant': '每份遞增一個序號' },
  max: { en: 'Max serial (rollover)', 'zh-hans': '最大序号（回绕）', 'zh-hant': '最大序號（回繞）' },
  maxPlaceholder: { en: 'Unbounded', 'zh-hans': '不限制', 'zh-hant': '不限制' },
  skipSuffixes: { en: 'Skip last digits', 'zh-hans': '跳过尾号', 'zh-hant': '跳過尾號' },
  skipPlaceholder: { en: 'e.g. 4,7', 'zh-hans': '如 4,7', 'zh-hant': '如 4,7' },
  resume: { en: 'Resume from template state', 'zh-hans': '按模板保存并续打', 'zh-hant': '依模板儲存並續打' },
  resumeHint: {
    en: 'Last printed serial is saved in this template and continues from the next value.',
    'zh-hans': '最后打印的序号保存在本模板中，下次从下一个值继续。',
    'zh-hant': '最後列印的序號儲存在本模板中，下次從下一個值繼續。',
  },
  seedRequired: {
    en: 'Seed must contain digits for software scheduling.',
    'zh-hans': '种子内容必须包含数字才能启用软件序号调度。',
    'zh-hant': '種子內容必須包含數字才能啟用軟體序號排程。',
  },
  nextPreview: { en: 'Next job starts at', 'zh-hans': '下次起始序号', 'zh-hant': '下次起始序號' },
  lastUsed: { en: 'Last printed serial', 'zh-hans': '上次打印序号', 'zh-hant': '上次列印序號' },
  counterNone: { en: 'not printed yet', 'zh-hans': '尚未打印', 'zh-hant': '尚未列印' },
  resetCounter: { en: 'Reset counter', 'zh-hans': '重置计数器', 'zh-hant': '重設計數器' },
  resetCounterHint: {
    en: 'Clears the saved counter so the next job restarts from the seed.',
    'zh-hans': '清除已保存的计数，下次打印从种子序号重新开始。',
    'zh-hant': '清除已儲存的計數，下次列印從種子序號重新開始。',
  },
} satisfies Record<string, Tri>;

export type SerialScheduleStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function serialScheduleStrings(locale: string): SerialScheduleStrings {
  const out = {} as SerialScheduleStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}