import type { StateCreator } from 'zustand';
import type { ObjectChanges } from '@lwlabel/core/types/LabelObject';
import type { PropSpec } from '@lwlabel/core/types/propSpec';
import {
  type GroupObject,
  type LabelObject,
  type Page,
  findObjectById,
  getAllLeaves,
  hasLockedAncestor,
  isGroup,
  isSelectionLocked,
  mapObjectById,
  pageHostCommands,
  reparentNodes,
} from '@lwlabel/core/types/Group';
import { getEntry } from '@lwlabel/core/registry';
import { anchorRepin } from '../anchorRepin';
import { reorderForZ, type ZOrderDir } from '../../lib/zorder';
import { makeReverseBackingBox, precedingBackingExists, isOwnReverseBacking } from '@lwlabel/core/lib/reverseBacking';
import { spawnRotationOverride } from '../../lib/spawn';
import { defaultStyleProps } from '@lwlabel/core/lib/defaultStyles';
import { renameTextSource } from '@lwlabel/core/lib/textSourceOps';
import {
  applyPickedStyle,
  familyOfGroup,
  pickStyle,
  type PickedStyle,
} from '@lwlabel/core/lib/formatPainter';
import {
  normalizeStyleName,
  styleNameTaken,
  toNamedStyle,
  toPickedStyle,
  type NamedStyle,
} from '@lwlabel/core/lib/namedStyles';
import {
  applyObjectChanges,
  DUPLICATE_OFFSET_DOTS,
  buildOffsetCopies,
  cloneChildrenFresh,
  freshPasteCopies,
  updateCurrentObjects,
} from '../labelStore.internals';
import { selectEditorFrozen, selectPreviewLocksEditor, selectRenderPages, clampPageIndex, currentObjects, currentPageLabel } from '../labelStore.selectors';
import type { LabelState } from '../labelStore';

import { newId } from "@lwlabel/core/lib/ids";
import { carriedHriTextObject } from '../../lib/symbologyHriCarry';
import { decoupledRepeats, toggledRepeat } from "@lwlabel/core/lib/repeatCopies";
import { lineWidthKeysFor } from "@lwlabel/core/lib/lineWidthKeys";
export interface ObjectSlice {
  pages: Page[];
  currentPageIndex: number;
  clipboard: LabelObject[];
  pasteCount: number;

