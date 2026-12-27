import { useState } from 'react';
import {
  ArrowDownIcon,
  ArrowUpIcon,
  PlusIcon,
  TrashIcon,
  XMarkIcon,
} from '@heroicons/react/16/solid';
import type { CompositeSegment } from '@lwlabel/core/types/Variable';
import { renderComposite } from '@lwlabel/core/lib/compositeTemplate';
import { previewTransformPipeline } from '@lwlabel/core/lib/transforms';
import { useLabelStore } from '../../store/labelStore';
import { DialogShell } from '../ui/DialogShell';
import { inputCls, primaryButtonCls } from '../ui/formStyles';
import { variableDetailStrings } from '../../locales/variableDetailStrings';
import { TransformPipelineEditor } from './TransformPipelineEditor';

type Seg = CompositeSegment;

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
                <TransformPipelineEditor
                  steps={segment.transforms ?? []}
                  t={t}
                  compact
                  afterValues={previewTransformPipeline(
                    previewValues[segment.variableName] ?? '',
                    segment.transforms ?? [],
                  ).map((p) => p.after)}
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


