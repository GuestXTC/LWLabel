/**
 * Strings for the custom (二次开发) chrome: the self-drawn title bar, the menu
 * dropdown, the ribbon, the text format bar, the status bar and the zoom pill.
 *
 * The upstream `locales/*` dictionaries cover the panels and dialogs, but this
 * fork replaced every chrome surface with hand-written components whose labels
 * were hard-coded Chinese. Those labels live here instead, keyed per language,
 * so the settings' language picker can actually repaint the whole window.
 *
 * Only languages listed in `CHROME_LOCALES` are offered in settings, so a
 * picked language never falls back to English halfway through the window.
 */
import { de, es, fr, pt, tr } from './chromeWorld';
import { ar, bn, hi, ru, vi } from './chromeWorld2';
import {
  bg,
  ca,
  cs,
  da,
  el,
  et,
  fa,
  fi,
  he,
  hr,
  hu,
  it,
  lt,
  lv,
  nl,
  no,
  pl,
  ro,
  sk,
  sl,
  sr,
  sv,
} from './chromeWorld3';

export interface ChromeStrings {
  // menu dropdown
  menu: string;
  groupFile: string;
  groupView: string;
  groupLabel: string;
  groupPrint: string;
  groupData: string;
  newDesign: string;
  openDesign: string;
  saveDesign: string;
  saveDesignAs: string;
  importZpl: string;
  exportZpl: string;
  showGrid: string;
  hideGrid: string;
  enableSnap: string;
  disableSnap: string;
  leftToolbar: string;
  rightToolbar: string;
  toggleTheme: string;
  labelSettings: string;
  addPage: string;
  printPreview: string;
  printerSettings: string;
  outputSettings: string;
  importCsv: string;
  connectData: string;
  projectHome: string;

  // ribbon
  new: string;
  open: string;
  save: string;
  print: string;
  undo: string;
  redo: string;
  table: string;
  editTable: string;
  xPos: string;
  yPos: string;
  rotation: string;
  selectedOneFmt: string;
  noneSelected: string;

  // version badge
  updAvailable: string;
  updChecking: string;
  updInstalling: string;
  updRestart: string;
  updNewFmt: string;
  updFailed: string;
  updLatest: string;
  hintAvailableFmt: string;
  hintInstalled: string;
  hintErrorFmt: string;
  hintChecking: string;
  hintIdle: string;

  // text format bar
  textFormat: string;
  font: string;
  defaultFont: string;
  fontSize: string;
  fontSizeHint: string;
  bold: string;
  boldHint: string;
  reverseShort: string;
  reverseHint: string;
  alignLeft: string;
  alignCenter: string;
  alignRight: string;
  alignJustify: string;
  alignBlockOnlyFmt: string;
  rotate: string;
  textSelectHint: string;
  textSelectedFmt: string;

  // status bar
  statusNotChosen: string;
  statusReady: string;
  statusError: string;
  statusPrinter: string;
  statusLabelSize: string;
  statusSelectedFmt: string;

  // zoom pill
  zoomOut: string;
  zoomIn: string;
  zoomFit: string;

  // window buttons
  winMinimize: string;
  winMaximize: string;
  winRestore: string;
  winClose: string;

  // component palette
  paletteTitle: string;
  paletteCollapse: string;
  paletteExpand: string;

  // properties panel: label-wide text overrides
  defaultLineStyle: string;
  unifyLineWidth: string;
  unifyLineWidthHint: string;
  unifyFont: string;
  unifyFontHint: string;
  unifySize: string;
  unifySizeLabel: string;
  unifySizeHint: string;
  compatOldFmt: string;
}

