import { useCallback, useEffect, useRef, useState } from 'react';
import { useLabelStore } from '../store/labelStore';
import { selectDesignText } from '../store/labelStore.selectors';
import { clearAutosave, countObjects, readAutosave, writeAutosave, type AutosaveSnapshot } from '../lib/autosave';

/** Quiet period before a change lands on disk; long enough to coalesce a drag
 *  or a typing burst, short enough that a crash costs seconds. */
const DEBOUNCE_MS = 2000;

export interface AutosaveRecovery {
  /** A snapshot from a previous run, until the user restores or discards it. */
  pending: AutosaveSnapshot | null;
  restore: () => void;
  discard: () => void;
}

/** Crash-recovery autosave: snapshots the open design on committed changes and
 *  surfaces the previous run's snapshot once at startup.
 *
 *  While a snapshot is pending the editor is deliberately NOT autosaving: that
 *  snapshot is the only copy of the crashed work, and a blank startup document
 *  (or the first keystrokes into it) must not overwrite it. */
export function useAutosaveRecovery(): AutosaveRecovery {
  const [pending, setPending] = useState<AutosaveSnapshot | null>(() => readAutosave());
  const armed = useRef(pending === null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const unsubscribe = useLabelStore.subscribe((state, prev) => {
      if (!armed.current) return;
      const designChanged =
        state.pages !== prev.pages ||
        state.variables !== prev.variables ||
        state.label !== prev.label ||
        state.columnMapping !== prev.columnMapping ||
        state.dataSourceRef !== prev.dataSourceRef;
      if (!designChanged) return;
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        const current = useLabelStore.getState();
        const objects = countObjects(current.pages);
        // An empty document is not worth a recovery prompt; drop the slot so a
        // delete-all followed by a crash can't resurrect the old content.
        if (objects === 0) {
          clearAutosave();
          return;
        }
        writeAutosave(selectDesignText(current), objects);
      }, DEBOUNCE_MS);
    });
    return () => {
      unsubscribe();
      if (timer.current) clearTimeout(timer.current);
    };
  }, []);

  const restore = useCallback(() => {
    if (!pending) return;
    if (useLabelStore.getState().loadDesignText(pending.text)) {
      clearAutosave();
      armed.current = true;
      setPending(null);
    }
  }, [pending]);

  const discard = useCallback(() => {
    clearAutosave();
    armed.current = true;
    setPending(null);
  }, []);

  return { pending, restore, discard };
}
