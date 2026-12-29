import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type ChangeEvent } from 'react';
import {
  isBuiltinFormFieldType,
  type PrintFormDefinition,
  type PrintFormField,
} from '@lwlabel/core/types/PrintForm';
import {
  answersAfterPrint,
  fieldOptions,
  formSteps,
  initialFormAnswers,
  mergeRememberedAnswers,
  validateFieldAnswers,
  validateFormAnswers,
  type FormAnswers,
} from '@lwlabel/core/lib/printForm';
import type { Variable } from '@lwlabel/core/types/Variable';
import { inputCls, primaryButtonCls } from '../ui/formStyles';
import { printFormStrings } from '../../locales/printFormStrings';
import { useLabelStore } from '../../store/labelStore';
import { selectBatchInputs } from '../../store/labelStore.selectors';
import {
  applyFormBuiltins,
  initialBuiltinFormAnswers,
  type PrinterChoice,
} from '../../lib/printFormBuiltins';

/** Largest image data URL accepted by the runtime form; matches the core inline-image cap. */
const MAX_FORM_IMAGE_CHARS = 2_000_000;

interface Props {
  printForm: PrintFormDefinition;
  variables: Variable[];
  /** Device choices for a built-in printer picker field. */
  printerOptions?: PrinterChoice[];
  onConfirmed: () => void;
}

/**
 * The print-time input step shown inside the output dialog before any
 * destination is chosen. Multi-step forms group fields by their `step` number;
 * scanner fields flow to the next field/step on Enter. On confirm the answers
 * land in the session-only `runtimeAnswers`, and the existing print pipeline
 * consumes them through the variables' in-memory default override.
 */
