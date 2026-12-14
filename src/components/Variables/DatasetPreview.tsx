import { useMemo, useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { formatTemplate } from "../../lib/formatTemplate";
import { importWizardStringsFor } from "../../locales/importWizardStrings";
import type { MappingDraft } from "./useMappingDraft";

type ColumnType = "number" | "date" | "text" | "empty";

function classify(values: readonly string[]): ColumnType {
  const nonEmpty = values.filter((v) => v.trim() !== "");
  if (nonEmpty.length === 0) return "empty";
  const allNumber = nonEmpty.every((v) => /^[-+]?(\d+\.?\d*|\.\d+)$/.test(v.trim()));
  if (allNumber) return "number";
  const allDate = nonEmpty.every((v) => /^\d{4}[-/]\d{1,2}[-/]\d{1,2}(?:[ T].*)?$/.test(v.trim()));
  if (allDate) return "date";
  return "text";
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: "accent" | "muted" }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5 rounded-lg border border-border/60 bg-surface px-3 py-2">
      <span className="text-[9px] font-mono uppercase tracking-wider text-muted">{label}</span>
      <span className={`truncate text-[13px] font-mono ${tone === "accent" ? "text-accent" : "text-text"}`}>{value}</span>
    </div>
  );
}

/** The review layer of the connect-data wizard: a full-row preview, column
 *  types, binding coverage and import diagnostics. The mapping table above
 *  stays the editing surface; this answers "will this file print right?" */
