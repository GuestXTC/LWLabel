import { useMemo, useRef, useState } from 'react';
import { ArrowUpTrayIcon, DocumentCheckIcon, ExclamationTriangleIcon, XMarkIcon } from '@heroicons/react/16/solid';
import { useLabelStore } from '../../store/labelStore';
import { DialogShell } from '../ui/DialogShell';
import { MigrationComparePanel } from '../Output/MigrationComparePanel';
import { openDocument } from '../../lib/documentTabs';
import { openLabelFileText } from '../../lib/openLabelFile';
import { previewMigration, type MigrationPreview } from '../../lib/migration/preview';
import { formatTemplate } from '../../lib/formatTemplate';
import { migrationStrings, unsupportedExternalMessage } from '../../locales/migrationStrings';

interface BatchItem {
  id: string;
  name: string;
  text: string;
  preview: MigrationPreview;
  readError?: boolean;
}

const MAX_SHOWN_OBJECTS = 24;
const ACCEPT = '.lw,.prn,.zpl,.json,.ddl,.xtc,.epl,.btxml,.xml,.btw,.nlbl';

function schematicOf(preview: MigrationPreview) {
  const labelW = Math.max(1, preview.widthMm * preview.dpmm);
  const labelH = Math.max(1, preview.heightMm * preview.dpmm);
  return { labelW, labelH };
}

function guidanceOf(preview: MigrationPreview, readError: boolean, locale: string) {
  const t = migrationStrings(locale);
  if (readError) return { title: t.readError, hint: t.badFile };
  switch (preview.blockCode) {
    case 'btw':
      return { title: t.btwTitle, hint: t.btwHint };
    case 'nlbl':
      return { title: t.nlblTitle, hint: t.nlblHint };
    case 'nicelabel-data':
      return {
        title: t.niceLabelDataTitle,
        hint: formatTemplate(t.niceLabelDataHint, { n: String(preview.blockVariables?.length ?? 0) }),
      };
    case 'nicelabel-template':
      return { title: t.niceLabelTemplateTitle, hint: t.niceLabelTemplateHint };
    case 'no-objects':
      return { title: t.statusBlocked, hint: t.noObjects };
    case 'unrecognized-xml':
      return { title: t.statusBlocked, hint: t.unrecognizedXml };
    default:
      return { title: t.statusBlocked, hint: t.badFile };
  }
}

function StatusBadge({ status }: { status: MigrationPreview['status'] }) {
  const locale = useLabelStore((s) => s.locale);
  const t = migrationStrings(locale);
  if (status === 'ready') {
    return (
      <span role="status" className="inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-emerald-500/10 px-2 py-0.5 text-[10px] text-emerald-600 dark:text-emerald-400">
        <DocumentCheckIcon className="h-3 w-3" />
        {t.statusReady}
      </span>
    );
  }
  if (status === 'review') {
    return (
      <span role="status" className="inline-flex items-center gap-1 rounded-full border border-amber-500/30 bg-amber-500/10 px-2 py-0.5 text-[10px] text-amber-600 dark:text-amber-400">
        <ExclamationTriangleIcon className="h-3 w-3" />
        {t.statusReview}
      </span>
    );
  }
  return (
    <span role="status" className="inline-flex items-center gap-1 rounded-full border border-red-500/30 bg-red-500/10 px-2 py-0.5 text-[10px] text-red-600 dark:text-red-400">
      <ExclamationTriangleIcon className="h-3 w-3" />
      {t.statusBlocked}
    </span>
  );
}

