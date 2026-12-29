import { formulaStrings } from '../../locales/formulaStrings';

/** Snippets the palette inserts into the formula editor. They are templates
 *  with obvious placeholders the user edits immediately after insertion. */
const SNIPPETS = [
  { key: 'fnToday', snippet: 'date("yyyy-MM-dd")' },
  { key: 'fnChineseDate', snippet: 'date("yyyy年M月d日")' },
  { key: 'fnAddDays', snippet: 'dateAdd(生产日期, 180)' },
  { key: 'fnExpiry', snippet: 'dateAdd(date("yyyy-MM-dd"), 180)' },
  { key: 'fnDiff', snippet: 'dateDiff(开始日期, 结束日期)' },
  { key: 'fnDayOfYear', snippet: 'dayOfYear(生产日期)' },
] as const;

/**
 * One-click date-function palette shown under the formula editor. Keeps the
 * zero-code promise: a user builds the production-date + shelf-life workflow
 * by clicking, then editing the obvious placeholders, without memorizing DSL.
 */
export function DateFnPalette({
  locale,
  disabled,
  onInsert,
}: {
  locale: string;
  disabled?: boolean;
  onInsert: (snippet: string) => void;
}) {
  const fx = formulaStrings(locale);
  return (
    <div className="flex flex-col gap-1">
      <span className="font-mono text-[9px] uppercase tracking-wider text-muted/80">{fx.datePalette}</span>
      <div className="flex flex-wrap gap-1">
        {SNIPPETS.map((item) => (
          <button
            key={item.key}
            type="button"
            disabled={disabled}
            onClick={() => onInsert(item.snippet)}
            className="shrink-0 whitespace-nowrap rounded border border-border bg-surface-2 px-1.5 py-0.5 text-[10px] font-mono text-text hover:bg-border disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {fx[item.key]}
          </button>
        ))}
      </div>
    </div>
  );
}
