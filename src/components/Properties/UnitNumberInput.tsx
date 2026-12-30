import { useId, useRef, useState } from 'react';
import { useLabelStore, currentPageLabel } from '../../store/labelStore';
import { inputCls } from './styles';
import { FieldLabel } from './ZplCmd';
import { dotsToUnit, unitToMm, unitLabel } from '@lwlabel/core/lib/units';
import { mmToDots } from '@lwlabel/core/lib/coordinates';
import { isPlainNumberText, parseNumericExpression } from '@lwlabel/core/lib/numericExpression';
import { effectiveDpmm } from '@lwlabel/core/types/LabelConfig';

interface UnitNumberInputProps {
  label: string;
  /** Stored value, in dots; undefined renders an empty field when allowUnset. */
  valueDots: number | undefined;
  onChangeDots: (next: number | undefined) => void;
  /** Minimum, in dots (clamped after conversion). */
  minDots?: number;
  /** Maximum, in dots (clamped after conversion). */
  maxDots?: number;
  /** Allow clearing the field to emit undefined (optional props). */
  allowUnset?: boolean;
  disabled?: boolean;
  zplCmd?: string;
  /** Replaces the default layout, not merged. */
  className?: string;
  /** Density scope for the dots: 'page' object props (page ^JM-scaled), 'design'
   *  the label's own scale (a page ^JM must not reinterpret it), 'physical' raw
   *  head dots (^PW/^LL, never ^JM-scaled). Required so every call site decides. */
  scope: 'page' | 'design' | 'physical';
  /** Hint shown as an info icon beside the label. */
  hint?: string;
  /** Draw the input without its label row, for fields whose name is already
   *  carried by a group heading right above (the label survives as aria-label). */
  hideLabel?: boolean;
}

/**
 * Number input for a length stored in dots but shown/edited in the active unit
 * (mm/cm/in); the `(unit)` suffix is appended to the label, the store stays dots.
 *
 * While focused it holds a raw draft string; clamp/round happens on blur. Without
 * this, sub-display-step fields (e.g. line thickness) snapped back each keystroke.
 */
export function UnitNumberInput({
  label,
  valueDots,
  onChangeDots,
  minDots,
  maxDots,
  allowUnset,
  disabled,
  zplCmd,
  className,
  scope,
  hint,
  hideLabel,
}: UnitNumberInputProps) {
  const id = useId();
  const unit = useLabelStore((s) => s.canvasSettings.unit);
  const dpmm = useLabelStore((s) => {
    // physical: raw head dpmm, never ^JM-halved effective scale.
    if (scope === 'physical') return s.label.dpmm;
    return effectiveDpmm(scope === 'design' ? s.label : currentPageLabel(s));
  });
  const toUnit = (dots: number) => dotsToUnit(dots, dpmm, unit);
  // null = not editing; show the canonical store value. Otherwise show the raw
  // keystrokes verbatim so the input never fights the user mid-entry.
  const [draft, setDraft] = useState<string | null>(null);
  const cancelRef = useRef(false);

  const commit = (raw: string, live: boolean) => {
    if (raw.trim() === '') {
      if (!live && allowUnset) onChangeDots(undefined);
      return;
    }
    // While typing, only commit a plain number; expressions like `25.4/2`
    // wait for blur/Enter so intermediate keystrokes never jump the canvas.
    if (live && !isPlainNumberText(raw)) return;
    const value = parseNumericExpression(raw);
    if (value === null) return;
    let dots = mmToDots(unitToMm(value, unit, dpmm), dpmm);
    if (isNaN(dots)) return;
    if (minDots !== undefined && dots < minDots) dots = minDots;
    if (maxDots !== undefined && dots > maxDots) dots = maxDots;
    onChangeDots(Math.round(dots));
  };

  // Canonical (not-editing) display: the store value in the active unit.
  const canonical = valueDots === undefined ? '' : String(toUnit(valueDots));
  const display = draft !== null ? draft : canonical;

  return (
    <div className={className ?? 'flex flex-col gap-1'}>
      {hideLabel ? null : (
        <FieldLabel cmd={zplCmd} htmlFor={id} hint={hint}>
          {`${label} (${unitLabel(unit)})`}
        </FieldLabel>
      )}
      <input
        id={id}
        type="text"
        inputMode="decimal"
        aria-label={hideLabel ? `${label} (${unitLabel(unit)})` : undefined}
        className={inputCls}
        value={display}
        disabled={disabled}
        onFocus={() => setDraft(canonical)}
        onChange={(e) => {
          // Keep raw keystrokes in `draft` (no snap-back) but commit plain
          // numbers live so the canvas tracks; expressions commit on blur/Enter.
          setDraft(e.target.value);
          commit(e.target.value, true);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur();
          if (e.key === 'Escape') {
            cancelRef.current = true;
            e.currentTarget.blur();
          }
        }}
        // Drop the draft on blur so the field re-renders the canonical, clamped
        // value in the active unit; arithmetic expressions evaluate here.
        onBlur={(e) => {
          if (!cancelRef.current) commit(e.target.value, false);
          cancelRef.current = false;
          setDraft(null);
        }}
      />
    </div>
  );
}
