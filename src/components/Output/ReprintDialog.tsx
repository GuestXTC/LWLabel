import { useEffect, useMemo, useState } from "react";
import { buildReprintPlan } from "@lwlabel/core/lib/reprint";
import { DialogShell } from "../ui/DialogShell";
import { primaryButtonCls, sectionHeadingCls } from "../ui/formStyles";
import { useLabelStore } from "../../store/labelStore";
import {
  clearPrintHistory,
  formatHistoryTime,
  historySnapshot,
  loadPrintHistory,
  PRINT_HISTORY_LIMIT,
  reprintPlanPayload,
  subscribePrintHistory,
  type PrintHistoryEntry,
} from "../../lib/reprintHistory";
import { sendViaNetwork } from "../../lib/zebraPrint";
import { printQueue } from "../../lib/printQueue";
import { useT } from "../../hooks/useT";

export function ReprintDialog({ onClose }: { onClose: () => void }) {
  const t = useT();
  const locale = useLabelStore((s) => s.locale);
  const zh = locale.startsWith("zh");
  const [history, setHistory] = useState<PrintHistoryEntry[]>(() => loadPrintHistory());
  const [selectedId, setSelectedId] = useState<string>(() => {
    const list = loadPrintHistory();
    return list[list.length - 1]?.jobId ?? "";
  });
  const [selection, setSelection] = useState("");
  const [reason, setReason] = useState("");
  const [watermark, setWatermark] = useState(true);
  const [status, setStatus] = useState<{ type: "idle" | "sending" | "ok" | "error"; message?: string }>({ type: "idle" });

  useEffect(() => {
    const refresh = () => setHistory(loadPrintHistory());
    refresh();
    return subscribePrintHistory(refresh);
  }, []);

  const ordered = useMemo(() => [...history].reverse(), [history]);
  const selected = ordered.find((entry) => entry.jobId === selectedId) ?? ordered[0] ?? null;

  const buildPlan = () => {
    if (!selected) return { ok: false as const, error: zh ? "还没有可重印的打印作业" : "No print job to reprint" };
    const pages = selected.pages.map((p) => p.pageNumber);
    const result = buildReprintPlan(
      historySnapshot(selected),
      selection.trim() === "" ? pages : selection,
      reason,
      { watermark },
    );
    return result;
  };

  const sendReprint = async () => {
    const built = buildPlan();
    if (!built.ok) {
      setStatus({ type: "error", message: built.error });
      return;
    }
    if (!selected) return;
    const payload = reprintPlanPayload(built.plan);
    setStatus({ type: "sending" });
    try {
      if (selected.channel === "network" && selected.host && selected.port) {
        const result = await sendViaNetwork(selected.host, selected.port, payload);
        if (result.kind === "sent" || result.kind === "no_response" || (result.kind === "responded" && result.status >= 200 && result.status < 300)) {
          setStatus({ type: "ok", message: zh ? "已发送重印作业" : "Reprint sent" });
        } else {
          setStatus({ type: "error", message: zh ? "重印发送失败" : "Reprint failed" });
        }
        return;
      }
      if (selected.channel === "local" && selected.printer) {
        printQueue.enqueue({
          title: `重印 ${selected.title}`.slice(0, 60),
          printer: selected.printer,
          kind: "zpl",
          payload,
        });
        setStatus({ type: "ok", message: zh ? "重印作业已加入打印队列" : "Reprint queued" });
        return;
      }
      setStatus({
        type: "error",
        message: zh ? "该作业来自 USB/服务端/浏览器通道，请导出 ZPL 手动发送" : "This job used USB/server/browser; export ZPL instead",
      });
    } catch (e) {
      setStatus({ type: "error", message: e instanceof Error ? e.message : String(e) });
    }
  };

  const exportZpl = () => {
    const built = buildPlan();
    if (!built.ok) {
      setStatus({ type: "error", message: built.error });
      return;
    }
    const payload = reprintPlanPayload(built.plan);
    const blob = new Blob([payload], { type: "text/plain;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reprint-${selected?.jobId ?? "job"}.zpl`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <DialogShell portal onClose={onClose} labelledBy="reprint-title" boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[560px] max-w-[96vw] max-h-[85vh] overflow-hidden">
      <div className="flex items-center justify-between px-5 py-3.5 border-b border-border">
        <span id="reprint-title" className="text-[15px] font-semibold text-text">
          {zh ? `重印（仅保留最近 ${PRINT_HISTORY_LIMIT} 次打印）` : `Reprint (last ${PRINT_HISTORY_LIMIT} jobs)`}
        </span>
        <button onClick={onClose} aria-label={t.app.close} className="text-muted hover:text-text text-sm">✕</button>
      </div>
      <div className="p-4 flex flex-col gap-3 overflow-y-auto">
        {ordered.length === 0 ? (
          <p className="text-xs text-muted py-6 text-center">{zh ? "还没有打印历史，先发送一次打印。" : "No print history yet."}</p>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <span className={sectionHeadingCls}>{zh ? "选择打印作业" : "Print job"}</span>
              <select
                value={selected?.jobId ?? ""}
                onChange={(e) => { setSelectedId(e.target.value); setStatus({ type: "idle" }); }}
                className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text"
              >
                {ordered.map((entry) => (
                  <option key={entry.jobId} value={entry.jobId}>
                    {formatHistoryTime(entry.createdAt)} · {entry.title} · {entry.pages.length}{zh ? " 页" : "p"} · {entry.printer || (zh ? "未知打印机" : "unknown")}
                  </option>
                ))}
              </select>
            </div>
            {selected && (
              <p className="text-[11px] text-muted">
                {zh ? "作业号" : "Job"} {selected.jobId} · {selected.pages.length} {zh ? "页" : "pages"} · {(selected.totalBytes / 1024).toFixed(1)} KB
              </p>
            )}
            <label className="flex flex-col gap-1">
              <span className={sectionHeadingCls}>{zh ? "重印页码（留空=全部）" : "Pages (blank = all)"}</span>
              <input
                value={selection}
                onChange={(e) => setSelection(e.target.value)}
                placeholder={selected ? `1-${selected.pages.length}` : "1"}
                className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text"
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className={sectionHeadingCls}>{zh ? "重印原因（必填）" : "Reason (required)"}</span>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={zh ? "如：标签破损 / 打印模糊" : "e.g. damaged label"}
                className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text"
              />
            </label>
            <label className="flex items-center gap-2 text-xs text-text">
              <input type="checkbox" checked={watermark} onChange={(e) => setWatermark(e.target.checked)} className="h-3.5 w-3.5 accent-accent" />
              {zh ? "在 ZPL 中加入重印水印标记" : "Add reprint watermark marker"}
            </label>
            {status.type !== "idle" && status.type !== "sending" && (
              <p role={status.type === "error" ? "alert" : "status"} className={`text-xs ${status.type === "error" ? "text-red-400" : "text-green-400"}`}>
                {status.message}
              </p>
            )}
            <div className="flex items-center justify-between gap-2 pt-1">
              <button
                type="button"
                className="text-xs text-muted hover:text-red-400"
                onClick={() => { clearPrintHistory(); setSelectedId(""); }}
              >
                {zh ? "清空历史" : "Clear history"}
              </button>
              <div className="flex gap-2">
                <button type="button" onClick={exportZpl} className="rounded border border-border px-3 py-1.5 text-xs text-text hover:bg-surface-2">
                  {zh ? "导出重印 ZPL" : "Export ZPL"}
                </button>
                <button
                  type="button"
                  onClick={() => { void sendReprint(); }}
                  disabled={status.type === "sending"}
                  className={primaryButtonCls}
                >
                  {status.type === "sending" ? (zh ? "发送中…" : "Sending…") : (zh ? "发送重印" : "Send reprint")}
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </DialogShell>
  );
}