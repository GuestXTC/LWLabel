/**
 * Strings for the rich-text editor, hand-written in the three languages this
 * fork maintains (same rule as formulaStrings): every other locale falls back
 * to English.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Rich text runs', 'zh-hans': '富文本片段', 'zh-hant': '富文本片段' },
  baseFont: { en: 'Base font size (dots)', 'zh-hans': '基础字号（点）', 'zh-hant': '基礎字號（點）' },
  alignment: { en: 'Alignment', 'zh-hans': '对齐', 'zh-hant': '對齊' },
  alignLeft: { en: 'Left', 'zh-hans': '左对齐', 'zh-hant': '左對齊' },
  alignCenter: { en: 'Center', 'zh-hans': '居中', 'zh-hant': '居中' },
  alignRight: { en: 'Right', 'zh-hans': '右对齐', 'zh-hant': '右對齊' },
  lineSpacing: { en: 'Line spacing (dots)', 'zh-hans': '行距（点）', 'zh-hant': '行距（點）' },
  blockWidth: { en: 'Wrap width (dots, 0 = off)', 'zh-hans': '换行宽度（点，0=关闭）', 'zh-hant': '換行寬度（點，0=關閉）' },
  reverse: { en: 'Reverse (white on black)', 'zh-hans': '反白（黑底白字）', 'zh-hant': '反白（黑底白字）' },
  runText: { en: 'Text', 'zh-hans': '文本', 'zh-hant': '文本' },
  bold: { en: 'Bold', 'zh-hans': '加粗', 'zh-hant': '加粗' },
  underline: { en: 'Underline', 'zh-hans': '下划线', 'zh-hant': '底線' },
  script: { en: 'Baseline', 'zh-hans': '上下标', 'zh-hant': '上下標' },
  scriptNone: { en: 'Normal', 'zh-hans': '正常', 'zh-hant': '正常' },
  scriptSuper: { en: 'Superscript', 'zh-hans': '上标', 'zh-hant': '上標' },
  scriptSub: { en: 'Subscript', 'zh-hans': '下标', 'zh-hant': '下標' },
  runSize: { en: 'Size override (0 = inherit)', 'zh-hans': '字号覆盖（0=继承）', 'zh-hant': '字號覆蓋（0=繼承）' },
  runColor: { en: 'Colour', 'zh-hans': '颜色', 'zh-hant': '顏色' },
  addRun: { en: 'Add run', 'zh-hans': '添加片段', 'zh-hant': '添加片段' },
  removeRun: { en: 'Remove', 'zh-hans': '删除', 'zh-hant': '刪除' },
  hint: {
    en: 'Each run can carry its own weight, size and colour. Use \\n inside text for a hard break.',
    'zh-hans': '每个片段可单独设置加粗、字号和颜色；文本中用 \\n 强制换行。',
    'zh-hant': '每個片段可單獨設置加粗、字號和顏色；文本中用 \\n 強制換行。',
  },
} satisfies Record<string, Tri>;

export type RichTextStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

/** Resolves every rich-text UI string for `locale`, falling back to English. */
export function richTextStrings(locale: string): RichTextStrings {
  const out = {} as RichTextStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