const en: ChromeStrings = {
  menu: 'Menu',
  groupFile: 'File',
  groupView: 'View',
  groupLabel: 'Label',
  groupPrint: 'Print',
  groupData: 'Data',
  newDesign: 'New',
  openDesign: 'Open design',
  saveDesign: 'Save design',
  saveDesignAs: 'Save as…',
  importZpl: 'Import ZPL',
  exportZpl: 'Export ZPL',
  showGrid: 'Show grid',
  hideGrid: 'Hide grid',
  enableSnap: 'Turn snapping on',
  disableSnap: 'Turn snapping off',
  leftToolbar: 'Left toolbar',
  rightToolbar: 'Right properties panel',
  toggleTheme: 'Toggle light / dark theme',
  labelSettings: 'Label setup',
  addPage: 'Add page',
  printPreview: 'Print preview',
  printerSettings: 'Settings',
  outputSettings: 'Output settings',
  importCsv: 'Import CSV',
  connectData: 'Connect database',
  projectHome: 'Project home',
  new: 'New',
  open: 'Open',
  save: 'Save',
  print: 'Print',
  undo: 'Undo',
  redo: 'Redo',
  table: 'Table',
  editTable: 'Edit table',
  xPos: 'X',
  yPos: 'Y',
  rotation: 'Rotate',
  selectedOneFmt: '{n} selected · type {type}',
  noneSelected: 'Select an object to edit',
  updChecking: 'Checking…',
  updInstalling: 'Updating…',
  updRestart: 'Restart to apply',
  updAvailable: 'Update available',
  updNewFmt: 'New version {version}',
  updFailed: 'Check failed',
  updLatest: 'Up to date',
  hintAvailableFmt: 'Version {version} is available — click to download from GitHub',
  hintInstalled: 'The update is downloaded — click to restart and install',
  hintErrorFmt: 'Update check failed: {error} (click to retry)',
  hintChecking: 'Checking for updates',
  hintIdle: 'Click to check for updates',
  textFormat: 'Text formatting',
  font: 'Font',
  defaultFont: 'Default font',
  fontSize: 'Text height',
  fontSizeHint: 'Text height — the font size of the characters',
  bold: 'Bold',
  boldHint: 'Bold (canvas / bitmap output only — ZPL has no bold command)',
  reverseShort: 'Inv',
  reverseHint: 'Invert (white text on black)',
  alignLeft: 'Align left',
  alignCenter: 'Center',
  alignRight: 'Align right',
  alignJustify: 'Justify',
  alignBlockOnlyFmt: '{align} (block text ^FB/^TB only)',
  rotate: 'Rotation',
  textSelectHint: 'Select text to edit it',
  textSelectedFmt: '{n} text objects selected',
  statusNotChosen: 'Not chosen',
  statusReady: 'Ready',
  statusError: 'Error',
  statusPrinter: 'Printer',
  statusLabelSize: 'Label size',
  statusSelectedFmt: '{n} selected',
  zoomOut: 'Zoom out',
  zoomIn: 'Zoom in',
  zoomFit: 'Fit to window',
  winMinimize: 'Minimize',
  winMaximize: 'Maximize',
  winRestore: 'Restore',
  winClose: 'Close',
  paletteTitle: 'Components',
  paletteCollapse: 'Collapse components',
  paletteExpand: 'Expand components',
  defaultLineStyle: 'Default line style',
  unifyLineWidth: 'Unified line weight',
  unifyLineWidthHint: 'Change once and every box, ellipse, line, shape, icon and table on every page of this label follows (one undo step). Empty when the current weights differ.',
  unifyFont: 'Set the font of all text',
  unifyFontHint:
    'Pick a font to switch every text object on every page of this label at once (one undo step). Empty = back to the default font.',
  unifySize: 'Set the text height of all text',
  unifySizeLabel: 'Unified text height',
  unifySizeHint:
    'Change once and every text object on every page of this label follows (one undo step). Empty when the current heights differ.',
  compatOldFmt: '{group} (legacy labels)',
};

