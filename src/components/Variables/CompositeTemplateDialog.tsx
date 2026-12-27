import { useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/16/solid';
import type { CompositeSegment } from '@lwlabel/core/types/Variable';
import type { TransformStep } from '@lwlabel/core/types/Transform';
import { renderComposite } from '@lwlabel/core/lib/compositeTemplate';
import { useLabelStore } from '../../store/labelStore';
import { DialogShell } from '../ui/DialogShell';
import { inputCls, primaryButtonCls } from '../ui/formStyles';
import { moveTransformStep } from '../../lib/reorderTransformSteps';
import { variableDetailStrings } from '../../locales/variableDetailStrings';

type Seg = CompositeSegment;

function newTransform(type: TransformStep['type']): TransformStep {
  switch (type) {
    case 'replace': return { type, find: '', replace: '' };
    case 'pad': return { type, length: 1, fill: '0', side: 'left' };
    case 'substr': return { type, start: 0 };
    case 'prefix':
    case 'suffix': return { type, text: '' };
    default: return { type };
  }
}

interface Props {
  initialSegments: readonly Seg[];
  variableNames: readonly string[];
  previewValues: Record<string, string>;
  onSave: (segments: Seg[]) => void;
  onClose: () => void;
}

export function CompositeTemplateDialog({ initialSegments, variableNames, previewValues, onSave, onClose }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const t = variableDetailStrings(locale);
  const [segments, setSegments] = useState<Seg[]>(() =>
    initialSegments.length > 0
      ? initialSegments.map((s) => ({ ...s }))
      : [{ kind: 'literal', text: '' }],
  );
  const [pickVariable, setPickVariable] = useState(variableNames[0] ?? '');

  const patch = (index: number, next: Seg) =>
    setSegments((prev) => prev.map((seg, i) => (i === index ? next : seg)));
  const move = (index: number, delta: -1 | 1) =>
    setSegments((prev) => {
      const target = index + delta;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[index], next[target]] = [next[target] as Seg, next[index] as Seg];
      return next;
    });
  const remove = (index: number) =>
    setSegments((prev) => prev.filter((_, i) => i !== index));

  const preview = renderComposite(segments, { valueOf: (name) => previewValues[name] ?? '' });

  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy="composite-template-title"
      describedBy="composite-template-hint"
      boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[680px] max-w-[96vw] max-h-[88vh] overflow-hidden"
    >
      <div className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-border shrink-0">
        <div>
          <h2 id="composite-template-title" className="text-[15px] font-semibold text-text">{t.compositeDialogTitle}</h2>
          <p id="composite-template-hint" className="mt-1 text-[11px] leading-snug text-muted">{t.compositeHint}</p>
        </div>
        <button type="button" onClick={onClose} aria-label={t.cancel}
          className="shrink-0 flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text">
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-3">
        {segments.map((segment, index) => (
          <div key={index} className="rounded-lg border border-border p-3 flex flex-col gap-2">
            <div className="flex items-center gap-2">
              <select
                aria-label={t.segmentLiteral}
                className={`${inputCls} w-28 shrink-0`}
                value={segment.kind}
                onChange={(e) => {
                  const kind = e.target.value as Seg['kind'];
                  patch(index, kind === 'literal'
                    ? { kind: 'literal', text: '' }
                    : { kind: 'variable', variableName: pickVariable || variableNames[0] || '' });
                }}
              >
                <option value="literal">{t.segmentLiteral}</option>
                <option value="variable">{t.segmentVariable}</option>
              </select>
              <span className="flex-1" />
              <button type="button" onClick={() => move(index, -1)} disabled={index === 0}
                aria-label={t.moveUp} title={t.moveUp}
                className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30">
                <ArrowUpIcon className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => move(index, 1)} disabled={index === segments.length - 1}
                aria-label={t.moveDown} title={t.moveDown}
                className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-text disabled:opacity-30">
                <ArrowDownIcon className="w-3.5 h-3.5" />
              </button>
              <button type="button" onClick={() => remove(index)} aria-label={t.remove} title={t.remove}
                className="shrink-0 rounded p-1 text-muted hover:bg-surface-2 hover:text-amber-500">
                <TrashIcon className="w-3.5 h-3.5" />
              </button>
            </div>

            {segment.kind === 'literal' ? (
              <input
                aria-label={t.literalText}
                className={inputCls}
                placeholder={t.literalText}
                value={segment.text}
                onChange={(e) => patch(index, { kind: 'literal', text: e.target.value })}
              />
            ) : (
              <>
                <select
                  aria-label={t.variableName}
                  className={inputCls}
                  value={segment.variableName}
                  onChange={(e) => patch(index, { ...segment, variableName: e.target.value })}
                >
                  {!variableNames.includes(segment.variableName) && segment.variableName !== '' && (
                    <option value={segment.variableName}>{segment.variableName}</option>
                  )}
                  {variableNames.map((name) => <option key={name} value={name}>{name}</option>)}
                </select>
                <TransformList
                  steps={segment.transforms ?? []}
                  t={t}
                  onChange={(transforms) => patch(index, { ...segment, transforms: transforms.length ? transforms : undefined })}
                />
              </>
            )}
          </div>
        ))}

        <div className="flex flex-wrap items-center gap-2">
          <button type="button"
            onClick={() => setSegments((prev) => [...prev, { kind: 'literal', text: '' }])}
            className="inline-flex items-center gap-1 rounded border border-dashed border-border px-2 py-1.5 text-xs text-muted hover:text-text">
            <PlusIcon className="w-3.5 h-3.5" />{t.addLiteral}
          </button>
          <select aria-label={t.variableName} className={`${inputCls} w-36`} value={pickVariable}
            onChange={(e) => setPickVariable(e.target.value)}>
            {variableNames.map((name) => <option key={name} value={name}>{name}</option>)}
          </select>
          <button type="button"
            disabled={!pickVariable}
            onClick={() => setSegments((prev) => [...prev, { kind: 'variable', variableName: pickVariable }])}
            className="inline-flex items-center gap-1 rounded border border-dashed border-border px-2 py-1.5 text-xs text-muted hover:text-text disabled:opacity-40">
            <PlusIcon className="w-3.5 h-3.5" />{t.addVariable}
          </button>
        </div>

        <div className="rounded-lg border border-border bg-surface-2 px-3 py-2 text-xs">
          <span className="text-muted">{t.preview}：</span>
          <span className="font-mono text-text">{preview || '—'}</span>
        </div>
      </div>

      <div className="flex justify-end gap-2 border-t border-border px-5 py-3 shrink-0">
        <button type="button" onClick={onClose}
          className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted hover:text-text">
          {t.cancel}
        </button>
        <button type="button" onClick={() => onSave(segments)} className={primaryButtonCls}>
          {t.save}
        </button>
      </div>
    </DialogShell>
  );
}

