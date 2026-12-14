import type { ZOrderDir } from "../../lib/zorder";
import type { AlignOp, AlignRef, DistributeAxis } from "../../lib/align";
import type { MenuAction, MenuSection } from "../ui/ContextMenu";

export type { MenuSection };

/** Resolved right-click labels for the align/distribute/rotate/rename rows.
 *  The caller passes already-translated strings so the pure builder stays
 *  free of the i18n runtime, mirroring `table.labels`. */
export interface CanvasMenuLabels {
  align: string;
  alignToLabel: string;
  distribute: string;
  rotate: string;
  rename: string;
  tidy: string;
  alignOps: Record<AlignOp, string>;
  distributeH: string;
  distributeV: string;
  rotateCw: string;
  rotateCcw: string;
  rotate180: string;
  copyFormat: string;
  pasteFormat: string;
  clearFormat: string;
  pasteInPlace: string;
}

/** What the right-click targeted plus the capabilities + dispatchers needed to
 *  build the menu. Kept data-only (no Konva/React) so the builder is pure and
 *  unit-testable; the canvas assembles it and resolves labels. */
export interface ContextMenuCtx {
  /** Right-clicked an object/selection vs empty canvas. */
  onObject: boolean;
  hasSelection: boolean;
  canGroup: boolean;
  canUngroup: boolean;
  /** 选中的对象能否标记成逐标签重复：true 打开、false 关闭、null 不适用。 */
  repeatTurnsOn: boolean | null;
  /** 选中的重复对象能否把副本拆成独立对象。 */
  canDecouple: boolean;
  canDelete: boolean;
  locked: boolean;
  hasClipboard: boolean;
  hasObjects: boolean;
  editorFrozen: boolean;
  /** Top-level selected object count, used to gate align/distribute/tidy. */
  selectionCount: number;
  /** Whether the selection has any rotatable, unlocked leaf. */
  canRotate: boolean;
  /** Exactly one object selected, so a rename target exists. */
  canRename: boolean;
  /** The single selection is a leaf whose look can be picked up. */
  canCopyFormat: boolean;
  /** The painter holds a format and the selection has a compatible leaf. */
  canPasteFormat: boolean;
  /** The painter holds a format (drives the clear row). */
  hasPickedFormat: boolean;
  /** Resolved labels for the align/distribute/rotate/rename rows. */
  menuLabels: CanvasMenuLabels;
  /** "Add object here" types, grouped + labelled by the caller (mirrors the
   *  palette categories; first group is favorites when any are pinned). Each
   *  group becomes a submenu, its types the third level. */
  addableGroups: { id: string; label: string; types: { id: string; type: string; label: string; propsOverride?: object }[] }[];
  /** Symbology-switch targets for the barcode under the cursor (or a single
   *  selected one), grouped + labelled by the caller (from `symbologyTargets`);
   *  empty otherwise. */
  switchTypeGroups: { id: string; label: string; types: { type: string; label: string; disabled?: boolean; tooltip?: string }[] }[];
  /** Effective lock of the switch candidate (own or ancestor); may differ from
   *  `locked`, which describes the selection. */
  switchTypeLocked: boolean;
  /** 右键落在表格上时的单元格级动作：合并相邻格 / 拆分合并块。
   *  非表格为 undefined；标签由调用方给（这部分是二次开发功能，不进语言包）。 */
  table?: {
    /** 1 起的行列，用于提示是哪个格子 */
    row: number;
    col: number;
    canMergeRight: boolean;
    canMergeDown: boolean;
    canSplit: boolean;
    labels: { mergeRight: string; mergeDown: string; split: string };
    mergeRight: () => void;
    mergeDown: () => void;
    split: () => void;
  };
  dispatch: {
    copy: () => void;
    cut: () => void;
    duplicate: () => void;
    remove: () => void;
    pasteHere: () => void;
    reorder: (dir: ZOrderDir) => void;
    group: () => void;
    ungroup: () => void;
    toggleRepeat: () => void;
    decouple: () => void;
    toggleLock: () => void;
    addHere: (type: string, propsOverride?: object) => void;
    switchType: (type: string) => void;
    copyZplSelected: () => void;
    copyZplLabel: () => void;
    copyImageSelected: () => void;
    exportImageSelected: () => void;
    copyImageLabel: () => void;
    exportImageLabel: () => void;
    selectAll: () => void;
    align: (op: AlignOp, ref: AlignRef) => void;
    distribute: (axis: DistributeAxis) => void;
    tidy: () => void;
    rotate: (steps: number) => void;
    rename: () => void;
    copyFormat: () => void;
    pasteFormat: () => void;
    clearFormat: () => void;
    pasteInPlace: () => void;
  };
}