function PreviewCanvas({ preview, pageIndex }: { preview: MigrationPreview; pageIndex: number }) {
  const locale = useLabelStore((s) => s.locale);
  const t = migrationStrings(locale);
  const page = preview.pages[pageIndex];
  if (!page || page.objects.length === 0) {
    return <p className="text-[11px] text-muted">{t.previewEmpty}</p>;
  }
  const { labelW, labelH } = schematicOf(preview);
  const fontSize = Math.max(10, Math.min(36, labelH * 0.08));
  return (
    <svg
      viewBox={`0 0 ${labelW} ${labelH}`}
      role="img"
      aria-label={t.previewTitle}
      className="max-h-[220px] w-full rounded-md border border-border bg-white"
      preserveAspectRatio="xMidYMid meet"
    >
      <rect x={0} y={0} width={labelW} height={labelH} fill="#ffffff" />
      {page.objects.map((obj, i) => (
        <g key={`${obj.type}-${i}`}>
          <rect
            x={obj.x}
            y={obj.y}
            width={obj.width}
            height={obj.height}
            rx={Math.max(2, fontSize * 0.15)}
            fill="rgba(14,116,144,0.12)"
            stroke="rgba(14,116,144,0.75)"
            strokeWidth={Math.max(1, labelW / 900)}
          />
          <text
            x={obj.x + Math.max(4, fontSize * 0.25)}
            y={obj.y + Math.min(obj.height - 4, fontSize)}
            fontSize={fontSize}
            fill="#0e7490"
            fontFamily="monospace"
          >
            {obj.label.length > 18 ? `${obj.label.slice(0, 17)}…` : obj.label}
          </text>
        </g>
      ))}
    </svg>
  );
}

/**
 * Batch migration workspace: every dropped/selected file is parsed into a
 * side-effect-free preview (status, three-bucket report, schematic geometry)
 * before the operator decides to open it. Proprietary binaries are diagnosed
 * with export guidance rather than guessed.
 */
