/**
 * Strings for the first-run welcome card. en / 简 / 繁 with English fallback,
 * same precedent as canvasMenuStrings.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  title: { en: 'Start from something', 'zh-hans': '从一个起点开始', 'zh-hant': '從一個起點開始' },
  subtitle: {
    en: 'The canvas is empty. Pick a starting point, or drop an object from the library on the left.',
    'zh-hans': '画布还是空的。选一个起点，或从左边的素材库拖一个对象进来。',
    'zh-hant': '畫布還是空的。選一個起點，或從左邊的素材庫拖一個物件進來。',
  },
  emptyTitle: { en: 'No label open', 'zh-hans': '未打开标签', 'zh-hant': '未開啟標籤' },
  emptySubtitle: {
    en: 'Create a blank label or open an existing design to start editing.',
    'zh-hans': '新建一个空白标签，或打开已有设计开始编辑。',
    'zh-hant': '新建一個空白標籤，或開啟已有設計開始編輯。',
  },
  newBlank: { en: 'New label', 'zh-hans': '新建标签', 'zh-hant': '新建標籤' },
  newBlankHint: {
    en: 'Pick a size and resolution, then start designing.',
    'zh-hans': '选择常用尺寸和分辨率，然后开始设计。',
    'zh-hant': '選擇常用尺寸和解析度，然後開始設計。',
  },
  templates: { en: 'Browse templates', 'zh-hans': '浏览模板', 'zh-hant': '瀏覽範本' },
  ai: { en: 'Generate with AI', 'zh-hans': 'AI 生成标签', 'zh-hant': 'AI 產生標籤' },
  aiHint: {
    en: 'Describe the label; preview the validated result before applying.',
    'zh-hans': '描述用途和字段，先看校验结果，再决定是否应用到画布。',
    'zh-hant': '描述用途和欄位，先看校驗結果，再決定是否套用到畫布。',
  },
  templatesHint: {
    en: 'Ready-made layouts for shipping, retail, food and more.',
    'zh-hans': '物流、零售、食品等现成版式。',
    'zh-hant': '物流、零售、食品等現成版式。',
  },
  openFile: { en: 'Open a design', 'zh-hans': '打开设计文件', 'zh-hant': '開啟設計檔案' },
  openFileHint: {
    en: 'Continue with a .lw, .prn or saved LWLabel design.',
    'zh-hans': '继续编辑 .lw、.prn 或已保存的设计。',
    'zh-hant': '繼續編輯 .lw、.prn 或已儲存的設計。',
  },
  importZpl: { en: 'Import ZPL', 'zh-hans': '导入 ZPL', 'zh-hant': '匯入 ZPL' },
  importZplHint: {
    en: 'Paste ZPL from another tool and keep editing.',
    'zh-hans': '把别的工具产出的 ZPL 粘进来继续改。',
    'zh-hant': '把別的工具產出的 ZPL 貼進來繼續改。',
  },
  printer: { en: 'Connect a printer', 'zh-hans': '连接打印机', 'zh-hant': '連接印表機' },
  printerHint: {
    en: 'Pick a driver or a network printer before printing.',
    'zh-hans': '打印前先选驱动或网络打印机。',
    'zh-hant': '列印前先選驅動或網路印表機。',
  },
  shortcuts: { en: 'Keyboard shortcuts', 'zh-hans': '快捷键', 'zh-hant': '快速鍵' },
  shortcutsHint: {
    en: 'Every command has a key, and you can rebind them.',
    'zh-hans': '每个命令都有键位，也可以自己改。',
    'zh-hant': '每個命令都有鍵位，也可以自己改。',
  },
  dismiss: { en: 'Hide this panel', 'zh-hans': '不再显示', 'zh-hant': '不再顯示' },
  setupTitle: {
    en: 'Set up your printer and print a test page',
    'zh-hans': '先配置打印机并打印测试页',
    'zh-hant': '先設定印表機並列印測試頁',
  },
  setupHint: {
    en: 'Auto-detect the model, apply a 50×40 / 100×70 paper preset and confirm output in seconds.',
    'zh-hans': '自动识别机型，套用 50×40 / 100×70 标签纸预设，几十秒确认出纸。',
    'zh-hant': '自動識別機型，套用 50×40 / 100×70 標籤紙預設，幾十秒確認出紙。',
  },
  setupBadge: { en: 'Recommended', 'zh-hans': '推荐', 'zh-hant': '推薦' },
} satisfies Record<string, Tri>;

export type WelcomeStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function welcomeStrings(locale: string): WelcomeStrings {
  const out = {} as WelcomeStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}