/** Build the context-menu sections for a right-click. Empty sections are
 *  dropped, so the caller can render dividers between whatever remains. While
 *  the editor is frozen everything is disabled. */
export function buildContextMenu(ctx: ContextMenuCtx): MenuSection[] {
  const d = ctx.dispatch;
  const off = ctx.editorFrozen;
  const sel = ctx.hasSelection && ctx.onObject;

  const sections: MenuSection[] = [];

  // 表格的动作排在最前：右键点在表格里时，合并/拆分是当下最常用的一步。
  if (ctx.table) {
    sections.push({
      id: "table",
      items: [
        {
          id: "tableMergeRight",
          label: ctx.table.labels.mergeRight,
          run: ctx.table.mergeRight,
          disabled: off || !ctx.table.canMergeRight,
        },
        {
          id: "tableMergeDown",
          label: ctx.table.labels.mergeDown,
          run: ctx.table.mergeDown,
          disabled: off || !ctx.table.canMergeDown,
        },
        {
          id: "tableSplit",
          label: ctx.table.labels.split,
          run: ctx.table.split,
          disabled: off || !ctx.table.canSplit,
        },
      ],
    });
  }

  if (sel) {
    const clipboard: MenuAction[] = [
      { id: "copy", labelKey: "copy", run: d.copy, disabled: off },
      // Cut removes, so it needs the same deletable guard as Delete.
      { id: "cut", labelKey: "cut", run: d.cut, disabled: off || !ctx.canDelete },
      { id: "duplicate", labelKey: "duplicate", run: d.duplicate, disabled: off },
    ];
    // Paste lands between the copy group and the destructive delete.
    if (ctx.hasClipboard) {
      clipboard.push({ id: "pasteHere", labelKey: "pasteHere", run: d.pasteHere, disabled: off });
      clipboard.push({
        id: "pasteInPlace",
        label: ctx.menuLabels.pasteInPlace,
        run: d.pasteInPlace,
        disabled: off,
      });
    }
    clipboard.push({
      id: "delete",
      labelKey: "delete",
      run: d.remove,
      disabled: off || !ctx.canDelete,
      danger: true,
    });
    sections.push({ id: "clipboard", items: clipboard });
    // Lock blocks reordering, matching delete/group/ungroup.
    const orderOff = off || ctx.locked;
    sections.push({
      id: "order",
      items: [
        { id: "toFront", labelKey: "bringToFront", run: () => d.reorder("front"), disabled: orderOff },
        { id: "forward", labelKey: "bringForward", run: () => d.reorder("forward"), disabled: orderOff },
        { id: "backward", labelKey: "sendBackward", run: () => d.reorder("backward"), disabled: orderOff },
        { id: "toBack", labelKey: "sendToBack", run: () => d.reorder("back"), disabled: orderOff },
      ],
    });
    // Align / distribute / tidy: selection-relative ops need 2+ objects,
    // label-relative ones always work, distribute needs 3. Labels are raw
    // (caller-resolved), so these rows bypass the contextMenu label map.
    const alignOps: AlignOp[] = ["left", "hcenter", "right", "top", "vmiddle", "bottom"];
    const multi = ctx.selectionCount >= 2;
    const distributeOff = off || ctx.selectionCount < 3;
    sections.push({
      id: "align",
      items: [
        {
          id: "align",
          label: ctx.menuLabels.align,
          disabled: off || !multi,
          submenu: alignOps.map((op) => ({
            id: `align:${op}`,
            label: ctx.menuLabels.alignOps[op],
            run: () => d.align(op, "selection"),
            disabled: off || !multi,
          })),
        },
        {
          id: "alignToLabel",
          label: ctx.menuLabels.alignToLabel,
          disabled: off,
          submenu: alignOps.map((op) => ({
            id: `alignLabel:${op}`,
            label: ctx.menuLabels.alignOps[op],
            run: () => d.align(op, "label"),
            disabled: off,
          })),
        },
        {
          id: "distribute",
          label: ctx.menuLabels.distribute,
          disabled: distributeOff,
          submenu: [
            { id: "distribute:h", label: ctx.menuLabels.distributeH, run: () => d.distribute("h"), disabled: distributeOff },
            { id: "distribute:v", label: ctx.menuLabels.distributeV, run: () => d.distribute("v"), disabled: distributeOff },
          ],
        },
        { id: "tidy", label: ctx.menuLabels.tidy, run: d.tidy, disabled: off || !multi },
      ],
    });
    const arrange: MenuAction[] = [];
    // Mirrors "Add object here": group submenus, types as the third level.
    if (ctx.switchTypeGroups.length > 0) {
      arrange.push({
        id: "switchType",
        labelKey: "switchType",
        disabled: off || ctx.switchTypeLocked,
        submenu: ctx.switchTypeGroups.map((g) => ({
          id: `switchgrp:${g.id}`,
          label: g.label,
          disabled: off,
          submenu: g.types.map((a) => ({
            id: `switch:${a.type}`,
            label: a.label,
            run: () => d.switchType(a.type),
            disabled: off || !!a.disabled,
            tooltip: a.tooltip,
          })),
        })),
      });
    }
    if (ctx.canGroup) arrange.push({ id: "group", labelKey: "group", run: d.group, disabled: off });
    if (ctx.canUngroup) arrange.push({ id: "ungroup", labelKey: "ungroup", run: d.ungroup, disabled: off });
    if (ctx.repeatTurnsOn !== null) {
      arrange.push({ id: "repeat", labelKey: ctx.repeatTurnsOn ? "repeatOnLabels" : "stopRepeating", run: d.toggleRepeat, disabled: off });
    }
    if (ctx.canDecouple) arrange.push({ id: "decouple", labelKey: "decoupleCopies", run: d.decouple, disabled: off });
    if (ctx.canRotate) {
      arrange.push({
        id: "rotate",
        label: ctx.menuLabels.rotate,
        disabled: off,
        submenu: [
          { id: "rotate:ccw", label: ctx.menuLabels.rotateCcw, run: () => d.rotate(-1), disabled: off },
          { id: "rotate:180", label: ctx.menuLabels.rotate180, run: () => d.rotate(2), disabled: off },
          { id: "rotate:cw", label: ctx.menuLabels.rotateCw, run: () => d.rotate(1), disabled: off },
        ],
      });
    }
    if (ctx.canRename) arrange.push({ id: "rename", label: ctx.menuLabels.rename, run: d.rename, disabled: off });
    // Format painter rows: pick the look off one leaf, apply it to compatible
    // leaves, or drop the pick. Kept next to rename since both are per-object.
    if (ctx.canCopyFormat) {
      arrange.push({ id: "copyFormat", label: ctx.menuLabels.copyFormat, run: d.copyFormat, disabled: off });
    }
    if (ctx.canPasteFormat) {
      arrange.push({ id: "pasteFormat", label: ctx.menuLabels.pasteFormat, run: d.pasteFormat, disabled: off });
    }
    if (ctx.hasPickedFormat) {
      arrange.push({ id: "clearFormat", label: ctx.menuLabels.clearFormat, run: d.clearFormat, disabled: off });
    }
    arrange.push({
      id: "lock",
      labelKey: ctx.locked ? "unlock" : "lock",
      run: d.toggleLock,
      disabled: off,
    });
    sections.push({ id: "arrange", items: arrange });
    sections.push({
      id: "export-sel",
      items: [
        { id: "copyZplSelected", labelKey: "copyZplSelected", run: d.copyZplSelected, disabled: off },
        { id: "copyImageSelected", labelKey: "copyImageSelected", run: d.copyImageSelected, disabled: off },
        { id: "exportImageSelected", labelKey: "exportImageSelected", run: d.exportImageSelected, disabled: off },
      ],
    });
  } else {
    // Empty-canvas menu.
    sections.push({
      id: "place",
      items: [
        { id: "pasteHere", labelKey: "pasteHere", run: d.pasteHere, disabled: off || !ctx.hasClipboard },
        {
          id: "addHere",
          labelKey: "addObjectHere",
          disabled: off || ctx.addableGroups.length === 0,
          submenu: ctx.addableGroups.map((g) => ({
            id: `addgrp:${g.id}`,
            label: g.label,
            disabled: off,
            submenu: g.types.map((a) => ({
              id: `add:${a.id}`,
              label: a.label,
              run: () => d.addHere(a.type, a.propsOverride),
              disabled: off,
            })),
          })),
        },
        { id: "selectAll", labelKey: "selectAll", run: d.selectAll, disabled: off || !ctx.hasObjects },
      ],
    });
    sections.push({
      id: "export-label",
      items: [
        { id: "copyZplLabel", labelKey: "copyZplLabel", run: d.copyZplLabel, disabled: off || !ctx.hasObjects },
        { id: "copyImageLabel", labelKey: "copyImageLabel", run: d.copyImageLabel, disabled: off || !ctx.hasObjects },
        { id: "exportImageLabel", labelKey: "exportImageLabel", run: d.exportImageLabel, disabled: off || !ctx.hasObjects },
      ],
    });
  }

  return sections.filter((s) => s.items.length > 0);
}
