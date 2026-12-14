/**
 * Extra strings for the named style sheet. en / 简 / 繁 with English fallback,
 * same precedent as canvasMenuStrings.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Named styles', 'zh-hans': '命名样式', 'zh-hant': '命名樣式' },
  hint: {
    en: 'Save a look once, apply it to any object of the same family.',
    'zh-hans': '把一套外观存成命名样式，之后可套用到同类对象。',
    'zh-hant': '把一套外觀存成命名樣式，之後可套用到同類物件。',
  },
  nameLabel: { en: 'Style name', 'zh-hans': '样式名称', 'zh-hant': '樣式名稱' },
  namePlaceholder: { en: 'e.g. Body / Label frame', 'zh-hans': '如：正文 / 标签框', 'zh-hant': '如：正文 / 標籤框' },
  save: { en: 'Save', 'zh-hans': '保存', 'zh-hant': '儲存' },
  pick: { en: 'Pick', 'zh-hans': '拾取', 'zh-hant': '拾取' },
  pickFirst: {
    en: 'Pick a look first (Copy format), then name and save it.',
    'zh-hans': '先用「复制格式」拾取外观，再命名保存。',
    'zh-hant': '先用「複製格式」拾取外觀，再命名儲存。',
  },
  familyMismatch: {
    en: 'The picked look belongs to another family and cannot be saved here.',
    'zh-hans': '所拾取的外观属于其他类别，不能保存在这里。',
    'zh-hant': '所拾取的外觀屬於其他類別，不能儲存在這裡。',
  },
  empty: { en: 'No saved styles for this family yet.', 'zh-hans': '此类尚无保存的样式。', 'zh-hant': '此類尚無儲存的樣式。' },
  apply: { en: 'Apply', 'zh-hans': '应用', 'zh-hant': '套用' },
  remove: { en: 'Delete', 'zh-hans': '删除', 'zh-hant': '刪除' },
} satisfies Record<string, Tri>;

export type NamedStyleStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function namedStyleStrings(locale: string): NamedStyleStrings {
  const out = {} as NamedStyleStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
