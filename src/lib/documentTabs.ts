import { serializeDesign, designFileErrors } from '@lwlabel/core/lib/designFile';
import type { LabelConfig } from '@lwlabel/core/types/LabelConfig';
import type { SerialResetState } from '@lwlabel/core/registry/serialField';
import { printerBindingForSave } from './printerBinding';
import { useLabelStore } from '../store/labelStore';
import { openZoomForMode } from '../store/slices/uiSlice';
import { docTabsStrings } from '../locales/docTabsStrings';
import { printCopiesOf } from './printCopies';

/**
 * 多文档标签页：同时开多份设计、点标签切换、× 关闭。
 *
 * 每份文档在内存里保留一份序列化后的设计 JSON；切换前先把当前画布的状态写回
 * 自己那份，再载入目标那份。这样画布、属性面板、导出、打印都不需要改，只是
 * 换掉「当前载入的设计」。
 */
export interface DocumentTab {
  id: string;
  /** 标签上显示的文件名。 */
  name: string;
  /** 最近一次保存到磁盘的完整路径；没有就是「还没落过盘」。 */
  path?: string;
  /** 打开文件所在目录：即使该格式不能原位覆盖（.ddl/.json/裸 ZPL），保存对话框也从这里开始。 */
  openedDir?: string;
  /** 该文档的设计 JSON（与 .lw / .prn 文件内容一致）。 */
  design: string;
  /** 首次载入/切换过程中不算修改。 */
  dirty: boolean;
}

let tabs: DocumentTab[] = [];
let activeId = '';
let version = 0;
let seq = 0;
let loading = false;

/** 异步打印完成时原标签页已被关闭的兜底：按文件路径暂存回写，下次打开该文件时消费一次。
 *  仅处理“标签页已不存在”的孤儿回写；正常打开的标签仍写回标签并提示未保存。 */
interface OrphanPrintWriteback {
  lastPrintQuantity?: number;
  serialCounters?: Record<string, number>;
  serialResetStates?: Record<string, SerialResetState>;
}
const ORPHAN_WRITEBACK_STORAGE_KEY = 'lwlabel.orphanPrintWriteback.v1';
const MAX_ORPHAN_WRITEBACKS = 200;