const zhHans: ChromeStrings = {
  menu: '菜单',
  groupFile: '文件',
  groupView: '视图',
  groupLabel: '标签',
  groupPrint: '打印',
  groupData: '数据',
  newDesign: '新建',
  openDesign: '打开设计',
  saveDesign: '保存设计',
  saveDesignAs: '另存为…',
  importZpl: '导入 ZPL',
  exportZpl: '导出 ZPL',
  showGrid: '显示网格',
  hideGrid: '隐藏网格',
  enableSnap: '开启对象吸附',
  disableSnap: '关闭对象吸附',
  leftToolbar: '左侧工具栏',
  rightToolbar: '右侧属性面板',
  toggleTheme: '切换明暗主题',
  labelSettings: '标签参数',
  addPage: '新建页',
  printPreview: '打印预览',
  printerSettings: '设置',
  outputSettings: '输出设置',
  importCsv: '导入 CSV',
  connectData: '连接数据库',
  projectHome: '项目主页',
  new: '新建',
  open: '打开',
  save: '保存',
  print: '打印',
  undo: '撤销',
  redo: '重做',
  table: '表格',
  editTable: '编辑表格',
  xPos: 'X坐标',
  yPos: 'Y坐标',
  rotation: '旋转',
  selectedOneFmt: '已选中 {n} 个 · 类型 {type}',
  noneSelected: '未选中对象时不可编辑',
  updChecking: '检查中…',
  updInstalling: '更新中…',
  updRestart: '重启生效',
  updAvailable: '有更新',
  updNewFmt: '新版本 {version}',
  updFailed: '检查失败',
  updLatest: '已是最新',
  hintAvailableFmt: '发现新版本 {version}，点击前往 GitHub 下载',
  hintInstalled: '更新已下载，点击重启完成安装',
  hintErrorFmt: '检查更新失败：{error}（点击重试）',
  hintChecking: '正在检查更新',
  hintIdle: '点击检查更新',
  textFormat: '文字格式',
  font: '字体',
  defaultFont: '默认字体',
  fontSize: '字高',
  fontSizeHint: '字高（字体的高度，决定字号大小）',
  bold: '粗体',
  boldHint: '粗体（仅画布/位图输出，ZPL 无粗体指令）',
  reverseShort: '反',
  reverseHint: '反白（黑底白字）',
  alignLeft: '左对齐',
  alignCenter: '居中',
  alignRight: '右对齐',
  alignJustify: '两端对齐',
  alignBlockOnlyFmt: '{align}（仅块文本 ^FB/^TB 支持）',
  rotate: '旋转',
  textSelectHint: '选中文字后可调整',
  textSelectedFmt: '已选 {n} 个文字对象',
  statusNotChosen: '未选择',
  statusReady: '就绪',
  statusError: '出错',
  statusPrinter: '打印机',
  statusLabelSize: '标签尺寸',
  statusSelectedFmt: '选中 {n} 个',
  zoomOut: '缩小',
  zoomIn: '放大',
  zoomFit: '适应窗口',
  winMinimize: '最小化',
  winMaximize: '最大化',
  winRestore: '还原',
  winClose: '关闭',
  paletteTitle: '组件库',
  paletteCollapse: '收起组件库',
  paletteExpand: '展开组件库',
  defaultLineStyle: '默认线条样式',
  unifyLineWidth: '统一线条粗细',
  unifyLineWidthHint: '改一次，本标签所有页面上矩形、椭圆、直线、形状、图标和表格的线宽一起变（一步撤销可回退）；当前线宽不一致时这里是空值。',
  unifyFont: '统一修改所有文字字体',
  unifyFontHint:
    '选中一个字体，本标签所有页面上每段文字一次性换成它（一步撤销可回退）。留空项＝回到默认字模。',
  unifySize: '统一修改所有文字字号（字高）',
  unifySizeLabel: '统一字号',
  unifySizeHint:
    '改一次，本标签所有页面上每段文字的字高一起变（一步撤销可回退）；当前字号不一致时这里是空值。',
  compatOldFmt: '{group}（兼容旧标签）',
};