export function PrintFormRuntimeStep({ printForm, variables, printerOptions, onConfirmed }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const setRuntimeAnswers = useLabelStore((s) => s.setRuntimeAnswers);
  const setRuntimeRowAnswers = useLabelStore((s) => s.setRuntimeRowAnswers);
  const t = printFormStrings(locale);
  const perRecord = printForm.trigger === 'perRecord';
  const recordTotal = perRecord
    ? Math.max(1, selectBatchInputs(useLabelStore.getState())?.dataset.rows.length ?? 0)
    : 1;
  const [recordIndex, setRecordIndex] = useState(0);
  const collectedRef = useRef<FormAnswers[]>([]);
  const memoryKey = `lwlabel.printForm.${printForm.fields.map((f) => `${f.id}:${f.type}:${f.variableId}`).join('|')}`;
  const seedAnswers = initialFormAnswers(printForm, variables, initialBuiltinFormAnswers(useLabelStore.getState().label));
  const [answers, setAnswers] = useState<FormAnswers>(() => {
    try {
      const raw = window.sessionStorage.getItem(memoryKey);
      if (!raw) return seedAnswers;
      const remembered = JSON.parse(raw) as FormAnswers;
      return mergeRememberedAnswers(printForm, seedAnswers, remembered);
    } catch {
      return seedAnswers;
    }
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [stepIndex, setStepIndex] = useState(0);
  const rootRef = useRef<HTMLDivElement | null>(null);

  const nameById = new Map(variables.map((v) => [v.id, v.name]));
  const labelOf = (field: PrintFormField): string =>
    isBuiltinFormFieldType(field.type)
      ? field.type === 'quantity'
        ? t.typeQuantity
        : field.type === 'startSerial'
          ? t.typeStartSerial
          : t.typePrinter
      : (nameById.get(field.variableId) ?? '?');
  const steps = formSteps(printForm, answers);
  const safeIndex = Math.min(stepIndex, Math.max(0, steps.length - 1));
  const currentStep = steps[safeIndex];
  const shownFields = currentStep?.fields ?? [];
  const isLastStep = safeIndex >= steps.length - 1;

  const focusField = (fieldId: string) => {
    const root = rootRef.current;
    if (!root) return;
    const escaped = fieldId.replace(/["\\]/g, '\\$&');
    const target =
      root.querySelector<HTMLElement>(`[data-form-field="${escaped}"] input:not([type="hidden"])`) ??
      root.querySelector<HTMLElement>(`[data-form-field="${escaped}"] select`) ??
      root.querySelector<HTMLElement>(`[data-form-field="${escaped}"] textarea`) ??
      root.querySelector<HTMLElement>(`[data-form-field="${escaped}"] canvas`);
    target?.focus();
  };

  const clearError = (fieldId: string) => {
    setErrors((prev) => {
      if (!(fieldId in prev)) return prev;
      const { [fieldId]: _drop, ...rest } = prev;
      void _drop;
      return rest;
    });
  };

  const setAnswer = (fieldId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
    clearError(fieldId);
  };

  const commit = (candidate: FormAnswers) => {
    const nextErrors = validateFormAnswers(printForm, candidate);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      const firstId = Object.keys(nextErrors)[0];
      if (firstId) {
        const targetStep = steps.findIndex((step) => step.fields.some((field) => field.id === firstId));
        if (targetStep >= 0) setStepIndex(targetStep);
        focusField(firstId);
      }
      return;
    }
    if (perRecord && recordIndex < recordTotal - 1) {
      collectedRef.current = [...collectedRef.current, candidate];
      setAnswers(seedAnswers);
      setErrors({});
      setStepIndex(0);
      setRecordIndex(recordIndex + 1);
      return;
    }
    if (perRecord && recordTotal > 1) {
      setRuntimeRowAnswers([...collectedRef.current, candidate]);
    } else {
      setRuntimeRowAnswers(null);
    }
    applyFormBuiltins(printForm, candidate);
    setRuntimeAnswers(candidate);
    try {
      // Fields marked clearAfterPrint return to their default on the next open;
      // the rest keep the operator's last value.
      window.sessionStorage.setItem(
        memoryKey,
        JSON.stringify(answersAfterPrint(printForm, candidate, seedAnswers)),
      );
    } catch {
      // Session storage is optional: without it the form still prints.
    }
    onConfirmed();
  };

  const goNext = () => {
    const stepErrors = validateFieldAnswers(shownFields, answers);
    if (Object.keys(stepErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...stepErrors }));
      const firstId = Object.keys(stepErrors)[0];
      if (firstId) focusField(firstId);
      return;
    }
    if (!isLastStep) {
      setErrors({});
      const nextIndex = safeIndex + 1;
      setStepIndex(nextIndex);
      setTimeout(() => {
        const first = steps[nextIndex]?.fields[0];
        if (first) focusField(first.id);
      }, 0);
      return;
    }
    commit(answers);
  };

  const goBack = () => {
    setErrors({});
    setStepIndex(Math.max(0, safeIndex - 1));
  };

  /** Scanner fields call this on Enter: jump to the next field, then the next
   *  step, and on the last step confirm the form if it is valid. */
  const handleScanComplete = (field: PrintFormField, value: string) => {
    const nextAnswers = { ...answers, [field.id]: value };
    setAnswers(nextAnswers);
    clearError(field.id);
    const index = shownFields.findIndex((f) => f.id === field.id);
    const nextField = index >= 0 ? shownFields[index + 1] : undefined;
    if (nextField) {
      focusField(nextField.id);
      return;
    }
    const stepErrors = validateFieldAnswers(shownFields, nextAnswers);
    if (Object.keys(stepErrors).length > 0) {
      setErrors((prev) => ({ ...prev, ...stepErrors }));
      return;
    }
    if (!isLastStep) {
      setErrors({});
      const nextIndex = safeIndex + 1;
      setStepIndex(nextIndex);
      setTimeout(() => {
        const first = steps[nextIndex]?.fields[0];
        if (first) focusField(first.id);
      }, 0);
      return;
    }
    commit(nextAnswers);
  };

  return (
    <div className="flex flex-1 min-h-0" ref={rootRef}>
      <div className="flex w-[360px] shrink-0 flex-col border-r border-border max-sm:w-full max-sm:border-r-0">
        <div className="shrink-0 border-b border-border px-5 py-3">
          <div className="flex items-baseline justify-between gap-2">
            <h3 className="text-sm font-semibold text-text">{t.runtimeTitle}</h3>
            {perRecord && recordTotal > 1 && (
              <span className="text-[11px] font-medium text-accent" data-testid="print-form-record-progress">
                {t.recordProgress.replace('{current}', String(recordIndex + 1)).replace('{total}', String(recordTotal))}
              </span>
            )}
            {steps.length > 1 && (
              <span className="text-[11px] font-medium text-muted">
                {t.stepOf.replace('{current}', String(safeIndex + 1)).replace('{total}', String(steps.length))}
              </span>
            )}
          </div>
          {steps.length > 1 && (
            <div className="mt-2 flex items-center gap-1" aria-hidden="true">
              {steps.map((step, index) => (
                <span
                  key={step.step}
                  className={`h-1 flex-1 rounded-full ${index <= safeIndex ? 'bg-accent' : 'bg-border'}`}
                />
              ))}
            </div>
          )}
          <p className="mt-1 text-[11px] text-muted">{t.runtimeHint}</p>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3.5">
          {shownFields.map((field) => (
            <RuntimeField
              key={field.id}
              field={field}
              label={labelOf(field)}
              value={answers[field.id] ?? ''}
              error={
                errors[field.id]
                  ? errors[field.id] === 'invalid'
                    ? t.invalidImageError
                    : errors[field.id] === 'invalidNumber'
                      ? t.invalidNumberError
                      : t.requiredError
                  : undefined
              }
              options={fieldOptions(field, answers)}
              printerOptions={printerOptions}
              t={t}
              onChange={(value) => setAnswer(field.id, value)}
              onScanComplete={(value) => handleScanComplete(field, value)}
            />
          ))}
        </div>
        <div className="shrink-0 border-t border-border px-5 py-3 flex items-center justify-between gap-2">
          <div>
            {safeIndex > 0 && (
              <button
                type="button"
                onClick={goBack}
                className="rounded border border-border px-3 py-1.5 text-xs text-text hover:bg-surface-2"
              >
                {t.back}
              </button>
            )}
          </div>
          <button type="button" onClick={goNext} className={primaryButtonCls}>
            {steps.length > 1 && !isLastStep ? t.next : t.continue}
          </button>
        </div>
      </div>
      <div className="flex flex-1 items-center justify-center bg-surface-2/40 px-6">
        <p className="max-w-xs text-center text-xs leading-relaxed text-muted">{t.hint}</p>
      </div>
    </div>
  );
}

export interface FieldProps {
  field: PrintFormField;
  label: string;
  value: string;
  error?: string;
  /** Overrides `field.options` when a dependent select supplies linked values. */
  options?: string[];
  /** Device choices for built-in printer fields. */
  printerOptions?: PrinterChoice[];
  t: ReturnType<typeof printFormStrings>;
  onChange: (value: string) => void;
  /** Scanner fields only: Enter was pressed after scanning. */
  onScanComplete?: (value: string) => void;
}

export function RuntimeField({
  field,
  label,
  value,
  error,
  options,
  printerOptions,
  t,
  onChange,
  onScanComplete,
}: FieldProps) {
  if (field.type === 'checkbox') {
    return (
      <div className="flex flex-col gap-1" data-form-field={field.id}>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={value === '1'}
            onChange={(e) => onChange(e.target.checked ? '1' : '')}
            className="h-4 w-4 accent-indigo-500"
          />
          <span className="text-xs font-medium text-text">{label}</span>
        </label>
        {error && <p className="text-[11px] text-amber-500">{error}</p>}
      </div>
    );
  }

  if (field.type === 'select') {
    return (
      <label className="flex flex-col gap-1" data-form-field={field.id}>
        <span className="text-[11px] font-medium text-text">{label}</span>
        <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t.pickVariable}</option>
          {(options ?? field.options).map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        {error && <p className="text-[11px] text-amber-500">{error}</p>}
      </label>
    );
  }

  if (field.type === 'printer') {
    return (
      <label className="flex flex-col gap-1" data-form-field={field.id}>
        <span className="text-[11px] font-medium text-text">{label}</span>
        <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t.keepCurrentPrinter}</option>
          {(printerOptions ?? []).map((option) => (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          ))}
        </select>
        {error && <p className="text-[11px] text-amber-500">{error}</p>}
      </label>
    );
  }

  if (field.type === 'quantity' || field.type === 'startSerial') {
    return (
      <label className="flex flex-col gap-1" data-form-field={field.id}>
        <span className="text-[11px] font-medium text-text">{label}</span>
        <input
          type="number"
          min={field.type === 'quantity' ? 1 : 0}
          max={field.type === 'quantity' ? 99_999_999 : undefined}
          step={1}
          inputMode="numeric"
          className={inputCls}
          value={value}
          placeholder={
            field.placeholder ?? (field.type === 'startSerial' ? t.startSerialPlaceholder : undefined)
          }
          onChange={(e) => onChange(e.target.value)}
        />
        {error && <p className="text-[11px] text-amber-500">{error}</p>}
      </label>
    );
  }

  if (field.type === 'signature') {
    return (
      <SignatureField
        field={field}
        label={label}
        value={value}
        error={error}
        t={t}
        onChange={onChange}
      />
    );
  }

  if (field.type === 'image') {
    return (
      <ImageField field={field} label={label} value={value} error={error} t={t} onChange={onChange} />
    );
  }

  const inputType =
    field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';

  return (
    <label className="flex flex-col gap-1" data-form-field={field.id}>
      <span className="text-[11px] font-medium text-text">{label}</span>
      <input
        type={inputType}
        className={inputCls}
        value={value}
        placeholder={field.placeholder}
        // Scanner fields are text inputs optimized for wedge/USB scanner entry.
        inputMode={field.type === 'scanner' ? 'text' : undefined}
        autoComplete="off"
        onKeyDown={(e) => {
          if (field.type === 'scanner' && e.key === 'Enter') {
            e.preventDefault();
            onScanComplete?.(e.currentTarget.value);
          }
        }}
        onChange={(e) => onChange(e.target.value)}
      />
      {field.type === 'scanner' && <span className="text-[10px] text-muted">{t.scanHint}</span>}
      {error && <p className="text-[11px] text-amber-500">{error}</p>}
    </label>
  );
}

