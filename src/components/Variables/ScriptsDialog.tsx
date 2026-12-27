import { useMemo, useState } from 'react';
import { XMarkIcon, PlayIcon } from '@heroicons/react/16/solid';
import type { DocumentScripts } from '@lwlabel/core/types/LabelConfig';
import {
  checkScriptSyntax,
  runScript,
  VB_MIGRATION_EXAMPLES,
  type ScriptHookName,
  type ScriptRunResult,
} from '@lwlabel/core/lib/scriptEngine';
import { useLabelStore } from '../../store/labelStore';
import { DialogShell } from '../ui/DialogShell';
import { inputCls, primaryButtonCls } from '../ui/formStyles';
import { variableDetailStrings } from '../../locales/variableDetailStrings';

type HookKey = ScriptHookName;

const HOOKS: { key: HookKey; labelKey: 'scriptOnRecord' | 'scriptOnProcess' | 'scriptOnPostPrint' }[] = [
  { key: 'onRecord', labelKey: 'scriptOnRecord' },
  { key: 'onProcess', labelKey: 'scriptOnProcess' },
  { key: 'onPostPrint', labelKey: 'scriptOnPostPrint' },
];

interface Props {
  initialScripts: DocumentScripts | undefined;
  sampleRecord: Record<string, string>;
  sampleVariables: Record<string, string>;
  onSave: (scripts: DocumentScripts | undefined) => void;
  onClose: () => void;
}

function parseSampleObject(text: string): { ok: true; value: Record<string, string> } | { ok: false; error: string } {
  try {
    const parsed = JSON.parse(text || '{}') as unknown;
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
      return { ok: false, error: '需要一个 JSON 对象，例如 {"字段":"值"}' };
    }
    const value: Record<string, string> = {};
    for (const [k, v] of Object.entries(parsed as Record<string, unknown>)) {
      value[k] = v === null || v === undefined ? '' : typeof v === 'string' ? v : String(v);
    }
    return { ok: true, value };
  } catch (err) {
    return { ok: false, error: err instanceof Error ? err.message : String(err) };
  }
}

