/**
 * Strings for the standalone print station (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  menuLabel: { en: 'Print station', 'zh-hans': '打印站', 'zh-hant': '列印站' },
  title: { en: 'Print station', 'zh-hans': '打印站', 'zh-hant': '列印站' },
  subtitle: {
    en: 'Fill in the label fields, check the preview, then print. Closing clears the entered values.',
    'zh-hans': '填写标签字段、核对预览后直接打印；关闭窗口会清空本次填写值。',
    'zh-hant': '填寫標籤欄位、核對預覽後直接列印；關閉視窗會清空本次填寫值。',
  },
  formHeading: { en: 'Label fields', 'zh-hans': '标签内容', 'zh-hant': '標籤內容' },
  outputHeading: { en: 'Print output', 'zh-hans': '打印输出', 'zh-hant': '列印輸出' },
  previewHeading: { en: 'Preview', 'zh-hans': '预览', 'zh-hant': '預覽' },
  noFormTitle: {
    en: 'This design has no print form yet',
    'zh-hans': '当前设计还没有打印表单',
    'zh-hant': '目前設計還沒有列印表單',
  },
  noFormHint: {
    en: 'Create a print form in the Variables panel to show editable fields here. The station can still print with the current variable defaults.',
    'zh-hans': '在变量面板创建打印表单后，这里会显示可填写字段。现在仍可按变量默认值打印。',
    'zh-hant': '在變數面板建立列印表單後，這裡會顯示可填寫欄位。現在仍可按變數預設值列印。',
  },
  defaultsHeading: { en: 'Current variable values', 'zh-hans': '当前变量值', 'zh-hant': '目前變數值' },
  emptyValue: { en: '(empty)', 'zh-hans': '（空）', 'zh-hant': '（空）' },
  fillRequired: {
    en: 'Fill in the required fields before printing.',
    'zh-hans': '请先填写必填字段再打印。',
    'zh-hant': '請先填寫必填欄位再列印。',
  },
} satisfies Record<string, Tri>;

export type PrintStationStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function printStationStrings(locale: string): PrintStationStrings {
  const out = {} as PrintStationStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}