const zhHant: ChromeStrings = {
  menu: '選單',
  groupFile: '檔案',
  groupView: '檢視',
  groupLabel: '標籤',
  groupPrint: '列印',
  groupData: '資料',
  newDesign: '新增',
  openDesign: '開啟設計',
  saveDesign: '儲存設計',
  saveDesignAs: '另存為…',
  importZpl: '匯入 ZPL',
  exportZpl: '匯出 ZPL',
  showGrid: '顯示格線',
  hideGrid: '隱藏格線',
  enableSnap: '開啟物件吸附',
  disableSnap: '關閉物件吸附',
  leftToolbar: '左側工具列',
  rightToolbar: '右側屬性面板',
  toggleTheme: '切換明暗主題',
  labelSettings: '標籤參數',
  addPage: '新增頁面',
  printPreview: '列印預覽',
  printerSettings: '設定',
  outputSettings: '輸出設定',
  importCsv: '匯入 CSV',
  connectData: '連線資料庫',
  projectHome: '專案首頁',
  new: '新增',
  open: '開啟',
  save: '儲存',
  print: '列印',
  undo: '復原',
  redo: '重做',
  table: '表格',
  editTable: '編輯表格',
  xPos: 'X座標',
  yPos: 'Y座標',
  rotation: '旋轉',
  selectedOneFmt: '已選取 {n} 個 · 類型 {type}',
  noneSelected: '未選取物件時無法編輯',
  updChecking: '檢查中…',
  updInstalling: '更新中…',
  updRestart: '重新啟動生效',
  updAvailable: '有更新',
  updNewFmt: '新版本 {version}',
  updFailed: '檢查失敗',
  updLatest: '已是最新',
  hintAvailableFmt: '發現新版本 {version}，點擊前往 GitHub 下載',
  hintInstalled: '更新已下載，點擊重新啟動完成安裝',
  hintErrorFmt: '檢查更新失敗：{error}（點擊重試）',
  hintChecking: '正在檢查更新',
  hintIdle: '點擊檢查更新',
  textFormat: '文字格式',
  font: '字型',
  defaultFont: '預設字型',
  fontSize: '字高',
  fontSizeHint: '字高（字型的高度，決定字級大小）',
  bold: '粗體',
  boldHint: '粗體（僅畫布／點陣輸出，ZPL 無粗體指令）',
  reverseShort: '反白',
  reverseHint: '反白（黑底白字）',
  alignLeft: '靠左對齊',
  alignCenter: '置中',
  alignRight: '靠右對齊',
  alignJustify: '左右對齊',
  alignBlockOnlyFmt: '{align}（僅區塊文字 ^FB/^TB 支援）',
  rotate: '旋轉',
  textSelectHint: '選取文字後可調整',
  textSelectedFmt: '已選 {n} 個文字物件',
  statusNotChosen: '未選擇',
  statusReady: '就緒',
  statusError: '發生錯誤',
  statusPrinter: '印表機',
  statusLabelSize: '標籤尺寸',
  statusSelectedFmt: '選取 {n} 個',
  zoomOut: '縮小',
  zoomIn: '放大',
  zoomFit: '符合視窗',
  winMinimize: '最小化',
  winMaximize: '最大化',
  winRestore: '還原',
  winClose: '關閉',
  paletteTitle: '元件庫',
  paletteCollapse: '收合元件庫',
  paletteExpand: '展開元件庫',
  defaultLineStyle: '預設線條樣式',
  unifyLineWidth: '統一線條粗細',
  unifyLineWidthHint: '改一次，本標籤所有頁面上矩形、橢圓、直線、形狀、圖示和表格的線寬一起變（一步復原可回復）；目前線寬不一致時此處為空值。',
  unifyFont: '統一修改所有文字字型',
  unifyFontHint:
    '選取一個字型，本標籤所有頁面上的每段文字一次換成它（一步復原可回復）。留空＝回到預設字模。',
  unifySize: '統一修改所有文字字級（字高）',
  unifySizeLabel: '統一文字高度',
  unifySizeHint:
    '改一次，本標籤所有頁面上每段文字的字高一起變（一步復原可回復）；目前字高不一致時此處為空值。',
  compatOldFmt: '{group}（相容舊標籤）',
};

