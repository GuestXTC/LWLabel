import { useId, useState } from 'react';
import { useLabelStore, currentPageLabel } from '../../store/labelStore';
import { inputCls } from './styles';
import { FieldLabel } from './ZplCmd';
import {
  BARCODE_X_UNITS,
  xDimensionFromUnit,
  xDimensionStep,
  xDimensionToUnit,
  xDimensionUnitLabel,
  type BarcodeXUnit,
} from '@lwlabel/core/lib/barcodeXDimension';
import { effectiveDpmm } from '@lwlabel/core/types/LabelConfig';
import { isDarkColor } from '@lwlabel/core/lib/backgroundFill';
import { barcodeStrings } from '../../locales/barcodeStrings';

interface BarcodeXDimensionInputProps {
  label: string;
  /** Stored module width in printer dots. */
  valueDots: number;
  onChangeDots: (next: number) => void;
  minDots?: number;
  maxDots?: number;
  zplCmd?: string;
  disabled?: boolean;
  /** Optional inline warning (e.g. reverse/contrast on a dark background). */
  warning?: string;
  className?: string;
}

/**
 * Barcode X-dimension input: one stored integer dot value, with a dedicated
 * `dots / mm / mil` unit switch. Unlike the generic canvas-unit length input,
 * this switch is local to the barcode field so operators can read a module
 * width in mil without changing the document's canvas unit (or vice versa).
 */
export function BarcodeXDimensionInput({
  label,
  valueDots,
  onChangeDots,
  minDots,
  maxDots,
  zplCmd,
  disabled,
  warning,
  className,
}: BarcodeXDimensionInputProps) {
  const id = useId();
  const dpmm = useLabelStore((s) => effectiveDpmm(currentPageLabel(s)));
  const [unit, setUnit] = useState<BarcodeXUnit>('dots');
  const [draft, setDraft] = useState<string | null>(null);

  const minD = minDots ?? 1;
  const maxD = maxDots ?? Number.POSITIVE_INFINITY;
  const canonical = formatCanonical(valueDots, dpmm, unit);
  const display = draft !== null ? draft : canonical;

  const commit = (raw: string) => {
    if (raw.trim() === '') return;
    const next = xDimensionFromUnit(Number(raw), dpmm, unit, minD, maxD);
    if (next !== null) onChangeDots(next);
  };

  return (
    <div className={className ?? 'flex flex-col gap-1'}>
      <FieldLabel cmd={zplCmd} htmlFor={id}>
        {label}
      </FieldLabel>
      <div className="flex items-center gap-1">
        <input
          id={id}
          type="number"
          aria-label={`${label} (${xDimensionUnitLabel(unit)})`}
          className={inputCls}
          value={display}
          min={minD * dotsPerUnit(dpmm, unit)}
          max={Number.isFinite(maxD) ? maxD * dotsPerUnit(dpmm, unit) : undefined}
          step={xDimensionStep(unit)}
          disabled={disabled}
          onFocus={() => setDraft(canonical)}
          onChange={(e) => {
            setDraft(e.target.value);
            commit(e.target.value);
          }}
          onBlur={() => setDraft(null)}
        />
        <div
          role="group"
          aria-label={`${label} unit`}
          className="flex shrink-0 overflow-hidden rounded border border-border text-[11px]"
        >
          {BARCODE_X_UNITS.map((u) => (
            <button
              key={u}
              type="button"
              disabled={disabled}
              aria-pressed={unit === u}
              title={`${label} (${u})`}
              className={
                unit === u
                  ? 'bg-primary px-1.5 py-1 font-medium text-white'
                  : 'bg-surface px-1.5 py-1 text-muted hover:bg-hover hover:text-text'
              }
              onClick={() => {
                setUnit(u);
                setDraft(null);
              }}
            >
              {u}
            </button>
          ))}
        </div>
      </div>
      {warning && (
        <p role="alert" className="text-[11px] leading-snug text-warning">
          {warning}
        </p>
      )}
    </div>
  );
}

/** 反白/深色可打印背景上的条码专用颜色警告。 */
export function BarcodeContrastWarning() {
  const label = useLabelStore((s) => s.label);
  const locale = useLabelStore((s) => s.locale);
  if (label.backgroundPrint === false || !label.backgroundColor || !isDarkColor(label.backgroundColor)) return null;
  return (
    <p role="alert" className="rounded border border-warning/40 bg-warning/10 px-2 py-1.5 text-[11px] leading-snug text-warning">
      {barcodeStrings(locale).contrastWarning}
    </p>
  );
}

function dotsPerUnit(dpmm: number, unit: BarcodeXUnit): number {
  return xDimensionToUnit(1, dpmm, unit);
}

function formatCanonical(dots: number, dpmm: number, unit: BarcodeXUnit): string {
  const v = xDimensionToUnit(dots, dpmm, unit);
  if (unit === 'dots') return String(Math.round(v));
  if (!Number.isFinite(v) || dpmm <= 0) return '';
  return String(Number(v.toFixed(unit === 'mil' ? 2 : 3)));
}