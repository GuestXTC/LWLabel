import { useState } from 'react';
import { XMarkIcon, ArrowPathIcon } from '@heroicons/react/16/solid';
import type { TransformStep } from '@lwlabel/core/types/Transform';
import {
  previewTransformPipeline,
  validateTransformSteps,
} from '@lwlabel/core/lib/transforms';
import { useLabelStore } from '../../store/labelStore';
import { DialogShell } from '../ui/DialogShell';
import { inputCls, primaryButtonCls } from '../ui/formStyles';
import { variableDetailStrings } from '../../locales/variableDetailStrings';
import { TransformPipelineEditor } from './TransformPipelineEditor';

interface Props {
  variableName: string;
  initialSteps: readonly TransformStep[];
  initialSample: string;
  onSave: (steps: TransformStep[]) => void;
  onClose: () => void;
}

export function TransformDialog({ variableName, initialSteps, initialSample, onSave, onClose }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const t = variableDetailStrings(locale);
  const [steps, setSteps] = useState<TransformStep[]>(() => initialSteps.map((s) => ({ ...s })));
  const [sample, setSample] = useState(initialSample);

  const staticError = validateTransformSteps(steps);
  const preview = previewTransformPipeline(sample, steps);
  const runtimeError = preview.find((p) => p.error)?.error ?? null;
  const saveBlocked = staticError !== null || runtimeError !== null;
  const lastPreview = preview[preview.length - 1];
  const finalValue = lastPreview ? lastPreview.after : sample;

  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy="transform-dialog-title"
      describedBy="transform-dialog-hint"
      boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[760px] max-w-[96vw] max-h-[92vh] overflow-hidden"
    >
      <div className="flex items-start justify-between gap-4 border-b border-border px-5 py-3.5 shrink-0">
        <div className="min-w-0">
          <h2 id="transform-dialog-title" className="truncate text-[15px] font-semibold text-text">
            {t.transformsDialogTitle} · <span className="font-mono text-accent">{variableName}</span>
          </h2>
          <p id="transform-dialog-hint" className="mt-1 text-[11px] leading-snug text-muted">
            {t.transformsDialogHint}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.cancel}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto px-5 py-4">
        <TransformPipelineEditor
          steps={steps}
          onChange={setSteps}
          t={t}
          afterValues={preview.map((p) => p.after)}
          errors={preview.map((p) => p.error ?? null)}
        />

        <div className="rounded-lg border border-border bg-surface-2/40 p-3">
          <div className="mb-1.5 flex flex-wrap items-center gap-2">
            <label htmlFor="transform-sample-input" className="text-[11px] font-medium text-text">
              {t.transformsSample}
            </label>
            <span className="flex-1" />
            {initialSample !== sample && (
              <button
                type="button"
                onClick={() => setSample(initialSample)}
                className="inline-flex items-center gap-1 rounded border border-border px-1.5 py-0.5 text-[10px] text-muted hover:text-text"
              >
                <ArrowPathIcon className="w-3 h-3" />{t.transformsSampleFromValue}
              </button>
            )}
          </div>
          <input
            id="transform-sample-input"
            className={`${inputCls} font-mono`}
            value={sample}
            spellCheck={false}
            onChange={(e) => setSample(e.target.value)}
          />
          <div className="mt-2 flex items-center gap-2 rounded border border-border/70 bg-surface px-2.5 py-2">
            <span className="text-[11px] text-muted">{t.transformsResult}：</span>
            <span className="min-w-0 flex-1 break-all font-mono text-xs font-medium text-text" data-testid="transform-final-result">
              {finalValue === '' ? '∅' : finalValue}
            </span>
          </div>
          {staticError && (
            <div className="mt-2 text-[11px] text-amber-600 dark:text-amber-400" role="alert">
              {staticError}
            </div>
          )}
          {runtimeError && !staticError && (
            <div className="mt-2 text-[11px] text-amber-600 dark:text-amber-400" role="alert">
              {runtimeError}
            </div>
          )}
        </div>

        <div className="rounded-lg border border-border/70 p-3">
          <div className="mb-1.5 text-[10px] font-medium uppercase tracking-wider text-muted">
            {t.transformsPreviewTitle}
          </div>
          {steps.length === 0 ? (
            <div className="text-[11px] text-muted">{t.transformsAddFirst}</div>
          ) : (
            <div className="flex flex-col gap-1 font-mono text-[11px]">
              <div className="flex items-center gap-2 text-muted">
                <span className="w-10 shrink-0 text-[10px] uppercase">{t.transformsSample}</span>
                <span className="min-w-0 break-all text-text">{sample === '' ? '∅' : sample}</span>
              </div>
              {preview.map((p) => (
                <div key={p.stepIndex} className={`flex items-start gap-2 ${p.error ? 'text-amber-600 dark:text-amber-400' : ''}`}>
                  <span className="w-10 shrink-0 text-[10px] text-muted">#{p.stepIndex + 1}</span>
                  <span className="w-4 shrink-0 text-muted">↳</span>
                  <span className="min-w-0 flex-1 break-all text-text">
                    {p.after === '' ? '∅' : p.after}
                    {p.error && <span className="ml-2 font-sans">({p.error})</span>}
                  </span>
                  {p.changed && !p.error && <span className="shrink-0 text-[9px] text-accent">changed</span>}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="flex shrink-0 items-center justify-end gap-2 border-t border-border px-5 py-3">
        {saveBlocked && (
          <span className="mr-auto text-[11px] text-amber-600 dark:text-amber-400">{t.transformsInvalid}</span>
        )}
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted hover:text-text"
        >
          {t.cancel}
        </button>
        <button
          type="button"
          disabled={saveBlocked}
          onClick={() => onSave(steps)}
          className={`${primaryButtonCls} disabled:cursor-not-allowed disabled:opacity-40`}
        >
          {t.save}
        </button>
      </div>
    </DialogShell>
  );
}