export function DatasetPreview({ draft }: { draft: MappingDraft }) {
  const locale = useLabelStore((s) => s.locale);
  const t = importWizardStringsFor(locale);
  const [autoMessage, setAutoMessage] = useState<string | null>(null);
  const { virtualHeaders, virtualRows, draftBindings, draftVariables, draftRow } = draft;

  const headerNames = virtualHeaders.map((h, i) => h.trim() || `#${i + 1}`);
  const boundByHeader = useMemo(() => {
    const map = new Map<string, string[]>();
    const byId = new Map(draftVariables.map((v) => [v.id, v.name]));
    for (const [id, header] of Object.entries(draftBindings)) {
      const name = byId.get(id);
      if (!name) continue;
      const list = map.get(header) ?? [];
      list.push(name);
      map.set(header, list);
    }
    return map;
  }, [draftBindings, draftVariables]);

  const mappedHeaders = useMemo(() => new Set(Object.values(draftBindings)), [draftBindings]);
  const duplicateHeaders = useMemo(() => {
    const counts = new Map<string, number>();
    for (const header of headerNames) counts.set(header, (counts.get(header) ?? 0) + 1);
    return [...counts].filter(([, n]) => n > 1).map(([header]) => header);
  }, [headerNames]);
  const blankHeaders = virtualHeaders.filter((h) => h.trim() === "").length;
  const raggedRows = virtualRows.filter((row) => row.length !== headerNames.length).length;
  const mappedColumnIndexes = useMemo(
    () => headerNames
      .map((header, index) => (mappedHeaders.has(header) ? index : -1))
      .filter((index) => index >= 0),
    [headerNames, mappedHeaders],
  );
  const emptyBoundCells = useMemo(() => {
    let count = 0;
    for (const row of virtualRows) {
      for (const index of mappedColumnIndexes) {
        if ((row[index] ?? "").trim() === "") count += 1;
      }
    }
    return count;
  }, [virtualRows, mappedColumnIndexes]);
  const unmappedCount = headerNames.filter((h) => !mappedHeaders.has(h)).length;
  const previewRows = virtualRows.slice(0, 20);
  const columnTypes = useMemo(
    () => headerNames.map((_, index) => classify(virtualRows.slice(0, 50).map((row) => row[index] ?? ""))),
    [headerNames, virtualRows],
  );
  const typeLabel = (type: ColumnType) =>
    type === "number" ? t.typeNumber : type === "date" ? t.typeDate : type === "text" ? t.typeText : t.typeEmpty;

  const runAutoMap = () => {
    const count = draft.autoMap();
    setAutoMessage(count > 0 ? formatTemplate(t.autoMappedFmt, { n: String(count) }) : t.nothingToMap);
  };

  const warnings = [
    duplicateHeaders.length > 0 && formatTemplate(t.duplicateHeadersFmt, { names: duplicateHeaders.join(", ") }),
    blankHeaders > 0 && formatTemplate(t.blankHeadersFmt, { n: String(blankHeaders) }),
    raggedRows > 0 && formatTemplate(t.raggedRowsFmt, { n: String(raggedRows) }),
    emptyBoundCells > 0 && formatTemplate(t.boundEmptyFmt, { n: String(emptyBoundCells) }),
    unmappedCount > 0 && formatTemplate(t.unmappedColsFmt, { n: String(unmappedCount) }),
  ].filter((line): line is string => Boolean(line));

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[11px] font-mono uppercase tracking-wider text-muted">{t.overview}</span>
        <button
          type="button"
          onClick={runAutoMap}
          className="shrink-0 rounded border border-accent/30 px-2.5 py-1 text-[11px] font-mono text-accent transition-colors hover:bg-accent-dim"
        >
          {t.autoMap}
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        <Stat label={t.rowsLabel} value={formatTemplate(t.rowsFmt, { n: String(virtualRows.length) })} />
        <Stat label={t.columnsLabel} value={formatTemplate(t.columnsFmt, { n: String(headerNames.length) })} />
        <Stat
          label={t.mappedLabel}
          value={formatTemplate(t.mappedFmt, { n: String(mappedHeaders.size), of: String(headerNames.length) })}
          tone="accent"
        />
        <Stat label={t.emptyLabel} value={formatTemplate(t.emptyCellsFmt, { n: String(emptyBoundCells) })} />
      </div>

      {autoMessage && <p className="text-[10px] font-mono text-accent">{autoMessage}</p>}
      {warnings.length > 0 && (
        <div className="flex flex-col gap-1 rounded-lg border border-amber-500/20 bg-amber-500/5 px-3 py-2">
          {warnings.map((line) => (
            <p key={line} className="text-[10px] font-mono leading-relaxed text-amber-700 dark:text-amber-400">
              {line}
            </p>
          ))}
        </div>
      )}

      <div className="overflow-hidden rounded-lg border border-border">
        <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-b border-border bg-surface-2/50 px-3 py-2">
          <span className="text-[12px] font-medium text-text">{t.previewTitle}</span>
          <span className="text-[10px] font-mono text-muted">
            {formatTemplate(t.previewHintFmt, { n: String(Math.min(20, virtualRows.length)) })}
          </span>
        </div>
        {previewRows.length === 0 ? (
          <p className="px-3 py-6 text-center text-[11px] font-mono text-muted">{t.emptyPreview}</p>
        ) : (
          <div className="max-h-72 overflow-auto">
            <table className="w-max min-w-full border-collapse text-[11px] font-mono">
              <thead className="sticky top-0 z-10 bg-surface">
                <tr>
                  <th className="sticky left-0 z-20 bg-surface px-2 py-2 text-left text-[9px] uppercase tracking-wider text-muted">#</th>
                  {headerNames.map((header, index) => (
                    <th
                      key={`${header}-${index}`}
                      className={`min-w-[7rem] max-w-[14rem] border-l border-border/50 px-2 py-2 text-left align-top ${
                        mappedHeaders.has(header) ? "text-accent" : "text-muted"
                      }`}
                    >
                      <div className="flex min-w-0 flex-col gap-0.5">
                        <span className="truncate" title={header}>{header}</span>
                        <span className="text-[9px] font-normal uppercase tracking-wider text-muted">{typeLabel(columnTypes[index] ?? "empty")}</span>
                        {boundByHeader.get(header)?.map((name) => (
                          <span key={name} className="truncate rounded bg-accent-dim px-1 text-[9px] text-accent" title={name}>
                            {name}
                          </span>
                        ))}
                      </div>
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {previewRows.map((row, rowIndex) => {
                  const active = rowIndex === draftRow;
                  const ragged = row.length !== headerNames.length;
                  return (
                    <tr
                      key={rowIndex}
                      onClick={() => draft.setDraftRow(rowIndex)}
                      className={`cursor-pointer border-t border-border/50 transition-colors ${
                        active ? "bg-accent-dim" : "hover:bg-surface-2"
                      }`}
                      title={t.useRow}
                    >
                      <td className={`sticky left-0 z-10 px-2 py-1.5 text-right text-[10px] ${
                        active ? "bg-accent-dim text-accent" : "bg-surface text-muted"
                      }`}>
                        {active ? "●" : rowIndex + 1}
                      </td>
                      {headerNames.map((header, index) => {
                        const value = row[index] ?? "";
                        const empty = value.trim() === "";
                        return (
                          <td
                            key={`${rowIndex}-${index}`}
                            className={`max-w-[14rem] truncate border-l border-border/50 px-2 py-1.5 ${
                              ragged ? "text-amber-600 dark:text-amber-400" : empty && mappedHeaders.has(header) ? "text-amber-600 dark:text-amber-400" : "text-text"
                            }`}
                            title={value}
                          >
                            {empty ? "—" : value}
                          </td>
                        );
                      })}
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
        <p className="border-t border-border bg-surface-2/30 px-3 py-1.5 text-[9px] font-mono text-muted">{t.sampleNote}</p>
      </div>
    </div>
  );
}
