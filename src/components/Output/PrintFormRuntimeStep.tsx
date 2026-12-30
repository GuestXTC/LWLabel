import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent, type ChangeEvent } from 'react';
import {
  isBuiltinFormFieldType,
  type PrintFormDefinition,
  type PrintFormField,
} from '@lwlabel/core/types/PrintForm';
import {
  answersAfterPrint,
  applyFormButtonAction,
  applyInputMask,
  fieldOptionLabels,
  fieldOptions,
  formSteps,
  initialFormAnswers,
  mergeRememberedAnswers,
  validateFieldAnswers,
  validateFormAnswers,
  validateSingleFieldInput,
  type FormAnswers,
} from '@lwlabel/core/lib/printForm';
import { sha256Hex } from '@lwlabel/core/lib/sha256';
import { runScript } from '@lwlabel/core/lib/scriptEngine';
import type { Variable } from '@lwlabel/core/types/Variable';
import { inputCls, primaryButtonCls } from '../ui/formStyles';
import { printFormStrings } from '../../locales/printFormStrings';
import { useLabelStore } from '../../store/labelStore';
import { selectBatchInputs } from '../../store/labelStore.selectors';
import { filterDatasetIndicesByFormAnswers, normalizeRowSelection } from '../../lib/datasetQuery';
import { datasetColumnUniqueValues } from '../../lib/datasetQuery';
import {
  applyFormBuiltins,
  initialBuiltinFormAnswers,
  type PrinterChoice,
} from '../../lib/printFormBuiltins';
import { LabelFormPreview } from './LabelFormPreview';

const MAX_FORM_IMAGE_CHARS = 2_000_000;

interface Props {
  printForm: PrintFormDefinition;
  variables: Variable[];
  printerOptions?: PrinterChoice[];
  onConfirmed: () => void;
}

