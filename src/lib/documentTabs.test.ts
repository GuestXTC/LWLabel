import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { serializeDesign } from '@lwlabel/core/lib/designFile';
import { useLabelStore } from '../store/labelStore';
import {
  closeDocument,
  ensureActiveDocument,
  getDocuments,
  markSaved,
  newDocument,
  openDocument,
  recordLastPrintQuantity,
  recordSerialBookkeeping,
  renameActive,
  shouldShowCanvas,
  suggestSaveName,
  switchDocument,
} from './documentTabs';
import { printCopiesOf } from './printCopies';

const state = () => getDocuments();
const activeTab = () => {
  const s = state();
  return s.tabs.find((t) => t.id === s.activeId);
};

beforeEach(() => {
  // 关掉脏标签现在要确认一次；单测默认同意，拒绝分支另有专门用例。
  vi.stubGlobal('confirm', vi.fn(() => true));
  useLabelStore.getState().newDesign();
  // 模块级状态没有测试重置入口，这里靠全关后自动兜底：先把现有标签都关掉。
  const s = state();
  if (s.tabs.length > 0) {
    for (const tab of s.tabs.slice(1)) closeDocument(tab.id);
  }
  ensureActiveDocument();
  markSaved(); // 清掉 beforeEach 里 newDesign 带来的脏标记
});

afterEach(() => {
  vi.unstubAllGlobals();
  useLabelStore.getState().newDesign();
});

