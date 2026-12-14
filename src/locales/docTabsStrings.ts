/**
 * Strings for the document tab strip (en / 简 / 繁, English fallback).
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  untitled: { en: 'Untitled', 'zh-hans': '未命名', 'zh-hant': '未命名' },
  openDocs: { en: 'Open documents', 'zh-hans': '已打开的文档', 'zh-hant': '已開啟的文件' },
  unsaved: { en: 'Unsaved', 'zh-hans': '未保存', 'zh-hant': '未儲存' },
  closeFmt: { en: 'Close {name}', 'zh-hans': '关闭 {name}', 'zh-hant': '關閉 {name}' },
  close: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  // 关闭前的那一次确认：未保存的修改随标签关掉就找不回来。
  closeDirtyFmt: {
    en: '“{name}” has unsaved changes. Close it and lose those changes?',
    'zh-hans': '「{name}」还有未保存的修改。关闭后这些修改会丢失，确定关闭吗？',
    'zh-hant': '「{name}」還有未儲存的修改。關閉後這些修改會遺失，確定關閉嗎？',
  },
  newDoc: { en: 'New document', 'zh-hans': '新建文档', 'zh-hant': '新增文件' },
} satisfies Record<string, Tri>;

export type DocTabsStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function docTabsStrings(locale: string): DocTabsStrings {
  const out = {} as DocTabsStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
