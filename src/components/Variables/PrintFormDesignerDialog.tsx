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
import { NON_VALUE_FORM_TYPES, availableVariablesForForm, layoutFormFieldsGrid, reorderFieldIds } from '@lwlabel/core/lib/printForm';
import { sha256Hex } from '@lwlabel/core/lib/sha256';
import { useLabelStore } from '../../store/labelStore';
import { DialogShell } from '../ui/DialogShell';
import { inputCls, primaryButtonCls } from '../ui/formStyles';
import { printFormStrings } from '../../locales/printFormStrings';
import { FormLayoutGridCanvas } from './FormLayoutGridCanvas';

const TYPE_LABEL_KEYS: Partial<Record<PrintFormFieldType, keyof ReturnType<typeof printFormStrings>>> = {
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

function typeLabel(type: PrintFormFieldType, t: ReturnType<typeof printFormStrings>, locale: string): string {
  const key = TYPE_LABEL_KEYS[type];
  if (key) return String(t[key]);
  const zh = locale.startsWith('zh');
  const map: Record<string, [string, string]> = {
    radio: ['单选按钮 Radio', 'Radio buttons'],
    listbox: ['列表框 Listbox', 'List box'],
    imageDisplay: ['联动图片显示', 'Linked image display'],
    button: ['动作按钮', 'Action button'],
    staticText: ['静态说明文字', 'Static text'],
    groupBox: ['分组框 GroupBox', 'Group box'],
  };
  return (map[type] ?? [type, type])[zh ? 0 : 1] ?? type;
}

function fieldLabel(field: PrintFormField, t: ReturnType<typeof printFormStrings>, variableName: Map<string, string>, locale: string): string {
  if (isBuiltinFormFieldType(field.type)) return String(t[TYPE_LABEL_KEYS[field.type] ?? 'typeText']);
  if (field.caption && NON_VALUE_FORM_TYPES.has(field.type)) return field.caption;
  if (field.buttonLabel && field.type === 'button') return field.buttonLabel;
  return variableName.get(field.variableId) ?? typeLabel(field.type, t, locale);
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

function parseStringMap(text: string): Record<string, string> | undefined {
  const out: Record<string, string> = {};
  for (const line of text.split(/\r?\n/)) {
    const idx = line.indexOf('=');
    if (idx <= 0) continue;
    const k = line.slice(0, idx).trim();
    const v = line.slice(idx + 1).trim();
    if (k && v) out[k] = v;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

function formatStringMap(map: Record<string, string> | undefined): string {
  if (!map) return '';
  return Object.entries(map).map(([k, v]) => `${k}=${v}`).join('\n');
}

const CUSTOM_CONTROL_TYPES: PrintFormFieldType[] = ['radio', 'listbox', 'imageDisplay', 'button', 'staticText', 'groupBox'];

export function PrintFormDesignerDialog({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const zh = locale.startsWith('zh');
  const t = printFormStrings(locale);
  const variables = useLabelStore((s) => s.variables);
  const dataset = useLabelStore((s) => s.dataset);
  const printForm = useLabelStore((s) => s.printForm);
  const addFormField = useLabelStore((s) => s.addFormField);
  const addBuiltinFormField = useLabelStore((s) => s.addBuiltinFormField);
  const addCustomFormField = useLabelStore((s) => s.addCustomFormField);
  const updateFormField = useLabelStore((s) => s.updateFormField);
  const removeFormField = useLabelStore((s) => s.removeFormField);
  const moveFormField = useLabelStore((s) => s.moveFormField);
  const setPrintFormTrigger = useLabelStore((s) => s.setPrintFormTrigger);
  const updatePrintFormSettings = useLabelStore((s) => s.updatePrintFormSettings);
  const formTrigger = useLabelStore((s) => s.printForm?.trigger ?? 'once');

  const available = availableVariablesForForm(variables, printForm);
  const [pickedVariable, setPickedVariable] = useState(available[0]?.id ?? '');
  const [gridCols, setGridCols] = useState(2);
  const [pinInput, setPinInput] = useState('');
  const [pinMessage, setPinMessage] = useState('');

  const fields = printForm?.fields ?? [];
  const variableName = new Map(variables.map((v) => [v.id, v.name]));
  const labelsById = new Map(fields.map((f) => [f.id, fieldLabel(f, t, variableName, locale)]));
  const builtinTypes = PRINT_FORM_BUILTIN_TYPES.filter((type) => fields.some((f) => f.type === type));

  const handleAdd = () => {
    if (!pickedVariable) return;
    addFormField(pickedVariable);
    setPickedVariable(available.find((v) => v.id !== pickedVariable)?.id ?? '');
  };

  const applyGridAlignment = () => {
    const laid = layoutFormFieldsGrid(fields, gridCols);
    for (const f of laid) updateFormField(f.id, { order: f.order, colSpan: f.colSpan, fieldWidth: f.fieldWidth });
  };

  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy="print-form-designer-title"
      describedBy="print-form-designer-hint"
      boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[760px] max-w-[96vw] max-h-[88vh] overflow-hidden"
    >
      <div className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-border shrink-0">
        <div>
          <h2 id="print-form-designer-title" className="text-[15px] font-semibold text-text">{t.title}</h2>
          <p id="print-form-designer-hint" className="mt-1 text-[11px] leading-snug text-muted">{t.hint}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t.close} className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text">
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3">
        {variables.length === 0 && (
          <p className="rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-xs text-muted">{t.emptyVariables}</p>
        )}

        {/* Form window, touch and password settings (#324 #326 #327) */}
        <div className="rounded-lg border border-border bg-surface-2/30 p-3 flex flex-col gap-2.5" data-testid="form-global-settings">
          <span className="text-[10px] uppercase tracking-wider text-muted">{zh ? '窗口 / 触屏 / 安全设置' : 'Window, touch & security'}</span>
          <div className="grid grid-cols-3 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-muted">{zh ? '表单窗口模式' : 'Window mode'}</span>
              <select
                aria-label={zh ? '表单窗口模式' : 'Window mode'}
                className={inputCls}
                value={printForm?.windowMode ?? 'default'}
                onChange={(e) => updatePrintFormSettings({ windowMode: e.target.value as 'default' | 'centered' | 'fullscreen' })}
              >
                <option value="default">{zh ? '默认内嵌' : 'Default embedded'}</option>
                <option value="centered">{zh ? '居中独立窗口' : 'Centered window'}</option>
                <option value="fullscreen">{zh ? '全屏 kiosk' : 'Fullscreen kiosk'}</option>
              </select>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-muted">{zh ? '窗口宽 px' : 'Width px'}</span>
              <input
                type="number" min={360} aria-label={zh ? '表单窗口宽' : 'Window width'}
                className={inputCls}
                value={printForm?.windowWidth ?? ''}
                onChange={(e) => { const n = Number(e.target.value); updatePrintFormSettings({ windowWidth: n >= 360 ? n : undefined }); }}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[10px] text-muted">{zh ? '窗口高 px' : 'Height px'}</span>
              <input
                type="number" min={240} aria-label={zh ? '表单窗口高' : 'Window height'}
                className={inputCls}
                value={printForm?.windowHeight ?? ''}
                onChange={(e) => { const n = Number(e.target.value); updatePrintFormSettings({ windowHeight: n >= 240 ? n : undefined }); }}
              />
            </label>
          </div>
          <label className="flex items-center gap-1.5">
            <input
              type="checkbox"
              checked={printForm?.touchMode === true}
              onChange={(e) => updatePrintFormSettings({ touchMode: e.target.checked })}
              className="h-3.5 w-3.5 accent-indigo-500"
            />
            <span className="text-xs text-text">{zh ? '触屏大控件模式（工业触摸屏/平板优化）' : 'Touch-friendly large controls'}</span>
          </label>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="password"
              value={pinInput}
              aria-label={zh ? '设置访问密码' : 'Set access password'}
              placeholder={zh ? '输入密码以设置/更换访问锁' : 'Password for form lock'}
              onChange={(e) => setPinInput(e.target.value)}
              className={`${inputCls} w-56`}
            />
            <button
              type="button"
              disabled={pinInput.length < 4}
              onClick={() => {
                updatePrintFormSettings({ accessPasswordHash: sha256Hex(pinInput), lockEditDesign: true });
                setPinInput('');
                setPinMessage(zh ? '已启用表单访问密码（SHA-256 哈希存储）' : 'Password lock enabled');
              }}
              className="rounded border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
            >
              {zh ? '设置/更新密码锁' : 'Set password'}
            </button>
            {printForm?.accessPasswordHash && (
              <button
                type="button"
                onClick={() => { updatePrintFormSettings({ accessPasswordHash: undefined, lockEditDesign: false }); setPinMessage(zh ? '已移除密码锁' : 'Password lock removed'); }}
                className="rounded border border-border px-2.5 py-1.5 text-xs text-amber-600 hover:bg-surface-2"
              >
                {zh ? '移除密码锁（当前已启用）' : 'Remove lock (active)'}
              </button>
            )}
          </div>
          {pinMessage && <p className="text-[11px] text-emerald-600">{pinMessage}</p>}

          <div className="flex items-center gap-2 border-t border-border pt-2">
            <span className="text-xs text-text">{zh ? '布局网格列数' : 'Grid columns'}</span>
            <select aria-label={zh ? '网格列数' : 'Grid columns'} value={gridCols} onChange={(e) => setGridCols(Number(e.target.value))} className={`${inputCls} w-20`}>
              {[1, 2, 3, 4].map((n) => <option key={n} value={n}>{n}</option>)}
            </select>
            <button
              type="button"
              disabled={fields.length === 0}
              onClick={applyGridAlignment}
              className="rounded border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
            >
              {zh ? '一键等宽对齐' : 'Auto equal-width align'}
            </button>
          </div>
        </div>

        {fields.length > 0 && (
          <div className="rounded-lg border border-border bg-surface-2/40 p-3 flex flex-col gap-1.5">
            <label className="text-[10px] uppercase tracking-wider text-muted" htmlFor="print-form-trigger">{t.triggerLabel}</label>
            <select id="print-form-trigger" className={inputCls} value={formTrigger} onChange={(e) => setPrintFormTrigger(e.target.value as 'once' | 'perRecord')}>
              <option value="once">{t.triggerOnce}</option>
              <option value="perRecord">{t.triggerPerRecord}</option>
            </select>
            {formTrigger === 'perRecord' && <p className="text-[10px] leading-snug text-muted">{t.triggerPerRecordHint}</p>}
          </div>
        )}

        {fields.length > 0 && (
          <FormLayoutGridCanvas
            fields={fields}
            gridCols={gridCols}
            labelsById={labelsById}
            zh={zh}
            onMoveTo={(fieldId, targetId, position) => {
              const ids = reorderFieldIds(fields.map((f) => f.id), fieldId, targetId, position);
              const from = fields.findIndex((f) => f.id === fieldId);
              const dest = ids.indexOf(fieldId);
              if (from < 0 || dest < 0 || from === dest) return;
              const dir = dest < from ? 'up' : 'down';
              const steps = Math.abs(dest - from);
              for (let k = 0; k < steps; k++) moveFormField(fieldId, dir);
            }}
            onChangeColSpan={(id, colSpan) => updateFormField(id, { colSpan })}
          />
        )}

        {fields.map((field, index) => (
          <FieldCard
            key={field.id}
            field={field}
            label={labelsById.get(field.id) ?? '?'}
            variableOptions={variables.map((v) => ({ id: v.id, name: v.name }))}
            columnOptions={(dataset?.headers ?? []).map((h, i) => ({ value: h || String(i), label: h || `Column ${i + 1}` }))}
            otherFields={fields.filter((f) => f.id !== field.id).map((f) => ({ id: f.id, label: labelsById.get(f.id) ?? '?' }))}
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
                + {String(t[TYPE_LABEL_KEYS[type] ?? 'typeText'])}
              </button>
            ))}
          </div>
          {builtinTypes.length === 0 && <p className="text-[10px] text-muted">{t.builtinNone}</p>}
        </div>

        <div className="rounded-lg border border-border p-3 flex flex-col gap-2">
          <span className="text-[10px] uppercase tracking-wider text-muted">{zh ? '添加交互 / 布局控件（无需预先建变量）' : 'Add interaction / layout controls'}</span>
          <div className="flex flex-wrap gap-2">
            {CUSTOM_CONTROL_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => addCustomFormField(type)}
                className="rounded border border-border px-2.5 py-1.5 text-[11px] text-text hover:bg-surface-2"
              >
                + {typeLabel(type, t, locale)}
              </button>
            ))}
          </div>
        </div>

        {variables.length > 0 && (
          <div className="rounded-lg border border-border p-3 flex flex-col gap-2">
            {available.length === 0 ? (
              <p className="text-xs text-muted">{t.noAvailable}</p>
            ) : (
              <>
                <select aria-label={t.pickVariable} className={inputCls} value={pickedVariable} onChange={(e) => setPickedVariable(e.target.value)}>
                  <option value="">{t.pickVariable}</option>
                  {available.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
                </select>
                <div className="flex justify-end">
                  <button type="button" onClick={handleAdd} disabled={!pickedVariable} className={primaryButtonCls}>{t.addField}</button>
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
  variableOptions: { id: string; name: string }[];
  columnOptions: { value: string; label: string }[];
  otherFields: { id: string; label: string }[];
  t: ReturnType<typeof printFormStrings>;
  isFirst: boolean;
  isLast: boolean;
  onPatch: (patch: Partial<Omit<PrintFormField, 'id'>>) => void;
  onRemove: () => void;
  onMove: (direction: 'up' | 'down') => void;
}

function FieldCard({ field, label, variableOptions, columnOptions, otherFields, t, isFirst, isLast, onPatch, onRemove, onMove }: CardProps) {
  const locale = useLabelStore((s) => s.locale);
  const zh = locale.startsWith('zh');
  const optionsText = field.options.join('\n');
  const builtin = isBuiltinFormFieldType(field.type);
  const isOptionType = field.type === 'select' || field.type === 'radio' || field.type === 'listbox';
  const isNumType = field.type === 'number' || field.type === 'quantity' || field.type === 'startSerial';
  const isTextLike = field.type === 'text' || field.type === 'scanner' || field.type === 'number';
  const nonValue = NON_VALUE_FORM_TYPES.has(field.type);

  return (
    <div className="rounded-lg border border-border p-3 flex flex-col gap-2">
      <div className="flex items-center gap-2">
        <span className="flex-1 min-w-0 truncate text-sm font-medium text-indigo">{label}</span>
        <button type="button" onClick={() => onMove('up')} disabled={isFirst} aria-label={t.moveUp} className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30 disabled:cursor-not-allowed">
          <ArrowUpIcon className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={() => onMove('down')} disabled={isLast} aria-label={t.moveDown} className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30 disabled:cursor-not-allowed">
          <ArrowDownIcon className="w-3.5 h-3.5" />
        </button>
        <button type="button" onClick={onRemove} aria-label={t.remove} className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-amber-500">
          <TrashIcon className="w-3.5 h-3.5" />
        </button>
      </div>

      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-muted">{t.fieldType}</span>
          {builtin ? (
            <span className="rounded border border-border bg-surface-2 px-2 py-1.5 text-xs text-text">{typeLabel(field.type, t, locale)}</span>
          ) : (
            <select className={inputCls} value={field.type} onChange={(e) => onPatch({ type: e.target.value as PrintFormFieldType })}>
              {PRINT_FORM_FIELD_TYPES.filter((type) => !isBuiltinFormFieldType(type)).map((type) => (
                <option key={type} value={type}>{typeLabel(type, t, locale)}</option>
              ))}
            </select>
          )}
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-muted">{zh ? '绑定变量（可选）' : 'Bound variable'}</span>
          <select
            className={inputCls}
            disabled={builtin || nonValue}
            value={field.variableId}
            onChange={(e) => onPatch({ variableId: e.target.value })}
          >
            <option value="">{nonValue ? (zh ? '无（装饰/动作控件）' : 'None') : (zh ? '不绑定（本地值/筛选）' : 'Unbound')}</option>
            {variableOptions.map((v) => <option key={v.id} value={v.id}>{v.name}</option>)}
          </select>
        </label>
        <label className="flex items-end gap-1.5 pb-1.5">
          <input
            id={`required-${field.id}`}
            type="checkbox"
            checked={field.required}
            disabled={nonValue}
            onChange={(e) => onPatch({ required: e.target.checked })}
            className="h-3.5 w-3.5 accent-indigo-500"
          />
          <span className="text-xs text-text">{t.required}</span>
        </label>
      </div>

      {field.type !== 'checkbox' && !builtin && field.type !== 'button' && (
        <input aria-label={t.placeholder} className={inputCls} placeholder={t.placeholder} value={field.placeholder ?? ''} onChange={(e) => onPatch({ placeholder: e.target.value })} />
      )}

      <input
        aria-label={zh ? '标题或说明文字' : 'Caption'}
        className={inputCls}
        placeholder={zh ? '标题 / 说明文字（caption，可覆盖显示标签）' : 'Caption / heading'}
        value={field.caption ?? ''}
        onChange={(e) => onPatch({ caption: e.target.value || undefined })}
      />

      <div className="grid grid-cols-3 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-muted">{zh ? '跨列 (1-4)' : 'Col span'}</span>
          <input type="number" min={1} max={4} className={inputCls} value={field.colSpan ?? 1} onChange={(e) => { const n = Number(e.target.value); onPatch({ colSpan: n >= 1 && n <= 4 ? n : undefined }); }} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-muted">{zh ? '固定宽 px' : 'Width px'}</span>
          <input type="number" min={40} className={inputCls} value={field.fieldWidth ?? ''} onChange={(e) => { const n = Number(e.target.value); onPatch({ fieldWidth: n >= 40 ? n : undefined }); }} />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-muted">{t.fieldStep}</span>
          <input
            aria-label={t.fieldStep}
            type="number" min={1} step={1} className={inputCls} placeholder="1"
            value={field.step ?? ''}
            onChange={(e) => { const parsed = Number.parseInt(e.target.value, 10); onPatch({ step: Number.isInteger(parsed) && parsed >= 1 ? parsed : undefined }); }}
          />
        </label>
      </div>

      <label className="flex items-center gap-1.5">
        <input type="checkbox" checked={field.autoFocus === true} onChange={(e) => onPatch({ autoFocus: e.target.checked || undefined })} className="h-3.5 w-3.5 accent-indigo-500" />
        <span className="text-xs text-text">{zh ? '打开本页时自动聚焦此控件（autoFocus）' : 'Auto-focus on step open'}</span>
      </label>

      {isTextLike && (
        <div className="grid grid-cols-2 gap-2 rounded border border-border/60 p-2 bg-surface-2/20">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{zh ? '输入掩码 (9数字 A字母 N字符)' : 'Input mask'}</span>
            <input aria-label={zh ? '输入掩码' : 'Input mask'} className={`${inputCls} font-mono`} placeholder="AA-9999" value={field.inputMask ?? ''} onChange={(e) => onPatch({ inputMask: e.target.value || undefined })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{zh ? '正则校验 (RegExp)' : 'Pattern regex'}</span>
            <input aria-label={zh ? '正则校验' : 'Pattern regex'} className={`${inputCls} font-mono`} placeholder="^[A-Z]{2}-\d{4}$" value={field.inputPattern ?? ''} onChange={(e) => onPatch({ inputPattern: e.target.value || undefined })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{zh ? '最大长度' : 'Max length'}</span>
            <input type="number" min={1} className={inputCls} value={field.maxLength ?? ''} onChange={(e) => { const n = Number(e.target.value); onPatch({ maxLength: n >= 1 ? Math.floor(n) : undefined }); }} />
          </label>
          {field.type === 'text' && (
            <label className="flex items-end gap-1.5 pb-1.5">
              <input type="checkbox" checked={field.passwordMask === true} onChange={(e) => onPatch({ passwordMask: e.target.checked || undefined })} className="h-3.5 w-3.5 accent-indigo-500" />
              <span className="text-xs text-text">{zh ? '密码掩码显示' : 'Password mask'}</span>
            </label>
          )}
        </div>
      )}

      {isNumType && (
        <div className="grid grid-cols-3 gap-2 rounded border border-border/60 p-2 bg-surface-2/20">
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{zh ? '最小值 min' : 'Min'}</span>
            <input type="number" aria-label="numMin" className={inputCls} value={field.numMin ?? ''} onChange={(e) => onPatch({ numMin: e.target.value === '' ? undefined : Number(e.target.value) })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{zh ? '最大值 max' : 'Max'}</span>
            <input type="number" aria-label="numMax" className={inputCls} value={field.numMax ?? ''} onChange={(e) => onPatch({ numMax: e.target.value === '' ? undefined : Number(e.target.value) })} />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{zh ? '步进 step' : 'Step'}</span>
            <input type="number" aria-label="numStep" className={inputCls} value={field.numStep ?? ''} onChange={(e) => onPatch({ numStep: e.target.value === '' ? undefined : Number(e.target.value) })} />
          </label>
        </div>
      )}

      {field.type === 'checkbox' && (
        <div className="grid grid-cols-3 gap-2 rounded border border-border/60 p-2">
          <input aria-label={zh ? '选中值' : 'Checked value'} className={inputCls} placeholder={zh ? '选中值(默认1)' : 'Checked (1)'} value={field.checkedValue ?? ''} onChange={(e) => onPatch({ checkedValue: e.target.value || undefined })} />
          <input aria-label={zh ? '未选值' : 'Unchecked value'} className={inputCls} placeholder={zh ? '未选值(默认空)' : 'Unchecked (empty)'} value={field.uncheckedValue ?? ''} onChange={(e) => onPatch({ uncheckedValue: e.target.value || undefined })} />
          <input aria-label={zh ? '勾选框旁文字' : 'Check label'} className={inputCls} placeholder={zh ? '勾选框文字' : 'Label'} value={field.checkLabel ?? ''} onChange={(e) => onPatch({ checkLabel: e.target.value || undefined })} />
        </div>
      )}

      {isOptionType && (
        <>
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{zh ? '数据集列作为动态选项源（去重）' : 'Dataset column option source'}</span>
            <select aria-label={zh ? '选项来源数据集列' : 'Option source column'} className={inputCls} value={field.optionSourceColumn ?? ''} onChange={(e) => onPatch({ optionSourceColumn: e.target.value || undefined })}>
              <option value="">{zh ? '手动选项列表（下方编辑）' : 'Manual options below'}</option>
              {columnOptions.map((c) => <option key={c.value} value={c.value}>{c.label}</option>)}
            </select>
          </label>
          {!field.optionSourceColumn && (
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-muted">{t.options}</span>
              <textarea
                className={`${inputCls} min-h-[72px] resize-y font-sans`}
                value={optionsText}
                onChange={(e) => onPatch({ options: e.target.value.split('\n').map((line) => line.trim()).filter(Boolean) })}
              />
            </label>
          )}
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{zh ? '显示标签（每行一个，与实际存储值分离）' : 'Display labels (one per line, optional)'}</span>
            <textarea
              aria-label={zh ? '显示标签列表' : 'Option labels'}
              className={`${inputCls} min-h-[56px] resize-y font-sans`}
              value={(field.optionLabels ?? []).join('\n')}
              onChange={(e) => { const lines = e.target.value.split('\n'); onPatch({ optionLabels: lines.some((l) => l !== '') ? lines : undefined }); }}
            />
          </label>
          {field.type === 'listbox' && (
            <div className="flex flex-wrap items-center gap-3 rounded border border-border/60 p-2">
              <label className="flex items-center gap-1.5 text-xs text-text">
                <input type="checkbox" checked={field.multiSelect === true} onChange={(e) => onPatch({ multiSelect: e.target.checked || undefined })} className="h-3.5 w-3.5 accent-indigo-500" />
                {zh ? '允许多选 (multiSelect)' : 'Multi-select'}
              </label>
              <label className="flex items-center gap-1.5 text-xs text-muted">
                {zh ? '分隔符' : 'Separator'}
                <input aria-label={zh ? '多选分隔符' : 'Multi separator'} className={`${inputCls} w-20`} value={field.multiSeparator ?? ','} onChange={(e) => onPatch({ multiSeparator: e.target.value || undefined })} />
              </label>
            </div>
          )}
          {field.type === 'select' && field.dependsOn && (
            <label className="flex flex-col gap-1">
              <span className="text-[10px] uppercase tracking-wider text-muted">{t.optionsByValue}</span>
              <textarea className={`${inputCls} min-h-[60px] resize-y font-sans`} value={formatLinkedOptions(field.optionsByValue)} onChange={(e) => onPatch({ optionsByValue: parseLinkedOptions(e.target.value) })} />
              <span className="text-[10px] leading-snug text-muted">{t.optionsByValueHint}</span>
            </label>
          )}
        </>
      )}

      {field.type === 'imageDisplay' && (
        <div className="flex flex-col gap-2 rounded border border-border/60 p-2 bg-surface-2/20">
          <input aria-label={zh ? '默认图片地址' : 'Default image URL'} className={inputCls} placeholder={zh ? '默认图片 URL 或 data:image/...' : 'Default image URL or data URL'} value={field.imageUrl ?? ''} onChange={(e) => onPatch({ imageUrl: e.target.value || undefined })} />
          <textarea
            aria-label={zh ? '联动图片映射' : 'Linked image map'}
            className={`${inputCls} min-h-[64px] font-mono`}
            placeholder={zh ? '每行：依赖字段值=图片URL（先选择下方依赖字段）' : 'value=imageUrl per line'}
            value={formatStringMap(field.imageOptionMap)}
            onChange={(e) => onPatch({ imageOptionMap: parseStringMap(e.target.value) })}
          />
          <p className="text-[10px] text-muted">{zh ? '配合下方「条件显示：依赖字段」选择要监听的字段' : 'Select dependency field below to drive image switching'}</p>
        </div>
      )}

      {field.type === 'button' && (
        <div className="flex flex-col gap-2 rounded border border-border/60 p-2 bg-surface-2/20">
          <input aria-label={zh ? '按钮文字' : 'Button label'} className={inputCls} placeholder={zh ? '按钮显示文字' : 'Button text'} value={field.buttonLabel ?? ''} onChange={(e) => onPatch({ buttonLabel: e.target.value || undefined })} />
          <label className="flex flex-col gap-1">
            <span className="text-[10px] text-muted">{zh ? '按钮动作' : 'Button action'}</span>
            <select aria-label={zh ? '按钮动作' : 'Button action'} className={inputCls} value={field.buttonAction ?? 'setValue'} onChange={(e) => onPatch({ buttonAction: e.target.value as NonNullable<PrintFormField['buttonAction']> })}>
              <option value="setValue">{zh ? '给目标字段赋值' : 'Set field value'}</option>
              <option value="clearField">{zh ? '清空目标字段' : 'Clear target field'}</option>
              <option value="resetAll">{zh ? '重置全部表单字段' : 'Reset all fields'}</option>
              <option value="nextStep">{zh ? '下一步（带校验）' : 'Next step (validated)'}</option>
              <option value="print">{zh ? '直接确认提交打印' : 'Confirm & print'}</option>
              <option value="runScript">{zh ? '运行脚本 (runScript)' : 'Run script'}</option>
            </select>
          </label>
          {(field.buttonAction === 'clearField' || field.buttonAction === 'setValue' || field.buttonAction === 'runScript' || !field.buttonAction) && (
            <select aria-label={zh ? '目标字段' : 'Target field'} className={inputCls} value={field.buttonTargetField ?? ''} onChange={(e) => onPatch({ buttonTargetField: e.target.value || undefined })}>
              <option value="">{zh ? '选择目标字段' : 'Target field'}</option>
              {otherFields.map((o) => <option key={o.id} value={o.id}>{o.label}</option>)}
            </select>
          )}
          {field.buttonAction === 'setValue' && (
            <input aria-label={zh ? '赋予的值' : 'Value to set'} className={inputCls} placeholder={zh ? '要写入目标字段的值' : 'Value to assign'} value={field.buttonValue ?? ''} onChange={(e) => onPatch({ buttonValue: e.target.value })} />
          )}
          {field.buttonAction === 'runScript' && (
            <textarea aria-label={zh ? '按钮脚本' : 'Button script'} className={`${inputCls} min-h-[70px] font-mono`} placeholder="return (Number(value || 0) * 2).toString();" value={field.buttonScript ?? ''} onChange={(e) => onPatch({ buttonScript: e.target.value })} />
          )}
        </div>
      )}

      {!nonValue && (
        <label className="flex flex-col gap-1">
          <span className="text-[10px] text-muted">{zh ? '表单筛选数据集列（输入此字段值时过滤记录）' : 'Filter dataset column by this field'}</span>
          <select aria-label={zh ? '表单筛选数据集列' : 'Filter dataset column'} className={inputCls} value={field.filterColumn ?? ''} onChange={(e) => onPatch({ filterColumn: e.target.value || undefined })}>
            <option value="">{zh ? '不筛选数据集' : 'No dataset filter'}</option>
            {columnOptions.map((c, idx) => <option key={`${c.value}-${idx}`} value={c.value}>{c.label}</option>)}
          </select>
        </label>
      )}

      <div className="grid grid-cols-2 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-muted">{t.dependsOn}</span>
          <select
            className={inputCls}
            value={field.dependsOn ?? ''}
            onChange={(e) => { const value = e.target.value; onPatch({ dependsOn: value === '' ? undefined : value, ...(value === '' ? { showWhen: undefined, optionsByValue: undefined } : {}) }); }}
          >
            <option value="">{t.dependsNone}</option>
            {otherFields.map((other) => <option key={other.id} value={other.id}>{other.label}</option>)}
          </select>
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[10px] uppercase tracking-wider text-muted">{t.showWhen}</span>
          <input className={inputCls} placeholder={t.showWhen} disabled={!field.dependsOn} value={field.showWhen ?? ''} onChange={(e) => onPatch({ showWhen: e.target.value === '' ? undefined : e.target.value })} />
        </label>
      </div>

      {!nonValue && (
        <label className="flex items-center gap-1.5">
          <input type="checkbox" checked={field.clearAfterPrint === true} onChange={(e) => onPatch({ clearAfterPrint: e.target.checked ? true : undefined })} className="h-3.5 w-3.5 accent-indigo-500" />
          <span className="text-xs text-text">{t.clearAfterPrint}</span>
        </label>
      )}
    </div>
  );
}