export function PrintFormRuntimeStep({ printForm, variables, printerOptions, onConfirmed }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const zh = locale.startsWith('zh');
  const setRuntimeAnswers = useLabelStore((s) => s.setRuntimeAnswers);
  const setRuntimeRowAnswers = useLabelStore((s) => s.setRuntimeRowAnswers);
  const dataset = useLabelStore((s) => s.dataset);
  const setDatasetRowSelection = useLabelStore((s) => s.setDatasetRowSelection);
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
  const [localFullscreen, setLocalFullscreen] = useState(false);
  const [scriptNotice, setScriptNotice] = useState('');

  // #324 password lock gate
  const hasLock = Boolean(printForm.accessPasswordHash && printForm.accessPasswordHash.trim() !== '');
  const [unlocked, setUnlocked] = useState(!hasLock);
  const [lockPassword, setLockPassword] = useState('');
  const [lockError, setLockError] = useState('');
  const [lockedFormSnapshot, setLockedFormSnapshot] = useState<'closed' | 'unlocked'>(() => {
    if (!hasLock) return 'unlocked';
    if (printForm.lockEditDesign) {
      // lockEditDesign still locks runtime until password entered unless session unlocked
      return window.sessionStorage.getItem(`${memoryKey}.unlocked`) === '1' ? 'unlocked' : 'closed';
    }
    return window.sessionStorage.getItem(`${memoryKey}.unlocked`) === '1' ? 'unlocked' : 'closed';
  });
  const isFormUnlocked = unlocked || lockedFormSnapshot === 'unlocked';

  // #327 touch mode
  const touchMode = printForm.touchMode === true;

  // #332 form-driven dataset row filtering
  const hasFilterFields = printForm.fields.some((f) => (f.filterColumn ?? '').trim() !== '');
  const matchedIndices = useMemo(
    () => (dataset ? filterDatasetIndicesByFormAnswers(dataset.rows, dataset.headers, printForm.fields, answers) : []),
    [dataset, printForm.fields, answers],
  );
  const appliedFilterRef = useRef(false);
  const [filterActiveCount, setFilterActiveCount] = useState<number | null>(null);
  useEffect(() => {
    if (!hasFilterFields || !dataset) return;
    const anyValue = printForm.fields.some((f) => (f.filterColumn ?? '').trim() !== '' && (answers[f.id] ?? '').trim() !== '');
    if (anyValue) {
      setDatasetRowSelection(normalizeRowSelection(matchedIndices, dataset.rows.length));
      appliedFilterRef.current = true;
      setFilterActiveCount(matchedIndices.length);
    } else if (appliedFilterRef.current) {
      setDatasetRowSelection(null);
      appliedFilterRef.current = false;
      setFilterActiveCount(null);
    }
  }, [hasFilterFields, dataset, printForm.fields, answers, matchedIndices, setDatasetRowSelection]);

  const clearFilterFields = () => {
    const next = { ...answers };
    for (const f of printForm.fields) {
      if ((f.filterColumn ?? '').trim() !== '') next[f.id] = '';
    }
    setAnswers(next);
  };

  // #309 dataset column options cache
  const columnOptionsCache = useMemo(() => {
    const map = new Map<string, string[]>();
    if (!dataset) return map;
    for (const f of printForm.fields) {
      const col = (f.optionSourceColumn ?? '').trim();
      if (!col) continue;
      const idx = /^\d+$/.test(col) ? Number(col) : dataset.headers.indexOf(col);
      if (idx >= 0) map.set(f.id, datasetColumnUniqueValues(dataset.rows, idx));
    }
    return map;
  }, [dataset, printForm.fields]);

  const nameById = new Map(variables.map((v) => [v.id, v.name]));
  const labelOf = (field: PrintFormField): string =>
    isBuiltinFormFieldType(field.type)
      ? field.type === 'quantity'
        ? t.typeQuantity
        : field.type === 'startSerial'
          ? t.typeStartSerial
          : t.typePrinter
      : (nameById.get(field.variableId) ??
        field.caption ??
        field.buttonLabel ??
        field.placeholder ??
        field.type);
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
      root.querySelector<HTMLElement>(`[data-form-field="${escaped}"] canvas`) ??
      root.querySelector<HTMLElement>(`[data-form-field="${escaped}"] button`);
    target?.focus();
  };

  // #320 autoFocus on step change
  const autoFocusTarget = shownFields.find((f) => f.autoFocus)?.id;
  useEffect(() => {
    if (autoFocusTarget) {
      const timer = setTimeout(() => focusField(autoFocusTarget), 0);
      return () => clearTimeout(timer);
    }
  }, [autoFocusTarget, safeIndex]);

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

  const errorTextFor = (field: PrintFormField, code?: string): string | undefined => {
    if (!code) return undefined;
    if (code === 'invalid') return t.invalidImageError;
    if (code === 'invalidNumber') return t.invalidNumberError;
    if (code === 'maxLength') return zh ? `最多 ${field.maxLength ?? ''} 个字符` : `Max ${field.maxLength ?? ''} characters`;
    if (code === 'pattern') return zh ? '格式不符合正则校验要求' : 'Does not match required pattern';
    if (code === 'min') return zh ? `不能小于 ${field.numMin}` : `Minimum is ${field.numMin}`;
    if (code === 'max') return zh ? `不能大于 ${field.numMax}` : `Maximum is ${field.numMax}`;
    if (code === 'mask') return zh ? `请按掩码格式输入：${field.inputMask}` : `Use mask format: ${field.inputMask}`;
    return t.requiredError;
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
      window.sessionStorage.setItem(memoryKey, JSON.stringify(answersAfterPrint(printForm, candidate, seedAnswers)));
    } catch {
      // session storage optional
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

  // #316 button actions including script execution
  const handleButtonAction = (field: PrintFormField) => {
    const result = applyFormButtonAction(printForm, answers, field, seedAnswers);
    if (result.sideEffect === 'none') {
      setAnswers(result.answers);
      setErrors({});
      return;
    }
    if (result.sideEffect === 'nextStep') {
      goNext();
      return;
    }
    if (result.sideEffect === 'print') {
      commit(answers);
      return;
    }
    const targetValue = field.buttonTargetField ? (answers[field.buttonTargetField] ?? '') : '';
    const varMap: Record<string, string> = {};
    for (const f of printForm.fields) {
      const v = variables.find((item) => item.id === f.variableId);
      if (v) varMap[v.name] = answers[f.id] ?? '';
    }
    const res = runScript(result.script ?? '', { value: targetValue, variables: varMap });
    if (!res.ok) {
      setScriptNotice(zh ? `脚本错误：${res.error?.message ?? '执行失败'}` : `Script error: ${res.error?.message ?? 'failed'}`);
      return;
    }
    const next = { ...answers };
    if (res.variables) {
      for (const [varName, val] of Object.entries(res.variables)) {
        if (varMap[varName] !== undefined && varMap[varName] !== val) {
          const targetField = printForm.fields.find((f) => variables.find((v) => v.id === f.variableId)?.name === varName);
          if (targetField) next[targetField.id] = String(val);
        }
      }
    }
    const outputStr = typeof res.output === 'string' ? res.output : typeof res.value === 'string' ? res.value : undefined;
    if (outputStr !== undefined && field.buttonTargetField) next[field.buttonTargetField] = outputStr;
    setAnswers(next);
    setScriptNotice(zh ? `脚本已执行（${res.elapsedMs}ms）` : `Script executed (${res.elapsedMs}ms)`);
  };

  const tryUnlock = () => {
    if (sha256Hex(lockPassword) === printForm.accessPasswordHash) {
      setUnlocked(true);
      setLockedFormSnapshot('unlocked');
      setLockError('');
      try { window.sessionStorage.setItem(`${memoryKey}.unlocked`, '1'); } catch { /* optional */ }
    } else {
      setLockError(zh ? '密码不正确，请重试' : 'Incorrect password');
    }
  };

  const windowMode = printForm.windowMode ?? 'default';
  const useOverlay = localFullscreen || windowMode === 'fullscreen' || windowMode === 'centered';
  const panelWidth = localFullscreen || windowMode === 'fullscreen' ? '100%' : `${printForm.windowWidth ?? 980}px`;
  const panelHeight = localFullscreen || windowMode === 'fullscreen' ? '100%' : `${printForm.windowHeight ?? 680}px`;

  const inner = (
    <div
      className={`flex ${touchMode ? 'w-[560px]' : 'w-[360px]'} shrink-0 flex-col border-r border-border max-sm:w-full max-sm:border-r-0 ${localFullscreen || windowMode === 'fullscreen' ? 'max-sm:w-[420px]' : ''}`}
      style={localFullscreen || windowMode === 'fullscreen' ? { width: 480, maxWidth: '48%' } : undefined}
    >
      <div className="shrink-0 border-b border-border px-5 py-3">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-baseline gap-2 min-w-0">
            <h3 className="text-sm font-semibold text-text truncate">{t.runtimeTitle}</h3>
            <button
              type="button"
              aria-label={zh ? '切换表单全屏' : 'Toggle form fullscreen'}
              title={localFullscreen ? (zh ? '还原窗口' : 'Restore window') : (zh ? '全屏显示' : 'Fullscreen')}
              onClick={() => setLocalFullscreen((v) => !v)}
              className="rounded border border-border px-1.5 py-0.5 text-[11px] text-muted hover:text-text"
            >
              {localFullscreen ? '❐' : '⛶'}
            </button>
          </div>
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
              <span key={step.step} className={`h-1 flex-1 rounded-full ${index <= safeIndex ? 'bg-accent' : 'bg-border'}`} />
            ))}
          </div>
        )}
        <p className="mt-1 text-[11px] text-muted">{t.runtimeHint}</p>
        {touchMode && <p className="mt-0.5 text-[10px] text-accent">{zh ? '触屏大控件模式已开启' : 'Touch-friendly controls enabled'}</p>}
        {hasFilterFields && (
          <div className="mt-2 flex items-center justify-between gap-2 rounded border border-accent/30 bg-accent/5 px-2 py-1.5 text-[10px]">
            <span className="text-accent">
              {filterActiveCount !== null
                ? (zh ? `已按表单筛选数据集：${filterActiveCount} 条记录` : `Dataset filtered: ${filterActiveCount} records`)
                : (zh ? '输入带筛选标记的字段可过滤数据集' : 'Enter filter fields to narrow dataset')}
            </span>
            {filterActiveCount !== null && (
              <button type="button" onClick={clearFilterFields} className="shrink-0 underline text-muted hover:text-text">
                {zh ? '恢复全部' : 'Reset'}
              </button>
            )}
          </div>
        )}
        {scriptNotice && <p className="mt-1 text-[11px] text-emerald-600">{scriptNotice}</p>}
      </div>
      <div className={`flex-1 min-h-0 overflow-y-auto px-5 py-4 ${touchMode ? 'gap-5' : 'gap-3.5'} flex flex-wrap content-start`}>
        {shownFields.map((field) => {
          const span = field.colSpan ?? 1;
          const basis = span >= 4 || field.type === 'groupBox' || field.type === 'staticText'
            ? '100%'
            : field.fieldWidth
              ? `${field.fieldWidth}px`
              : span === 2
                ? '48%'
                : '100%';
          return (
            <div key={field.id} style={{ flex: `1 1 ${basis}`, maxWidth: basis === '100%' ? '100%' : '100%' }} className="min-w-0">
              <RuntimeField
                field={field}
                label={labelOf(field)}
                value={answers[field.id] ?? ''}
                error={errorTextFor(field, errors[field.id])}
                options={fieldOptions(field, answers, columnOptionsCache.get(field.id))}
                optionLabels={fieldOptionLabels(field, fieldOptions(field, answers, columnOptionsCache.get(field.id)))}
                dependsValue={field.dependsOn ? (answers[field.dependsOn] ?? '') : undefined}
                printerOptions={printerOptions}
                touchMode={touchMode}
                onButtonAction={handleButtonAction}
                t={t}
                onChange={(value) => setAnswer(field.id, value)}
                onScanComplete={(value) => handleScanComplete(field, value)}
              />
            </div>
          );
        })}
      </div>
      <div className="shrink-0 border-t border-border px-5 py-3 flex items-center justify-between gap-2">
        <div>
          {safeIndex > 0 && (
            <button type="button" onClick={goBack} className="rounded border border-border px-3 py-1.5 text-xs text-text hover:bg-surface-2">
              {t.back}
            </button>
          )}
        </div>
        <button type="button" onClick={goNext} className={`${primaryButtonCls} ${touchMode ? 'px-5 py-3 text-sm' : ''}`}>
          {steps.length > 1 && !isLastStep ? t.next : t.continue}
        </button>
      </div>
    </div>
  );

  const body = isFormUnlocked ? (
    <div className="flex flex-1 min-h-0" ref={rootRef}>
      {inner}
      <div className="flex flex-1 min-w-0 bg-surface-2/40">
        <LabelFormPreview printForm={printForm} answers={answers} visibleFieldIds={shownFields.map((f) => f.id)} />
      </div>
    </div>
  ) : (
    <div className="flex flex-1 items-center justify-center p-6" ref={rootRef}>
      <div className="w-80 rounded-lg border border-border bg-surface p-5 shadow space-y-3">
        <h4 className="text-sm font-semibold text-text">{zh ? '表单已加密锁定' : 'Form locked'}</h4>
        <p className="text-xs text-muted">{zh ? '请输入操作密码后填写打印数据。' : 'Enter the operator password to continue.'}</p>
        <input
          type="password"
          aria-label={zh ? '表单访问密码' : 'Form password'}
          value={lockPassword}
          onChange={(e) => { setLockPassword(e.target.value); setLockError(''); }}
          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); tryUnlock(); } }}
          className={inputCls}
        />
        {lockError && <p className="text-xs text-red-500">{lockError}</p>}
        <button type="button" onClick={tryUnlock} className={primaryButtonCls}>
          {zh ? '解锁表单' : 'Unlock'}
        </button>
      </div>
    </div>
  );

  if (useOverlay) {
    return (
      <div className="fixed inset-0 z-[300] flex items-center justify-center bg-black/50 p-3" role="dialog" aria-modal="true">
        <div
          className="flex min-h-0 flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-2xl"
          style={{ width: panelWidth, height: panelHeight, maxWidth: '96vw', maxHeight: '96vh' }}
        >
          {body}
        </div>
      </div>
    );
  }

  return body;
}

