/**
 * Strings for the local print queue (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  button: {
    en: 'Queue',
    'zh-hans': '队列',
    'zh-hant': '队列',
  },
  title: {
    en: 'Print queue',
    'zh-hans': '打印队列',
    'zh-hant': '列印佇列',
  },
  empty: {
    en: 'No jobs yet. Sending a label queues it here.',
    'zh-hans': '还没有作业；打印标签后会排到这里。',
    'zh-hant': '還沒有作業；列印標籤後會排到這裡。',
  },
  clear: {
    en: 'Clear finished',
    'zh-hans': '清除已完成',
    'zh-hant': '清除已完成',
  },
  pause: {
    en: 'Pause',
    'zh-hans': '暂停',
    'zh-hant': '暫停',
  },
  resume: {
    en: 'Resume',
    'zh-hans': '继续',
    'zh-hant': '繼續',
  },
  paused: {
    en: 'paused',
    'zh-hans': '已暂停',
    'zh-hant': '已暫停',
  },
  pausedHint: {
    en: 'A job failed — the queue is paused. Check the printer, then resume.',
    'zh-hans': '打印失败，队列已暂停；检查打印机后点击「继续」。',
    'zh-hant': '列印失敗，佇列已暫停；檢查印表機後點擊「繼續」。',
  },
  cancel: {
    en: 'Cancel',
    'zh-hans': '取消',
    'zh-hant': '取消',
  },
  moveUp: {
    en: 'Move up',
    'zh-hans': '上移',
    'zh-hant': '上移',
  },
  moveDown: {
    en: 'Move down',
    'zh-hans': '下移',
    'zh-hant': '下移',
  },
  retry: {
    en: 'Retry',
    'zh-hans': '重试',
    'zh-hant': '重試',
  },
  statusQueued: {
    en: 'Queued',
    'zh-hans': '排队中',
    'zh-hant': '排隊中',
  },
  statusSending: {
    en: 'Sending',
    'zh-hans': '发送中',
    'zh-hant': '傳送中',
  },
  statusDone: {
    en: 'Sent',
    'zh-hans': '已发送',
    'zh-hant': '已傳送',
  },
  statusFailed: {
    en: 'Failed',
    'zh-hans': '失败',
    'zh-hant': '失敗',
  },
  pendingFmt: {
    en: '{n} pending',
    'zh-hans': '{n} 个待打印',
    'zh-hant': '{n} 個待列印',
  },
  queuedFmt: {
    en: 'Added to the print queue',
    'zh-hans': '已加入打印队列，可在底部「队列」查看进度',
    'zh-hant': '已加入列印佇列，可在底部「队列」查看進度',
  },
} satisfies Record<string, Tri>;

export type PrintQueueStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function printQueueStrings(locale: string): PrintQueueStrings {
  const out = {} as PrintQueueStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