interface SpecialFieldProps {
  field: PrintFormField;
  label: string;
  value: string;
  error?: string;
  t: ReturnType<typeof printFormStrings>;
  onChange: (value: string) => void;
}

function SignatureField({ field, label, value, error, t, onChange }: SpecialFieldProps) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawing = useRef(false);
  const last = useRef<{ x: number; y: number } | null>(null);

  const clearCanvas = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (canvas && ctx) ctx.clearRect(0, 0, canvas.width, canvas.height);
  };

  // Keep the pad in sync when the value is cleared (button, reset, clear-after-print)
  // or restored from the remembered session answers.
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    if (!value) {
      clearCanvas();
      return;
    }
    if (typeof Image === 'undefined') return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
    };
    img.src = value;
  }, [value]);

  const pointOf = (e: ReactPointerEvent<HTMLCanvasElement>) => {
    const canvas = e.currentTarget;
    const rect = canvas.getBoundingClientRect();
    const scaleX = rect.width > 0 ? canvas.width / rect.width : 1;
    const scaleY = rect.height > 0 ? canvas.height / rect.height : 1;
    return { x: (e.clientX - rect.left) * scaleX, y: (e.clientY - rect.top) * scaleY };
  };

  const strokeTo = (p: { x: number; y: number }) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    const from = last.current;
    if (!ctx || !from) return;
    ctx.strokeStyle = '#111827';
    ctx.lineWidth = 2.5;
    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.beginPath();
    ctx.moveTo(from.x, from.y);
    ctx.lineTo(p.x, p.y);
    ctx.stroke();
    last.current = p;
  };

  const finishStroke = () => {
    if (!drawing.current) return;
    drawing.current = false;
    last.current = null;
    const canvas = canvasRef.current;
    if (!canvas) return;
    try {
      onChange(canvas.toDataURL('image/png'));
    } catch {
      /* canvas export unavailable: keep the drawn state */
    }
  };

  return (
    <div className="flex flex-col gap-1" data-form-field={field.id}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-text">{label}</span>
        <button
          type="button"
          onClick={() => {
            clearCanvas();
            onChange('');
          }}
          disabled={!value}
          aria-label={t.signatureClear}
          className="text-[11px] text-muted hover:text-text disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {t.signatureClear}
        </button>
      </div>
      <canvas
        ref={canvasRef}
        width={360}
        height={120}
        tabIndex={0}
        aria-label={field.placeholder || t.signatureHint}
        className="h-[120px] w-full cursor-crosshair touch-none rounded-lg border border-border bg-white"
        onPointerDown={(e) => {
          if (typeof e.currentTarget.setPointerCapture === 'function') {
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              /* synthetic events may not have an active pointer */
            }
          }
          drawing.current = true;
          const p = pointOf(e);
          last.current = p;
          strokeTo({ x: p.x + 0.01, y: p.y + 0.01 });
        }}
        onPointerMove={(e) => {
          if (!drawing.current) return;
          strokeTo(pointOf(e));
        }}
        onPointerUp={finishStroke}
        onPointerLeave={finishStroke}
        onPointerCancel={finishStroke}
      />
      <span className="text-[10px] text-muted">{field.placeholder || t.signatureHint}</span>
      {error && <p className="text-[11px] text-amber-500">{error}</p>}
    </div>
  );
}

