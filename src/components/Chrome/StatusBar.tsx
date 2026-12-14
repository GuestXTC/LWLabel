import { useLabelStore } from "../../store/labelStore";
import { useCurrentObjects } from "../../store/labelStore";
import { useChrome } from "../../hooks/useChrome";
import { useT } from "../../hooks/useT";
import { formatTemplate } from "../../lib/formatTemplate";
import { PrintQueueButton } from "../PrintJobs/PrintQueueButton";
import { typeLabelFor } from "../../registry/palettePresets";
import { isGroup, type LabelObject } from "@zplab/core/types/Group";

/** 底部状态栏（仿驰腾）：就绪 / 打印机 / 标签尺寸 / 选中数量。 */
export function StatusBar() {
  const c = useChrome();
  const t = useT();
  const label = useLabelStore((s) => s.label);
  const printTarget = useLabelStore((s) => s.printTarget);
  const selectedIds = useLabelStore((s) => s.selectedIds);
  const userError = useLabelStore((s) => s.userError);
  const objects = useCurrentObjects();

  const printer = printTarget.localPrinter || printTarget.serverPrinter || printTarget.host || c.statusNotChosen;
  const size = `${round(label.widthMm)} × ${round(label.heightMm)} mm`;
  const selectionName = describeSelection(objects, selectedIds, t, c);

  return (
    <div className="flex h-7 shrink-0 items-center gap-0 border-t border-border bg-surface px-3 text-[12px] text-muted">
      <span className={userError ? "text-red-600" : "text-text"}>{userError ? c.statusError : c.statusReady}</span>
      <Divider />
      <span>
        {c.statusPrinter}: <span className="text-text">{printer}</span>
      </span>
      <Divider />
      <span>
        {c.statusLabelSize}: <span className="text-text">{size}</span>
      </span>
      <Divider />
      <span>{selectionName}</span>
      <span className="ml-auto flex items-center gap-2">
        <PrintQueueButton />
        <span className="font-mono text-[11px]">{label.dpmm} dpmm</span>
      </span>
    </div>
  );
}

function Divider() {
  return <span className="mx-2 h-3 w-px bg-border" />;
}

/**
 * The selection line: a count, plus the object's own name when exactly one
 * thing is selected. Names come from the same localised registry labels the
 * palette uses, so the status bar never leaks a raw type id like "code-1d".
 */
function describeSelection(
  objects: readonly LabelObject[],
  selectedIds: readonly string[],
  t: ReturnType<typeof useT>,
  c: ReturnType<typeof useChrome>,
): string {
  const count = formatTemplate(c.statusSelectedFmt, { n: String(selectedIds.length) });
  if (selectedIds.length !== 1) return count;
  const id = selectedIds[0];
  if (!id) return count;
  const obj = objects.find((o) => o.id === id);
  if (!obj) return count;
  const name = isGroup(obj) ? t.types.group : typeLabelFor(obj.type, t);
  return `${count} · ${name}`;
}

const round = (v: number) => Math.round(v * 10) / 10;