const ja: ChromeStrings = {
  menu: 'メニュー',
  groupFile: 'ファイル',
  groupView: '表示',
  groupLabel: 'ラベル',
  groupPrint: '印刷',
  groupData: 'データ',
  newDesign: '新規作成',
  openDesign: 'デザインを開く',
  saveDesign: 'デザインを保存',
  saveDesignAs: '名前を付けて保存…',
  importZpl: 'ZPL を読み込む',
  exportZpl: 'ZPL を書き出す',
  showGrid: 'グリッドを表示',
  hideGrid: 'グリッドを隠す',
  enableSnap: 'スナップをオン',
  disableSnap: 'スナップをオフ',
  leftToolbar: '左ツールバー',
  rightToolbar: '右プロパティパネル',
  toggleTheme: 'ライト／ダークを切り替え',
  labelSettings: 'ラベル設定',
  addPage: 'ページを追加',
  printPreview: '印刷プレビュー',
  printerSettings: '設定',
  outputSettings: '出力設定',
  importCsv: 'CSV を読み込む',
  connectData: 'データベースに接続',
  projectHome: 'プロジェクトページ',
  new: '新規',
  open: '開く',
  save: '保存',
  print: '印刷',
  undo: '元に戻す',
  redo: 'やり直す',
  table: '表',
  editTable: '表を編集',
  xPos: 'X 座標',
  yPos: 'Y 座標',
  rotation: '回転',
  selectedOneFmt: '{n} 個選択 · 種類 {type}',
  noneSelected: 'オブジェクトを選択すると編集できます',
  updChecking: '確認中…',
  updInstalling: '更新中…',
  updRestart: '再起動で反映',
  updAvailable: '更新あり',
  updNewFmt: '新バージョン {version}',
  updFailed: '確認に失敗',
  updLatest: '最新です',
  hintAvailableFmt: 'バージョン {version} があります — クリックで更新',
  hintInstalled: '更新をダウンロード済み — クリックで再起動してインストール',
  hintErrorFmt: '更新の確認に失敗：{error}（クリックで再試行）',
  hintChecking: '更新を確認しています',
  hintIdle: 'クリックで更新を確認',
  textFormat: '文字書式',
  font: 'フォント',
  defaultFont: '既定のフォント',
  fontSize: '文字の高さ',
  fontSizeHint: '文字の高さ（フォントサイズ）',
  bold: '太字',
  boldHint: '太字（キャンバス／ビットマップ出力のみ。ZPL に太字命令はありません）',
  reverseShort: '反転',
  reverseHint: '反転（黒地に白文字）',
  alignLeft: '左揃え',
  alignCenter: '中央揃え',
  alignRight: '右揃え',
  alignJustify: '両端揃え',
  alignBlockOnlyFmt: '{align}（ブロックテキスト ^FB/^TB のみ）',
  rotate: '回転',
  textSelectHint: '文字を選択すると調整できます',
  textSelectedFmt: '文字オブジェクト {n} 個を選択',
  statusNotChosen: '未選択',
  statusReady: '準備完了',
  statusError: 'エラー',
  statusPrinter: 'プリンター',
  statusLabelSize: 'ラベルサイズ',
  statusSelectedFmt: '{n} 個選択',
  zoomOut: '縮小',
  zoomIn: '拡大',
  zoomFit: 'ウィンドウに合わせる',
  winMinimize: '最小化',
  winMaximize: '最大化',
  winRestore: '元に戻す',
  winClose: '閉じる',
  paletteTitle: 'コンポーネント',
  paletteCollapse: 'コンポーネントを閉じる',
  paletteExpand: 'コンポーネントを開く',
  defaultLineStyle: '既定の線スタイル',
  unifyLineWidth: '線の太さを統一',
  unifyLineWidthHint: '一度変更すると、このラベルの全ページの四角形・楕円・直線・図形・アイコン・表の線の太さがまとめて変わります（元に戻す 1 回）。太さが揃っていないときは空欄です。',
  unifyFont: 'すべての文字のフォントを統一',
  unifyFontHint:
    'フォントを選ぶと、このラベルの全ページの文字が一括で切り替わります（元に戻す 1 回）。空欄＝既定のフォントに戻す。',
  unifySize: 'すべての文字の高さを統一',
  unifySizeLabel: '文字の高さを統一',
  unifySizeHint:
    '一度変更すると、このラベルの全ページの文字の高さがまとめて変わります（元に戻す 1 回）。高さが揃っていないときは空欄です。',
  compatOldFmt: '{group}（旧ラベル互換）',
};