export function MigrationBatchDialog({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const t = migrationStrings(locale);
  const fileRef = useRef<HTMLInputElement>(null);
  const seqRef = useRef(0);
  const [items, setItems] = useState<BatchItem[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [dragOver, setDragOver] = useState(false);
  const [pageIndex, setPageIndex] = useState(0);

  const selected = useMemo(
    () => items.find((item) => item.id === selectedId) ?? items[0] ?? null,
    [items, selectedId],
  );
  const readyItems = items.filter((item) => item.preview.status !== 'blocked');
  const blockedCount = items.length - readyItems.length;

  const addFiles = async (files: File[]) => {
    if (files.length === 0) return;
    const added: BatchItem[] = await Promise.all(
      files.map(async (file) => {
        seqRef.current += 1;
        const id = `m${seqRef.current}`;
        try {
          const text = await file.text();
          return { id, name: file.name, text, preview: previewMigration(file.name, text) };
        } catch {
          return {
            id,
            name: file.name,
            text: '',
            preview: previewMigration(file.name, ''),
            readError: true,
          };
        }
      }),
    );
    setItems((prev) => [...prev, ...added]);
    setSelectedId((prev) => prev ?? added[0]?.id ?? null);
    setPageIndex(0);
  };

  const removeItem = (id: string) => {
    setItems((prev) => {
      const next = prev.filter((item) => item.id !== id);
      setSelectedId((cur) => (cur === id ? next[0]?.id ?? null : cur));
      return next;
    });
    setPageIndex(0);
  };

  const openItem = (item: BatchItem) => {
    if (item.preview.status === 'blocked') return;
    openDocument(item.name, openLabelFileText, item.text);
    onClose();
  };

  const openAllReady = () => {
    for (const item of readyItems) openDocument(item.name, openLabelFileText, item.text);
    if (readyItems.length > 0) onClose();
  };

  const guidance = selected ? guidanceOf(selected.preview, selected.readError === true, locale) : null;
  const unsupported = selected && selected.preview.kind === 'binary' ? unsupportedExternalMessage(selected.name, locale) : null;
  const activePage = selected
    ? selected.preview.pages[Math.max(0, Math.min(pageIndex, selected.preview.pages.length - 1))]
    : undefined;

  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy="migration-batch-title"
      describedBy="migration-batch-hint"
      boxClassName="flex max-h-[88vh] w-[1000px] max-w-[96vw] flex-col overflow-hidden rounded-xl border border-border bg-surface shadow-2xl"
    >
      <div className="flex shrink-0 items-start justify-between gap-4 border-b border-border px-5 py-3.5">
        <div className="min-w-0">
          <h2 id="migration-batch-title" className="text-[15px] font-semibold text-text">
            {t.title}
          </h2>
          <p id="migration-batch-hint" className="mt-1 text-[11px] leading-snug text-muted">
            {t.hint}
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.close}
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted hover:bg-surface-2 hover:text-text"
        >
          <XMarkIcon className="h-4 w-4" />
        </button>
      </div>

      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-b border-border bg-surface-2/40 px-5 py-2.5">
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            className="flex items-center gap-1.5 rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-bg hover:bg-accent/90"
          >
            <ArrowUpTrayIcon className="h-3.5 w-3.5" />
            {t.chooseFiles}
          </button>
          {readyItems.length > 0 && (
            <button
              type="button"
              onClick={openAllReady}
              className="flex items-center gap-1.5 rounded-lg border border-border px-3 py-1.5 text-xs text-text hover:bg-surface"
            >
              <DocumentCheckIcon className="h-3.5 w-3.5" />
              {t.openAllReady} ({readyItems.length})
              {blockedCount > 0 ? ` · ${blockedCount} ✕` : ''}
            </button>
          )}
          {items.length > 0 && (
            <button
              type="button"
              onClick={() => {
                setItems([]);
                setSelectedId(null);
                setPageIndex(0);
              }}
              className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface hover:text-text"
            >
              {t.clear}
            </button>
          )}
          <span className="text-[10px] text-muted">{t.dropHint}</span>
        </div>
        <span className="max-w-[360px] text-right text-[10px] leading-snug text-muted">{t.supportedFormats}</span>
        <input
          ref={fileRef}
          type="file"
          multiple
          accept={ACCEPT}
          className="hidden"
          onChange={(e) => {
            const files = Array.from(e.target.files ?? []);
            e.target.value = '';
            void addFiles(files);
          }}
        />
      </div>

      <div
        className={`flex min-h-0 flex-1 ${dragOver ? 'ring-2 ring-inset ring-accent' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDragOver(true);
        }}
        onDragLeave={() => setDragOver(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDragOver(false);
          void addFiles(Array.from(e.dataTransfer.files ?? []));
        }}
      >
        {items.length === 0 ? (
          <div className="flex flex-1 flex-col items-center justify-center gap-2 px-6 py-14 text-center">
            <ArrowUpTrayIcon className="h-8 w-8 text-muted" />
            <p className="text-sm text-text">{t.empty}</p>
            <p className="max-w-[520px] text-[11px] leading-relaxed text-muted">{t.supportedFormats}</p>
          </div>
        ) : (
          <>
            <div className="w-64 shrink-0 overflow-y-auto border-r border-border bg-surface-2/20 p-2">
              <ul className="flex flex-col gap-1" aria-label={t.title}>
                {items.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(item.id);
                        setPageIndex(0);
                      }}
                      aria-current={selected?.id === item.id ? 'true' : undefined}
                      className={`flex w-full flex-col gap-1 rounded-lg border px-2.5 py-2 text-left ${
                        selected?.id === item.id
                          ? 'border-accent/60 bg-accent/10'
                          : 'border-transparent hover:bg-surface-2'
                      }`}
                    >
                      <span className="truncate text-xs font-medium text-text" title={item.name}>
                        {item.name}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <StatusBadge status={item.readError ? 'blocked' : item.preview.status} />
                        {item.preview.status !== 'blocked' && (
                          <span className="font-mono text-[10px] text-muted">
                            {formatTemplate(t.objectsFmt, { n: String(item.preview.objectCount) })}
                          </span>
                        )}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            </div>

            <div className="min-w-0 flex-1 overflow-y-auto p-4">
              {selected && guidance && (
                <div className="flex flex-col gap-3">
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-text" title={selected.name}>
                        {selected.name}
                      </p>
                      <div className="mt-1 flex flex-wrap items-center gap-2">
                        <StatusBadge status={selected.readError ? 'blocked' : selected.preview.status} />
                        {selected.preview.status !== 'blocked' && (
                          <span className="font-mono text-[10px] text-muted">
                            {formatTemplate(t.objectsFmt, { n: String(selected.preview.objectCount) })} ·{' '}
                            {formatTemplate(t.sizeFmt, {
                              w: String(selected.preview.widthMm),
                              h: String(selected.preview.heightMm),
                              d: String(selected.preview.dpmm),
                            })}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex shrink-0 items-center gap-1.5">
                      <button
                        type="button"
                        disabled={selected.preview.status === 'blocked'}
                        onClick={() => openItem(selected)}
                        className="rounded-lg bg-accent px-3 py-1.5 text-xs font-medium text-bg hover:bg-accent/90 disabled:cursor-not-allowed disabled:opacity-40"
                      >
                        {t.open}
                      </button>
                      <button
                        type="button"
                        onClick={() => removeItem(selected.id)}
                        className="rounded-lg border border-border px-2.5 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-text"
                      >
                        {t.remove}
                      </button>
                    </div>
                  </div>

                  {selected.preview.status === 'blocked' ? (
                    <div
                      role="note"
                      data-testid="migration-blocked"
                      className="rounded-lg border border-red-500/25 bg-red-500/5 px-3.5 py-3"
                    >
                      <p className="text-xs font-semibold text-red-600 dark:text-red-400">{guidance.title}</p>
                      <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{guidance.hint}</p>
                      {unsupported && (
                        <p className="mt-1.5 text-[11px] leading-relaxed text-muted">{unsupported}</p>
                      )}
                      {selected.preview.blockVariables && selected.preview.blockVariables.length > 0 && (
                        <div className="mt-2 flex flex-wrap gap-1">
                          {selected.preview.blockVariables.slice(0, MAX_SHOWN_OBJECTS).map((name) => (
                            <span
                              key={name}
                              className="rounded bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-text"
                            >
                              {name}
                            </span>
                          ))}
                          {selected.preview.blockVariables.length > MAX_SHOWN_OBJECTS && (
                            <span className="px-1 font-mono text-[10px] text-muted">
                              {formatTemplate(t.previewMore, {
                                n: String(selected.preview.blockVariables.length - MAX_SHOWN_OBJECTS),
                              })}
                            </span>
                          )}
                        </div>
                      )}
                    </div>
                  ) : (
                    <>
                      <MigrationComparePanel
                        report={selected.preview.report}
                        objectCount={selected.preview.objectCount}
                      />
                      {selected.preview.variables.length > 0 && (
                        <div className="flex flex-wrap items-center gap-1">
                          {selected.preview.variables.slice(0, MAX_SHOWN_OBJECTS).map((name) => (
                            <span
                              key={name}
                              className="rounded border border-border bg-surface-2 px-1.5 py-0.5 font-mono text-[10px] text-text"
                            >
                              {name}
                            </span>
                          ))}
                        </div>
                      )}
                      <section className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2/30 p-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="text-[11px] font-medium text-text">{t.previewTitle}</h3>
                          {selected.preview.pages.length > 1 && (
                            <div className="flex flex-wrap items-center gap-1">
                              {selected.preview.pages.map((_, index) => (
                                <button
                                  key={index}
                                  type="button"
                                  onClick={() => setPageIndex(index)}
                                  aria-pressed={pageIndex === index}
                                  className={`rounded px-2 py-0.5 text-[10px] ${
                                    pageIndex === index
                                      ? 'bg-accent text-bg'
                                      : 'border border-border text-muted hover:bg-surface'
                                  }`}
                                >
                                  {formatTemplate(t.pageFmt, { n: String(index + 1) })}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                        <PreviewCanvas preview={selected.preview} pageIndex={Math.max(0, Math.min(pageIndex, selected.preview.pages.length - 1))} />
                        <div className="flex flex-col gap-1">
                          <span className="text-[10px] uppercase tracking-wider text-muted">{t.previewObjects}</span>
                          {activePage && activePage.objects.length > 0 ? (
                            <ul className="flex flex-wrap gap-1">
                              {activePage.objects
                                .slice(0, MAX_SHOWN_OBJECTS)
                                .map((obj, i) => (
                                  <li
                                    key={`${obj.type}-${i}`}
                                    className="max-w-[240px] truncate rounded border border-border bg-surface px-1.5 py-0.5 font-mono text-[10px] text-text"
                                    title={`${obj.type}: ${obj.label}`}
                                  >
                                    <span className="text-muted">{obj.type}</span> {obj.label}
                                  </li>
                                ))}
                            </ul>
                          ) : (
                            <span className="text-[11px] text-muted">{t.previewEmpty}</span>
                          )}
                          {selected.preview.objectCount > MAX_SHOWN_OBJECTS && (
                            <span className="font-mono text-[10px] text-muted">
                              {formatTemplate(t.previewMore, { n: String(selected.preview.objectCount - MAX_SHOWN_OBJECTS) })}
                            </span>
                          )}
                        </div>
                      </section>
                    </>
                  )}
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </DialogShell>
  );
}