function ImageField({ field, label, value, error, t, onChange }: SpecialFieldProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [localError, setLocalError] = useState('');

  const handleFile = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!file.type.startsWith('image/')) {
      setLocalError(t.invalidImageError);
      return;
    }
    if (file.size > MAX_FORM_IMAGE_CHARS) {
      setLocalError(t.imageTooLarge);
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:image/')) {
        setLocalError(t.invalidImageError);
        return;
      }
      if (result.length > MAX_FORM_IMAGE_CHARS) {
        setLocalError(t.imageTooLarge);
        return;
      }
      setLocalError('');
      onChange(result);
    };
    reader.onerror = () => setLocalError(t.invalidImageError);
    reader.readAsDataURL(file);
  };

  const shownError = localError || error;
  return (
    <div className="flex flex-col gap-1" data-form-field={field.id}>
      <span className="text-[11px] font-medium text-text">{label}</span>
      <input
        ref={inputRef}
        type="file"
        accept="image/*"
        aria-label={`${t.imageChoose} ${label}`}
        className="hidden"
        onChange={handleFile}
      />
      <div className="flex items-center gap-2">
        <button
          type="button"
          onClick={() => inputRef.current?.click()}
          className="rounded border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-2"
        >
          {field.placeholder || t.imageChoose}
        </button>
        {value && (
          <button
            type="button"
            onClick={() => {
              setLocalError('');
              onChange('');
            }}
            className="text-[11px] text-muted hover:text-text"
          >
            {t.imageClear}
          </button>
        )}
      </div>
      {value && (
        <img
          src={value}
          alt={label}
          className="max-h-24 w-auto max-w-full self-start rounded border border-border bg-white object-contain"
        />
      )}
      {shownError && <p className="text-[11px] text-amber-500">{shownError}</p>}
    </div>
  );
}