  addObject: (
    type: string,
    position?: { x: number; y: number },
    propsOverride?: object,
  ) => string | undefined;
  updateObject: (id: string, changes: ObjectChanges) => void;
  updateObjects: (updates: { id: string; changes: ObjectChanges }[]) => void;
  /** Point every text object on every page at one font, as a single history
   *  entry. Locked texts keep their own face (the lock is the user's word),
   *  and so do texts that already carry the target font. `fontId` (printer
   *  alias / built-in id) and `printerFontName` (a system font file) are
   *  mutually exclusive, exactly as the per-field selector writes them. */
  setAllTextFonts: (target: { fontId?: string; printerFontName?: string }) => void;
  /** 统一字号：把本标签所有页面上每段文字的字高（^A 的 h，dots）一次改成同一个值，
   *  一步撤销可回退。锁定文字与已经是该值的文字原地不动。 */
  setAllTextFontSize: (fontHeight: number) => void;
  /** 统一线宽：把本标签所有页面上矩形、椭圆、直线、形状、图标和表格（内线与外框）
   *  的线宽（dots）一次改成同一个值，一步撤销可回退。锁定对象与已经是该值的对象
   *  原地不动。 */
  setAllLineWidths: (dots: number) => void;
  /** Insert a black backing box just behind a reverse text so its ^FR knockout
   *  prints white-on-black; the box is a normal editable object. */
  addReverseBackground: (textId: string) => void;
  /** Remove a covering black backing sitting behind a text (e.g. after turning
   *  reverse off, so a stale black box doesn't hide the now-black text). */
  removeReverseBackground: (textId: string) => void;
  /** Replace a leaf node wholesale via `mapper` (e.g. line<->box: swaps `type`
   *  and the entire props object, which `updateObject` cannot do since props
   *  merge and `type` is excluded from ObjectChanges). Refuses locked nodes and
   *  groups; one history entry. */
  convertObjectType: (id: string, mapper: (obj: LabelObject) => LabelObject) => void;
  removeObject: (id: string) => void;
  duplicateObject: (id: string) => void;
  duplicateSelectedObjects: () => void;
  copySelectedObjects: () => void;
  pasteObjects: () => void;
  /** Paste the clipboard anchored so its top-left origin lands at the given
   *  point (in dots); used by the context menu's "paste here". */
  pasteObjectsAt: (xDots: number, yDots: number) => void;
  /** Paste the clipboard at the exact same coordinates (no stagger offset). */
  pasteObjectsInPlace: () => void;
  /** Format painter: pick the look (never content/position) of the single
   *  selected leaf for later pasting. */
  copyFormat: () => void;
  /** Apply the picked format to every compatible selected leaf, one history. */
  pasteFormat: () => void;
  /** Drop the picked format so paste-format rows hide. */
  clearPickedStyle: () => void;
  /** The format currently held by the painter, null between picks. */
  pickedStyle: PickedStyle | null;
  /** Saved named looks, reapplied to any compatible selection. */
  namedStyles: NamedStyle[];
  /** Save the painter's pick under a name (refuses duplicates per family). */
  saveNamedStyle: (name: string) => void;
  applyNamedStyle: (id: string) => void;
  renameNamedStyle: (id: string, name: string) => void;
  deleteNamedStyle: (id: string) => void;
  /** Wraps every selected top-level, unlocked object in a new GroupObject
   *  at the position of the topmost (last-in-array) selected item. */
  groupSelection: () => void;
  /** Replaces every selected top-level group with its children. */
  ungroup: () => void;
  /** Like `ungroup`, but operates on an explicit id list. */
  ungroupIds: (ids: readonly string[]) => void;
  /** Move `id` to a new tree position. `parentId: null` targets top
   *  level; otherwise a group. Silently refuses cycles. */
  reparentObject: (id: string, target: { parentId: string | null; index: number }) => void;
  /** Move several nodes as one block (multi-select layer drag). Only roots of
   *  the set move; invalid drops (non-group target, cycle) are no-ops. */
  reparentObjects: (ids: readonly string[], target: { parentId: string | null; index: number }) => void;
  /** Append an empty group at the top level and select it. */
  addGroup: () => void;
  /** 逐标签重复：把选中的顶层对象标记为在衬纸的每个标签上各印一份，再点一次取消。 */
  toggleRepeat: (ids: readonly string[]) => void;
  /** 把重复对象在各标签上的副本拆成独立对象，各自可单独改。 */
  decoupleRepeats: () => void;

  moveObjectForward: (id: string) => void;
  moveObjectBackward: (id: string) => void;
  moveObjectToFront: (id: string) => void;
  moveObjectToBack: (id: string) => void;
  reorderObject: (id: string, toIndex: number) => void;
  /** Stacking-order move for the current top-level selection (front/back/
   *  forward/backward); nested-only selections are a no-op. */
  reorderSelection: (dir: ZOrderDir) => void;

  addPage: () => void;
  removePage: (index: number) => void;
  duplicatePage: (index: number) => void;
  setCurrentPage: (index: number) => void;
  /** Set or clear a template page's conditional-print predicate. */
  setPageCondition: (index: number, condition: Page['printCondition']) => void;
}

/** Shared apply path for the format painter and named styles: patch every
 *  selected leaf in the pick's family, skipping groups/locked/unsupported. */
