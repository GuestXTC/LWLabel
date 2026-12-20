import { useState } from 'react';
import type { PrintFormDefinition, PrintFormField } from '@lwlabel/core/types/PrintForm';
import {
  initialFormAnswers,
  validateFormAnswers,
  type FormAnswers,
} from '@lwlabel/core/lib/printForm';
import type { Variable } from '@lwlabel/core/types/Variable';
import { inputCls, primaryButtonCls } from '../ui/formStyles';
import { printFormStrings } from '../../locales/printFormStrings';
import { useLabelStore } from '../../store/labelStore';

interface Props {
  printForm: PrintFormDefinition;
  variables: Variable[];
  onConfirmed: () => void;
}

/**
 * The print-time input step shown inside the output dialog before any
 * destination is chosen. On confirm the answers land in the session-only
 * `runtimeAnswers`, and the existing print pipeline consumes them through
 * the variables' in-memory default override.
 */
export function PrintFormRuntimeStep({ printForm, variables, onConfirmed }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const setRuntimeAnswers = useLabelStore((s) => s.setRuntimeAnswers);
  const t = printFormStrings(locale);
  const [answers, setAnswers] = useState<FormAnswers>(() =>
    initialFormAnswers(printForm, variables),
  );
  const [errors, setErrors] = useState<Record<string, string>>({});

  const nameById = new Map(variables.map((v) => [v.id, v.name]));

  const setAnswer = (fieldId: string, value: string) => {
    setAnswers((prev) => ({ ...prev, [fieldId]: value }));
    setErrors((prev) => {
      if (!(fieldId in prev)) return prev;
      const { [fieldId]: _drop, ...rest } = prev;
      void _drop;
      return rest;
    });
  };

  const confirm = () => {
    const nextErrors = validateFormAnswers(printForm, answers);
    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }
    setRuntimeAnswers(answers);
    onConfirmed();
  };

  return (
    <div className="flex flex-1 min-h-0">
      <div className="flex w-[360px] shrink-0 flex-col border-r border-border">
        <div className="shrink-0 border-b border-border px-5 py-3">
          <h3 className="text-sm font-semibold text-text">{t.runtimeTitle}</h3>
          <p className="mt-1 text-[11px] text-muted">{t.runtimeHint}</p>
        </div>
        <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3.5">
          {printForm.fields.map((field) => (
            <RuntimeField
              key={field.id}
              field={field}
              label={nameById.get(field.variableId) ?? '?'}
              value={answers[field.id] ?? ''}
              error={errors[field.id] ? t.requiredError : undefined}
              t={t}
              onChange={(value) => setAnswer(field.id, value)}
            />
          ))}
        </div>
        <div className="shrink-0 border-t border-border px-5 py-3 flex justify-end">
          <button type="button" onClick={confirm} className={primaryButtonCls}>
            {t.continue}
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
  t: ReturnType<typeof printFormStrings>;
  onChange: (value: string) => void;
}

export function RuntimeField({ field, label, value, error, t, onChange }: FieldProps) {
  if (field.type === 'checkbox') {
    return (
      <div className="flex flex-col gap-1">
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
      <label className="flex flex-col gap-1">
        <span className="text-[11px] font-medium text-text">{label}</span>
        <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t.pickVariable}</option>
          {field.options.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
        {error && <p className="text-[11px] text-amber-500">{error}</p>}
      </label>
    );
  }

  const inputType =
    field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';

  return (
    <label className="flex flex-col gap-1">
      <span className="text-[11px] font-medium text-text">{label}</span>
      <input
        type={inputType}
        className={inputCls}
        value={value}
        placeholder={field.placeholder}
        // Scanner fields are text inputs optimized for wedge/USB scanner entry.
        inputMode={field.type === 'scanner' ? 'text' : undefined}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
      />
      {error && <p className="text-[11px] text-amber-500">{error}</p>}
    </label>
  );
}
