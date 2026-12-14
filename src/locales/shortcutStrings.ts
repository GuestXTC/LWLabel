/**
 * Strings for the keyboard-shortcut editor. en / 简 / 繁 with English fallback,
 * same precedent as canvasMenuStrings.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  heading: { en: 'Keyboard shortcuts', 'zh-hans': '键盘快捷键', 'zh-hant': '鍵盤快捷鍵' },
  hint: {
    en: 'Click a key to record a new one. Esc cancels, Backspace unbinds.',
    'zh-hans': '点击键位即可录制新键；Esc 取消，Backspace 清除绑定。',
    'zh-hant': '點擊鍵位即可錄製新鍵；Esc 取消，Backspace 清除綁定。',
  },
  recording: { en: 'Press a key…', 'zh-hans': '请按新键…', 'zh-hant': '請按新鍵…' },
  unbound: { en: 'Unbound', 'zh-hans': '未绑定', 'zh-hant': '未綁定' },
  reservedKey: {
    en: 'That key needs Ctrl, Cmd or Alt — bare letters would clash with typing.',
    'zh-hans': '该键需要搭配 Ctrl、Cmd 或 Alt；纯字母会和输入冲突。',
    'zh-hant': '該鍵需要搭配 Ctrl、Cmd 或 Alt；純字母會和輸入衝突。',
  },
  conflictFmt: {
    en: 'Already used by “{action}”. Pick another key.',
    'zh-hans': '已被「{action}」占用，请换一个键。',
    'zh-hant': '已被「{action}」佔用，請換一個鍵。',
  },
  reset: { en: 'Restore defaults', 'zh-hans': '恢复默认', 'zh-hant': '恢復預設' },
  modified: { en: 'Custom', 'zh-hans': '已自定义', 'zh-hant': '已自訂' },
  actionUndo: { en: 'Undo', 'zh-hans': '撤销', 'zh-hant': '復原' },
  actionRedo: { en: 'Redo', 'zh-hans': '重做', 'zh-hant': '重做' },
  actionSelectAll: { en: 'Select all', 'zh-hans': '全选', 'zh-hant': '全選' },
  actionDuplicate: { en: 'Duplicate', 'zh-hans': '复制副本', 'zh-hant': '複製副本' },
  actionCopy: { en: 'Copy', 'zh-hans': '复制', 'zh-hant': '複製' },
  actionPaste: { en: 'Paste', 'zh-hans': '粘贴', 'zh-hant': '貼上' },
  actionPasteInPlace: { en: 'Paste in place', 'zh-hans': '原位粘贴', 'zh-hant': '原位貼上' },
  actionCopyFormat: { en: 'Copy format', 'zh-hans': '复制格式', 'zh-hant': '複製格式' },
  actionPasteFormat: { en: 'Paste format', 'zh-hans': '粘贴格式', 'zh-hant': '貼上格式' },
  actionLock: { en: 'Lock', 'zh-hans': '锁定', 'zh-hant': '鎖定' },
  actionUnlock: { en: 'Unlock', 'zh-hans': '解锁', 'zh-hant': '解鎖' },
  actionGroup: { en: 'Group', 'zh-hans': '成组', 'zh-hant': '組成群組' },
  actionUngroup: { en: 'Ungroup', 'zh-hans': '解组', 'zh-hant': '解散群組' },
  actionToggleGrid: { en: 'Toggle grid', 'zh-hans': '显示/隐藏网格', 'zh-hant': '顯示/隱藏網格' },
  actionToggleSnap: { en: 'Toggle snap', 'zh-hans': '开关吸附', 'zh-hant': '開關貼齊' },
  actionRotateView: { en: 'Rotate view', 'zh-hans': '旋转视图', 'zh-hant': '旋轉檢視' },
} satisfies Record<string, Tri>;

export type ShortcutStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function shortcutStrings(locale: string): ShortcutStrings {
  const out = {} as ShortcutStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
