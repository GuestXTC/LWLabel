/**
 * Strings for the text-object tools added for the typography completion:
 * character map, invisible-character visualisation, RTF import, font
 * substitution, text-to-outlines, text frame/valign settings and the rich
 * text run extensions. en / 简 / 繁; every other locale falls back to English.
 */
interface Tri {
  en: string;
  'zh-hans': string;
  'zh-hant': string;
}

const S = {
  // ---- Character map (#76) ----
  charMapOpen: { en: 'Character map…', 'zh-hans': '字符映射表…', 'zh-hant': '字元對映表…' },
  charMapTitle: { en: 'Character map', 'zh-hans': '字符映射表', 'zh-hant': '字元對映表' },
  charMapHint: {
    en: 'Click a symbol to append it to the text. Categories cover units, maths, currency, Greek, arrows, punctuation, box drawing and GHS hazard marks.',
    'zh-hans': '点击符号即追加到文本末尾；分类覆盖单位、数学、货币、希腊字母、箭头、标点、制表符与 GHS 危险品标识字符。',
    'zh-hant': '點擊符號即追加到文字末尾；分類涵蓋單位、數學、貨幣、希臘字母、箭頭、標點、製表符與 GHS 危險品標識字元。',
  },
  charMapClose: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  catCommon: { en: 'Common', 'zh-hans': '常用', 'zh-hant': '常用' },
  catUnits: { en: 'Units', 'zh-hans': '计量单位', 'zh-hant': '計量單位' },
  catMath: { en: 'Maths', 'zh-hans': '数学', 'zh-hant': '數學' },
  catCurrency: { en: 'Currency', 'zh-hans': '货币', 'zh-hant': '貨幣' },
  catGreek: { en: 'Greek', 'zh-hans': '希腊字母', 'zh-hant': '希臘字母' },
  catArrows: { en: 'Arrows', 'zh-hans': '箭头', 'zh-hant': '箭頭' },
  catPunct: { en: 'Punctuation', 'zh-hans': '标点', 'zh-hant': '標點' },
  catBox: { en: 'Box drawing', 'zh-hans': '制表符', 'zh-hant': '製表符' },
  catGeometric: { en: 'Shapes', 'zh-hans': '几何图形', 'zh-hant': '幾何圖形' },
  catCircled: { en: 'Circled numbers', 'zh-hans': '带圈数字', 'zh-hant': '帶圈數字' },
  catHazard: { en: 'Hazard / marks', 'zh-hans': '危险品标识', 'zh-hant': '危險品標識' },
  catFullwidth: { en: 'Fullwidth', 'zh-hans': '全角字符', 'zh-hant': '全形字元' },

  // ---- Invisible characters (#77) ----
  invisibleShow: { en: 'Show invisible chars', 'zh-hans': '显示不可见字符', 'zh-hant': '顯示不可見字元' },
  invisibleHide: { en: 'Hide invisible chars', 'zh-hans': '隐藏不可见字符', 'zh-hant': '隱藏不可見字元' },
  invisibleHint: {
    en: 'Spaces show as ·, line breaks as ↵, tabs as ⇥, and GS/RS/US control bytes and zero-width characters get bracketed names.',
    'zh-hans': '空格显示为 ·，换行显示为 ↵，制表符为 ⇥，GS/RS/US 控制字节和零宽字符显示为带尖括号的名称。',
    'zh-hant': '空格顯示為 ·，換行顯示為 ↵，製表符為 ⇥，GS/RS/US 控制位元組和零寬字元顯示為帶尖括號的名稱。',
  },

  // ---- RTF import (#75) ----
  rtfOpen: { en: 'Import RTF…', 'zh-hans': '导入 RTF…', 'zh-hant': '匯入 RTF…' },
  rtfTitle: { en: 'Import formatted text (RTF)', 'zh-hans': '导入富文本（RTF）', 'zh-hant': '匯入富文字（RTF）' },
  rtfPlaceholder: {
    en: 'Paste RTF source here, or choose an .rtf file…',
    'zh-hans': '在此粘贴 RTF 源码，或选择 .rtf 文件…',
    'zh-hant': '在此貼上 RTF 原始碼，或選擇 .rtf 檔案…',
  },
  rtfChooseFile: { en: 'Choose .rtf file…', 'zh-hans': '选择 .rtf 文件…', 'zh-hant': '選擇 .rtf 檔案…' },
  rtfImport: { en: 'Import', 'zh-hans': '导入', 'zh-hant': '匯入' },
  rtfCancel: { en: 'Cancel', 'zh-hans': '取消', 'zh-hant': '取消' },
  rtfHint: {
    en: 'Keeps bold, italic, underline, font size, colour, super/subscript and paragraphs. Font names are dropped (rich-text runs pick printer fonts by id).',
    'zh-hans': '保留加粗、斜体、下划线、字号、颜色、上下标和段落；字体名称会被忽略（富文本片段按字体 ID 选择打印机字体）。',
    'zh-hant': '保留加粗、斜體、底線、字號、顏色、上下標和段落；字體名稱會被忽略（富文字片段按字體 ID 選擇印表機字體）。',
  },
  rtfEmpty: { en: 'No formatted text found.', 'zh-hans': '未找到可导入的文本。', 'zh-hant': '未找到可匯入的文字。' },
  rtfPreview: {
    en: '{runs} runs · body size {size} dots',
    'zh-hans': '{runs} 个片段 · 正文字号 {size} 点',
    'zh-hant': '{runs} 個片段 · 內文字號 {size} 點',
  },

  // ---- Font substitution (#79) ----
  fontSubOpen: { en: 'Font substitution…', 'zh-hans': '字体替换…', 'zh-hant': '字體替換…' },
  fontSubTitle: { en: 'Font substitution', 'zh-hans': '字体替换表', 'zh-hant': '字體替換表' },
  fontSubHint: {
    en: 'Replace one font across every page of this label in a single step (e.g. a missing system font → printer Helvetica). Locked objects are left alone.',
    'zh-hans': '一步把本标签所有页面上的某一种字体批量替换为替代字体（例如缺失的系统字体 → 打印机内置 Helvetica）；锁定对象保持不动。',
    'zh-hant': '一步把本標籤所有頁面上的某一種字體批次替換為替代字體（例如缺失的系統字體 → 印表機內建 Helvetica）；鎖定物件保持不動。',
  },
  fontSubEmpty: { en: 'This label references no fonts yet.', 'zh-hans': '本标签尚未引用任何字体。', 'zh-hant': '本標籤尚未引用任何字體。' },
  fontSubCount: { en: '{n}×', 'zh-hans': '{n} 处', 'zh-hant': '{n} 處' },
  fontSubReplaceWith: { en: 'Replace with', 'zh-hans': '替换为', 'zh-hant': '替換為' },
  fontSubKeep: { en: 'Keep', 'zh-hans': '保持不变', 'zh-hant': '保持不變' },
  fontSubApply: { en: 'Apply replacement', 'zh-hans': '应用替换', 'zh-hant': '套用替換' },
  fontSubClose: { en: 'Close', 'zh-hans': '关闭', 'zh-hant': '關閉' },
  fontSubDone: { en: 'Replaced on {n} objects.', 'zh-hans': '已替换 {n} 个对象。', 'zh-hant': '已替換 {n} 個物件。' },
  fontSubNoChange: { en: 'Nothing to replace.', 'zh-hans': '没有需要替换的项。', 'zh-hant': '沒有需要替換的項。' },

  // ---- Text to outlines (#82) ----
  outlineButton: { en: 'Convert to outlines', 'zh-hans': '文字转曲线', 'zh-hant': '文字轉曲線' },
  outlineHint: {
    en: 'Turns this text object into a filled vector outline (no font needed at print time; the text becomes non-editable). Uses the selected font; missing Chinese characters fall back to the bundled Noto Sans SC.',
    'zh-hans': '把此文本对象转成填充矢量轮廓（打印时不再依赖字体，文字不可再编辑）。使用当前所选字体；其中缺失的中文字符自动用内置 Noto Sans SC 补全。',
    'zh-hant': '把此文字物件轉成填充向量輪廓（列印時不再依賴字體，文字不可再編輯）。使用目前所選字體；其中缺失的中文字元自動用內建 Noto Sans SC 補足。',
  },
  outlineNoGlyphs: { en: 'Nothing to outline.', 'zh-hans': '没有可转换的字符。', 'zh-hant': '沒有可轉換的字元。' },
  outlineFailed: { en: 'Could not load the outline font.', 'zh-hans': '无法加载轮廓字体。', 'zh-hant': '無法載入輪廓字體。' },
  outlineUnsupportedFont: {
    en: 'The selected font uses CFF/OpenType outlines, which cannot be converted to curves yet. Choose a TrueType (.ttf/.ttc) font such as Noto Sans SC.',
    'zh-hans': '所选字体使用 CFF/OpenType 轮廓，暂不支持转曲。请改用 TrueType（.ttf/.ttc）字体，例如 Noto Sans SC。',
    'zh-hant': '所選字體使用 CFF/OpenType 輪廓，暫不支援轉曲。請改用 TrueType（.ttf/.ttc）字體，例如 Noto Sans SC。',
  },
  outlineMissingGlyphs: {
    en: '{n} character(s) have no glyph in the selected font or the Chinese fallback: {chars}. Nothing was converted — choose a font that covers them or remove them first.',
    'zh-hans': '有 {n} 个字符在当前字体和中文字体回退中都没有字形：{chars}。已取消转曲，请更换字体或先删除这些字符。',
    'zh-hant': '有 {n} 個字元在目前字體和中文字體回退中都沒有字形：{chars}。已取消轉曲，請更換字體或先刪除這些字元。',
  },
  outlineDone: { en: 'Converted: {n} glyphs → outline', 'zh-hans': '已转换：{n} 个字形 → 轮廓对象', 'zh-hant': '已轉換：{n} 個字形 → 輪廓物件' },

  // ---- Text frame / vertical alignment / paragraph spacing ----
  boxSection: { en: 'Frame & fill', 'zh-hans': '外框与填充', 'zh-hant': '外框與填色' },
  boxEnable: { en: 'Draw frame / background', 'zh-hans': '启用外框 / 背景', 'zh-hant': '啟用外框 / 背景' },
  boxBorder: { en: 'Border (dots, 0 = none)', 'zh-hans': '边框线宽（点，0=无）', 'zh-hant': '邊框線寬（點，0=無）' },
  boxPadding: { en: 'Padding (dots)', 'zh-hans': '内边距（点）', 'zh-hant': '內距（點）' },
  boxRounding: { en: 'Corner rounding (0–8)', 'zh-hans': '圆角（0–8）', 'zh-hant': '圓角（0–8）' },
  boxFill: { en: 'Solid fill', 'zh-hans': '背景填充', 'zh-hant': '背景填色' },
  boxColor: { en: 'Colour', 'zh-hans': '颜色', 'zh-hant': '顏色' },
  boxColorB: { en: 'Black', 'zh-hans': '黑', 'zh-hant': '黑' },
  boxColorW: { en: 'White', 'zh-hans': '白', 'zh-hant': '白' },
  boxAutoSize: { en: 'Auto-height (hug text lines)', 'zh-hans': '高度随内容伸缩', 'zh-hant': '高度隨內容伸縮' },
  boxHint: {
    en: 'Combine a black fill with Reverse to print white-on-black. Auto-height frames hug the wrapped lines instead of the fixed line cap.',
    'zh-hans': '黑色填充 + 反白可打印黑底白字；“高度随内容伸缩”让框体按实际行数撑开而不是固定行数上限。',
    'zh-hant': '黑色填色 + 反白可列印黑底白字；「高度隨內容伸縮」讓框體按實際行數撐開而不是固定行數上限。',
  },
  valign: { en: 'Vertical align', 'zh-hans': '垂直对齐', 'zh-hant': '垂直對齊' },
  valignTop: { en: 'Top', 'zh-hans': '顶', 'zh-hant': '頂' },
  valignMiddle: { en: 'Middle', 'zh-hans': '中', 'zh-hant': '中' },
  valignBottom: { en: 'Bottom', 'zh-hans': '底', 'zh-hant': '底' },
  paraSpacing: { en: 'Paragraph gap (dots)', 'zh-hans': '段后间距（点）', 'zh-hant': '段後間距（點）' },
  lineHeightMultiple: { en: 'Line-height ×', 'zh-hans': '行距倍数', 'zh-hant': '行距倍數' },
  fitLines: { en: 'Shrink to fit max lines', 'zh-hans': '缩字适配最大行数', 'zh-hant': '縮字適配最大行數' },
  fitLinesHint: {
    en: 'Shrinks the font until the wrapped text fits within the max-lines cap.',
    'zh-hans': '自动缩小字号，直到换行后的文本不超过最大行数。',
    'zh-hant': '自動縮小字號，直到換行後的文字不超過最大行數。',
  },
  fitLinesImpossible: { en: 'Even the smallest size exceeds the line cap.', 'zh-hans': '最小字号仍超过最大行数。', 'zh-hant': '最小字號仍超過最大行數。' },

  // ---- Rich text run additions ----
  italic: { en: 'Italic', 'zh-hans': '斜体', 'zh-hant': '斜體' },
  runFont: { en: 'Font (run override)', 'zh-hans': '字体（片段覆盖）', 'zh-hant': '字體（片段覆蓋）' },
  baselineOffset: { en: 'Baseline shift (dots)', 'zh-hans': '基线偏移（点）', 'zh-hant': '基線偏移（點）' },
  alignJustify: { en: 'Justify', 'zh-hans': '两端对齐', 'zh-hant': '兩端對齊' },
  alignDistributed: { en: 'Distributed', 'zh-hans': '分散对齐', 'zh-hant': '分散對齊' },
} satisfies Record<string, Tri>;

export type TextToolsStrings = Record<keyof typeof S, string>;

const pick = (entry: Tri, locale: string): string =>
  locale === 'zh-hans' ? entry['zh-hans'] : locale === 'zh-hant' ? entry['zh-hant'] : entry.en;

export function textToolsStrings(locale: string): TextToolsStrings {
  const out = {} as TextToolsStrings;
  for (const key of Object.keys(S) as (keyof typeof S)[]) out[key] = pick(S[key], locale);
  return out;
}