interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  heading: { en: 'Serial job', 'zh-hans': '序号与打印数量', 'zh-hant': '序號與列印數量' },
  startSerial: { en: 'Start serial (this job)', 'zh-hans': '本次起始流水号', 'zh-hant': '本次起始流水號' },
  startPlaceholder: { en: 'Template default', 'zh-hans': '留空用模板默认/续打值', 'zh-hant': '留空用範本預設/續打值' },
  autoContinue: {
    en: 'Next job continues after the last printed serial',
    'zh-hans': '下次接着本次最后一张继续打',
    'zh-hant': '下次接著本次最後一張繼續打',
  },
  records: { en: '{n} records', 'zh-hans': '{n} 条记录', 'zh-hant': '{n} 筆記錄' },
  copies: { en: '{n} copies each', 'zh-hans': '每条 {n} 份', 'zh-hant': '每筆 {n} 份' },
  totalLabels: {
    en: '{n} physical labels in this job',
    'zh-hans': '本次共产生 {n} 张物理标签',
    'zh-hant': '本次共產生 {n} 張實體標籤',
  },
  startValue: { en: 'Start serial {v}', 'zh-hans': '起始序号 {v}', 'zh-hant': '起始序號 {v}' },
} satisfies Record<string, Tri>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function printJobStrings(locale: string) {
  const out = {} as Record<keyof typeof S, string>;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