function stylePatch(
  state: { pages: Page[]; currentPageIndex: number; selectedIds: string[] },
  picked: PickedStyle,
): { pages?: Page[] } {
  const sel = new Set(state.selectedIds);
  return updateCurrentObjects(state, (curr) =>
    curr.map((obj) => {
      if (isGroup(obj) || !sel.has(obj.id) || obj.locked) return obj;
      const entry = getEntry(obj.type);
      if (!entry) return obj;
      const family = familyOfGroup(entry.group);
      const specs = entry.propSpecs as Readonly<Record<string, PropSpec>>;
      const before = obj.props as unknown as Record<string, unknown>;
      const nextProps = applyPickedStyle(picked, family, specs, before);
      return nextProps === before ? obj : ({ ...obj, props: nextProps } as unknown as LabelObject);
    }),
  );
}

export const createObjectSlice: StateCreator<LabelState, [], [], ObjectSlice> = (set, get) => ({
  pages: [{ objects: [] }],
  currentPageIndex: 0,
  clipboard: [],
  pasteCount: 0,
  pickedStyle: null,
  namedStyles: [],

  addObject: (type, position = { x: 50, y: 50 }, propsOverride) => {
    if (selectEditorFrozen(get())) return;
    const definition = getEntry(type);
    if (!definition) return;

    const props = {
      ...definition.defaultProps,
      ...defaultStyleProps(type, currentPageLabel(get()).defaultStyles),
      ...propsOverride,
      ...spawnRotationOverride(type, propsOverride, get().canvasSettings.viewRotation),
    };
    const obj = {
      id: newId(),
      type,
      x: position.x,
      y: position.y,
      rotation: 0,
      props,
    } as LabelObject;
    // A blank-born object gets the untouched-field grace: its emptyContent
    // warning stays suppressed until the first deselect (selectionSlice).
    const blank = (props as { content?: string }).content?.trim() === '';

    set((state) => ({
      ...updateCurrentObjects(state, (objs) => [...objs, obj]),
      selectedIds: [obj.id],
      ...(blank ? { pristineEmptyIds: [...state.pristineEmptyIds, obj.id] } : {}),
    }));
    return obj.id;
  },

  addReverseBackground: (textId) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const text = findObjectById(objs, textId);
      if (!text || isGroup(text) || text.type !== 'text') return {};
      if (text.locked || hasLockedAncestor(objs, textId)) return {};
      const box = makeReverseBackingBox(text, currentPageLabel(state));
      // Insert into the text's own container, right before it, so it renders
      // behind. Idempotent: skip if a backing already sits there.
      let inserted = false;
      const insertBehind = (list: LabelObject[]): LabelObject[] => {
        const i = list.findIndex((o) => o.id === textId);
        if (i >= 0) {
          if (precedingBackingExists(list, i, text, currentPageLabel(state))) return list;
          inserted = true;
          const next = [...list];
          next.splice(i, 0, box);
          return next;
        }
        return list.map((o) =>
          isGroup(o) ? { ...o, children: insertBehind(o.children) } : o,
        );
      };
      const updated = updateCurrentObjects(state, insertBehind);
      if (!inserted) return {};
      return { ...updated, selectedIds: [box.id] };
    }),

  removeReverseBackground: (textId) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const text = findObjectById(objs, textId);
      if (!text || isGroup(text) || text.type !== 'text') return {};
      if (text.locked || hasLockedAncestor(objs, textId)) return {};
      let removedId: string | undefined;
      const removeBehind = (list: LabelObject[]): LabelObject[] => {
        const i = list.findIndex((o) => o.id === textId);
        if (i >= 0) {
          // Closest feature-style backing before the text (z-order: nearest
          // behind). Strict match so a shared banner/header isn't deleted.
          for (let j = i - 1; j >= 0 && !removedId; j--) {
            if (isOwnReverseBacking(list[j], text, currentPageLabel(state))) removedId = list[j]?.id;
          }
          return removedId ? list.filter((o) => o.id !== removedId) : list;
        }
        return list.map((o) =>
          isGroup(o) ? { ...o, children: removeBehind(o.children) } : o,
        );
      };
      const updated = updateCurrentObjects(state, removeBehind);
      if (!removedId) return {};
      return { ...updated, selectedIds: [textId] };
    }),

  updateObject: (id, changes) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const ancestorLocked = hasLockedAncestor(objs, id);
      let nextVariables = state.variables;
      const patch = updateCurrentObjects(state, (curr) => {
        const changed = mapObjectById(curr, id, (obj) =>
          applyObjectChanges(obj, changes, ancestorLocked, state.label),
        );
        // A named text leaf's name is its source reference; keep every `«old»`
        // marker and formula identifier in step when the rename is valid and
        // the source was active.
        const renamed =
          changes.name !== undefined
            ? renameTextSource(curr, changed, state.variables, id, changes.name ?? '')
            : null;
        if (!renamed) return changed;
        nextVariables = renamed.variables;
        return renamed.objects;
      });
      return nextVariables === state.variables ? patch : { ...patch, variables: nextVariables };
    }),

  convertObjectType: (id, mapper) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const target = findObjectById(objs, id);
      if (!target || isGroup(target) || target.locked) return {};
      if (hasLockedAncestor(objs, id)) return {};
      // Wholesale node replacement, so registry normalizeChanges is bypassed by
      // design; the mapper owns the result's validity.
      // The type/props change is stamped dirty centrally by the dirtyTracking
      // middleware.
      // anchorRepin still runs: a type switch changes the measured width, so
      // the justified edge must hold like on any value edit.
      const next = mapObjectById(objs, id, (o) => {
        const mapped = mapper(o);
        return mapped === o ? o : anchorRepin(o, { props: {} }, mapped);
      });
      // Switching a 1D barcode carrying HRI to a 2D symbol must not silently
      // lose the interpretation line: keep it as an editable text object.
      const source = findObjectById(objs, id);
      const mapped = findObjectById(next, id);
      const carried = source && mapped && source !== mapped
        ? carriedHriTextObject(source, mapped)
        : null;
      return updateCurrentObjects(state, () => (carried ? [...next, carried] : next));
    }),

  updateObjects: (updates) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      if (updates.length === 0) return {};
      // Single tree walk, identity-preserving; inheritedLocked cascades
      // so leaves in locked groups stay locked without ancestor re-walks.
      const updateMap = new Map(updates.map((u) => [u.id, u.changes]));
      const applyUpdates = (
        nodes: LabelObject[],
        inheritedLocked: boolean,
      ): LabelObject[] => {
        let changed = false;
        const next = nodes.map((n) => {
          const changes = updateMap.get(n.id);
          let updated = changes
            ? applyObjectChanges(n, changes, inheritedLocked, state.label)
            : n;
          if (isGroup(updated)) {
            const childLocked = inheritedLocked || !!updated.locked;
            const nextChildren = applyUpdates(updated.children, childLocked);
            if (nextChildren !== updated.children) {
              updated = { ...updated, children: nextChildren };
            }
          }
          if (updated !== n) changed = true;
          return updated;
        });
        return changed ? next : nodes;
      };
      return updateCurrentObjects(state, (objs) => applyUpdates(objs, false));
    }),

  setAllTextFonts: (target) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const changes: ObjectChanges = {
        props: { fontId: target.fontId, printerFontName: target.printerFontName },
      };
      const restamp = (
        nodes: LabelObject[],
        inheritedLocked: boolean,
      ): LabelObject[] => {
        let changed = false;
        const next = nodes.map((n) => {
          let updated = n;
          if (isGroup(n)) {
            const children = restamp(n.children, inheritedLocked || !!n.locked);
            if (children !== n.children) updated = { ...n, children };
          } else if (n.type === 'text') {
            // Mirror the per-field selector: naming one form clears the other,
            // otherwise a stale printer filename keeps winning the resolution.
            updated = applyObjectChanges(n, changes, inheritedLocked, state.label);
          }
          if (updated !== n) changed = true;
          return updated;
        });
        return changed ? next : nodes;
      };
      const pages = state.pages.map((page) => {
        const objects = restamp(page.objects, false);
        return objects === page.objects ? page : { ...page, objects };
      });
      if (pages.every((p, i) => p === state.pages[i])) return {};
      return { pages };
    }),

  setAllTextFontSize: (fontHeight) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const height = Math.max(1, Math.round(fontHeight));
      const resize = (nodes: LabelObject[], inheritedLocked: boolean): LabelObject[] => {
        let changed = false;
        const next = nodes.map((n) => {
          let updated = n;
          if (isGroup(n)) {
            const children = resize(n.children, inheritedLocked || !!n.locked);
            if (children !== n.children) updated = { ...n, children };
          } else if (n.type === 'text' && !n.locked && !inheritedLocked) {
            const p = n.props as { fontHeight: number };
            if (p.fontHeight !== height) updated = { ...n, props: { ...n.props, fontHeight: height } } as LabelObject;
          }
          if (updated !== n) changed = true;
          return updated;
        });
        return changed ? next : nodes;
      };
      const pages = state.pages.map((page) => {
        const objects = resize(page.objects, false);
        return objects === page.objects ? page : { ...page, objects };
      });
      if (pages.every((p, i) => p === state.pages[i])) return {};
      return { pages };
    }),

  setAllLineWidths: (dots) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const width = Math.max(1, Math.round(dots));
      const restroke = (nodes: LabelObject[], inheritedLocked: boolean): LabelObject[] => {
        let changed = false;
        const next = nodes.map((n) => {
          let updated = n;
          if (isGroup(n)) {
            const children = restroke(n.children, inheritedLocked || !!n.locked);
            if (children !== n.children) updated = { ...n, children };
          } else if (!n.locked && !inheritedLocked && !isGroup(n)) {
            const keys = lineWidthKeysFor(n.type);
            if (keys) {
              const props = n.props as unknown as Record<string, unknown>;
              if (keys.some((k) => props[k] !== width)) {
                const patch: Record<string, unknown> = {};
                for (const k of keys) patch[k] = width;
                updated = { ...n, props: { ...n.props, ...patch } } as LabelObject;
              }
            }
          }
          if (updated !== n) changed = true;
          return updated;
        });
        return changed ? next : nodes;
      };
      const pages = state.pages.map((page) => {
        const objects = restroke(page.objects, false);
        return objects === page.objects ? page : { ...page, objects };
      });
      if (pages.every((p, i) => p === state.pages[i])) return {};
      return { pages };
    }),

  removeObject: (id) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const obj = currentObjects(state).find((o) => o.id === id);
      if (obj?.locked) return {};
      return updateCurrentObjects(state, (objs) => objs.filter((o) => o.id !== id));
    }),

  duplicateObject: (id) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const copies = buildOffsetCopies(currentObjects(state), [id]);
      if (copies.length === 0) return {};
      return {
        ...updateCurrentObjects(state, (curr) => [...curr, ...copies]),
        selectedIds: copies.map((c) => c.id),
      };
    }),

  duplicateSelectedObjects: () =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const copies = buildOffsetCopies(currentObjects(state), state.selectedIds);
      if (copies.length === 0) return {};
      return {
        ...updateCurrentObjects(state, (curr) => [...curr, ...copies]),
        selectedIds: copies.map((c) => c.id),
      };
    }),

  copySelectedObjects: () => {
    const state = get();
    if (selectEditorFrozen(state)) return;
    const objs = currentObjects(state);
    const clipboard = state.selectedIds.flatMap((id) => {
      const obj = objs.find((o) => o.id === id);
      if (!obj) return [];
      if (isGroup(obj)) {
        return [{ ...obj, children: cloneChildrenFresh(obj.children) }];
      }
      return [{ ...obj, props: { ...obj.props } } as LabelObject];
    });
    set({ clipboard, pasteCount: 0 });
  },

  pasteObjects: () =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      if (state.clipboard.length === 0) return {};
      const pasteCount = state.pasteCount + 1;
      const offset = pasteCount * DUPLICATE_OFFSET_DOTS;
      const copies = freshPasteCopies(state.clipboard, offset, offset);
      return {
        ...updateCurrentObjects(state, (curr) => [...curr, ...copies]),
        selectedIds: copies.map((c) => c.id),
        pasteCount,
      };
    }),

  pasteObjectsAt: (xDots, yDots) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      if (state.clipboard.length === 0) return {};
      // Anchor the clipboard's visual top-left to the point. Groups are
      // structural (x/y 0, absolute children), so the bound must come from the
      // leaves, not the top-level x/y.
      const leaves = state.clipboard.flatMap((o) =>
        isGroup(o) ? getAllLeaves(o.children) : [o],
      );
      const minX = Math.min(...leaves.map((l) => l.x));
      const minY = Math.min(...leaves.map((l) => l.y));
      const dx = xDots - minX;
      const dy = yDots - minY;
      const copies = freshPasteCopies(state.clipboard, dx, dy);
      return {
        ...updateCurrentObjects(state, (curr) => [...curr, ...copies]),
        selectedIds: copies.map((c) => c.id),
        pasteCount: 0,
      };
    }),

  pasteObjectsInPlace: () =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      if (state.clipboard.length === 0) return {};
      // Zero offset: copies land on the exact same model coordinates.
      const copies = freshPasteCopies(state.clipboard, 0, 0);
      return {
        ...updateCurrentObjects(state, (curr) => [...curr, ...copies]),
        selectedIds: copies.map((c) => c.id),
        pasteCount: 0,
      };
    }),

  copyFormat: () => {
    const state = get();
    if (selectEditorFrozen(state)) return;
    // One leaf only: a multi-object or group pick would be ambiguous.
    if (state.selectedIds.length !== 1) return;
    const objs = currentObjects(state);
    const id = state.selectedIds[0];
    const target = id ? objs.find((o) => o.id === id) : undefined;
    if (!target || isGroup(target)) return;
    const entry = getEntry(target.type);
    if (!entry) return;
    const family = familyOfGroup(entry.group);
    const picked = pickStyle(family, target.props as unknown as Record<string, unknown>);
    if (picked) set({ pickedStyle: picked });
  },

  pasteFormat: () =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const picked = state.pickedStyle;
      if (!picked || state.selectedIds.length === 0) return {};
      return stylePatch(state, picked);
    }),

  clearPickedStyle: () =>
    set((state) => (state.pickedStyle === null ? {} : { pickedStyle: null })),

  saveNamedStyle: (name) => {
    const state = get();
    if (selectEditorFrozen(state)) return;
    const picked = state.pickedStyle;
    if (!picked) return;
    const clean = normalizeStyleName(name);
    if (!clean) return;
    if (styleNameTaken(state.namedStyles, picked.family, clean)) return;
    set({
      namedStyles: [...state.namedStyles, toNamedStyle(picked, clean, newId())],
    });
  },

  applyNamedStyle: (id) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const style = state.namedStyles.find((s) => s.id === id);
      if (!style || state.selectedIds.length === 0) return {};
      return stylePatch(state, toPickedStyle(style));
    }),

  renameNamedStyle: (id, name) => {
    const state = get();
    const clean = normalizeStyleName(name);
    if (!clean) return;
    const style = state.namedStyles.find((s) => s.id === id);
    if (!style || style.name === clean) return;
    if (styleNameTaken(state.namedStyles, style.family, clean, id)) return;
    set({
      namedStyles: state.namedStyles.map((s) => (s.id === id ? { ...s, name: clean } : s)),
    });
  },

  deleteNamedStyle: (id) =>
    set((state) => {
      if (!state.namedStyles.some((s) => s.id === id)) return {};
      return { namedStyles: state.namedStyles.filter((s) => s.id !== id) };
    }),

  groupSelection: () =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const sel = new Set(state.selectedIds);
      // Only top-level objects of the current page; nested children of an
      // existing group need ungroup first.
      const candidates = objs.flatMap((o) =>
        sel.has(o.id) && !o.locked ? [o] : [],
      );
      if (candidates.length === 0) return {};
      const candidateIds = new Set(candidates.map((o) => o.id));
      // Insert at the position of the last (topmost) selected item so
      // the group lands where the user's eye is.
      const lastIndex = objs.reduce(
        (acc, o, i) => (candidateIds.has(o.id) ? i : acc),
        -1,
      );
      const group: GroupObject = {
        id: newId(),
        type: 'group',
        x: 0,
        y: 0,
        rotation: 0,
        children: candidates,
      };
      const remaining = objs.filter((o) => !candidateIds.has(o.id));
      // lastIndex is pre-filter; convert by counting removed items before it.
      const removedBefore = objs
        .slice(0, lastIndex + 1)
        .filter((o) => candidateIds.has(o.id)).length;
      const insertPos = lastIndex + 1 - removedBefore;
      const next = [
        ...remaining.slice(0, insertPos),
        group,
        ...remaining.slice(insertPos),
      ];
      return {
        ...updateCurrentObjects(state, () => next),
        selectedIds: [group.id],
      };
    }),

  // Single reparent is just a one-element block; reparentNodes owns the
  // detach/insert/cycle/non-group logic so the two paths can't diverge.
  reparentObject: (id, target) => get().reparentObjects([id], target),

  reparentObjects: (ids, target) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const next = reparentNodes(objs, ids, target);
      return updateCurrentObjects(state, () => next);
    }),

  addGroup: () =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const group: GroupObject = {
        id: newId(),
        type: 'group',
        x: 0,
        y: 0,
        rotation: 0,
        children: [],
      };
      return {
        ...updateCurrentObjects(state, (objs) => [...objs, group]),
        selectedIds: [group.id],
      };
    }),

  ungroup: () => get().ungroupIds(get().selectedIds),

  toggleRepeat: (ids) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      return updateCurrentObjects(state, (objs) => toggledRepeat(objs, ids, currentPageLabel(state)));
    }),

  decoupleRepeats: () =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      return updateCurrentObjects(state, (objs) =>
        decoupledRepeats(objs, state.selectedIds, { label: currentPageLabel(state), variables: state.variables }, newId),
      );
    }),

  ungroupIds: (ids) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const wanted = new Set(ids);
      const objs = currentObjects(state);
      const targets = objs.flatMap((o) =>
        wanted.has(o.id) && isGroup(o) && !o.locked ? [o] : [],
      );
      if (targets.length === 0) return {};
      const targetIds = new Set(targets.map((g) => g.id));
      const next: LabelObject[] = [];
      const newSelection: string[] = [];
      for (const o of objs) {
        if (targetIds.has(o.id) && isGroup(o)) {
          next.push(...o.children);
          newSelection.push(...o.children.map((c) => c.id));
        } else {
          next.push(o);
        }
      }
      return {
        ...updateCurrentObjects(state, () => next),
        selectedIds: newSelection,
      };
    }),

  moveObjectToFront: (id) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const idx = objs.findIndex((o) => o.id === id);
      if (idx === -1 || idx === objs.length - 1) return {};
      return updateCurrentObjects(state, (curr) => {
        const next = [...curr];
        const [moved] = next.splice(idx, 1);
        if (moved) next.push(moved);
        return next;
      });
    }),

  moveObjectToBack: (id) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const idx = objs.findIndex((o) => o.id === id);
      if (idx <= 0) return {};
      return updateCurrentObjects(state, (curr) => {
        const next = [...curr];
        const [moved] = next.splice(idx, 1);
        if (moved) next.unshift(moved);
        return next;
      });
    }),

  moveObjectForward: (id) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const idx = objs.findIndex((o) => o.id === id);
      if (idx === -1 || idx === objs.length - 1) return {};
      return updateCurrentObjects(state, (curr) => {
        const next = [...curr];
        const tmp = next[idx + 1] as LabelObject;
        next[idx + 1] = next[idx] as LabelObject;
        next[idx] = tmp;
        return next;
      });
    }),

  moveObjectBackward: (id) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const idx = objs.findIndex((o) => o.id === id);
      if (idx <= 0) return {};
      return updateCurrentObjects(state, (curr) => {
        const next = [...curr];
        const tmp = next[idx - 1] as LabelObject;
        next[idx - 1] = next[idx] as LabelObject;
        next[idx] = tmp;
        return next;
      });
    }),

  reorderObject: (id, toIndex) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      const fromIndex = objs.findIndex((o) => o.id === id);
      if (fromIndex === -1 || fromIndex === toIndex) return {};
      return updateCurrentObjects(state, (curr) => {
        const next = [...curr];
        const [item] = next.splice(fromIndex, 1);
        if (item) next.splice(toIndex, 0, item);
        return next;
      });
    }),

  reorderSelection: (dir) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const objs = currentObjects(state);
      // Lock blocks reordering too, mirroring delete/group/ungroup.
      if (isSelectionLocked(objs, state.selectedIds)) return {};
      const next = reorderForZ(objs, new Set(state.selectedIds), dir);
      return updateCurrentObjects(state, () => next as LabelObject[]);
    }),

  addPage: () =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const insertPos = state.currentPageIndex + 1;
      const newPages = [
        ...state.pages.slice(0, insertPos),
        { objects: [] },
        ...state.pages.slice(insertPos),
      ];
      return {
        pages: newPages,
        currentPageIndex: insertPos,
        selectedIds: [],
      };
    }),

  removePage: (index) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      if (state.pages.length <= 1) return {};
      if (index < 0 || index >= state.pages.length) return {};
      const newPages = state.pages.filter((_, i) => i !== index);
      let newIndex = state.currentPageIndex;
      if (index < state.currentPageIndex) {
        newIndex = state.currentPageIndex - 1;
      } else if (index === state.currentPageIndex) {
        newIndex = clampPageIndex(state.currentPageIndex, newPages.length);
      }
      return {
        pages: newPages,
        currentPageIndex: newIndex,
        selectedIds: [],
      };
    }),

  duplicatePage: (index) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      if (index < 0 || index >= state.pages.length) return {};
      const source = state.pages[index];
      if (!source) return {};
      // Fresh ids + dropped provenance: the clone is net-new (no overlay), so
      // it regenerates from the model. Omitting `overlay` keeps it that way.
      // The ^JM override travels along: the cloned dots are in its density.
      const cloned: Page = { objects: cloneChildrenFresh(source.objects) };
      if (source.jmDensity !== undefined) cloned.jmDensity = source.jmDensity;
      if (source.printCondition !== undefined) {
        cloned.printCondition = {
          ...source.printCondition,
          rules: source.printCondition.rules.map((rule) => ({ ...rule })),
        };
      }
      const questions = pageHostCommands(source);
      if (questions !== undefined) cloned.hostCommands = questions;
      // The ^DF does not: two blocks under one name would overwrite each other on the printer.
      const insertPos = index + 1;
      const newPages = [
        ...state.pages.slice(0, insertPos),
        cloned,
        ...state.pages.slice(insertPos),
      ];
      return {
        pages: newPages,
        currentPageIndex: insertPos,
        selectedIds: [],
      };
    }),

  setCurrentPage: (index) =>
    set((state) => {
      // View-only op: allowed during a source-edit session (the shadow can
      // carry more pages than the model), blocked only under a preview.
      if (selectPreviewLocksEditor(state)) return {};
      if (index < 0 || index >= selectRenderPages(state).length) return {};
      if (index === state.currentPageIndex) return {};
      return { currentPageIndex: index, selectedIds: [] };
    }),

  setPageCondition: (index, condition) =>
    set((state) => {
      if (selectEditorFrozen(state)) return {};
      const page = state.pages[index];
      if (!page) return {};
      if (condition === undefined) {
        if (page.printCondition === undefined) return {};
        const { printCondition: _removed, ...rest } = page;
        return { pages: state.pages.map((p, i) => (i === index ? rest : p)) };
      }
      return { pages: state.pages.map((p, i) => (i === index ? { ...p, printCondition: condition } : p)) };
    }),
});
