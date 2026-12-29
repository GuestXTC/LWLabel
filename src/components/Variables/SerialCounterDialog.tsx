import { useState } from 'react';
import { ArrowPathIcon, XMarkIcon } from '@heroicons/react/16/solid';
import type { SerialMode } from '@lwlabel/core/registry/serialField';
import type { LabelObject } from '@lwlabel/core/types/Group';
import { useLabelStore } from '../../store/labelStore';
import { DialogShell } from '../ui/DialogShell';
import { ConfirmDialog } from '../ui/ConfirmDialog';
import { inputCls } from '../ui/formStyles';
import { serialCounterStrings } from '../../locales/serialCounterStrings';
import { nextSerialPreviews, serialFieldsOfObjects } from '../../lib/serialPrint';

interface CounterRow {
  id: string;
  name: string;
  page: number;
  seed: string;
  serial: SerialMode;
}

function collectNames(objects: readonly LabelObject[], map: Map<string, string>): void {
  for (const obj of objects) {
    if (obj.type === 'group') {
      if (obj.name) map.set(obj.id, obj.name);
      collectNames(obj.children, map);
      continue;
    }
    map.set(obj.id, obj.name || obj.type);
  }
}

/**
 * Global serial counter manager: one list of every serial field in the current
 * label across pages, with its persisted last-printed value, the next value the
 * schedule will print, and per-field / batch reset plus manual baseline entry.
 */
