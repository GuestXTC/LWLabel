interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Template clock & holiday rules', 'zh-hans': '模板时钟与节假日规则', 'zh-hant': '範本時鐘與節假日規則' },
  holidays: { en: 'Holiday dates (yyyy-MM-dd)', 'zh-hans': '节假日日期（yyyy-MM-dd）', 'zh-hant': '節假日日期（yyyy-MM-dd）' },
  holidaysPlaceholder: {
    en: 'e.g. 2026-10-01, 2026-10-02 (comma or space separated)',
    'zh-hans': '如 2026-10-01, 2026-10-02（逗号或空格分隔）',
    'zh-hant': '如 2026-10-01, 2026-10-02（逗號或空格分隔）',
  },
  rollWorkday: {
    en: 'Roll clock dates on weekends/holidays to next workday',
    'zh-hans': '时钟日期遇周末/节假日顺延至下一个工作日',
    'zh-hant': '時鐘日期遇週末/節假日順延至下一個工作日',
  },
  refreshPerLabel: {
    en: 'Refresh clock for every label/copy at print time',
    'zh-hans': '打印时逐张/逐份实时刷新时钟',
    'zh-hant': '列印時逐張/逐份即時刷新時鐘',
  },
  refreshHint: {
    en: 'Expands the job into one clock evaluation per copy; leave off to evaluate once per job.',
    'zh-hans': '开启后按份数逐张重新计算时钟；关闭则整个作业共用一次求值时刻。',
    'zh-hant': '開啟後按份數逐張重新計算時鐘；關閉則整個作業共用一次求值時刻。',
  },
  rollHint: {
    en: 'Uses the holiday list above plus Saturday/Sunday; applies to «clock:…» markers and workday() formulas.',
    'zh-hans': '使用上方节假日列表与周六/周日；作用于 «clock:…» 时钟标记与 workday() 公式。',
    'zh-hant': '使用上方節假日列表與週六/週日；作用於 «clock:…» 時鐘標記與 workday() 公式。',
  },
} satisfies Record<string, Tri>;

export type ClockStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function clockStrings(locale: string): ClockStrings {
  const out = {} as ClockStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}