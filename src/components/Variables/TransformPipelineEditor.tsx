import { useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PlusIcon,
  TrashIcon,
} from '@heroicons/react/16/solid';
import {
  createTransformStep,
  MASK_TARGETS,
  TRANSFORM_CONDITION_OPS,
  TRANSFORM_RADIXES,
  TRANSFORM_STEP_TYPES,
  type TransformConditionOp,
  type TransformStep,
  type TransformStepType,
} from '@lwlabel/core/types/Transform';
import { inputCls } from '../Properties/styles';
import { moveTransformStep } from '../../lib/reorderTransformSteps';
import type { VariableDetailStrings } from '../../locales/variableDetailStrings';

export interface TransformPipelineEditorProps {
  steps: readonly TransformStep[];
  onChange: (steps: TransformStep[]) => void;
  t: VariableDetailStrings;
  /** Values after each top-level step, shown as a compact live-result chip. */
  afterValues?: readonly (string | undefined)[];
  errors?: readonly (string | null | undefined)[];
  depth?: number;
  compact?: boolean;
}

const STEP_LABEL_KEYS: Record<TransformStepType, keyof VariableDetailStrings> = {
  trim: 'tfTrim',
  upper: 'tfUpper',
  lower: 'tfLower',
  replace: 'tfReplace',
  regex: 'tfRegex',
  mask: 'tfMask',
  pad: 'tfPad',
  substr: 'tfSubstr',
  prefix: 'tfPrefix',
  suffix: 'tfSuffix',
  decimal: 'tfDecimal',
  percent: 'tfPercent',
  radix: 'tfRadix',
  customBase: 'tfCustomBase',
  lookup: 'tfLookup',
  pinyin: 'tfPinyin',
  conditional: 'tfConditional',
  script: 'tfScript',
};

const CONDITION_LABEL_KEYS: Record<TransformConditionOp, keyof VariableDetailStrings> = {
  equals: 'tfOpEquals',
  notEquals: 'tfOpNotEquals',
  contains: 'tfOpContains',
  notContains: 'tfOpNotContains',
  startsWith: 'tfOpStartsWith',
  endsWith: 'tfOpEndsWith',
  matches: 'tfOpMatches',
  gt: 'tfOpGt',
  gte: 'tfOpGte',
  lt: 'tfOpLt',
  lte: 'tfOpLte',
  empty: 'tfOpEmpty',
  notEmpty: 'tfOpNotEmpty',
};

const MASK_LABEL_KEYS: Record<(typeof MASK_TARGETS)[number], keyof VariableDetailStrings> = {
  newline: 'tfMaskNewline',
  tab: 'tfMaskTab',
  control: 'tfMaskControl',
  invisible: 'tfMaskInvisible',
};