const ko: ChromeStrings = {
  menu: '메뉴',
  groupFile: '파일',
  groupView: '보기',
  groupLabel: '라벨',
  groupPrint: '인쇄',
  groupData: '데이터',
  newDesign: '새로 만들기',
  openDesign: '디자인 열기',
  saveDesign: '디자인 저장',
  saveDesignAs: '다른 이름으로 저장…',
  importZpl: 'ZPL 가져오기',
  exportZpl: 'ZPL 내보내기',
  showGrid: '격자 표시',
  hideGrid: '격자 숨기기',
  enableSnap: '개체 스냅 켜기',
  disableSnap: '개체 스냅 끄기',
  leftToolbar: '왼쪽 도구 모음',
  rightToolbar: '오른쪽 속성 패널',
  toggleTheme: '밝은/어두운 테마 전환',
  labelSettings: '라벨 설정',
  addPage: '페이지 추가',
  printPreview: '인쇄 미리보기',
  printerSettings: '설정',
  outputSettings: '출력 설정',
  importCsv: 'CSV 가져오기',
  connectData: '데이터베이스 연결',
  projectHome: '프로젝트 홈',
  new: '새로 만들기',
  open: '열기',
  save: '저장',
  print: '인쇄',
  undo: '실행 취소',
  redo: '다시 실행',
  table: '표',
  editTable: '표 편집',
  xPos: 'X 좌표',
  yPos: 'Y 좌표',
  rotation: '회전',
  selectedOneFmt: '{n}개 선택 · 종류 {type}',
  noneSelected: '개체를 선택하면 편집할 수 있습니다',
  updChecking: '확인 중…',
  updInstalling: '업데이트 중…',
  updRestart: '재시작하면 적용',
  updAvailable: '업데이트 있음',
  updNewFmt: '새 버전 {version}',
  updFailed: '확인 실패',
  updLatest: '최신 버전',
  hintAvailableFmt: '버전 {version} 사용 가능 — 클릭하여 업데이트',
  hintInstalled: '업데이트를 내려받았습니다 — 클릭하여 재시작 후 설치',
  hintErrorFmt: '업데이트 확인 실패: {error} (클릭하여 다시 시도)',
  hintChecking: '업데이트 확인 중',
  hintIdle: '클릭하여 업데이트 확인',
  textFormat: '텍스트 서식',
  font: '글꼴',
  defaultFont: '기본 글꼴',
  fontSize: '글자 높이',
  fontSizeHint: '글자 높이(글꼴 크기)',
  bold: '굵게',
  boldHint: '굵게(캔버스/비트맵 출력에만 적용, ZPL에는 굵게 명령이 없음)',
  reverseShort: '반전',
  reverseHint: '반전(검은 바탕에 흰 글자)',
  alignLeft: '왼쪽 정렬',
  alignCenter: '가운데 정렬',
  alignRight: '오른쪽 정렬',
  alignJustify: '양쪽 정렬',
  alignBlockOnlyFmt: '{align}(블록 텍스트 ^FB/^TB 전용)',
  rotate: '회전',
  textSelectHint: '텍스트를 선택하면 조정할 수 있습니다',
  textSelectedFmt: '텍스트 개체 {n}개 선택됨',
  statusNotChosen: '선택 안 함',
  statusReady: '준비됨',
  statusError: '오류',
  statusPrinter: '프린터',
  statusLabelSize: '라벨 크기',
  statusSelectedFmt: '{n}개 선택',
  zoomOut: '축소',
  zoomIn: '확대',
  zoomFit: '창에 맞추기',
  winMinimize: '최소화',
  winMaximize: '최대화',
  winRestore: '이전 크기로',
  winClose: '닫기',
  paletteTitle: '구성 요소',
  paletteCollapse: '구성 요소 접기',
  paletteExpand: '구성 요소 펼치기',
  defaultLineStyle: '기본 선 스타일',
  unifyLineWidth: '선 굵기 통일',
  unifyLineWidthHint: '한 번 바꾸면 이 라벨 모든 페이지의 사각형·타원·직선·도형·아이콘·표의 선 굵기가 함께 바뀝니다(실행 취소 1회). 굵기가 다르면 비어 있습니다.',
  unifyFont: '모든 텍스트 글꼴 통일',
  unifyFontHint:
    '글꼴을 고르면 이 라벨 모든 페이지의 텍스트가 한 번에 바뀝니다(실행 취소 1회). 비우면 기본 글꼴로 돌아갑니다.',
  unifySize: '모든 텍스트 글자 높이 통일',
  unifySizeLabel: '글자 높이 통일',
  unifySizeHint:
    '한 번 바꾸면 이 라벨 모든 페이지의 글자 높이가 함께 바뀝니다(실행 취소 1회). 현재 높이가 다르면 비어 있습니다.',
  compatOldFmt: '{group}(이전 라벨 호환)',
};