function TransformList({
  steps,
  t,
  onChange,
}: {
  steps: readonly TransformStep[];
  t: ReturnType<typeof variableDetailStrings>;
  onChange: (steps: TransformStep[]) => void;
}) {
  const [adding, setAdding] = useState<TransformStep['type']>('trim');
  const [dragIndex, setDragIndex] = useState<number | null>(null);
  const [overIndex, setOverIndex] = useState<number | null>(null);
  const patchStep = (index: number, next: TransformStep) =>
    onChange(steps.map((step, i) => (i === index ? next : step)));
  return (
    <div className="flex flex-col gap-1.5 rounded border border-border/70 p-2">
      <div className="flex items-center gap-1.5">
        <span className="text-[10px] uppercase tracking-wider text-muted">{t.transforms}</span>
        <span className="flex-1" />
        <select aria-label={t.addTransform} className={`${inputCls} w-32`} value={adding}
          onChange={(e) => setAdding(e.target.value as TransformStep['type'])}>
          <option value="trim">{t.tfTrim}</option>
          <option value="upper">{t.tfUpper}</option>
          <option value="lower">{t.tfLower}</option>
          <option value="replace">{t.tfReplace}</option>
          <option value="pad">{t.tfPad}</option>
          <option value="substr">{t.tfSubstr}</option>
          <option value="prefix">{t.tfPrefix}</option>
          <option value="suffix">{t.tfSuffix}</option>
        </select>
        <button type="button" onClick={() => onChange([...steps, newTransform(adding)])}
          className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-1 text-[10px] text-muted hover:text-text">
          <PlusIcon className="w-3 h-3" />{t.addTransform}
        </button>
      </div>
      {steps.map((step, index) => (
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
          className={`flex flex-wrap items-center gap-1.5 rounded px-1 py-0.5 ${
            overIndex === index && dragIndex !== null && dragIndex !== index
              ? 'border-t-2 border-accent bg-hover/60'
              : dragIndex === index ? 'opacity-50' : ''
          }`}
        >
          <span
            title="Drag to reorder"
            aria-label="Drag to reorder"
            className="cursor-grab select-none px-0.5 text-muted hover:text-text active:cursor-grabbing"
          >
            ⠿
          </span>
          <span className="w-16 shrink-0 font-mono text-[10px] text-indigo">{step.type}</span>
          {step.type === 'replace' && (
            <>
              <input aria-label={t.tfFind} className={`${inputCls} w-24`} placeholder={t.tfFind}
                value={step.find} onChange={(e) => patchStep(index, { ...step, find: e.target.value })} />
              <input aria-label={t.tfReplaceWith} className={`${inputCls} w-24`} placeholder={t.tfReplaceWith}
                value={step.replace} onChange={(e) => patchStep(index, { ...step, replace: e.target.value })} />
            </>
          )}
          {step.type === 'pad' && (
            <>
              <input aria-label={t.tfLength} type="number" min={1} className={`${inputCls} w-16`} placeholder={t.tfLength}
                value={step.length}
                onChange={(e) => patchStep(index, { ...step, length: Math.max(1, Number(e.target.value) || 1) })} />
              <input aria-label={t.tfFill} className={`${inputCls} w-14`} placeholder={t.tfFill}
                value={step.fill} onChange={(e) => patchStep(index, { ...step, fill: e.target.value })} />
              <select aria-label={t.tfSide} className={`${inputCls} w-20`} value={step.side ?? 'left'}
                onChange={(e) => patchStep(index, { ...step, side: e.target.value as 'left' | 'right' })}>
                <option value="left">{t.tfLeft}</option>
                <option value="right">{t.tfRight}</option>
              </select>
            </>
          )}
          {step.type === 'substr' && (
            <>
              <input aria-label={t.tfStart} type="number" min={0} className={`${inputCls} w-20`} placeholder={t.tfStart}
                value={step.start}
                onChange={(e) => patchStep(index, { ...step, start: Math.max(0, Number(e.target.value) || 0) })} />
              <input aria-label={t.tfLength} type="number" min={0} className={`${inputCls} w-20`} placeholder={t.tfLength}
                value={step.length ?? ''}
                onChange={(e) => {
                  const raw = e.target.value;
                  patchStep(index, raw === '' ? { type: 'substr', start: step.start } : { ...step, length: Math.max(0, Number(raw) || 0) });
                }} />
            </>
          )}
          {(step.type === 'prefix' || step.type === 'suffix') && (
            <input aria-label={t.tfText} className={`${inputCls} w-32`} placeholder={t.tfText}
              value={step.text} onChange={(e) => patchStep(index, { ...step, text: e.target.value })} />
          )}
          <span className="flex-1" />
          <button type="button" disabled={index === 0}
            onClick={() => onChange(moveTransformStep(steps, index, index - 1))}
            aria-label="Move transform up" title="Move up"
            className="rounded p-1 text-muted hover:text-text disabled:opacity-30">
            <ArrowUpIcon className="w-3 h-3" />
          </button>
          <button type="button" disabled={index === steps.length - 1}
            onClick={() => onChange(moveTransformStep(steps, index, index + 1))}
            aria-label="Move transform down" title="Move down"
            className="rounded p-1 text-muted hover:text-text disabled:opacity-30">
            <ArrowDownIcon className="w-3 h-3" />
          </button>
          <button type="button" onClick={() => onChange(steps.filter((_, i) => i !== index))} aria-label={t.remove} title={t.remove}
            className="rounded p-1 text-muted hover:text-amber-500">
            <TrashIcon className="w-3 h-3" />
          </button>
        </div>
      ))}
      {steps.length === 0 && (
        <span className="text-[10px] text-muted">{t.formulaFallback}</span>
      )}
    </div>
  );
}