export interface FieldProps {
  field: PrintFormField;
  label: string;
  value: string;
  error?: string;
  options?: string[];
  optionLabels?: string[];
  dependsValue?: string;
  printerOptions?: PrinterChoice[];
  touchMode?: boolean;
  onButtonAction?: (field: PrintFormField) => void;
  t: ReturnType<typeof printFormStrings>;
  onChange: (value: string) => void;
  onScanComplete?: (value: string) => void;
}

export function RuntimeField({
  field,
  label,
  value,
  error,
  options,
  optionLabels,
  dependsValue,
  printerOptions,
  touchMode,
  onButtonAction,
  t,
  onChange,
  onScanComplete,
}: FieldProps) {
  const inputStyleCls = touchMode ? `${inputCls} px-3.5 py-3 text-sm` : inputCls;

  if (field.type === 'staticText') {
    return (
      <div className="rounded border border-border/60 bg-surface-2/50 px-3 py-2 text-xs leading-relaxed text-text" data-form-field={field.id}>
        {field.caption || field.placeholder || label}
      </div>
    );
  }

  if (field.type === 'groupBox') {
    return (
      <div className="rounded-md border border-border bg-surface-2/30 px-3 pt-2 pb-2.5" data-form-field={field.id}>
        <div className="text-[11px] font-semibold uppercase tracking-wide text-muted">{field.caption || label}</div>
      </div>
    );
  }

  if (field.type === 'button') {
    return (
      <div data-form-field={field.id}>
        <button
          type="button"
          onClick={() => onButtonAction?.(field)}
          className={`w-full rounded border border-accent/50 bg-accent/10 font-medium text-accent hover:bg-accent/20 ${touchMode ? 'px-4 py-3 text-sm' : 'px-3 py-1.5 text-xs'}`}
        >
          {field.buttonLabel || label || 'Button'}
        </button>
      </div>
    );
  }

  if (field.type === 'imageDisplay') {
    const map = field.imageOptionMap ?? {};
    const resolvedSrc = (field.dependsOn !== undefined ? map[dependsValue ?? ''] : undefined) ?? field.imageUrl ?? '';
    return (
      <div className="flex flex-col gap-1" data-form-field={field.id}>
        <span className="text-[11px] font-medium text-text">{field.caption || label}</span>
        {resolvedSrc ? (
          <img src={resolvedSrc} alt={field.caption || label} className="max-h-40 w-auto max-w-full rounded border border-border bg-white object-contain" />
        ) : (
          <div className="flex h-20 items-center justify-center rounded border border-dashed border-border text-[11px] text-muted">
            {field.placeholder || 'No image for current value'}
          </div>
        )}
      </div>
    );
  }

  if (field.type === 'checkbox') {
    const checkedVal = field.checkedValue ?? '1';
    const uncheckedVal = field.uncheckedValue ?? '';
    return (
      <div className="flex flex-col gap-1" data-form-field={field.id}>
        <label className="flex items-center gap-2">
          <input
            type="checkbox"
            checked={value === checkedVal}
            onChange={(e) => onChange(e.target.checked ? checkedVal : uncheckedVal)}
            className={`${touchMode ? 'h-6 w-6' : 'h-4 w-4'} accent-indigo-500`}
          />
          <span className={`${touchMode ? 'text-sm' : 'text-xs'} font-medium text-text`}>{field.checkLabel || label}</span>
        </label>
        {error && <p className="text-[11px] text-amber-500">{error}</p>}
      </div>
    );
  }

  if (field.type === 'radio') {
    const opts = options ?? field.options;
    const labels = optionLabels ?? opts;
    return (
      <fieldset className="flex flex-col gap-1.5" data-form-field={field.id}>
        <legend className={`${touchMode ? 'text-sm' : 'text-[11px]'} font-medium text-text`}>{label}{field.required ? ' *' : ''}</legend>
        <div className={`flex ${opts.length > 3 ? 'flex-col' : 'flex-row flex-wrap'} gap-x-4 gap-y-1.5`}>
          {opts.map((option, i) => (
            <label key={`${option}-${i}`} className="flex items-center gap-1.5 text-xs text-text">
              <input
                type="radio"
                name={field.id}
                value={option}
                checked={value === option}
                onChange={() => onChange(option)}
                className="accent-indigo-500"
              />
              <span>{labels[i] ?? option}</span>
            </label>
          ))}
        </div>
        {error && <p className="text-[11px] text-amber-500">{error}</p>}
      </fieldset>
    );
  }

  if (field.type === 'listbox') {
    const opts = options ?? field.options;
    const labels = optionLabels ?? opts;
    const sep = field.multiSeparator ?? ',';
    if (field.multiSelect) {
      const selectedArr = value === '' ? [] : value.split(sep);
      return (
        <label className="flex flex-col gap-1" data-form-field={field.id}>
          <span className={`${touchMode ? 'text-sm' : 'text-[11px]'} font-medium text-text`}>{label}</span>
          <select
            multiple
            size={Math.min(8, Math.max(3, opts.length))}
            className={inputStyleCls}
            value={selectedArr}
            onChange={(e) => {
              const picked = Array.from(e.target.selectedOptions).map((o) => o.value);
              onChange(picked.join(sep));
            }}
          >
            {opts.map((option, i) => (
              <option key={`${option}-${i}`} value={option}>{labels[i] ?? option}</option>
            ))}
          </select>
          {error && <p className="text-[11px] text-amber-500">{error}</p>}
        </label>
      );
    }
    return (
      <label className="flex flex-col gap-1" data-form-field={field.id}>
        <span className={`${touchMode ? 'text-sm' : 'text-[11px]'} font-medium text-text`}>{label}</span>
        <select className={inputStyleCls} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t.pickVariable}</option>
          {opts.map((option, i) => (
            <option key={`${option}-${i}`} value={option}>{labels[i] ?? option}</option>
          ))}
        </select>
        {error && <p className="text-[11px] text-amber-500">{error}</p>}
      </label>
    );
  }

  if (field.type === 'select') {
    const opts = options ?? field.options;
    const labels = optionLabels ?? opts;
    return (
      <label className="flex flex-col gap-1" data-form-field={field.id}>
        <span className="text-[11px] font-medium text-text">{label}</span>
        <select className={inputStyleCls} value={value} onChange={(e) => onChange(e.target.value)}>
          <option value="">{t.pickVariable}</option>
          {opts.map((option, i) => (
            <option key={`${option}-${i}`} value={option}>
              {labels[i] ?? option}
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
        <select className={inputStyleCls} value={value} onChange={(e) => onChange(e.target.value)}>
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
          min={field.numMin ?? (field.type === 'quantity' ? 1 : 0)}
          max={field.numMax ?? (field.type === 'quantity' ? 99_999_999 : undefined)}
          step={field.numStep ?? 1}
          inputMode="numeric"
          autoFocus={field.autoFocus}
          className={inputStyleCls}
          value={value}
          placeholder={field.placeholder ?? (field.type === 'startSerial' ? t.startSerialPlaceholder : undefined)}
          onChange={(e) => onChange(e.target.value)}
        />
        {error && <p className="text-[11px] text-amber-500">{error}</p>}
      </label>
    );
  }

  if (field.type === 'signature') {
    return <SignatureField field={field} label={label} value={value} error={error} t={t} onChange={onChange} />;
  }

  if (field.type === 'image') {
    return <ImageField field={field} label={label} value={value} error={error} t={t} onChange={onChange} />;
  }

  const inputType =
    field.passwordMask ? 'password' : field.type === 'number' ? 'number' : field.type === 'date' ? 'date' : 'text';
  const liveCode =
    value.trim() !== '' && (field.maxLength !== undefined || field.inputPattern || field.inputMask || field.numMin !== undefined || field.numMax !== undefined)
      ? validateSingleFieldInput(field, value)
      : null;
  const liveHint = liveCode
    ? liveCode === 'maxLength' ? `Max ${field.maxLength}` : liveCode === 'min' ? `Min ${field.numMin}` : liveCode === 'max' ? `Max ${field.numMax}` : liveCode === 'mask' ? `Mask: ${field.inputMask}` : 'Invalid format'
    : undefined;

  return (
    <label className="flex flex-col gap-1" data-form-field={field.id}>
      <span className="text-[11px] font-medium text-text">{label}</span>
      <div className="flex items-center gap-1">
        <input
          type={inputType}
          className={`${inputStyleCls} ${liveCode || error ? 'border-red-400 focus:border-red-500' : ''}`}
          value={value}
          min={field.numMin}
          max={field.numMax}
          step={field.numStep}
          maxLength={field.maxLength}
          autoFocus={field.autoFocus}
          placeholder={field.placeholder}
          inputMode={field.type === 'scanner' ? 'text' : field.inputMask ? 'text' : undefined}
          autoComplete="off"
          onKeyDown={(e) => {
            if (field.type === 'scanner' && e.key === 'Enter') {
              e.preventDefault();
              onScanComplete?.(e.currentTarget.value);
            }
          }}
          onChange={(e) => {
            const raw = e.target.value;
            onChange(field.inputMask ? applyInputMask(raw, field.inputMask) : raw);
          }}
        />
        {field.type === 'number' && field.numStep !== undefined && (
          <>
            <button
              type="button"
              aria-label="decrease"
              onClick={() => onChange(String((Number(value) || 0) - (field.numStep ?? 1)))}
              className="rounded border border-border px-2 py-1 text-xs text-text hover:bg-surface-2"
            >
              −
            </button>
            <button
              type="button"
              aria-label="increase"
              onClick={() => onChange(String((Number(value) || 0) + (field.numStep ?? 1)))}
              className="rounded border border-border px-2 py-1 text-xs text-text hover:bg-surface-2"
            >
              +
            </button>
          </>
        )}
      </div>
      {field.inputMask && <span className="font-mono text-[10px] text-muted">Mask: {field.inputMask}</span>}
      {field.type === 'scanner' && <span className="text-[10px] text-muted">{t.scanHint}</span>}
      {liveHint && !error && <p className="text-[10px] text-red-500">{liveHint}</p>}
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
      /* canvas export unavailable */
    }
  };

  return (
    <div className="flex flex-col gap-1" data-form-field={field.id}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-medium text-text">{label}</span>
        <button
          type="button"
          onClick={() => { clearCanvas(); onChange(''); }}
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
            try { e.currentTarget.setPointerCapture(e.pointerId); } catch { /* synthetic */ }
          }
          drawing.current = true;
          const p = pointOf(e);
          last.current = p;
          strokeTo({ x: p.x + 0.01, y: p.y + 0.01 });
        }}
        onPointerMove={(e) => { if (drawing.current) strokeTo(pointOf(e)); }}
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
    if (!file.type.startsWith('image/')) { setLocalError(t.invalidImageError); return; }
    if (file.size > MAX_FORM_IMAGE_CHARS) { setLocalError(t.imageTooLarge); return; }
    const reader = new FileReader();
    reader.onload = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      if (!result.startsWith('data:image/')) { setLocalError(t.invalidImageError); return; }
      if (result.length > MAX_FORM_IMAGE_CHARS) { setLocalError(t.imageTooLarge); return; }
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
      <input ref={inputRef} type="file" accept="image/*" aria-label={`${t.imageChoose} ${label}`} className="hidden" onChange={handleFile} />
      <div className="flex items-center gap-2">
        <button type="button" onClick={() => inputRef.current?.click()} className="rounded border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-2">
          {field.placeholder || t.imageChoose}
        </button>
        {value && (
          <button type="button" onClick={() => { setLocalError(''); onChange(''); }} className="text-[11px] text-muted hover:text-text">
            {t.imageClear}
          </button>
        )}
      </div>
      {value && <img src={value} alt={label} className="max-h-24 w-auto max-w-full self-start rounded border border-border bg-white object-contain" />}
      {shownError && <p className="text-[11px] text-amber-500">{shownError}</p>}
    </div>
  );
}