const dictionaries: Record<string, ChromeStrings> & { en: ChromeStrings } = {
  en,
  'zh-hans': zhHans,
  'zh-hant': zhHant,
  ja,
  ko,
  es,
  fr,
  de,
  pt,
  tr,
  ar,
  ru,
  hi,
  bn,
  vi,
  bg,
  ca,
  cs,
  da,
  el,
  et,
  fa,
  fi,
  he,
  hr,
  hu,
  it,
  lt,
  lv,
  nl,
  no,
  pl,
  ro,
  sk,
  sl,
  sr,
  sv,
};

/** Languages the settings picker offers: every locale that ships a full panel
 *  dictionary in `locales/index.ts`. Each of them also has a hand-written
 *  chrome block in `dictionaries` (chromeWorld / chromeWorld2 / chromeWorld3),
 *  so picking a language repaints the whole window — panels and chrome. */
export const CHROME_LOCALES = [
  'zh-hans',
  'zh-hant',
  'en',
  'ja',
  'ko',
  'ar',
  'bg',
  'bn',
  'ca',
  'cs',
  'da',
  'de',
  'el',
  'es',
  'et',
  'fa',
  'fi',
  'fr',
  'he',
  'hi',
  'hr',
  'hu',
  'it',
  'lt',
  'lv',
  'nl',
  'no',
  'pl',
  'pt',
  'ro',
  'ru',
  'sk',
  'sl',
  'sr',
  'sv',
  'tr',
  'vi',
] as const;
export type ChromeLocale = (typeof CHROME_LOCALES)[number];

export function isChromeLocale(value: string): value is ChromeLocale {
  return (CHROME_LOCALES as readonly string[]).includes(value);
}

/** Language-picker options, labelled in their own language. */
export function chromeLocaleOptions(): { value: ChromeLocale; label: string }[] {
  return [
    { value: 'zh-hans', label: '中文 (简体)' },
    { value: 'zh-hant', label: '中文 (繁體)' },
    { value: 'en', label: 'English' },
    { value: 'ja', label: '日本語' },
    { value: 'ko', label: '한국어' },
    { value: 'ar', label: 'العربية' },
    { value: 'bg', label: 'Български' },
    { value: 'bn', label: 'বাংলা' },
    { value: 'ca', label: 'Català' },
    { value: 'cs', label: 'Čeština' },
    { value: 'da', label: 'Dansk' },
    { value: 'de', label: 'Deutsch' },
    { value: 'el', label: 'Ελληνικά' },
    { value: 'es', label: 'Español' },
    { value: 'et', label: 'Eesti' },
    { value: 'fa', label: 'فارسی' },
    { value: 'fi', label: 'Suomi' },
    { value: 'fr', label: 'Français' },
    { value: 'he', label: 'עברית' },
    { value: 'hi', label: 'हिन्दी' },
    { value: 'hr', label: 'Hrvatski' },
    { value: 'hu', label: 'Magyar' },
    { value: 'it', label: 'Italiano' },
    { value: 'lt', label: 'Lietuvių' },
    { value: 'lv', label: 'Latviešu' },
    { value: 'nl', label: 'Nederlands' },
    { value: 'no', label: 'Norsk' },
    { value: 'pl', label: 'Polski' },
    { value: 'pt', label: 'Português' },
    { value: 'ro', label: 'Română' },
    { value: 'ru', label: 'Русский' },
    { value: 'sk', label: 'Slovenčina' },
    { value: 'sl', label: 'Slovenščina' },
    { value: 'sr', label: 'Srpski' },
    { value: 'sv', label: 'Svenska' },
    { value: 'tr', label: 'Türkçe' },
    { value: 'vi', label: 'Tiếng Việt' },
  ];
}

/** Chrome strings for a store locale. Languages without a hand-written block
 *  read the English chrome rather than a half-Chinese one; their panels are
 *  still fully translated by the locale dictionaries. */
export function chromeStringsFor(locale: string): ChromeStrings {
  return dictionaries[locale] ?? en;
}
