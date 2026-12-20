import type { ImportReport } from "@lwlabel/core/lib/importReport";
import { useLabelStore } from "../../store/labelStore";
import { migrationCompareStrings } from "../../locales/migrationCompareStrings";
import { compareMigration } from "../../lib/migrationCompare";
import { formatTemplate } from "../../lib/formatTemplate";

const MAX_CHIPS = 6;

function Chips({ commands }: { commands: string[] }) {
  if (commands.length === 0) return null;
  const shown = commands.slice(0, MAX_CHIPS);
  return (
    <div className="mt-1 flex flex-wrap gap-1">
      {shown.map((cmd) => (
        <span key={cmd} className="rounded bg-surface px-1 font-mono text-[9px] text-muted" title={cmd}>
          {cmd}
        </span>
      ))}
      {commands.length > shown.length && (
        <span className="px-1 font-mono text-[9px] text-muted">+{commands.length - shown.length}</span>
      )}
    </div>
  );
}

/**
 * Three-bucket migration overview for imported ZPL: objects kept on the
 * canvas, findings that were converted with a caveat, and findings that need
 * an operator decision before the migrated template goes into production.
 */
export function MigrationComparePanel({ report, objectCount }: { report: ImportReport; objectCount: number }) {
  const locale = useLabelStore((s) => s.locale);
  const t = migrationCompareStrings(locale);
  const summary = compareMigration(report, objectCount);

  return (
    <section
      aria-label={t.title}
      data-testid="migration-compare"
      className="flex flex-col gap-2 rounded-lg border border-border bg-surface-2/50 p-2.5"
    >
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <h3 className="text-[11px] font-medium text-text">{t.title}</h3>
        <span className="text-[10px] text-muted">{t.hint}</span>
      </div>
      <div className="grid grid-cols-3 gap-1.5">
        <div className="rounded border border-emerald-500/25 bg-emerald-500/10 px-2 py-1.5">
          <span className="block text-[10px] text-muted">{t.kept}</span>
          <span className="mt-0.5 block font-mono text-[11px] text-emerald-600 dark:text-emerald-400">
            {formatTemplate(t.objectsFmt, { n: String(summary.objectCount) })}
          </span>
        </div>
        <div className="rounded border border-amber-500/25 bg-amber-500/10 px-2 py-1.5">
          <span className="block text-[10px] text-muted">{t.converted}</span>
          <span className="mt-0.5 block font-mono text-[11px] text-amber-600 dark:text-amber-400">
            {formatTemplate(t.findingsFmt, { n: String(summary.convertedFindings) })}
          </span>
          <Chips commands={summary.convertedCommands} />
        </div>
        <div className="rounded border border-red-500/25 bg-red-500/10 px-2 py-1.5">
          <span className="block text-[10px] text-muted">{t.manual}</span>
          <span className="mt-0.5 block font-mono text-[11px] text-red-600 dark:text-red-400">
            {formatTemplate(t.findingsFmt, { n: String(summary.manualFindings) })}
          </span>
          <Chips commands={summary.manualCommands} />
        </div>
      </div>
      {report.findings.length === 0 && (
        <p className="font-mono text-[10px] text-emerald-600 dark:text-emerald-400">{t.clean}</p>
      )}
    </section>
  );
}