export function SerialCounterDialog({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const pages = useLabelStore((s) => s.pages);
  const counters = useLabelStore((s) => s.label.serialCounters);
  const resetStates = useLabelStore((s) => s.label.serialResetState);
  const commitSerialCounters = useLabelStore((s) => s.commitSerialCounters);
  const resetSerialCounter = useLabelStore((s) => s.resetSerialCounter);
  const resetSerialCounters = useLabelStore((s) => s.resetSerialCounters);
  const t = serialCounterStrings(locale);
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [confirmResetAll, setConfirmResetAll] = useState(false);

  const names = new Map<string, string>();
  const rows: CounterRow[] = [];
  pages.forEach((page, index) => {
    collectNames(page.objects, names);
    for (const field of serialFieldsOfObjects(page.objects)) {
      rows.push({
        id: field.id,
        name: names.get(field.id) || field.id,
        page: index + 1,
        seed: field.seed,
        serial: field.serial,
      });
    }
  });

  const activeIds = rows
    .filter((r) => (counters && r.id in counters) || (resetStates && r.id in resetStates))
    .map((r) => r.id);

  const nextValueOf = (row: CounterRow): string => {
    if (row.serial.schedule?.enabled === true) {
      return nextSerialPreviews([{ id: row.id, seed: row.seed, serial: row.serial }], counters, resetStates)[0]?.next ?? '';
    }
    return row.seed;
  };

  const applyBaseline = (row: CounterRow) => {
    const raw = (drafts[row.id] ?? (counters?.[row.id] !== undefined ? String(counters[row.id]) : '')).trim();
    const parsed = Number(raw);
    if (raw === '' || !Number.isInteger(parsed) || parsed < 0 || !Number.isFinite(parsed)) {
      setErrors((prev) => ({ ...prev, [row.id]: t.invalidValue }));
      return;
    }
    setErrors((prev) => {
      const { [row.id]: _drop, ...rest } = prev;
      void _drop;
      return rest;
    });
    commitSerialCounters({ [row.id]: parsed });
    setDrafts((prev) => {
      const { [row.id]: _drop, ...rest } = prev;
      void _drop;
      return rest;
    });
  };

  const resetOne = (row: CounterRow) => {
    resetSerialCounter(row.id);
    setDrafts((prev) => {
      const { [row.id]: _drop, ...rest } = prev;
      void _drop;
      return rest;
    });
    setErrors((prev) => {
      const { [row.id]: _drop, ...rest } = prev;
      void _drop;
      return rest;
    });
  };

  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy="serial-counters-title"
      describedBy="serial-counters-hint"
      boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[720px] max-w-[96vw] max-h-[86vh] overflow-hidden"
    >
      <div className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-border shrink-0">
        <div>
          <div className="flex items-baseline gap-2">
            <h2 id="serial-counters-title" className="text-[15px] font-semibold text-text">
              {t.title}
            </h2>
            {activeIds.length > 0 && (
              <span className="text-[11px] text-muted">
                {t.activeCount.replace('{n}', String(activeIds.length))}
              </span>
            )}
          </div>
          <p id="serial-counters-hint" className="mt-1 text-[11px] leading-snug text-muted">
            {t.hint}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-1">
          {activeIds.length > 0 && (
            <button
              type="button"
              onClick={() => setConfirmResetAll(true)}
              className="flex items-center gap-1.5 rounded-lg border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-2"
            >
              <ArrowPathIcon className="w-3.5 h-3.5" />
              {t.resetAll}
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={t.close}
            className="flex h-8 w-8 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
          >
            <XMarkIcon className="w-4 h-4" />
          </button>
        </div>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4">
        {rows.length === 0 ? (
          <p className="rounded-lg border border-border bg-surface-2 px-3 py-2.5 text-xs text-muted">{t.empty}</p>
        ) : (
          <div className="flex flex-col gap-2.5">
            {rows.map((row) => {
              const current = counters?.[row.id];
              const next = nextValueOf(row);
              const draft =
                drafts[row.id] ?? (current !== undefined ? String(current) : '');
              return (
                <div
                  key={row.id}
                  className="rounded-lg border border-border bg-surface-2/40 px-3.5 py-3 flex flex-col gap-2"
                  data-serial-counter={row.id}
                >
                  <div className="flex items-baseline justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-text">{row.name}</p>
                      <p className="mt-0.5 truncate font-mono text-[10px] text-muted">
                        {row.seed || '—'} · {t.page.replace('{n}', String(row.page))}
                      </p>
                    </div>
                    <div className="shrink-0 text-right">
                      <p className="text-[10px] uppercase tracking-wider text-muted">{t.next}</p>
                      <p className="font-mono text-xs text-text">{next || '—'}</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    <label className="flex items-center gap-1.5">
                      <span className="text-[10px] uppercase tracking-wider text-muted">{t.current}</span>
                      <input
                        aria-label={`${t.current} ${row.name}`}
                        type="number"
                        step={1}
                        className={`${inputCls} w-32`}
                        placeholder={t.none}
                        value={draft}
                        onChange={(e) => {
                          const value = e.target.value;
                          setDrafts((prev) => ({ ...prev, [row.id]: value }));
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            applyBaseline(row);
                          }
                        }}
                      />
                    </label>
                    <button
                      type="button"
                      onClick={() => applyBaseline(row)}
                      className="rounded border border-border px-2.5 py-1.5 text-[11px] text-text hover:bg-surface-2"
                    >
                      {t.set}
                    </button>
                    <div className="flex-1" />
                    {(current !== undefined || resetStates?.[row.id] !== undefined) && (
                      <button
                        type="button"
                        onClick={() => resetOne(row)}
                        aria-label={`${t.reset} ${row.name}`}
                        className="rounded border border-border px-2.5 py-1.5 text-[11px] text-muted hover:bg-surface-2 hover:text-text"
                      >
                        {t.reset}
                      </button>
                    )}
                  </div>
                  {errors[row.id] && <p className="text-[11px] text-amber-500">{errors[row.id]}</p>}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {confirmResetAll && (
        <ConfirmDialog
          message={t.resetAllConfirm}
          confirmLabel={t.resetAll}
          cancelLabel={t.cancel}
          destructive
          onConfirm={() => {
            resetSerialCounters(rows.map((row) => row.id));
            setDrafts({});
            setErrors({});
            setConfirmResetAll(false);
          }}
          onCancel={() => setConfirmResetAll(false)}
        />
      )}
    </DialogShell>
  );
}