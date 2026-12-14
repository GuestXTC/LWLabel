import { useId } from "react";
import { useLabelStore } from "../../store/labelStore";
import { preflightStringsFor } from "../../locales/preflightStrings";
import type { PreflightIssue, PreflightReport } from "../../lib/preflightApi";
import { formatTemplate } from "../../lib/formatTemplate";
import { DialogShell } from "../ui/DialogShell";
import { primaryButtonCls, sectionHeadingCls } from "../ui/formStyles";

interface Props {
  report: PreflightReport;
  onClose: () => void;
  /** Select the offending object and bring its page into view. */
  onJump: (objectId: string, pageIndex?: number) => void;
  /** Warnings only: send the pending job after the operator has seen them. */
  onContinue?: () => void;
  /** Errors/warnings with a safe automatic repair. */
  onFix?: () => void;
  fixableCount?: number;
  /** True while the repair is being applied and the design re-checked. */
  fixing?: boolean;
  /** How many objects the last repair moved, for the footer note. */
  fixedCount?: number;
}

/** 规则分类的标签键；文案来自 preflightStrings（en / 简 / 繁 + 英文回落）。 */
const RULE_TAG_KEY: Record<string, keyof ReturnType<typeof preflightStringsFor>> = {
  emptyField: "tagField",
  oversize: "tagSize",
  offLabel: "tagOffLabel",
  barcodeUnscannable: "tagBarcode",
  dpiMismatch: "tagResolution",
  missingCapability: "tagCapability",
  other: "tagOther",
};

function IssueRow({
  issue,
  tone,
  tag,
  jumpLabel,
  onJump,
}: {
  issue: PreflightIssue;
  tone: string;
  tag: string;
  jumpLabel: string;
  onJump: Props["onJump"];
}) {
  return (
    <li className="flex items-start gap-2 px-3 py-1.5 border-b border-border last:border-b-0">
      <span className={`mt-0.5 shrink-0 rounded px-1 text-[10px] leading-4 ${tone}`}>{tag}</span>
      <span className="flex-1 text-[12px] text-text">
        {issue.message}
        {issue.detail && (
          <span className="ml-1 text-muted">
            {" ("}
            {issue.detail}
            {")"}
          </span>
        )}
      </span>
      {issue.objectId !== undefined && (
        <button
          onClick={() => onJump(issue.objectId as string, issue.pageIndex)}
          className="shrink-0 text-[11px] text-accent hover:underline"
        >
          {jumpLabel}
        </button>
      )}
    </li>
  );
}

/** The pre-press findings: errors block the press, warnings can be sent after
 *  the operator sees them. Every row with an object can be clicked to select
 *  it on the canvas; off-label geometry can be repaired in one click. */
export function PreflightDialog({
  report,
  onClose,
  onJump,
  onContinue,
  onFix,
  fixableCount = 0,
  fixing = false,
  fixedCount = 0,
}: Props) {
  const locale = useLabelStore((s) => s.locale);
  const t = preflightStringsFor(locale);
  const titleId = useId();
  const blocked = report.errors.length > 0;
  const tagOf = (rule: string): string => {
    const key = RULE_TAG_KEY[rule];
    return key ? t[key] : rule;
  };
  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy={titleId}
      boxClassName="bg-surface border border-border rounded shadow-lg flex flex-col w-[640px] max-w-[94vw] max-h-[80vh]"
    >
      <div className="flex items-center justify-between px-3 py-1.5 border-b border-border shrink-0">
        <span id={titleId} className={sectionHeadingCls}>
          {t.title}
        </span>
        <span className="text-[11px] text-muted">{t.subtitle}</span>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto">
        {report.errors.length === 0 && report.warnings.length === 0 && (
          <p className="px-3 py-3 text-[12px] text-muted">{t.empty}</p>
        )}
        {report.errors.length > 0 && (
          <section>
            <p className="px-3 pt-2 pb-1 text-[11px] font-medium text-red-600 dark:text-red-400">{t.errors}</p>
            <ul>
              {report.errors.map((issue, i) => (
                <IssueRow
                  key={`e-${issue.code}-${issue.objectId ?? i}`}
                  issue={issue}
                  tone="bg-red-100 text-red-700 dark:bg-red-900/40 dark:text-red-300"
                  tag={tagOf(issue.rule)}
                  jumpLabel={t.jump}
                  onJump={onJump}
                />
              ))}
            </ul>
          </section>
        )}
        {report.warnings.length > 0 && (
          <section>
            <p className="px-3 pt-2 pb-1 text-[11px] font-medium text-amber-600 dark:text-amber-400">{t.warnings}</p>
            <ul>
              {report.warnings.map((issue, i) => (
                <IssueRow
                  key={`w-${issue.code}-${issue.objectId ?? i}`}
                  issue={issue}
                  tone="bg-amber-100 text-amber-700 dark:bg-amber-900/40 dark:text-amber-300"
                  tag={tagOf(issue.rule)}
                  jumpLabel={t.jump}
                  onJump={onJump}
                />
              ))}
            </ul>
          </section>
        )}
      </div>

      <div className="flex items-center justify-between gap-3 px-3 py-2 border-t border-border shrink-0">
        <span className="min-w-0 text-[11px] leading-relaxed text-muted">
          {fixedCount > 0 ? formatTemplate(t.fixedFmt, { n: String(fixedCount) }) : blocked ? t.blockedHint : t.warnHint}
          {blocked && fixableCount === 0 && <span className="block">{t.fixRemaining}</span>}
        </span>
        <div className="flex shrink-0 items-center gap-2">
          {onFix && fixableCount > 0 && (
            <button
              onClick={onFix}
              disabled={fixing}
              className="whitespace-nowrap rounded border border-accent/40 px-3 py-1.5 text-xs font-mono text-accent hover:bg-accent-dim disabled:opacity-40 disabled:cursor-not-allowed transition-colors"
            >
              {fixing ? t.fixing : formatTemplate(t.fixFmt, { n: String(fixableCount) })}
            </button>
          )}
          {!blocked && onContinue && (
            <button onClick={onContinue} className={primaryButtonCls}>
              {t.continuePrint}
            </button>
          )}
          <button onClick={onClose} className="whitespace-nowrap px-2 py-1.5 text-xs font-mono text-muted hover:text-text transition-colors">
            {blocked ? t.backToEdit : t.cancelPrint}
          </button>
        </div>
      </div>
    </DialogShell>
  );
}