export function ScriptsDialog({ initialScripts, sampleRecord, sampleVariables, onSave, onClose }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const t = variableDetailStrings(locale);
  const [scripts, setScripts] = useState<DocumentScripts>({ ...(initialScripts ?? {}) });
  const [active, setActive] = useState<HookKey>('onRecord');
  const [recordText, setRecordText] = useState(() => JSON.stringify(sampleRecord, null, 2));
  const [variablesText, setVariablesText] = useState(() => JSON.stringify(sampleVariables, null, 2));
  const [sampleIndex, setSampleIndex] = useState('0');
  const [run, setRun] = useState<ScriptRunResult | null>(null);
  const [parseError, setParseError] = useState<string | null>(null);

  const code = scripts[active] ?? '';
  const syntaxError = useMemo(() => (code.trim() ? checkScriptSyntax(code) : null), [code]);
  const save = () => {
    const next: DocumentScripts = {};
    for (const { key } of HOOKS) {
      const value = (scripts[key] ?? '').trim();
      if (value) next[key] = value;
    }
    onSave(Object.keys(next).length > 0 ? next : undefined);
  };

  const execute = () => {
    setParseError(null);
    if (!code.trim()) {
      setRun(null);
      return;
    }
    const rec = parseSampleObject(recordText);
    if (!rec.ok) {
      setParseError(rec.error);
      return;
    }
    const vars = parseSampleObject(variablesText);
    if (!vars.ok) {
      setParseError(vars.error);
      return;
    }
    const index = Math.max(0, Math.trunc(Number(sampleIndex) || 0));
    setRun(runScript(code, { record: rec.value, variables: vars.value, index }, { event: active, handler: active }));
  };

  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy="scripts-dialog-title"
      describedBy="scripts-dialog-hint"
      boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[820px] max-w-[96vw] max-h-[92vh] overflow-hidden"
    >
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-3.5">
        <div className="min-w-0">
          <h2 id="scripts-dialog-title" className="text-[15px] font-semibold text-text">{t.scriptsDialogTitle}</h2>
          <p id="scripts-dialog-hint" className="mt-1 text-[11px] leading-snug text-muted">{t.scriptsDialogHint}</p>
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
        <div className="flex flex-wrap gap-1.5">
          {HOOKS.map(({ key, labelKey }) => (
            <button
              key={key}
              type="button"
              onClick={() => { setActive(key); setRun(null); }}
              className={`rounded-lg border px-2.5 py-1.5 font-mono text-[11px] ${
                active === key
                  ? 'border-accent bg-accent/10 text-accent'
                  : 'border-border text-muted hover:bg-surface-2 hover:text-text'
              }`}
            >
              {t[labelKey]}
              {(scripts[key] ?? '').trim() && <span className="ml-1.5 inline-block h-1.5 w-1.5 rounded-full bg-emerald-500 align-middle" />}
            </button>
          ))}
        </div>

        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <span className="font-mono text-[11px] font-medium text-text">{active}</span>
            <span className="text-[10px] text-muted">{t.scriptNoScript}</span>
            <span className="flex-1" />
            {code.trim() && (
              syntaxError ? (
                <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-[10px] text-amber-600 dark:text-amber-400" role="alert">
                  {t.scriptErrorAt.replace('{line}', String(syntaxError.line)).replace('{message}', syntaxError.message)}
                </span>
              ) : (
                <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-[10px] text-emerald-600 dark:text-emerald-400">✓</span>
              )
            )}
          </div>
          <textarea
            aria-label={active}
            className={`${inputCls} min-h-[170px] w-full resize-y font-mono text-xs leading-relaxed`}
            spellCheck={false}
            value={code}
            placeholder={'// record / variables / index / log(...)\n// e.g. record.code = record.code.toUpperCase()'}
            onChange={(e) => setScripts((prev) => ({ ...prev, [active]: e.target.value }))}
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div className="flex flex-col gap-1">
            <label htmlFor="script-sample-record" className="text-[10px] font-medium uppercase tracking-wider text-muted">
              {t.scriptSampleRecord}
            </label>
            <textarea
              id="script-sample-record"
              className={`${inputCls} min-h-[88px] w-full resize-y font-mono text-[11px] leading-snug`}
              spellCheck={false}
              value={recordText}
              onChange={(e) => setRecordText(e.target.value)}
            />
          </div>
          <div className="flex flex-col gap-1">
            <label htmlFor="script-sample-variables" className="text-[10px] font-medium uppercase tracking-wider text-muted">
              {t.scriptSampleVariables}
            </label>
            <textarea
              id="script-sample-variables"
              className={`${inputCls} min-h-[88px] w-full resize-y font-mono text-[11px] leading-snug`}
              spellCheck={false}
              value={variablesText}
              onChange={(e) => setVariablesText(e.target.value)}
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-[11px] text-muted">
            {t.scriptSampleIndex}
            <input
              type="number"
              min={0}
              className={`${inputCls} w-20`}
              value={sampleIndex}
              onChange={(e) => setSampleIndex(e.target.value)}
            />
          </label>
          <span className="flex-1" />
          <button
            type="button"
            onClick={execute}
            className="inline-flex items-center gap-1.5 rounded-lg border border-accent px-3 py-1.5 text-xs font-medium text-accent hover:bg-accent/10"
          >
            <PlayIcon className="w-3.5 h-3.5" />{t.scriptRun}
          </button>
        </div>

        {(parseError || run) && (
          <div className="rounded-lg border border-border bg-surface-2/40 p-3 text-[11px]">
            <div className="mb-1.5 flex flex-wrap items-center gap-2">
              <span className="text-[10px] font-medium uppercase tracking-wider text-muted">{t.scriptOutput}</span>
              {parseError ? (
                <span className="text-amber-600 dark:text-amber-400" role="alert">{parseError}</span>
              ) : run?.ok ? (
                <>
                  <span className="rounded bg-emerald-500/10 px-1.5 py-0.5 text-emerald-600 dark:text-emerald-400">
                    {t.scriptOk.replace('{ms}', String(run.elapsedMs))}
                  </span>
                  {run.vbMode && (
                    <span className="rounded bg-indigo-500/10 px-1.5 py-0.5 text-indigo-600 dark:text-indigo-400">{t.scriptVbMode}</span>
                  )}
                </>
              ) : (
                <span className="rounded bg-amber-500/10 px-1.5 py-0.5 text-amber-600 dark:text-amber-400" role="alert">
                  {t.scriptErrorAt.replace('{line}', String(run?.error?.line ?? 1)).replace('{message}', run?.error?.message ?? '')}
                </span>
              )}
            </div>
            {run && (
              <div className="flex flex-col gap-2">
                {run.output !== undefined && (
                  <div>
                    <span className="text-muted">return：</span>
                    <span className="break-all font-mono text-text">{typeof run.output === 'string' ? run.output : JSON.stringify(run.output)}</span>
                  </div>
                )}
                {run.record && (
                  <div>
                    <div className="mb-0.5 text-[10px] text-muted">{t.scriptRecordAfter}</div>
                    <pre className="max-h-36 overflow-auto rounded border border-border/70 bg-surface p-2 font-mono text-[11px] text-text">{JSON.stringify(run.record, null, 2)}</pre>
                  </div>
                )}
                {run.variables && (
                  <div>
                    <div className="mb-0.5 text-[10px] text-muted">{t.scriptVariablesAfter}</div>
                    <pre className="max-h-36 overflow-auto rounded border border-border/70 bg-surface p-2 font-mono text-[11px] text-text">{JSON.stringify(run.variables, null, 2)}</pre>
                  </div>
                )}
                {run.logs.length > 0 && (
                  <div>
                    <div className="mb-0.5 text-[10px] text-muted">{t.scriptLogs}</div>
                    <pre className="max-h-28 overflow-auto rounded border border-border/70 bg-surface p-2 font-mono text-[11px] text-text">{run.logs.join('\n')}</pre>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        <details className="rounded-lg border border-border/70 p-2.5 text-[11px]">
          <summary className="cursor-pointer select-none text-muted hover:text-text">{t.scriptMigration}</summary>
          <div className="mt-2 grid gap-1.5 sm:grid-cols-2">
            {VB_MIGRATION_EXAMPLES.map((ex, i) => (
              <div key={i} className="rounded border border-border/60 bg-surface-2/40 p-2">
                <div className="mb-1 text-[10px] text-muted">{ex.note}</div>
                <pre className="whitespace-pre-wrap font-mono text-[10px] text-text">{ex.vb}</pre>
                <div className="my-1 text-center text-[9px] text-muted">↓</div>
                <pre className="whitespace-pre-wrap font-mono text-[10px] text-accent">{ex.js}</pre>
              </div>
            ))}
          </div>
        </details>
      </div>

      <div className="flex shrink-0 justify-end gap-2 border-t border-border px-5 py-3">
        <button
          type="button"
          onClick={onClose}
          className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted hover:text-text"
        >
          {t.cancel}
        </button>
        <button type="button" onClick={save} className={primaryButtonCls}>{t.save}</button>
      </div>
    </DialogShell>
  );
}