describe('documentTabs', () => {
  it('registers the canvas as the first tab only when asked', () => {
    expect(state().tabs).toHaveLength(1);
    // 空白文档名跟着界面语言走（en: Untitled / 中文: 未命名），首份是 -1 而不是 -2
    expect(activeTab()?.name).toMatch(/^(未命名|Untitled)-1\.lw$/);
    expect(activeTab()?.dirty).toBe(false);
  });

  it('shows the canvas only for an open tab or recovered content', () => {
    expect(shouldShowCanvas(0, false)).toBe(false);
    expect(shouldShowCanvas(0, true)).toBe(true);
    expect(shouldShowCanvas(1, false)).toBe(true);
    expect(shouldShowCanvas(1, true)).toBe(true);
  });

  // 保存时默认文件名沿用标签名，统一成新的默认格式 .lw。
  it('suggests the tab name as the save filename, normalized to .lw', () => {
    expect(suggestSaveName('未命名-2.zpl')).toBe('未命名-2.lw');
    expect(suggestSaveName('58x40-YY-5060-PP OPP5850.prn')).toBe('58x40-YY-5060-PP OPP5850.lw');
    expect(suggestSaveName('旧设计.json')).toBe('旧设计.lw');
    expect(suggestSaveName('旧工程.xtc')).toBe('旧工程.lw');
    expect(suggestSaveName('旧标签.ddl')).toBe('旧标签.lw');
  });

  it('writes the saved filename and path back onto the tab', () => {
    renameActive('越阳-5060.zpl', 'E:\\标签\\越阳-5060.zpl');
    expect(activeTab()?.name).toBe('越阳-5060.zpl');
    expect(activeTab()?.path).toBe('E:\\标签\\越阳-5060.zpl');
  });

  it('adds a blank tab on new and switches back and forth', () => {
    const first = state().tabs[0]?.id ?? '';
    newDocument();
    expect(state().tabs).toHaveLength(2);
    const second = state().activeId;
    expect(second).not.toBe(first);

    switchDocument(first);
    expect(state().activeId).toBe(first);
    switchDocument(second);
    expect(state().activeId).toBe(second);
  });

  it('starts a named blank tab on the chosen media', () => {
    newDocument({ widthMm: 50, heightMm: 30, dpmm: 12 }, '箱唛/50x30.lw');
    const tab = activeTab();
    expect(tab?.name).toBe('箱唛-50x30.lw');
    expect(useLabelStore.getState().label).toEqual({ widthMm: 50, heightMm: 30, dpmm: 12 });
    expect(useLabelStore.getState().pages).toEqual([{ objects: [] }]);
  });

  it('records a finished queued print on its own tab, not on the tab now open', () => {
    const first = state().tabs[0]?.id ?? '';
    newDocument();
    const second = state().activeId;
    expect(second).not.toBe(first);

    recordLastPrintQuantity(6, first);

    expect(printCopiesOf(useLabelStore.getState().label)).toBe(1);
    expect(useLabelStore.getState().label.lastPrintQuantity).toBeUndefined();

    switchDocument(first);
    expect(printCopiesOf(useLabelStore.getState().label)).toBe(6);
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(6);
    expect(activeTab()?.dirty).toBe(true);
  });

  it('keeps an unprinted session quantity when switching tabs and back', () => {
    useLabelStore.getState().commitLastPrintQuantity(6);
    useLabelStore.getState().setLabelConfig({ printQuantity: 9 });
    const first = state().activeId;
    newDocument();
    switchDocument(first);
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(6);
    expect(useLabelStore.getState().label.printQuantity).toBe(9);
  });

  it('does not lose writeback when a background tab closes before an async print finishes', () => {
    const path = 'C:\\labels\\orphan-writeback-test.lw';
    const saved = serializeDesign({ widthMm: 80, heightMm: 50, dpmm: 8, lastPrintQuantity: 2, printQuantity: 2 }, []);
    openDocument('orphan.lw', (t) => { useLabelStore.getState().loadDesignText(t); }, saved, path);
    const printedTabId = state().activeId;
    openDocument('other.lw', (t) => { useLabelStore.getState().loadDesignText(t); }, saved, 'C:\\labels\\other.lw');
    closeDocument(printedTabId);
    expect(state().tabs.some((t) => t.id === printedTabId)).toBe(false);

    recordLastPrintQuantity(11, printedTabId, path);
    recordSerialBookkeeping({ serialA: 42 }, undefined, printedTabId, path);

    openDocument('orphan.lw', (t) => { useLabelStore.getState().loadDesignText(t); }, saved, path);
    expect(useLabelStore.getState().label.lastPrintQuantity).toBe(11);
    expect(useLabelStore.getState().label.printQuantity).toBe(11);
    expect(useLabelStore.getState().label.serialCounters?.serialA).toBe(42);
  });

  it('marks the active tab dirty after an edit and clean after save', () => {
    expect(activeTab()?.dirty).toBe(false);
    useLabelStore.getState().newDesign(); // 相当于用户动了一下画布
    expect(activeTab()?.dirty).toBe(true);
    markSaved();
    expect(activeTab()?.dirty).toBe(false);
  });

  it('opens a file as a new tab named after it', () => {
    const before = state().tabs.length;
    openDocument('100X70标签.prn', () => useLabelStore.getState().newDesign(), '{}');
    expect(state().tabs).toHaveLength(before + 1);
    expect(activeTab()?.name).toBe('100X70标签.prn');
    expect(activeTab()?.dirty).toBe(false);
  });

  it('resets the canvas zoom to 260% every time a file is opened', () => {
    useLabelStore.getState().setCanvasSettings({ zoom: 1.15 });
    openDocument('第一份.lw', () => useLabelStore.getState().newDesign(), '{}');
    expect(useLabelStore.getState().canvasSettings.zoom).toBe(2.6);

    useLabelStore.getState().setCanvasSettings({ zoom: 0.5 });
    openDocument('第二份.lw', () => useLabelStore.getState().newDesign(), '{}');
    expect(useLabelStore.getState().canvasSettings.zoom).toBe(2.6);
  });

  it('applies the selected open zoom mode on every open', () => {
    const store = useLabelStore.getState;

    store().setOpenZoomMode('300');
    openDocument('300.lw', () => store().newDesign(), '{}');
    expect(store().canvasSettings.zoom).toBe(3);

    store().setOpenZoomMode('100');
    openDocument('100.lw', () => store().newDesign(), '{}');
    expect(store().canvasSettings.zoom).toBe(1);

    store().setOpenZoomMode('260');
    store().setCanvasSettings({ zoom: 0.5 });
    openDocument('260.lw', () => store().newDesign(), '{}');
    expect(store().canvasSettings.zoom).toBe(2.6);

    store().setOpenZoomMode('fit');
    store().setCanvasSettings({ zoom: 1.15 });
    const nonceBefore = store().openZoomRequest?.nonce ?? 0;
    openDocument('fit.lw', () => store().newDesign(), '{}');
    // 自适应画布不在打开时写死缩放，由画布按当前容器尺寸计算。
    expect(store().canvasSettings.zoom).toBe(1.15);
    expect(store().openZoomRequest?.mode).toBe('fit');
    expect(store().openZoomRequest?.nonce).toBe(nonceBefore + 1);
  });

  // 启动时没有任何标签，双击/带参数打开文件：只应出现那一个以文件名命名的标签，
  // 不能被导入过程顺带登记的「未命名」空白标签顶掉。
  it('opens the first file from a blank start as exactly one named tab', () => {
    for (const tab of state().tabs.slice()) closeDocument(tab.id);
    expect(state().tabs).toHaveLength(0);
    openDocument('YY-2503.ddl', () => useLabelStore.getState().newDesign(), '<ddl/>');
    expect(state().tabs).toHaveLength(1);
    expect(activeTab()?.name).toBe('YY-2503.ddl');
  });

  it('does not add a tab when the file cannot be parsed', () => {
    const before = state().tabs.length;
    openDocument('坏文件.prn', () => {
      useLabelStore.getState().setUserError('parse_error');
    }, 'nope');
    expect(state().tabs).toHaveLength(before);
  });

  it('restores each tab’s own design when switching back', () => {
    const read = () => {
      const s = useLabelStore.getState();
      return serializeDesign(s.label, s.pages, s.variables, s.columnMapping, s.dataSourceRef);
    };
    const firstJson = read();
    const first = state().tabs[0]?.id ?? '';
    // 第二份文档：在首份 JSON 上复制一页（1 页 → 2 页），用来区分两份设计。
    const parsed = JSON.parse(firstJson) as { pages?: unknown[] };
    const pages = parsed.pages ?? [];
    parsed.pages = pages.length > 0 ? [pages[0], pages[0]] : [];
    const secondJson = JSON.stringify(parsed);

    openDocument('宽纸.prn', (t) => useLabelStore.getState().loadDesignText(t), secondJson);
    expect(state().tabs).toHaveLength(2);
    const pageCount = () => (JSON.parse(read()) as { pages?: unknown[] }).pages?.length;
    expect(pageCount()).toBe(2);

    switchDocument(first);
    expect(pageCount()).toBe(1);
    expect(JSON.parse(read())).toEqual(JSON.parse(firstJson));

    const second = state().tabs[1]?.id ?? '';
    switchDocument(second);
    expect(pageCount()).toBe(2);
  });

  it('closes the active tab and falls back to a neighbour', () => {
    newDocument();
    const before = state().tabs.length;
    const active = state().activeId;
    closeDocument(active);
    expect(state().tabs).toHaveLength(before - 1);
    expect(state().activeId).not.toBe(active);
  });

  // 全关之后回到启动时的空界面：不自动补空白标签，也不残留脏标记。
  it('leaves no tab behind when everything is closed', () => {
    for (const tab of state().tabs.slice()) closeDocument(tab.id);
    expect(state().tabs).toHaveLength(0);
    expect(state().activeId).toBe('');
    // 再编辑一次才会重新登记标签
    useLabelStore.getState().newDesign();
    ensureActiveDocument();
    expect(state().tabs).toHaveLength(1);
    expect(activeTab()?.dirty).toBe(true);
  });

  // File > New from an empty canvas used to leave two tabs: the reset tripped
  // the store subscription, which registered a blank tab before the real one.
  it('creates exactly one clean tab when new is chosen on an empty canvas', () => {
    for (const tab of state().tabs.slice()) closeDocument(tab.id);
    expect(state().tabs).toHaveLength(0);
    newDocument();
    expect(state().tabs).toHaveLength(1);
    expect(activeTab()?.dirty).toBe(false);
    expect(activeTab()?.name).toMatch(/^(未命名|Untitled)-\d+\.lw$/);
  });

  // The same latch keeps the outgoing document clean: 「新建」 was marking the
  // previous, already-saved tab dirty before this.
  it('keeps the previous tab clean when a new document is created', () => {
    newDocument();
    markSaved();
    const previous = state().activeId;
    newDocument();
    expect(state().tabs.find((t) => t.id === previous)?.dirty).toBe(false);
    expect(activeTab()?.dirty).toBe(false);
  });

  // 关脏标签必须确认：拒绝时标签和它的设计都留着，同意才真的关掉。
  it('asks before discarding a dirty tab and honours the answer', () => {
    newDocument();
    useLabelStore.getState().newDesign(); // 相当于用户改了一下
    const dirty = state().activeId;
    expect(activeTab()?.dirty).toBe(true);
    const decline = vi.fn(() => false);
    closeDocument(dirty, decline);
    expect(decline).toHaveBeenCalledTimes(1);
    expect(state().activeId).toBe(dirty);
    expect(state().tabs.some((t) => t.id === dirty)).toBe(true);
    closeDocument(dirty, () => true);
    expect(state().tabs.some((t) => t.id === dirty)).toBe(false);
  });

  // 后台标签不是当前画布的主人：关它不能把当前文档的云模板链接摘掉。
  it('keeps the cloud link when a background tab is closed', () => {
    newDocument();
    const keep = state().activeId;
    const background = state().tabs.filter((t) => t.id !== keep)[0]?.id ?? '';
    useLabelStore.getState().setCloudLink({ templateId: 'cloud-1', name: '58x40', version: 1, stamp: '2026-12-13' });
    closeDocument(background);
    expect(state().activeId).toBe(keep);
    expect(useLabelStore.getState().cloudLink?.templateId).toBe('cloud-1');
    useLabelStore.getState().setCloudLink(null);
  });
});
