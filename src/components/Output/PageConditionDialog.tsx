import { useT } from "../../hooks/useT";
import { useLabelStore } from "../../store/labelStore";
import { DialogShell } from "../ui/DialogShell";
import { PrintConditionEditor } from "../Properties/PrintConditionSection";

interface Props {
  pageIndex: number;
  onClose: () => void;
}

/** Conditional template page editor for one page of the document. */
export function PageConditionDialog({ pageIndex, onClose }: Props) {
  const t = useT();
  const page = useLabelStore((s) => s.pages[pageIndex]);
  const setPageCondition = useLabelStore((s) => s.setPageCondition);
  if (!page) return null;
  return (
    <DialogShell
      portal
      onClose={onClose}
      labelledBy="page-condition-title"
      boxClassName="bg-surface border border-border rounded shadow-lg flex flex-col w-[360px] max-w-[95vw] max-h-[85vh]"
    >
      <div className="flex items-center justify-between border-b border-border px-4 py-3">
        <h2 id="page-condition-title" className="text-xs font-semibold text-text">
          {t.app.pageConditionTitle}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={t.app.close}
          className="flex h-6 w-6 items-center justify-center rounded text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          ×
        </button>
      </div>
      <div className="flex flex-col gap-2 overflow-y-auto p-4">
        <p className="text-[11px] leading-snug text-muted">{t.app.pageConditionHint}</p>
        <PrintConditionEditor
          condition={page.printCondition}
          onChange={(next) => setPageCondition(pageIndex, next)}
        />
      </div>
    </DialogShell>
  );
}