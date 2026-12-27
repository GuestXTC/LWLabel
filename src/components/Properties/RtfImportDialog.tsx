import { useMemo, useRef, useState } from 'react';
import { DialogShell } from '../ui/DialogShell';
import { useLabelStore } from '../../store/labelStore';
import { textToolsStrings } from '../../locales/textToolsStrings';
import { parseRtf, type RtfImportResult } from '@lwlabel/core/lib/rtfImport';
import { effectiveDpmm } from '@lwlabel/core/types/LabelConfig';

interface Props {
  onImport: (result: RtfImportResult) => void;
  onClose: () => void;
}

/** RTF import (#75): paste RTF source or pick an .rtf file, preview the run
 *  count, then hand the parsed runs to the rich-text properties panel. */
export function RtfImportDialog({ onImport, onClose }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const label = useLabelStore((s) => s.label);
  const t = useMemo(() => textToolsStrings(locale), [locale]);
  const [src, setSrc] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);

  const dotsPerPoint = useMemo(() => {
    const dpmm = effectiveDpmm(label);
    return dpmm * 0.3527777778; // 1 pt = 0.35278 mm
  }, [label]);

  const parsed = useMemo<RtfImportResult | null>(() => {
    const text = src.trim();
    if (!text) return null;
    try {
      return parseRtf(src, { dotsPerPoint });
    } catch {
      return null;
    }
  }, [src, dotsPerPoint]);

  const canImport = !!parsed && parsed.runs.length > 0 && parsed.text.trim().length > 0;

  const pickFile = async (file: File | undefined | null) => {
    if (!file) return;
    const text = await file.text();
    setSrc(text);
  };

  return (
    <DialogShell
      onClose={onClose}
      labelledBy="rtf-title"
      describedBy="rtf-hint"
      portal
      boxClassName="flex w-[560px] max-w-[96vw] max-h-[86vh] flex-col gap-2 rounded border border-border bg-surface p-3 text-text shadow-lg"
    >
      <div className="flex items-center justify-between gap-2">
        <h2 id="rtf-title" className="text-sm font-semibold">
          {t.rtfTitle}
        </h2>
        <button type="button" className="rounded border border-border bg-surface-2 px-2 py-0.5 text-[11px]" onClick={onClose}>
          {t.rtfCancel}
        </button>
      </div>
      <p id="rtf-hint" className="text-[11px] leading-snug text-muted">
        {t.rtfHint}
      </p>
      <textarea
        className="h-40 w-full resize-none rounded border border-border bg-surface-2 p-2 font-mono text-[11px] text-text"
        placeholder={t.rtfPlaceholder}
        value={src}
        onChange={(e) => setSrc(e.target.value)}
      />
      <div className="flex items-center gap-2">
        <input
          ref={fileRef}
          type="file"
          accept=".rtf,text/rtf,application/rtf,text/plain"
          className="hidden"
          onChange={(e) => {
            void pickFile(e.target.files?.[0]);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="rounded border border-border bg-surface-2 px-2 py-1 text-[11px]"
          onClick={() => fileRef.current?.click()}
        >
          {t.rtfChooseFile}
        </button>
        <span className="flex-1 text-[11px] text-muted">
          {src.trim() && !canImport ? t.rtfEmpty : canImport && parsed ? t.rtfPreview.replace('{runs}', String(parsed.runs.length)).replace('{size}', String(Math.round(parsed.baseFontHeight))) : ''}
        </span>
        <button
          type="button"
          disabled={!canImport}
          className="rounded bg-accent px-3 py-1 text-[11px] font-medium text-bg disabled:opacity-40"
          onClick={() => {
            if (!parsed) return;
            onImport(parsed);
            onClose();
          }}
        >
          {t.rtfImport}
        </button>
      </div>
      {parsed && parsed.runs.length > 0 && (
        <div className="max-h-28 overflow-y-auto rounded border border-border bg-surface-2 p-2 text-[11px] leading-snug text-text">
          {parsed.runs.map((r) => (
            <span
              key={r.id}
              style={{
                fontWeight: r.bold ? 700 : 400,
                fontStyle: r.italic ? 'italic' : 'normal',
                textDecoration: r.underline ? 'underline' : undefined,
                color: r.color ?? undefined,
                verticalAlign: r.script === 'super' ? 'super' : r.script === 'sub' ? 'sub' : undefined,
              }}
            >
              {r.text}
            </span>
          ))}
        </div>
      )}
      {parsed && parsed.warnings.length > 0 && (
        <div className="max-h-20 overflow-y-auto text-[10px] leading-snug text-muted">
          {parsed.warnings.map((w, i) => (
            <div key={i}>• {w}</div>
          ))}
        </div>
      )}
    </DialogShell>
  );
}