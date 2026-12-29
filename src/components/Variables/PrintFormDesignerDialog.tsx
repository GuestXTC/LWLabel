import { useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/16/solid';
import {
  isBuiltinFormFieldType,
  type PrintFormBuiltinType,
  type PrintFormField,
  type PrintFormFieldType,
  PRINT_FORM_BUILTIN_TYPES,
  PRINT_FORM_FIELD_TYPES,
} from '@lwlabel/core/types/PrintForm';
import { availableVariablesForForm } from '@lwlabel/core/lib/printForm';
import { useLabelStore } from '../../store/labelStore';
import { DialogShell } from '../ui/DialogShell';
import { inputCls, primaryButtonCls } from '../ui/formStyles';
import { printFormStrings } from '../../locales/printFormStrings';

const TYPE_LABEL_KEYS: Record<PrintFormFieldType, keyof ReturnType<typeof printFormStrings>> = {
  text: 'typeText',
  number: 'typeNumber',
  date: 'typeDate',
  select: 'typeSelect',
  checkbox: 'typeCheckbox',
  scanner: 'typeScanner',
  signature: 'typeSignature',
  image: 'typeImage',
  quantity: 'typeQuantity',
  startSerial: 'typeStartSerial',
  printer: 'typePrinter',
};

function fieldLabel(field: PrintFormField, t: ReturnType<typeof printFormStrings>, variableName: Map<string, string>): string {
  if (isBuiltinFormFieldType(field.type)) return t[TYPE_LABEL_KEYS[field.type]];
  return variableName.get(field.variableId) ?? '?';
}

function parseLinkedOptions(text: string): Record<string, string[]> | undefined {
  const out: Record<string, string[]> = {};
  for (const line of text.split('\n')) {
    const colon = line.indexOf(':');
    if (colon <= 0) continue;
    const key = line.slice(0, colon).trim();
    if (!key) continue;
    const values = line.slice(colon + 1).split('|').map((v) => v.trim()).filter(Boolean);
    if (values.length > 0) out[key] = values;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function formatLinkedOptions(map: Record<string, string[]> | undefined): string {
  if (!map) return '';
  return Object.entries(map).map(([k, v]) => `${k}: ${v.join(' | ')}`).join('\n');
}

export function PrintFormDesignerDialog({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const t = printFormStrings(locale);
  const variables = useLabelStore((s) => s.variables);
  const printForm = useLabelStore((s) => s.printForm);
  const addFormField = useLabelStore((s) => s.addFormField);
  const addBuiltinFormField = useLabelStore((s) => s.addBuiltinFormField);
  const updateFormField = useLabelStore((s) => s.updateFormField);
  const removeFormField = useLabelStore((s) => s.removeFormField);
  const moveFormField = useLabelStore((s) => s.moveFormField);
  const setPrintFormTrigger = useLabelStore((s) => s.setPrintFormTrigger);
  const formTrigger = useLabelStore((s) => s.printForm?.trigger ?? 'once');

  const available = availableVariablesForForm(variables, printForm);
  const [pickedVariable, setPickedVariable] = useState(available[0]?.id ?? '');

  const fields = printForm?.fields ?? [];
  const variableName = new Map(variables.map((v) => [v.id, v.name]));
  const labelsById = new Map(fields.map((f) => [f.id, fieldLabel(f, t, variableName)]));
  const builtinTypes = PRINT_FORM_BUILTIN_TYPES.filter((type) => fields.some((f) => f.type === type));

  const handleAdd = () => {
    if (!pickedVariable) return;
    addFormField(pickedVariable);
    setPickedVariable('');
  };

  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy="print-form-designer-title"
      describedBy="print-form-designer-hint"
      boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[640px] max-w-[96vw] max-h-[86vh] overflow-hidden"
    >
      <div className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-border shrink-0">
        <div>
          <h2 id="print-form-designer-title" className="text-[15px] font-semibold text-text">
            {t.title}
          </h2>
          <p id="print-form-designer-hint" className="mt-1 text-[11px] leading-snug text-muted">
            {t.hint}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3">
        {variables.length === 0 && (
          <p className="rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-xs text-muted">
            {t.emptyVariables}
          </p>
        )}

        {fields.length > 0 && (
          <div className="rounded-lg border border-border bg-surface-2/40 p-3 flex flex-col gap-1.5">
            <label className="text-[10px] uppercase tracking-wider text-muted" htmlFor="print-form-trigger">
              {t.triggerLabel}
            </label>
            <select
              id="print-form-trigger"
              className={inputCls}
              value={formTrigger}
              onChange={(e) => setPrintFormTrigger(e.target.value as 'once' | 'perRecord')}
            >
              <option value="once">{t.triggerOnce}</option>
              <option value="perRecord">{t.triggerPerRecord}</option>
            </select>
            {formTrigger === 'perRecord' && (
              <p className="text-[10px] leading-snug text-muted">{t.triggerPerRecordHint}</p>
            )}
          </div>
        )}

        {fields.map((field, index) => (
          <FieldCard
            key={field.id}
            field={field}
            label={labelsById.get(field.id) ?? '?'}
            otherFields={fields
              .filter((f) => f.id !== field.id)
              .map((f) => ({ id: f.id, label: labelsById.get(f.id) ?? '?' }))}
            t={t}
            isFirst={index === 0}
            isLast={index === fields.length - 1}
            onPatch={(patch) => updateFormField(field.id, patch)}
            onRemove={() => removeFormField(field.id)}
            onMove={(direction) => moveFormField(field.id, direction)}
          />
        ))}

        <div className="rounded-lg border border-border p-3 flex flex-col gap-2">
          <span className="text-[10px] uppercase tracking-wider text-muted">{t.builtinHeading}</span>
          <p className="text-[10px] leading-snug text-muted">{t.builtinHint}</p>
          <div className="flex flex-wrap gap-2">
            {PRINT_FORM_BUILTIN_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                disabled={builtinTypes.includes(type)}
                onClick={() => addBuiltinFormField(type as PrintFormBuiltinType)}
                className="rounded border border-border px-2.5 py-1.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40 disabled:cursor-not-allowed"
              >
                + {t[TYPE_LABEL_KEYS[type]]}
              </button>
            ))}
          </div>
          {builtinTypes.length === 0 && (
            <p className="text-[10px] text-muted">{t.builtinNone}</p>
          )}
        </div>

        {variables.length > 0 && (
          <div className="rounded-lg border border-border p-3 flex flex-col gap-2">
            {available.length === 0 ? (
              <p className="text-xs text-muted">{t.noAvailable}</p>
            ) : (
              <>
                <select
                  aria-label={t.pickVariable}
                  className={inputCls}
                  value={pickedVariable}
                  onChange={(e) => setPickedVariable(e.target.value)}
                >
                  <option value="">{t.pickVariable}</option>
                  {available.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.name}
                    </option>
                  ))}
                </select>
                <div className="flex justify-end">
                  <button
                    type="button"
                    onClick={handleAdd}
                    disabled={!pickedVariable}
                    className={primaryButtonCls}
                  >
                    {t.addField}
                  </button>
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </DialogShell>
  );
}

interface CardProps {
  field: PrintFormField;
  label: string;
  otherFields: { id: string; label: string }[];
  t: ReturnType<typeof printFormStrings>;
  isFirst: boolean;
  isLast: boolean;
  onPatch: (patch: Partial<Omit<PrintFormField, 'id'>>) => void;
  onRemove: () => void;
  onMove: (direction: 'up' | 'down') => void;
}

function FieldCard({ field, label, otherFields, t, isFirst, isLast, onPatch, onRemove, onMove }: CardProps) {
  const optionsText = field.options.join('\n');
  const builtin = isBuiltinFormFieldType(field.type);
  return (
    <div className="rounded-lg border border-border p-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="flex-1 min-w-0 truncate text-sm font-medium text-indigo">{label}</span>
        <button
          type="button"
          onClick={() => onMove('up')}
          disabled={isFirst}
          aria-label={t.moveUp}
          className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <ArrowUpIcon className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={() => onMove('down')}
          disabled={isLast}
          aria-label={t.moveDown}
          className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30 disabled:cursor-not-allowed"
        >
          <ArrowDownIcon className="w-3.5 h-3.5" />
        </button>
        <button
          type="button"
          onClick={onRemove}
          aria-label={t.remove}
          className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-amber-500"
        >
          <TrashIcon className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-muted">{t.fieldType}</span>
          {builtin ? (
            <span className="rounded border border-border bg-surface-2 px-2 py-1.5 text-xs text-text">
              {t[TYPE_LABEL_KEYS[field.type]]}
            </span>
          ) : (
            <select
              className={inputCls}
              value={field.type}
              onChange={(e) => onPatch({ type: e.target.value as PrintFormFieldType })}
            >
              {PRINT_FORM_FIELD_TYPES.filter((type) => !isBuiltinFormFieldType(type)).map((type) => (
                <option key={type} value={type}>
                  {t[TYPE_LABEL_KEYS[type]]}
                </option>
              ))}
            </select>
          )}
        </label>
        <label className="flex items-end gap-1.5 pb-1.5">
          <input
            id={`required-${field.id}`}
            type="checkbox"
            checked={field.required}
            onChange={(e) => onPatch({ required: e.target.checked })}
            className="h-3.5 w-3.5 accent-indigo-500"
          />
          <span className="text-xs text-text">{t.required}</span>
        </label>
      </div>

      {field.type !== 'checkbox' && !builtin && (
        <input
          aria-label={t.placeholder}
          className={inputCls}
          placeholder={t.placeholder}
          value={field.placeholder ?? ''}
          onChange={(e) => onPatch({ placeholder: e.target.value })}
        />
      )}

      <label className="flex flex-col gap-1">
        <span className="text-[10px] uppercase tracking-wider text-muted">{t.fieldStep}</span>
        <input
          aria-label={t.fieldStep}
          type="number"
          min={1}
          step={1}
          className={inputCls}
          placeholder="1"
          value={field.step ?? ''}
          onChange={(e) => {
            const parsed = Number.parseInt(e.target.value, 10);
            onPatch({ step: Number.isInteger(parsed) && parsed >= 1 ? parsed : undefined });
          }}
        />
        <span className="text-[10px] leading-snug text-muted">{t.fieldStepHint}</span>
      </label>

      {field.type === 'select' && (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] uppercase tracking-wider text-muted">{t.options}</span>
            <textarea
              className={`${inputCls} min-h-[72px] resize-y font-sans`}
              value={optionsText}
              onChange={(e) =>
                onPatch({
                  options: e.target.value.split('\n').map((line) => line.trim()).filter((line) => line !== ''),
                })
              }
            />
          </label>
          {field.dependsOn && (
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-muted">{t.optionsByValue}</span>
              <textarea
                className={`${inputCls} min-h-[60px] resize-y font-sans`}
                placeholder={t.optionsByValue}
                value={formatLinkedOptions(field.optionsByValue)}
                onChange={(e) => onPatch({ optionsByValue: parseLinkedOptions(e.target.value) })}
              />
              <span className="text-[10px] leading-snug text-muted">{t.optionsByValueHint}</span>
            </label>
          )}
        </>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-muted">{t.dependsOn}</span>
          <select
            className={inputCls}
            value={field.dependsOn ?? ''}
            onChange={(e) => {
              const value = e.target.value;
              onPatch({
                dependsOn: value === '' ? undefined : value,
                ...(value === '' ? { showWhen: undefined, optionsByValue: undefined } : {}),
              });
            }}
          >
            <option value="">{t.dependsNone}</option>
            {otherFields.map((other) => (
              <option key={other.id} value={other.id}>{other.label}</option>
            ))}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-muted">{t.showWhen}</span>
          <input
            className={inputCls}
            placeholder={t.showWhen}
            disabled={!field.dependsOn}
            value={field.showWhen ?? ''}
            onChange={(e) => onPatch({ showWhen: e.target.value === '' ? undefined : e.target.value })}
          />
        </label>
      </div>

      <label className="flex items-center gap-1.5">
        <input
          type="checkbox"
          checked={field.clearAfterPrint === true}
          onChange={(e) => onPatch({ clearAfterPrint: e.target.checked ? true : undefined })}
          className="h-3.5 w-3.5 accent-indigo-500"
        />
        <span className="text-xs text-text">{t.clearAfterPrint}</span>
      </label>
    </div>
  );
}
