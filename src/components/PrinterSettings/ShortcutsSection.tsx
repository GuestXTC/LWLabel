import { useEffect, useRef, useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { labelCls, sectionHeadingCls } from "../ui/formStyles";
import {
  SHORTCUT_ACTIONS,
  bindingFor,
  bindingLabel,
  bindingToString,
  findConflict,
  isBareAction,
  type Binding,
  type ShortcutAction,
} from "@lwlabel/core/lib/shortcuts";
import { shortcutStrings, type ShortcutStrings } from "../../locales/shortcutStrings";

const ACTION_LABEL_KEY: Record<ShortcutAction, keyof ShortcutStrings> = {
  undo: "actionUndo",
  redo: "actionRedo",
  selectAll: "actionSelectAll",
  duplicate: "actionDuplicate",
  copy: "actionCopy",
  paste: "actionPaste",
  pasteInPlace: "actionPasteInPlace",
  copyFormat: "actionCopyFormat",
  pasteFormat: "actionPasteFormat",
  lock: "actionLock",
  unlock: "actionUnlock",
  group: "actionGroup",
  ungroup: "actionUngroup",
  toggleGrid: "actionToggleGrid",
  toggleSnap: "actionToggleSnap",
  rotateView: "actionRotateView",
};

const MODIFIER_KEYS = new Set(["Shift", "Control", "Alt", "Meta", "CapsLock"]);

const isMac = typeof navigator !== "undefined" && /Mac|iPhone|iPad/.test(navigator.platform);

/** Turn a recorded keystroke into a binding, or null while only modifiers are down. */
function bindingFromEvent(e: React.KeyboardEvent): Binding | null {
  if (MODIFIER_KEYS.has(e.key)) return null;
  return { mod: e.ctrlKey || e.metaKey, shift: e.shiftKey, alt: e.altKey, key: e.key.toLowerCase() };
}

/**
 * Keyboard-shortcut editor: one row per action with a key button that records
 * the next keystroke. Bindings that would collide with another action are
 * rejected with the owner's name, so the handler's first-match order can never
 * silently swallow a key.
 */
export function ShortcutsSection() {
  const locale = useLabelStore((s) => s.locale);
  const s = shortcutStrings(locale);
  const overrides = useLabelStore((st) => st.shortcutOverrides);
  const setShortcutBindings = useLabelStore((st) => st.setShortcutBindings);
  const resetShortcuts = useLabelStore((st) => st.resetShortcuts);
  const [recording, setRecording] = useState<ShortcutAction | null>(null);
  const [error, setError] = useState<string | null>(null);
  const buttonRefs = useRef(new Map<ShortcutAction, HTMLButtonElement>());

  // Leaving the section (or the modal) mid-record must not leave a dangling
  // capture state that eats the next keystroke.
  useEffect(() => () => setRecording(null), []);
  useEffect(() => {
    if (!recording) return;
    buttonRefs.current.get(recording)?.focus();
  }, [recording]);

  const commit = (action: ShortcutAction, binding: Binding | null) => {
    if (!binding) return;
    if (isBareAction(action) === false && !binding.mod && !binding.alt && !binding.shift) {
      // A plain key for a document command would be typed into the canvas all
      // the time; only the view toggles are allowed to be bare.
      setError(s.reservedKey);
      return;
    }
    const clash = findConflict(action, binding, overrides);
    if (clash) {
      setError(
        s.conflictFmt.replace("{action}", s[ACTION_LABEL_KEY[clash]]),
      );
      return;
    }
    setError(null);
    setShortcutBindings({ ...overrides, [action]: bindingToString(binding) });
    setRecording(null);
  };

  const clear = (action: ShortcutAction) => {
    // Spread-and-filter, not `delete`: the lint rule bans dynamic deletes and
    // a rebuilt object keeps the persisted shape immutable.
    const next = Object.fromEntries(
      Object.entries(overrides).filter(([key]) => key !== action),
    );
    setShortcutBindings(next);
    setError(null);
    setRecording(null);
  };

  const onRecordKey = (action: ShortcutAction, e: React.KeyboardEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (e.key === "Escape") {
      setRecording(null);
      setError(null);
      return;
    }
    if (e.key === "Backspace" || e.key === "Delete") {
      // Clearing means "back to the shipped default", which is what an empty
      // override already does; an explicit unbound state would need a sentinel.
      clear(action);
      return;
    }
    commit(action, bindingFromEvent(e));
  };

  return (
    <section className="flex flex-col gap-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className={sectionHeadingCls}>{s.heading}</h3>
        <button
          type="button"
          onClick={() => {
            resetShortcuts();
            setError(null);
            setRecording(null);
          }}
          disabled={Object.keys(overrides).length === 0}
          className="shrink-0 whitespace-nowrap rounded border border-border bg-surface-2 px-2 py-1 text-[10px] text-text transition-colors hover:bg-surface disabled:cursor-not-allowed disabled:opacity-40"
        >
          {s.reset}
        </button>
      </div>
      <span className="text-[10px] text-muted max-w-md">{s.hint}</span>
      {error && <span className="text-[10px] text-error">{error}</span>}
      <ul className="flex flex-col divide-y divide-border/60 max-w-md">
        {SHORTCUT_ACTIONS.map((action) => {
          const binding = bindingFor(action, overrides);
          const custom = overrides[action] !== undefined;
          const isRecording = recording === action;
          const label = s[ACTION_LABEL_KEY[action]];
          return (
            <li key={action} className="flex items-center justify-between gap-3 py-1.5">
              <span className={labelCls}>
                {label}
                {custom && <span className="ml-1 text-[9px] text-accent">·{s.modified}</span>}
              </span>
              <div className="flex shrink-0 items-center gap-1">
                <button
                  type="button"
                  ref={(el) => {
                    if (el) buttonRefs.current.set(action, el);
                    else buttonRefs.current.delete(action);
                  }}
                  aria-label={`${label}: ${bindingLabel(binding, isMac)}`}
                  onClick={() => {
                    setError(null);
                    setRecording(isRecording ? null : action);
                  }}
                  onKeyDown={isRecording ? (e) => onRecordKey(action, e) : undefined}
                  onBlur={() => {
                    if (isRecording) setRecording(null);
                  }}
                  className={`w-40 shrink-0 whitespace-nowrap rounded border px-2 py-1 text-center font-mono text-[10px] transition-colors ${
                    isRecording
                      ? "border-accent bg-accent/10 text-accent"
                      : "border-border bg-surface-2 text-text hover:bg-surface"
                  }`}
                >
                  {isRecording ? s.recording : bindingLabel(binding, isMac)}
                </button>
                <button
                  type="button"
                  aria-label={`${label}: ${s.unbound}`}
                  title={s.unbound}
                  onClick={() => clear(action)}
                  disabled={!custom}
                  className="shrink-0 whitespace-nowrap rounded px-1.5 py-1 text-[10px] text-muted transition-colors hover:bg-hover hover:text-text disabled:opacity-30"
                >
                  ×
                </button>
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
