import { useEffect, useRef, useState } from "react";
import { useT } from "../../hooks/useT";
import { useLabelStore } from "../../store/labelStore";
import { canvasMenuStrings } from "../../locales/canvasMenuStrings";
import { DialogShell } from "../ui/DialogShell";
import { DialogHeader } from "../ui/DialogHeader";
import { DialogActions } from "../ui/DialogActions";

interface Props {
  /** Object being renamed, for the current name and type subtitle. */
  name: string;
  typeLabel: string;
  onApply: (name: string) => void;
  onClose: () => void;
}

/** Small modal for the right-click "Rename" row. An empty name is allowed to
 *  clear the custom name (the layer then falls back to its type label),
 *  matching the layers-panel inline rename. */
export function RenameObjectDialog({ name, typeLabel, onApply, onClose }: Props) {
  const t = useT();
  const locale = useLabelStore((s) => s.locale);
  const cm = canvasMenuStrings(locale);
  const [value, setValue] = useState(name);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    const el = inputRef.current;
    if (!el) return;
    el.focus();
    el.select();
  }, []);

  const trimmed = value.trim();
  // No-op when the name is unchanged, so an accidental Enter doesn't push history.
  const unchanged = trimmed === name;

  return (
    <DialogShell
      labelledBy="rename-dialog-title"
      describedBy="rename-dialog-subtitle"
      onClose={onClose}
      portal
      boxClassName="w-[26rem] max-w-[92vw] rounded-xl border border-border bg-surface shadow-2xl flex flex-col overflow-hidden"
    >
      <DialogHeader
        titleId="rename-dialog-title"
        subtitleId="rename-dialog-subtitle"
        title={cm.rename}
        subtitle={typeLabel}
        onClose={onClose}
        closeLabel={t.app.close}
      />
      <div className="px-5 py-4 flex flex-col gap-1.5">
        <label htmlFor="rename-dialog-input" className="text-xs text-muted">
          {cm.rename}
        </label>
        <input
          id="rename-dialog-input"
          ref={inputRef}
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" && !unchanged) {
              onApply(trimmed);
            }
          }}
          className="w-full rounded-md border border-border bg-bg px-3 py-2 text-xs text-text outline-none focus:border-accent"
        />
      </div>
      <footer className="px-5 py-4 border-t border-border">
        <DialogActions
          onCancel={onClose}
          onApply={() => onApply(trimmed)}
          applyDisabled={unchanged}
          applyLabel={cm.apply}
          cancelLabel={t.app.cancel}
        />
      </footer>
    </DialogShell>
  );
}