export function TransformPipelineEditor({
  steps,
  onChange,
  t,
  afterValues,
  errors,
  depth = 0,
  compact = false,
}: TransformPipelineEditorProps) {
  const [adding, setAdding] = useState<TransformStepType>('trim');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);

  const patchStep = (index: number, next: TransformStep) =>
    onChange(steps.map((step, i) => (i === index ? next : step)));

  const rotate = (index: number, delta: -1 | 1) => {
    const target = index + delta;
    if (target < 0 || target >= steps.length) return;
    onChange(moveTransformStep(steps, index, target));
  };

  return (
    <div
      className={`flex flex-col gap-1.5 rounded-lg border border-border/70 bg-surface ${compact ? 'p-1.5' : 'p-2'}`}
      data-testid="transform-pipeline-editor"
    >
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[10px] font-medium uppercase tracking-wider text-muted">
          {depth === 0 ? t.transforms : t.tfThenSteps}
        </span>
        {afterValues && steps.length > 0 && (
          <span className="truncate rounded bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent" title={afterValues[afterValues.length - 1] ?? ''}>
            → {afterValues[afterValues.length - 1] ?? '—'}
          </span>
        )}
        <span className="flex-1" />
        <select
          aria-label={t.addTransform}
          className={`${inputCls} ${compact ? 'w-28 text-[10px]' : 'w-36 text-xs'}`}
          value={adding}
          onChange={(e) => setAdding(e.target.value as TransformStepType)}
        >
          {TRANSFORM_STEP_TYPES.map((type) => (
            <option key={type} value={type}>{t[STEP_LABEL_KEYS[type]]}</option>
          ))}
        </select>
        <button
          type="button"
          onClick={() => onChange([...steps, createTransformStep(adding)])}
          disabled={depth >= 3}
          className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-1 text-[10px] text-muted hover:bg-surface-2 hover:text-text disabled:opacity-40"
        >
          <PlusIcon className="w-3 h-3" />{t.addTransform}
        </button>
      </div>

      {steps.map((step, index) => {
        const valueChip = depth === 0 ? afterValues?.[index] : undefined;
        const err = depth === 0 ? errors?.[index] : undefined;
        return (
          <div
            key={index}
            draggable
            onDragStart={(e) => {
              setDragIndex(index);
              e.dataTransfer.effectAllowed = 'move';
              e.dataTransfer.setData('text/plain', String(index));
            }}
            onDragOver={(e) => {
              if (dragIndex === null) return;
              e.preventDefault();
              e.dataTransfer.dropEffect = 'move';
              setOverIndex(index);
            }}
            onDrop={(e) => {
              e.preventDefault();
              const from = dragIndex ?? Number(e.dataTransfer.getData('text/plain'));
              if (Number.isInteger(from)) onChange(moveTransformStep(steps, from, index));
              setDragIndex(null);
              setOverIndex(null);
            }}
            onDragEnd={() => { setDragIndex(null); setOverIndex(null); }}
            className={`flex flex-col gap-1 rounded-md border px-1.5 py-1 ${
              err
                ? 'border-amber-500/60 bg-amber-500/5'
                : overIndex === index && dragIndex !== null && dragIndex !== index
                  ? 'border-accent bg-hover/60'
                  : 'border-transparent hover:border-border/70'
            } ${dragIndex === index ? 'opacity-50' : ''}`}
            data-testid={`transform-step-${step.type}`}
          >
            <div className="flex flex-wrap items-center gap-1.5">
              <span
                title={t.tfDrag}
                aria-label={t.tfDrag}
                className="cursor-grab select-none px-0.5 text-muted hover:text-text active:cursor-grabbing"
              >
                ⠿
              </span>
              <span className="w-4 shrink-0 text-right font-mono text-[10px] text-muted">{index + 1}</span>
              <span className="shrink-0 rounded bg-surface-2 px-1.5 py-0.5 text-[10px] font-medium text-text">
                {t[STEP_LABEL_KEYS[step.type]]}
              </span>
              {valueChip !== undefined && (
                <span
                  className="max-w-[180px] truncate rounded bg-accent/10 px-1.5 py-0.5 font-mono text-[10px] text-accent"
                  title={valueChip}
                >
                  = {valueChip === '' ? '∅' : valueChip}
                </span>
              )}
              <span className="flex-1" />
              <button
                type="button"
                disabled={index === 0}
                onClick={() => rotate(index, -1)}
                aria-label={t.moveUp}
                title={t.moveUp}
                className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30"
              >
                <ArrowUpIcon className="w-3 h-3" />
              </button>
              <button
                type="button"
                disabled={index === steps.length - 1}
                onClick={() => rotate(index, 1)}
                aria-label={t.moveDown}
                title={t.moveDown}
                className="rounded p-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30"
              >
                <ArrowDownIcon className="w-3 h-3" />
              </button>
              <button
                type="button"
                onClick={() => onChange(steps.filter((_, i) => i !== index))}
                aria-label={t.remove}
                title={t.remove}
                className="rounded p-1 text-muted hover:text-amber-500"
              >
                <TrashIcon className="w-3 h-3" />
              </button>
            </div>

            <StepFields step={step} t={t} onChange={(next) => patchStep(index, next)} />

            {step.type === 'conditional' && (
              <div className="ml-4 border-l border-border/70 pl-2">
                <TransformPipelineEditor
                  steps={step.then}
                  onChange={(then) => patchStep(index, { ...step, then })}
                  t={t}
                  depth={depth + 1}
                  compact
                />
              </div>
            )}

            {err && (
              <div className="ml-6 text-[10px] leading-snug text-amber-600 dark:text-amber-400" role="alert">
                {err}
              </div>
            )}
          </div>
        );
      })}

      {steps.length === 0 && (
        <span className="px-1 py-0.5 text-[10px] text-muted">{t.tfNoTransforms}</span>
      )}
    </div>
  );
}

