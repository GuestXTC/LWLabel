/**
 * Extra strings for the canvas right-click menu (align / rotate / rename
 * parent rows). en / 简 / 繁 with English fallback, same precedent as
 * defaultStylesStrings. The per-op labels reuse the fully translated
 * properties strings, so only genuinely new parent rows live here.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  align: { en: 'Align', 'zh-hans': '对齐', 'zh-hant': '對齊' },
  rotate: { en: 'Rotate', 'zh-hans': '旋转', 'zh-hant': '旋轉' },
  rotateCw: { en: 'Rotate 90° clockwise', 'zh-hans': '顺时针旋转 90°', 'zh-hant': '順時針旋轉 90°' },
  rotateCcw: { en: 'Rotate 90° counter-clockwise', 'zh-hans': '逆时针旋转 90°', 'zh-hant': '逆時針旋轉 90°' },
  rotate180: { en: 'Rotate 180°', 'zh-hans': '旋转 180°', 'zh-hant': '旋轉 180°' },
  rename: { en: 'Rename', 'zh-hans': '重命名', 'zh-hant': '重新命名' },
  apply: { en: 'Apply', 'zh-hans': '应用', 'zh-hant': '套用' },
  copyFormat: { en: 'Copy format', 'zh-hans': '复制格式', 'zh-hant': '複製格式' },
  pasteFormat: { en: 'Paste format', 'zh-hans': '粘贴格式', 'zh-hant': '貼上格式' },
  clearFormat: { en: 'Clear copied format', 'zh-hans': '清除已复制的格式', 'zh-hant': '清除已複製的格式' },
  pasteInPlace: { en: 'Paste in place', 'zh-hans': '原位粘贴', 'zh-hant': '原位貼上' },
} satisfies Record<string, Tri>;

export type CanvasMenuStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function canvasMenuStrings(locale: string): CanvasMenuStrings {
  const out = {} as CanvasMenuStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
