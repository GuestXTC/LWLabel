import { useMemo, useState } from 'react';
import { DialogShell } from '../ui/DialogShell';
import { useLabelStore } from '../../store/labelStore';
import { textToolsStrings } from '../../locales/textToolsStrings';
import {
  collectUsedFonts,
  fontSubstitutionPatch,
  fontTargetFromKey,
  type FontObjectLike,
} from '@lwlabel/core/lib/fontSubstitution';
import { getAvailableFontIds } from '@lwlabel/core/lib/customFonts';
import { inputCls, buttonCls } from '../ui/formStyles';

interface LObj extends FontObjectLike {
  locked?: boolean;
  children?: LObj[];
}

function flattenLeaves(nodes: readonly LObj[], inheritedLocked = false): LObj[] {
  const out: LObj[] = [];
  for (const n of nodes) {
    const locked = inheritedLocked || !!n.locked;
    if (Array.isArray(n.children)) out.push(...flattenLeaves(n.children, locked));
    else if (!locked) out.push(n);
  }
  return out;
}

interface Props {
  onClose: () => void;
}

/** Font substitution table (#79): list every font used across the label's
 *  pages, pick a replacement per row, apply in one batch (one undo step). */
export function FontSubstitutionDialog({ onClose }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const label = useLabelStore((s) => s.label);
  const pages = useLabelStore((s) => s.pages);
  const updateObjects = useLabelStore((s) => s.updateObjects);
  const t = useMemo(() => textToolsStrings(locale), [locale]);
  const [targets, setTargets] = useState<Record<string, string>>({});
  const [status, setStatus] = useState('');

  const leaves = useMemo<LObj[]>(() => {
    const all: LObj[] = [];
    for (const page of pages) all.push(...flattenLeaves(page.objects as unknown as LObj[]));
    return all;
  }, [pages]);

  const used = useMemo(() => collectUsedFonts(leaves as unknown as FontObjectLike[]), [leaves]);

  const targetOptions = useMemo(() => {
    const opts = getAvailableFontIds(label).map((o) => ({
      value: `id:${o.id}`,
      label: `${o.id} · ${o.path || o.previewFontName || (o.builtin ? 'ZPL' : o.id)}`,
    }));
    for (const u of used) {
      if (!opts.some((o) => o.value === u.key)) opts.push({ value: u.key, label: `${u.key} (${u.label})` });
    }
    return opts;
  }, [label, used]);

  const apply = () => {
    const updates: { id: string; changes: { props: Record<string, unknown> } }[] = [];
    for (const [fromKey, targetKey] of Object.entries(targets)) {
      if (!targetKey || targetKey === fromKey) continue;
      const to = fontTargetFromKey(targetKey);
      for (const obj of leaves) {
        const patch = fontSubstitutionPatch(obj, fromKey, to);
        if (patch) updates.push({ id: obj.id, changes: { props: patch as Record<string, unknown> } });
      }
    }
    if (updates.length === 0) {
      setStatus(t.fontSubNoChange);
      return;
    }
    updateObjects(updates);
    setTargets({});
    setStatus(t.fontSubDone.replace('{n}', String(updates.length)));
  };

  return (
    <DialogShell
      onClose={onClose}
      labelledBy="fontsub-title"
      describedBy="fontsub-hint"
      portal
      boxClassName="flex w-[520px] max-w-[96vw] max-h-[86vh] flex-col gap-2 rounded border border-border bg-surface p-3 text-text shadow-lg"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="fontsub-title" className="text-sm font-semibold">
          {t.fontSubTitle}
        </h2>
        <button type="button" className="rounded border border-border bg-surface-2 px-2 py-0.5 text-[11px]" onClick={onClose}>
          {t.fontSubClose}
        </button>
      </div>
      <p id="fontsub-hint" className="text-[11px] leading-snug text-muted">
        {t.fontSubHint}
      </p>
      {used.length === 0 ? (
        <p className="py-4 text-center text-[11px] text-muted">{t.fontSubEmpty}</p>
      ) : (
        <div className="flex max-h-[46vh] flex-col gap-1.5 overflow-y-auto pr-1">
          {used.map((u) => (
            <div key={u.key} className="grid grid-cols-[1fr_auto_1fr] items-center gap-2 rounded border border-border bg-surface-2 p-1.5">
              <span className="truncate text-[11px] text-text" title={u.key}>
                {u.label}
              </span>
              <span className="text-[10px] text-muted">{t.fontSubCount.replace('{n}', String(u.count))}</span>
              <select
                className={inputCls}
                aria-label={t.fontSubReplaceWith}
                value={targets[u.key] ?? ''}
                onChange={(e) => setTargets((prev) => ({ ...prev, [u.key]: e.target.value }))}
              >
                <option value="">{t.fontSubKeep}</option>
                {targetOptions.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </select>
            </div>
          ))}
        </div>
      )}
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] text-muted">{status}</span>
        <div className="flex items-center gap-2">
          <button type="button" className={buttonCls} onClick={onClose}>
            {t.fontSubClose}
          </button>
          <button
            type="button"
            className="rounded bg-accent px-3 py-1 text-[11px] font-medium text-bg disabled:opacity-40"
            disabled={used.length === 0}
            onClick={apply}
          >
            {t.fontSubApply}
          </button>
        </div>
      </div>
    </DialogShell>
  );
}