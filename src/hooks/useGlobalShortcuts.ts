import { useEffect } from "react";
import { useLabelStore, useHistory, getCurrentObjects, selectEditorFrozen, selectRenderPages, selectRenderPageIndex } from "../store/labelStore";
import { nextRotation } from "../components/Canvas/rotationGeometry";
import { isCanvasGestureActive } from "../components/Canvas/canvasGesture";
import { isEditableTarget, isModalOpen } from "../lib/dom";
import { shortcutLetter } from "../lib/kbd";
import { actionFor, type ShortcutAction } from "@lwlabel/core/lib/shortcuts";

export function useGlobalShortcuts() {
  const duplicateSelectedObjects = useLabelStore((s) => s.duplicateSelectedObjects);
  const copySelectedObjects = useLabelStore((s) => s.copySelectedObjects);
  const pasteObjects = useLabelStore((s) => s.pasteObjects);
  const pasteObjectsInPlace = useLabelStore((s) => s.pasteObjectsInPlace);
  const copyFormat = useLabelStore((s) => s.copyFormat);
  const pasteFormat = useLabelStore((s) => s.pasteFormat);
  const selectObjects = useLabelStore((s) => s.selectObjects);
  const setCanvasSettings = useLabelStore((s) => s.setCanvasSettings);
  const setCurrentPage = useLabelStore((s) => s.setCurrentPage);
  const setSelectionLocked = useLabelStore((s) => s.setSelectionLocked);
  const groupSelection = useLabelStore((s) => s.groupSelection);
  const ungroup = useLabelStore((s) => s.ungroup);
  const shortcutOverrides = useLabelStore((s) => s.shortcutOverrides);
  const { undo, redo } = useHistory();

  useEffect(() => {
    // One switch over the action table, so a new action is one row here.
    const run = (action: ShortcutAction): void => {
      switch (action) {
        case "undo": undo(); return;
        case "redo": redo(); return;
        case "selectAll": selectObjects(getCurrentObjects().map((o) => o.id)); return;
        case "duplicate": duplicateSelectedObjects(); return;
        case "copy": copySelectedObjects(); return;
        case "paste": pasteObjects(); return;
        case "pasteInPlace": pasteObjectsInPlace(); return;
        case "copyFormat": copyFormat(); return;
        case "pasteFormat": pasteFormat(); return;
        case "lock": setSelectionLocked(true); return;
        case "unlock": setSelectionLocked(false); return;
        case "group": groupSelection(); return;
        case "ungroup": ungroup(); return;
        case "toggleGrid":
          setCanvasSettings({ showGrid: !useLabelStore.getState().canvasSettings.showGrid });
          return;
        case "toggleSnap":
          setCanvasSettings({ snapEnabled: !useLabelStore.getState().canvasSettings.snapEnabled });
          return;
        case "rotateView":
          setCanvasSettings({ viewRotation: nextRotation(useLabelStore.getState().canvasSettings.viewRotation) });
          return;
      }
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (isModalOpen()) return;

      const mod = e.metaKey || e.ctrlKey;

      // Editable targets keep their native undo/redo, copy/paste and
      // select-all; every document shortcut below (incl. Ctrl+Z) applies only
      // outside text fields, so typing in an input isn't hijacked by the model.
      if (isEditableTarget(e.target as HTMLElement)) return;

      // A gesture must keep its nodes, and the shortcuts below can remove them.
      if (isCanvasGestureActive()) return;

      // Paging is view-only, so it mirrors the pager buttons: the store's own
      // setCurrentPage guard decides (blocked by a preview, open in a session).
      if (e.code === "PageUp") {
        e.preventDefault();
        const index = selectRenderPageIndex(useLabelStore.getState());
        if (index > 0) setCurrentPage(index - 1);
        return;
      }
      if (e.code === "PageDown") {
        e.preventDefault();
        const state = useLabelStore.getState();
        const index = selectRenderPageIndex(state);
        if (index < selectRenderPages(state).length - 1) setCurrentPage(index + 1);
        return;
      }

      // Preview overlay or an open source buffer freezes the design; every
      // shortcut below either edits the model or changes the selection,
      // which would visibly drift away from the frozen snapshot.
      if (selectEditorFrozen(useLabelStore.getState())) return;

      const key = shortcutLetter(e);
      const action = actionFor(
        { mod, shift: e.shiftKey, alt: e.altKey, key },
        shortcutOverrides,
      );
      if (!action) return;

      // A bare key must never steal a modified browser shortcut; the matcher
      // already requires the modifiers to match exactly, so a modifier held
      // here means the binding itself carries one (and fired on purpose).
      // Copy with text selected on the page must keep the browser copy.
      if (action === "copy" && window.getSelection()?.toString()) return;
      // Locking with nothing selected is a no-op; keep the browser's default
      // address-bar binding intact when the selection is empty.
      if ((action === "lock" || action === "unlock") && useLabelStore.getState().selectedIds.length === 0) return;

      e.preventDefault();
      run(action);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [undo, redo, duplicateSelectedObjects, copySelectedObjects, pasteObjects, pasteObjectsInPlace, copyFormat, pasteFormat, selectObjects, setCanvasSettings, setCurrentPage, setSelectionLocked, groupSelection, ungroup, shortcutOverrides]);
}
