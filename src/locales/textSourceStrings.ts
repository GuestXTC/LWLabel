/**
 * Strings for named text objects used as read-only variables (text sources).
 * en / 简 / 繁, English fallback (same precedent as autoLengthStrings).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  paletteTitle: { en: 'Text variables', 'zh-hans': '文本变量', 'zh-hant': '文字變數' },
  paletteHint: {
    en: 'Name a text object in Properties, then insert it here or write its name in a formula, e.g. upper(Name).',
    'zh-hans': '在属性面板给文本命名后，可在这里插入 «名称»，或在公式里直接写名称，如 upper(名称)。',
    'zh-hant': '在屬性面板給文字命名後，可在這裡插入 «名稱»，或在公式裡直接寫名稱，如 upper(名稱)。',
  },
  nameHint: {
    en: 'Named texts can be referenced as variables: «Name» in text, Name in formulas (letters, digits, _; not starting with a digit).',
    'zh-hans': '命名后可被引用为变量：文本里插 «名称»，公式里写 名称（只能含字母、汉字、数字、下划线，且不能以数字开头）。',
    'zh-hant': '命名後可被引用為變數：文字裡插 «名稱»，公式裡寫 名稱（只能含字母、漢字、數字、底線，且不能以數字開頭）。',
  },
  issueInvalid: {
    en: 'Not referenceable: use letters, digits or _ (not starting with a digit).',
    'zh-hans': '暂不可引用：名称只能含字母、汉字、数字、下划线，且不能以数字开头。',
    'zh-hant': '暫不可引用：名稱只能含字母、漢字、數字、底線，且不能以數字開頭。',
  },
  issueVariable: {
    en: 'A variable has the same name; the variable wins.',
    'zh-hans': '与已有变量同名，变量优先，此文本暂不可引用。',
    'zh-hant': '與既有變數同名，變數優先，此文字暫不可引用。',
  },
  issueDuplicate: {
    en: 'Another text has the same name; only the first one is referenced.',
    'zh-hans': '与其他文本重名，只有第一个同名文本可被引用。',
    'zh-hant': '與其他文字重名，只有第一個同名文字可被引用。',
  },
} satisfies Record<string, Tri>;

export type TextSourceStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function textSourceStrings(locale: string): TextSourceStrings {
  const out = {} as TextSourceStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}