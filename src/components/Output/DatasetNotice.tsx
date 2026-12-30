import type { ReactNode } from "react";
import { useT } from "../../hooks/useT";
import { formatTemplate } from "../../lib/formatTemplate";
import { useLabelStore, selectBatchInputs, selectBatchPrintCount, selectRecordsPerPrint } from "../../store/labelStore";
import { printSpan, printSpanText, spansRecords } from "@lwlabel/core/lib/labelsAcross";
import { printCopiesOf } from "../../lib/printCopies";

const NoticeLine = ({ children }: { children: ReactNode }) => (
  <p className="px-3 py-1.5 border-b border-border font-mono text-[10px] text-amber-400">{children}</p>
);

export function DatasetNotice() {
  const t = useT();
  const rows = useLabelStore((s) => selectBatchInputs(s)?.dataset.rows.length ?? null);
  // A per-label ^PQ multiplies every recall, so the honest count is rows times quantity.
  const printQuantity = useLabelStore((s) => printCopiesOf(s.label));
  const batchCount = useLabelStore(selectBatchPrintCount);
  if (rows === null) return null;
  return (
    <NoticeLine>
      {printQuantity > 1
        ? formatTemplate(t.zebraPrint.batchNoticeQtyFmt, { n: String(batchCount), rows: String(rows), q: String(printQuantity) })
        : formatTemplate(t.zebraPrint.batchNoticeFmt, { n: String(rows) })}
    </NoticeLine>
  );
}

/** A mapped dataset reaches the system way as the active row alone. */
export function ActiveRowNotice() {
  const t = useT();
  const rows = useLabelStore((s) => selectBatchInputs(s)?.dataset.rows.length ?? null);
  const activeRowIndex = useLabelStore((s) => s.dataset?.activeRowIndex ?? 0);
  const perPrint = useLabelStore(selectRecordsPerPrint);
  if (rows === null) return null;
  // 系统打印走“含有当前记录的那一次打印”，一排多栏时一次就是好几条记录。
  const span = printSpan(activeRowIndex, rows, perPrint);
  return (
    <NoticeLine>
      {formatTemplate(spansRecords(span) ? t.zebraPrint.systemActiveRowsOnlyFmt : t.zebraPrint.systemActiveRowOnlyFmt, { n: printSpanText(span), rows: String(rows) })}
    </NoticeLine>
  );
}

/** Previous/next record navigation inside the print dialog (#350). */
export function RecordStepControls() {
  const locale = useLabelStore((s) => s.locale);
  const rows = useLabelStore((s) => s.dataset?.rows.length ?? 0);
  const active = useLabelStore((s) => s.dataset?.activeRowIndex ?? 0);
  const setActiveRow = useLabelStore((s) => s.setActiveRow);
  if (rows <= 1) return null;
  const zh = locale.startsWith("zh");
  const atStart = active <= 0;
  const atEnd = active >= rows - 1;
  return (
    <div className="flex items-center gap-1.5 px-3 py-1.5 border-b border-border text-[10px] text-muted">
      <button
        type="button"
        disabled={atStart}
        onClick={() => setActiveRow(0)}
        className="rounded border border-border px-1.5 py-0.5 hover:bg-surface-2 disabled:opacity-35"
        aria-label={zh ? "第一条" : "First record"}
      >
        ⏮
      </button>
      <button
        type="button"
        disabled={atStart}
        onClick={() => setActiveRow(active - 1)}
        className="rounded border border-border px-1.5 py-0.5 hover:bg-surface-2 disabled:opacity-35"
        aria-label={zh ? "上一条" : "Previous record"}
      >
        ◀
      </button>
      <span className="flex-1 text-center tabular-nums" data-record-step>
        {zh ? `第 ${active + 1} / ${rows} 条` : `Record ${active + 1} / ${rows}`}
      </span>
      <button
        type="button"
        disabled={atEnd}
        onClick={() => setActiveRow(active + 1)}
        className="rounded border border-border px-1.5 py-0.5 hover:bg-surface-2 disabled:opacity-35"
        aria-label={zh ? "下一条" : "Next record"}
      >
        ▶
      </button>
      <button
        type="button"
        disabled={atEnd}
        onClick={() => setActiveRow(rows - 1)}
        className="rounded border border-border px-1.5 py-0.5 hover:bg-surface-2 disabled:opacity-35"
        aria-label={zh ? "最后一条" : "Last record"}
      >
        ⏭
      </button>
    </div>
  );
}