function StepFields({
  step,
  t,
  onChange,
}: {
  step: TransformStep;
  t: VariableDetailStrings;
  onChange: (step: TransformStep) => void;
}) {
  const small = `${inputCls} !py-0.5 text-[11px]`;
  switch (step.type) {
    case 'trim':
    case 'upper':
    case 'lower':
    case 'prefix':
    case 'suffix':
    case 'substr':
    case 'pad':
      if (step.type === 'prefix' || step.type === 'suffix') {
        return (
          <input
            aria-label={t.tfText}
            className={`${small} w-48`}
            placeholder={t.tfText}
            value={step.text}
            onChange={(e) => onChange({ ...step, text: e.target.value })}
          />
        );
      }
      if (step.type === 'substr') {
        return (
          <div className="ml-6 flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1 text-[10px] text-muted">
              {t.tfStart}
              <input
                aria-label={t.tfStart}
                type="number"
                min={0}
                className={`${small} w-16`}
                value={step.start}
                onChange={(e) => onChange({ ...step, start: Math.max(0, Number(e.target.value) || 0) })}
              />
            </label>
            <label className="flex items-center gap-1 text-[10px] text-muted">
              {t.tfLength}
              <input
                aria-label={t.tfLength}
                type="number"
                min={0}
                className={`${small} w-16`}
                placeholder="—"
                value={step.length ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  onChange(raw === '' ? { type: 'substr', start: step.start } : { ...step, length: Math.max(0, Number(raw) || 0) });
                }}
              />
            </label>
          </div>
        );
      }
      if (step.type === 'pad') {
        return (
          <div className="ml-6 flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1 text-[10px] text-muted">
              {t.tfLength}
              <input
                aria-label={t.tfLength}
                type="number"
                min={1}
                className={`${small} w-16`}
                value={step.length}
                onChange={(e) => onChange({ ...step, length: Math.max(1, Number(e.target.value) || 1) })}
              />
            </label>
            <label className="flex items-center gap-1 text-[10px] text-muted">
              {t.tfFill}
              <input
                aria-label={t.tfFill}
                className={`${small} w-14`}
                value={step.fill}
                onChange={(e) => onChange({ ...step, fill: e.target.value })}
              />
            </label>
            <select
              aria-label={t.tfSide}
              className={`${small} w-20`}
              value={step.side ?? 'left'}
              onChange={(e) => onChange({ ...step, side: e.target.value as 'left' | 'right' })}
            >
              <option value="left">{t.tfLeft}</option>
              <option value="right">{t.tfRight}</option>
            </select>
          </div>
        );
      }
      if (step.type === 'upper') {
        return (
          <select
            aria-label="Case style"
            className={`${small} ml-6 w-36`}
            value={step.mode ?? 'all'}
            onChange={(e) => onChange({ ...step, mode: e.target.value as 'all' | 'capitalize' | 'title' })}
          >
            <option value="all">ALL UPPERCASE</option>
            <option value="capitalize">Sentence case</option>
            <option value="title">Title Case</option>
          </select>
        );
      }
      return null;

    case 'replace':
      return (
        <div className="ml-6 flex flex-wrap items-center gap-1.5">
          <input
            aria-label={t.tfFind}
            className={`${small} w-24`}
            placeholder={t.tfFind}
            value={step.find}
            onChange={(e) => onChange({ ...step, find: e.target.value })}
          />
          <span className="text-[10px] text-muted">→</span>
          <input
            aria-label={t.tfReplaceWith}
            className={`${small} w-24`}
            placeholder={t.tfReplaceWith}
            value={step.replace}
            onChange={(e) => onChange({ ...step, replace: e.target.value })}
          />
          <label className="inline-flex items-center gap-1 text-[10px] text-muted">
            <input
              type="checkbox"
              checked={step.all !== false}
              onChange={(e) => onChange({ ...step, all: e.target.checked ? undefined : false })}
            />
            {t.tfAllOccurrences}
          </label>
        </div>
      );

    case 'regex':
      return (
        <div className="ml-6 flex flex-wrap items-center gap-1.5">
          <input
            aria-label={t.tfPattern}
            className={`${small} w-36 font-mono`}
            placeholder={t.tfPattern}
            value={step.pattern}
            onChange={(e) => onChange({ ...step, pattern: e.target.value })}
          />
          <input
            aria-label={t.tfFlags}
            className={`${small} w-16 font-mono`}
            placeholder={t.tfFlags}
            value={step.flags ?? ''}
            onChange={(e) => onChange({ ...step, flags: e.target.value.replace(/[^imsu]/g, '') || undefined })}
          />
          <span className="text-[10px] text-muted">→</span>
          <input
            aria-label={t.tfReplaceWith}
            className={`${small} w-24 font-mono`}
            placeholder="$1"
            value={step.replace}
            onChange={(e) => onChange({ ...step, replace: e.target.value })}
          />
          <label className="inline-flex items-center gap-1 text-[10px] text-muted">
            <input
              type="checkbox"
              checked={step.all !== false}
              onChange={(e) => onChange({ ...step, all: e.target.checked ? undefined : false })}
            />
            {t.tfAllOccurrences}
          </label>
        </div>
      );

    case 'mask':
      return (
        <div className="ml-6 flex flex-wrap items-center gap-1.5">
          <select
            aria-label={t.tfMaskTarget}
            className={`${small} w-28`}
            value={step.target}
            onChange={(e) => onChange({ ...step, target: e.target.value as typeof step.target })}
          >
            {MASK_TARGETS.map((target) => (
              <option key={target} value={target}>{t[MASK_LABEL_KEYS[target]]}</option>
            ))}
          </select>
          <span className="text-[10px] text-muted">→</span>
          <input
            aria-label={t.tfReplaceWith}
            className={`${small} w-24`}
            placeholder={t.tfReplaceWith}
            value={step.replacement}
            onChange={(e) => onChange({ ...step, replacement: e.target.value })}
          />
        </div>
      );

    case 'decimal':
      return (
        <div className="ml-6 flex flex-wrap items-center gap-1.5">
          <label className="flex items-center gap-1 text-[10px] text-muted">
            {t.tfDecimals}
            <input
              aria-label={t.tfDecimals}
              type="number"
              min={0}
              max={10}
              className={`${small} w-14`}
              value={step.decimals ?? 0}
              onChange={(e) => onChange({ ...step, decimals: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })}
            />
          </label>
          <select
            aria-label={t.tfRound}
            className={`${small} w-24`}
            value={step.round ?? 'half-up'}
            onChange={(e) => onChange({ ...step, round: e.target.value as typeof step.round })}
          >
            <option value="half-up">{t.tfRoundHalfUp}</option>
            <option value="half-even">{t.tfRoundHalfEven}</option>
            <option value="floor">{t.tfRoundFloor}</option>
            <option value="ceil">{t.tfRoundCeil}</option>
          </select>
          <label className="inline-flex items-center gap-1 text-[10px] text-muted">
            <input type="checkbox" checked={step.thousands === true}
              onChange={(e) => onChange({ ...step, thousands: e.target.checked || undefined })} />
            {t.tfThousands}
          </label>
          <label className="inline-flex items-center gap-1 text-[10px] text-muted">
            <input type="checkbox" checked={step.trimZeros === true}
              onChange={(e) => onChange({ ...step, trimZeros: e.target.checked || undefined })} />
            {t.tfTrimZeros}
          </label>
        </div>
      );

    case 'percent':
      return (
        <div className="ml-6 flex flex-wrap items-center gap-1.5">
          <label className="flex items-center gap-1 text-[10px] text-muted">
            {t.tfDecimals}
            <input
              aria-label={t.tfDecimals}
              type="number"
              min={0}
              max={10}
              className={`${small} w-14`}
              value={step.decimals ?? 2}
              onChange={(e) => onChange({ ...step, decimals: Math.max(0, Math.min(10, Number(e.target.value) || 0)) })}
            />
          </label>
          <select
            aria-label={t.tfPercentMode}
            className={`${small} w-28`}
            value={step.asRatio === false ? 'raw' : 'ratio'}
            onChange={(e) => onChange({ ...step, asRatio: e.target.value === 'raw' ? false : undefined })}
          >
            <option value="ratio">{t.tfPercentRatio}</option>
            <option value="raw">{t.tfPercentRaw}</option>
          </select>
          <label className="inline-flex items-center gap-1 text-[10px] text-muted">
            <input type="checkbox" checked={step.trimZeros === true}
              onChange={(e) => onChange({ ...step, trimZeros: e.target.checked || undefined })} />
            {t.tfTrimZeros}
          </label>
        </div>
      );

    case 'radix':
      return (
        <div className="ml-6 flex flex-wrap items-center gap-1.5">
          <label className="flex items-center gap-1 text-[10px] text-muted">
            {t.tfFrom}
            <select
              aria-label={t.tfFrom}
              className={`${small} w-16`}
              value={step.from ?? '10'}
              onChange={(e) => onChange({ ...step, from: e.target.value as typeof step.from })}
            >
              {TRANSFORM_RADIXES.map((base) => <option key={base} value={String(base)}>{base}</option>)}
            </select>
          </label>
          <span className="text-[10px] text-muted">→</span>
          <select
            aria-label={t.tfTo}
            className={`${small} w-16`}
            value={step.to}
            onChange={(e) => onChange({ ...step, to: e.target.value as typeof step.to })}
          >
            {TRANSFORM_RADIXES.map((base) => <option key={base} value={String(base)}>{base}</option>)}
          </select>
          <label className="flex items-center gap-1 text-[10px] text-muted">
            {t.tfPadWidth}
            <input
              aria-label={t.tfPadWidth}
              type="number"
              min={0}
              max={128}
              className={`${small} w-14`}
              placeholder="—"
              value={step.pad ?? ''}
              onChange={(e) => onChange(e.target.value === '' ? { ...step, pad: undefined } : { ...step, pad: Math.max(0, Math.min(128, Number(e.target.value) || 0)) })}
            />
          </label>
          <label className="inline-flex items-center gap-1 text-[10px] text-muted">
            <input type="checkbox" checked={step.uppercase !== false}
              onChange={(e) => onChange({ ...step, uppercase: e.target.checked || undefined })} />
            {t.tfUppercase}
          </label>
        </div>
      );

    case 'customBase':
      return (
        <div className="ml-6 flex flex-wrap items-center gap-1.5">
          <label className="flex items-center gap-1 text-[10px] text-muted">
            {t.tfFromBase}
            <input
              aria-label={t.tfFromBase}
              type="number"
              min={2}
              max={36}
              className={`${small} w-14`}
              value={step.fromBase ?? 10}
              onChange={(e) => onChange({ ...step, fromBase: Math.max(2, Math.min(36, Number(e.target.value) || 10)) })}
            />
          </label>
          <input
            aria-label={t.tfAlphabet}
            className={`${small} w-56 font-mono`}
            placeholder={t.tfAlphabet}
            value={step.alphabet}
            onChange={(e) => onChange({ ...step, alphabet: e.target.value })}
          />
          <span className="text-[10px] text-muted">×{new Set([...step.alphabet]).size}</span>
        </div>
      );

    case 'lookup':
      return (
        <div className="ml-6 flex flex-col gap-1">
          {step.pairs.map((pair, pairIndex) => (
            <div key={pairIndex} className="flex flex-wrap items-center gap-1">
              <input
                aria-label={t.tfFromValue}
                className={`${small} w-24`}
                placeholder={t.tfFromValue}
                value={pair.from}
                onChange={(e) => {
                  const pairs = step.pairs.map((p, i) => (i === pairIndex ? { ...p, from: e.target.value } : p));
                  onChange({ ...step, pairs });
                }}
              />
              <span className="text-[10px] text-muted">→</span>
              <input
                aria-label={t.tfToValue}
                className={`${small} w-24`}
                placeholder={t.tfToValue}
                value={pair.to}
                onChange={(e) => {
                  const pairs = step.pairs.map((p, i) => (i === pairIndex ? { ...p, to: e.target.value } : p));
                  onChange({ ...step, pairs });
                }}
              />
              <button
                type="button"
                aria-label={t.remove}
                title={t.remove}
                onClick={() => onChange({ ...step, pairs: step.pairs.filter((_, i) => i !== pairIndex) })}
                className="rounded p-0.5 text-muted hover:text-amber-500"
              >
                <TrashIcon className="w-3 h-3" />
              </button>
            </div>
          ))}
          <div className="flex flex-wrap items-center gap-1.5">
            <button
              type="button"
              onClick={() => onChange({ ...step, pairs: [...step.pairs, { from: '', to: '' }] })}
              className="inline-flex items-center gap-0.5 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted hover:text-text"
            >
              <PlusIcon className="w-2.5 h-2.5" />{t.tfAddPair}
            </button>
            <label className="inline-flex items-center gap-1 text-[10px] text-muted">
              <input type="checkbox" checked={step.caseInsensitive === true}
                onChange={(e) => onChange({ ...step, caseInsensitive: e.target.checked || undefined })} />
              {t.tfCaseInsensitive}
            </label>
            <select
              aria-label={t.tfFallback}
              className={`${small} w-24`}
              value={step.fallback ?? 'original'}
              onChange={(e) => onChange({ ...step, fallback: e.target.value as typeof step.fallback })}
            >
              <option value="original">{t.tfFallbackOriginal}</option>
              <option value="empty">{t.tfFallbackEmpty}</option>
              <option value="default">{t.tfFallbackDefault}</option>
            </select>
            {step.fallback === 'default' && (
              <input
                aria-label={t.tfFallbackValue}
                className={`${small} w-24`}
                placeholder={t.tfFallbackValue}
                value={step.fallbackValue ?? ''}
                onChange={(e) => onChange({ ...step, fallbackValue: e.target.value })}
              />
            )}
          </div>
        </div>
      );

    case 'pinyin':
      return (
        <div className="ml-6 flex flex-wrap items-center gap-1.5">
          <select
            aria-label={t.tfPinyinMode}
            className={`${small} w-24`}
            value={step.mode ?? 'initials'}
            onChange={(e) => onChange({ ...step, mode: e.target.value as typeof step.mode })}
          >
            <option value="initials">{t.tfPinyinInitials}</option>
            <option value="full">{t.tfPinyinFull}</option>
          </select>
          <label className="flex items-center gap-1 text-[10px] text-muted">
            {t.tfSeparator}
            <input
              aria-label={t.tfSeparator}
              className={`${small} w-16`}
              placeholder="—"
              value={step.separator ?? ''}
              onChange={(e) => onChange({ ...step, separator: e.target.value || undefined })}
            />
          </label>
          <label className="inline-flex items-center gap-1 text-[10px] text-muted">
            <input
              type="checkbox"
              checked={step.uppercase ?? (step.mode ?? 'initials') === 'initials'}
              onChange={(e) => onChange({ ...step, uppercase: e.target.checked })}
            />
            {t.tfUppercase}
          </label>
          <label className="inline-flex items-center gap-1 text-[10px] text-muted">
            <input
              type="checkbox"
              checked={step.keepOther !== false}
              onChange={(e) => onChange({ ...step, keepOther: e.target.checked })}
            />
            {t.tfKeepOther}
          </label>
        </div>
      );

    case 'conditional':
      return (
        <div className="ml-6 flex flex-wrap items-center gap-1.5">
          <select
            aria-label={t.tfConditionOp}
            className={`${small} w-28`}
            value={step.op}
            onChange={(e) => onChange({ ...step, op: e.target.value as TransformConditionOp })}
          >
            {TRANSFORM_CONDITION_OPS.map((op) => (
              <option key={op} value={op}>{t[CONDITION_LABEL_KEYS[op]]}</option>
            ))}
          </select>
          {step.op !== 'empty' && step.op !== 'notEmpty' && (
            <input
              aria-label={t.tfCompare}
              className={`${small} w-44 font-mono`}
              placeholder={t.tfCompare}
              value={step.compare ?? ''}
              onChange={(e) => onChange({ ...step, compare: e.target.value })}
            />
          )}
        </div>
      );

    case 'script':
      return (
        <div className="ml-6 flex flex-col gap-1">
          <textarea
            aria-label={t.tfScriptCode}
            className={`${inputCls} min-h-[54px] w-full resize-y font-mono text-[11px] leading-snug`}
            spellCheck={false}
            placeholder={t.tfScriptCode}
            value={step.code}
            onChange={(e) => onChange({ ...step, code: e.target.value })}
          />
          <span className="text-[10px] text-muted">{t.tfScriptHint}</span>
        </div>
      );
  }
}