function canonicalFileKey(path: string): string {
  const trimmed = path.trim();
  return /^[A-Za-z]:[\\/]/.test(trimmed) || /^\\\\/.test(trimmed)
    ? trimmed.replace(/\//g, '\\').toLowerCase()
    : trimmed;
}

function storageOrNull(): Storage | null {
  try {
    return (globalThis as { localStorage?: Storage }).localStorage ?? null;
  } catch {
    return null;
  }
}

const orphanWritebacks = new Map<string, OrphanPrintWriteback>();
try {
  const raw = storageOrNull()?.getItem(ORPHAN_WRITEBACK_STORAGE_KEY);
  if (raw) {
    const parsed = JSON.parse(raw) as Record<string, OrphanPrintWriteback>;
    for (const [key, value] of Object.entries(parsed)) {
      if (value && typeof value === 'object') orphanWritebacks.set(key, value);
    }
  }
} catch {
  // 本地缓存损坏时忽略，不影响正常文档标签。
}

function saveOrphanWritebacks(): void {
  const storage = storageOrNull();
  if (!storage) return;
  try {
    storage.setItem(ORPHAN_WRITEBACK_STORAGE_KEY, JSON.stringify(Object.fromEntries(orphanWritebacks)));
  } catch {
    // 配额不足时保留内存映射即可。
  }
}

function mergeOrphanWriteback(path: string, patch: OrphanPrintWriteback): void {
  const key = canonicalFileKey(path);
  if (!key) return;
  const prev = orphanWritebacks.get(key) ?? {};
  orphanWritebacks.delete(key);
  orphanWritebacks.set(key, {
    ...prev,
    ...patch,
    serialCounters: patch.serialCounters ? { ...prev.serialCounters, ...patch.serialCounters } : prev.serialCounters,
    serialResetStates: patch.serialResetStates ? { ...prev.serialResetStates, ...patch.serialResetStates } : prev.serialResetStates,
  });
  while (orphanWritebacks.size > MAX_ORPHAN_WRITEBACKS) {
    const oldest = orphanWritebacks.keys().next().value;
    if (oldest === undefined) break;
    orphanWritebacks.delete(oldest);
  }
  saveOrphanWritebacks();
}

function consumeOrphanWriteback(path: string): OrphanPrintWriteback | undefined {
  const key = canonicalFileKey(path);
  const found = orphanWritebacks.get(key);
  if (!found) return undefined;
  orphanWritebacks.delete(key);
  saveOrphanWritebacks();
  return found;
}
/** 本会话是否已经从 localStorage 恢复完上次的设计（恢复本身不算一次编辑）。 */
let hydrated = useLabelStore.persist.hasHydrated();
const listeners = new Set<() => void>();

if (!hydrated) {
  useLabelStore.persist.onFinishHydration(() => {
    hydrated = true;
    const tab = tabs.find((t) => t.id === activeId);
    if (tab?.dirty) {
      tab.dirty = false;
      emit();
    }
  });
  // 没有可恢复的数据时不一定回调；一个宏任务之后放行，避免一直把编辑当成启动恢复。
  setTimeout(() => {
    hydrated = true;
  }, 0);
}

/** useSyncExternalStore 要求同一版本内返回同一个对象，否则会无限重渲染。 */
let snap = { tabs: tabs as readonly DocumentTab[], activeId, version };

const emit = () => {
  version += 1;
  snap = { tabs, activeId, version };
  for (const fn of listeners) fn();
};

const snapshot = (): string => {
  const s = useLabelStore.getState();
  return serializeDesign(s.label, s.pages, s.variables, s.columnMapping, s.dataSourceRef, s.printForm, printerBindingForSave(s.printTarget));
};

const newId = () => `doc-${(seq += 1)}`;

/** 空白文档的 id 与显示名出自同一计数：先取名再登记，第一份就是「未命名-1」，
 *  不会因为 id 先加了一位而让首个标签从 2 开始。 */
function nextBlankTab(): { id: string; name: string } {
  seq += 1;
  return { id: `doc-${seq}`, name: `${docTabsStrings(useLabelStore.getState().locale).untitled}-${seq}.lw` };
}

/** A cloud link belongs to one document; every document swap drops it. Callers
 *  that load a template re-link right after (see TemplateLibraryModal). */
const clearCloudLink = (): void => {
  if (useLabelStore.getState().cloudLink) useLabelStore.getState().setCloudLink(null);
};

function writeActive(): void {
  const tab = tabs.find((t) => t.id === activeId);
  if (tab) tab.design = snapshot();
}

/** 载入某份设计，期间把 store 的改动视为「载入」而不是用户编辑。 */
function loadDesign(design: string): void {
  loading = true;
  try {
    useLabelStore.getState().loadDesignText(design, { restoreLastPrintQuantity: false });
  } finally {
    // loadDesignText 是同步的：它一返回，后续变化才算用户编辑。
    loading = false;
  }
}

/** 需要时才登记第一个标签：启动空界面不预先建「未命名」文档，
 *  等用户真正编辑、打开或保存时才出现标签。 */
export function ensureActiveDocument(): void {
  if (tabs.length > 0) return;
  const { id, name } = nextBlankTab();
  tabs = [{ id, name, design: snapshot(), dirty: false }];
  activeId = id;
  emit();
}

export function getDocuments(): { tabs: readonly DocumentTab[]; activeId: string; version: number } {
  return snap;
}

/** 未打开标签时不要画一张空白标签纸；只有真开了标签，或启动恢复的设计里
 *  已经有对象（还没登记标签的旧状态），才挂载画布。 */
export function shouldShowCanvas(tabCount: number, hasObjects: boolean): boolean {
  return tabCount > 0 || hasObjects;
}

export function subscribeDocuments(fn: () => void): () => void {
  listeners.add(fn);
  return () => listeners.delete(fn);
}

/** 新建一份空白文档（当前文档先存回自己那份）。
 *
 *  The reset runs under the `loading` latch: without it the store subscription
 *  treats the fresh `loadDesign` as a user edit — it auto-registers a blank
 *  "Untitled" tab when none exists (leaving a phantom tab beside the real one)
 *  and marks the outgoing clean document dirty. */
/** Strip a user-supplied tab name down to a safe `.lw` display name. */
function namedBlankTab(name: string): { id: string; name: string } {
  const tab = nextBlankTab();
  const base = name.trim().replace(/\.lw$/i, '').replace(/[\\/:*?"<>|]/g, '-').trim();
  if (base) tab.name = `${base}.lw`;
  return tab;
}

/** New blank document; `label` starts it on the chosen media and `name` sets
 *  the tab's display name. Both are optional so plain New keeps its defaults. */
export function newDocument(label?: Partial<LabelConfig>, name?: string): void {
  writeActive();
  const before = useLabelStore.getState();
  loading = true;
  try {
    useLabelStore.getState().newDesign(label);
  } finally {
    loading = false;
  }
  const after = useLabelStore.getState();
  // An open source-edit session blocks `newDesign`; opening a tab here would
  // show the untouched old document under an empty-document name.
  if (after.pages === before.pages && after.label === before.label) return;
  clearCloudLink();
  const tab = name?.trim() ? namedBlankTab(name) : nextBlankTab();
  tabs = [...tabs, { ...tab, design: snapshot(), dirty: false }];
  activeId = tab.id;
  emit();
}

/**
 * 打开一份文件：内容交给 openLabelFileText 分流（JSON 设计 / 原始 ZPL），
 * 载入完成后把结果登记成新标签。
 */
export function openDocument(name: string, open: (text: string) => void, text: string, path?: string, openedDir?: string): void {
  writeActive();
  const errBefore = useLabelStore.getState().userError;
  // 导入本身会改 store：这一小段必须按「载入」处理，否则订阅里的按需登记
  // 会抢在下面建标签之前先造出一个「未命名」空白标签。
  loading = true;
  try {
    open(text);
  } finally {
    loading = false;
  }
  const errAfter = useLabelStore.getState().userError;
  // 载入失败（不是有效文件）时不添标签，也不消费孤儿回写或污染原文档。
  if (errAfter && errAfter !== errBefore) {
    const active = tabs.find((t) => t.id === activeId);
    if (active) active.design = snapshot();
    emit();
    return;
  }
  loading = true;
  try {
    const deferred = path ? consumeOrphanWriteback(path) : undefined;
    if (deferred) {
      const store = useLabelStore.getState();
      if (deferred.lastPrintQuantity !== undefined) store.commitLastPrintQuantity(deferred.lastPrintQuantity);
      if (deferred.serialCounters) store.commitSerialCounters(deferred.serialCounters);
      if (deferred.serialResetStates) store.commitSerialResetStates(deferred.serialResetStates);
    }
  } finally {
    loading = false;
  }
  const design = snapshot();
  const id = newId();
  tabs = [...tabs, { id, name, path, openedDir, design, dirty: false }];
  activeId = id;
  // 每次打开文件都按设置里的默认缩放方案回到起始视图；不沿用上一个文件的缩放。
  // 固定比例直接写入缩放；自适应画布交给 LabelCanvas 按当前可用区域计算。
  const store = useLabelStore.getState();
  const mode = store.openZoomMode;
  if (mode !== 'fit') store.setCanvasSettings({ zoom: openZoomForMode(mode) });
  store.requestOpenZoomView(mode);
  clearCloudLink();
  emit();
}

/** 切到另一份：当前文档内容先存回，再载入目标。 */
export function switchDocument(id: string): void {
  if (id === activeId) return;
  const target = tabs.find((t) => t.id === id);
  if (!target) return;
  writeActive();
  loadDesign(target.design);
  activeId = id;
  clearCloudLink();
  emit();
}

/** The browser confirm, read off the global so unit tests (node环境) can run
 *  without a window; without a host that can ask, allow the close. */
function askDiscard(name: string): boolean {
  const ask = (globalThis as { confirm?: (message?: string) => boolean }).confirm;
  if (!ask) return true;
  return ask(docTabsStrings(useLabelStore.getState().locale).closeDirtyFmt.replace('{name}', name));
}

/** 关闭一份：关闭当前时切到相邻标签；全关了回到空界面，不再自动补一个空白标签。
 *
 *  A dirty tab asks first: its design lives only in memory (the autosave slot
 *  tracks the active document alone), so closing it is a permanent loss. The
 *  cloud link belongs to the active document, so closing a background tab must
 *  not unlink the canvas that stays open. */
export function closeDocument(
  id: string,
  confirmDiscard: (name: string) => boolean = askDiscard,
): void {
  const index = tabs.findIndex((t) => t.id === id);
  if (index < 0) return;
  const tab = tabs[index];
  if (!tab) return;
  if (tab.dirty && !confirmDiscard(tab.name)) return;
  if (id === activeId) writeActive();
  const wasActive = id === activeId;
  tabs = tabs.filter((t) => t.id !== id);
  if (tabs.length === 0) {
    // 清空画布也会触发 store 变更，这里必须当成「载入」处理，
    // 否则订阅里的自动登记会立刻把空白标签又建回来。
    loading = true;
    try {
      useLabelStore.getState().newDesign();
    } finally {
      loading = false;
    }
    activeId = '';
  } else if (wasActive) {
    const next = tabs[Math.min(index, tabs.length - 1)];
    if (!next) return;
    loadDesign(next.design);
    activeId = next.id;
  }
  // Only the active document owns the cloud link; closing a background tab
  // leaves the visible canvas (and its link) alone.
  if (wasActive) clearCloudLink();
  emit();
}

// 用户改动画布/变量/页面时把当前标签标脏（载入过程中的变化不算）。
// 还没有标签就说明这是启动后的第一次编辑，此刻才登记标签。
useLabelStore.subscribe((s, prev) => {
  if (loading) return;
  if (s.pages === prev.pages && s.label === prev.label && s.variables === prev.variables) return;
  // 启动时把上次的设计从本地存储恢复出来会走一次 store 变更，
  // 那不是用户操作，不登记标签，否则又会在打开软件时冒出「未命名」。
  if (!hydrated) return;
  if (tabs.length === 0) {
    ensureActiveDocument();
    const fresh = tabs.find((t) => t.id === activeId);
    if (fresh) fresh.dirty = true;
    emit();
    return;
  }
  const tab = tabs.find((t) => t.id === activeId);
  if (!tab || tab.dirty) return;
  tab.dirty = true;
  emit();
});

/** 当前标签，用于保存时取文件名与已存路径。 */
export function activeDocument(): DocumentTab | null {
  return tabs.find((t) => t.id === activeId) ?? null;
}

/** Patch one label field group inside a background tab's saved design JSON.
 *  The active tab is never patched here (callers use store actions instead). */
function patchBackgroundLabel(documentId: string, mutate: (label: Record<string, unknown>) => void): boolean {
  const tab = tabs.find((t) => t.id === documentId);
  if (!tab || documentId === activeId) return false;
  try {
    const design = JSON.parse(tab.design) as { label?: Record<string, unknown> };
    if (!design.label) return false;
    mutate(design.label);
    tab.design = JSON.stringify(design, null, 2);
    tab.dirty = true;
    emit();
    return true;
  } catch {
    // An unreadable background snapshot is left untouched rather than corrupting the tab.
    return false;
  }
}

/** Store the copies of a successful print on the label that sent it. A queued
 *  job can finish after the user switched tabs, so a non-active tab's saved
 *  design is patched in place instead of touching the open canvas. */
export function recordLastPrintQuantity(copies: number, documentId?: string, filePath?: string): void {
  const quantity = printCopiesOf({ printQuantity: copies });
  const targetId = documentId ?? activeId;
  if (!targetId || targetId === activeId) {
    useLabelStore.getState().commitLastPrintQuantity(quantity);
    return;
  }
  const patched = patchBackgroundLabel(targetId, (label) => {
    label.lastPrintQuantity = quantity;
    if (quantity > 1) label.printQuantity = quantity;
    else delete label.printQuantity;
  });
  if (!patched && filePath) mergeOrphanWriteback(filePath, { lastPrintQuantity: quantity });
}

/** Persist serial resume counters / reset-cycle state on the document that sent
 *  the job, even when its tab is no longer active. */
export function recordSerialBookkeeping(
  counters: Record<string, number> | undefined,
  resetStates: Record<string, SerialResetState> | undefined,
  documentId?: string,
  filePath?: string,
): void {
  const counterKeys = counters ? Object.keys(counters) : [];
  const resetKeys = resetStates ? Object.keys(resetStates) : [];
  if (counterKeys.length === 0 && resetKeys.length === 0) return;
  const targetId = documentId ?? activeId;
  if (!targetId || targetId === activeId) {
    const store = useLabelStore.getState();
    if (counterKeys.length > 0 && counters) store.commitSerialCounters(counters);
    if (resetKeys.length > 0 && resetStates) store.commitSerialResetStates(resetStates);
    return;
  }
  const patched = patchBackgroundLabel(targetId, (label) => {
    if (counterKeys.length > 0 && counters) {
      const existing = (label.serialCounters && typeof label.serialCounters === "object" ? label.serialCounters : {}) as Record<string, unknown>;
      label.serialCounters = { ...existing, ...counters };
    }
    if (resetKeys.length > 0 && resetStates) {
      const existing = (label.serialResetState && typeof label.serialResetState === "object" ? label.serialResetState : {}) as Record<string, unknown>;
      label.serialResetState = { ...existing, ...resetStates };
    }
  });
  if (!patched && filePath) {
    mergeOrphanWriteback(filePath, {
      ...(counters ? { serialCounters: counters } : {}),
      ...(resetStates ? { serialResetStates: resetStates } : {}),
    });
  }
}

/** Record the last serial-writeback status on the originating label without touching another open tab. */
export function recordSerialWritebackStatus(status: string, documentId?: string): void {
  const at = new Date().toISOString();
  const targetId = documentId ?? activeId;
  if (!targetId || targetId === activeId) {
    const latest = useLabelStore.getState().label.serialWriteback;
    if (latest) {
      useLabelStore.getState().setLabelConfig({ serialWriteback: { ...latest, lastStatus: status, lastAt: at } });
    }
    return;
  }
  patchBackgroundLabel(targetId, (label) => {
    const wb = label.serialWriteback;
    if (wb && typeof wb === "object") {
      label.serialWriteback = { ...(wb as Record<string, unknown>), lastStatus: status, lastAt: at };
    }
  });
}

/** 保存对话框的默认文件名：沿用标签名，把后缀统一成 .lw（本应用默认格式）。 */
export function suggestSaveName(name: string): string {
  const base = name.replace(/\.(lw|prn|zpl|json|xtc|ddl)$/i, '');
  return `${base}.lw`;
}

/** 保存落盘后把真实文件名与路径写回标签，避免下次再猜名字。 */
export function renameActive(name: string, path: string): void {
  const tab = tabs.find((t) => t.id === activeId);
  if (!tab) return;
  tab.name = name;
  tab.path = path;
  emit();
}

/** 保存/导出后把当前标签还原成「未修改」。 */
export function markSaved(): void {
  const tab = tabs.find((t) => t.id === activeId);
  if (!tab) return;
  tab.dirty = false;
  tab.design = snapshot();
  emit();
}

/** 供错误提示复用：载入失败时不添标签的判断依据。 */
export const documentErrors = designFileErrors;
