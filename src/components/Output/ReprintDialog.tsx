import { useEffect, useMemo, useState } from "react";
import { buildReprintPlan } from "@lwlabel/core/lib/reprint";
import { DialogShell } from "../ui/DialogShell";
import { primaryButtonCls, sectionHeadingCls } from "../ui/formStyles";
import { useLabelStore } from "../../store/labelStore";
import {
  clearPrintHistory,
  decodeHistoryBytes,
  formatHistoryTime,
  historyFormatOf,
  historySnapshot,
  loadPrintHistory,
  PRINT_HISTORY_LIMIT,
  recordPrintJob,
  reprintPlanPayload,
  subscribePrintHistory,
  type PrintHistoryEntry,
} from "../../lib/reprintHistory";
import {
  clearReprintAudit,
  loadReprintAudit,
  recordReprintAudit,
  type ReprintAuditEvent,
} from "../../lib/reprintAudit";
import { sendRawViaNetwork, sendViaNetwork } from "../../lib/zebraPrint";
import { sendZplServer } from "../../lib/serverPrint";
import { printQueue } from "../../lib/printQueue";
import { sendGdiLocal } from "../../lib/localPrint";
import { sendRawUsb, sendZplUsb } from "../../lib/usbPrint";
import { useT } from "../../hooks/useT";

const isNetworkOk = (result: { kind: string; status?: number }): boolean =>
  result.kind === "sent" ||
  result.kind === "no_response" ||
  (result.kind === "responded" && (result.status ?? 0) >= 200 && (result.status ?? 0) < 300);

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
  const [audit, setAudit] = useState<ReprintAuditEvent[]>(() => loadReprintAudit());
  const [status, setStatus] = useState<{ type: "idle" | "sending" | "ok" | "error"; message?: string }>({ type: "idle" });

  useEffect(() => {
    const refresh = () => setHistory(loadPrintHistory());
    refresh();
    return subscribePrintHistory(refresh);
  }, []);

  const ordered = useMemo(() => [...history].reverse(), [history]);
  const selected = ordered.find((entry) => entry.jobId === selectedId) ?? ordered[0] ?? null;
  const format = selected ? historyFormatOf(selected) : "zpl";
  const isZpl = format === "zpl";

  const refreshAudit = () => setAudit(loadReprintAudit());

  const buildPlan = () => {
    if (!selected) return { ok: false as const, error: zh ? "还没有可重印的打印作业" : "No print job to reprint" };
    if (isZpl) {
      const pages = selected.pages.map((p) => p.pageNumber);
      return buildReprintPlan(
        historySnapshot(selected),
        selection.trim() === "" ? pages : selection,
        reason,
        { watermark },
      );
    }
    // Raw formats carry one exact binary stream; there are no selectable pages
    // and no safe text watermark to inject into bitmap bytes.
    const trimmed = reason.trim();
    if (!trimmed) return { ok: false as const, error: zh ? "重印必须填写原因" : "A reason is required to reprint" };
    if (!selected.binaryBase64) {
      return { ok: false as const, error: zh ? "该历史记录缺少可重印的原始数据" : "This history entry has no stored bytes" };
    }
    return {
      ok: true as const,
      plan: {
        sourceJobId: selected.jobId,
        pages: selected.pages,
        reason: trimmed,
        watermark: "",
        reprintedAt: new Date().toISOString(),
      },
    };
  };

  const auditResult = (
    built: { plan: { reason: string; pages: readonly { pageNumber: number }[] } },
    result: ReprintAuditEvent["result"],
    error?: string,
  ) => {
    if (!selected) return;
    recordReprintAudit({
      sourceJobId: selected.jobId,
      sourceTitle: selected.title,
      format,
      channel: selected.channel ?? "local",
      printer: selected.printer,
      pages: isZpl ? built.plan.pages.map((p) => p.pageNumber).join(",") : "1",
      reason: built.plan.reason,
      watermark: isZpl && watermark,
      result,
      ...(error ? { error } : {}),
    });
    refreshAudit();
  };

  const sendReprint = async () => {
    const built = buildPlan();
    if (!built.ok) {
      setStatus({ type: "error", message: built.error });
      return;
    }
    if (!selected) return;
    const fail = (message: string) => {
      setStatus({ type: "error", message });
      auditResult(built, "failed", message);
    };
    setStatus({ type: "sending" });
    try {
      if (isZpl) {
        const payload = reprintPlanPayload(built.plan);
        const sentOk = (channel: PrintHistoryEntry["channel"]) => {
          recordPrintJob({
            title: selected.title,
            printer: selected.printer,
            kind: "zpl",
            payload,
            ...(channel ? { channel } : {}),
            ...(selected.host ? { host: selected.host } : {}),
            ...(selected.port !== undefined ? { port: selected.port } : {}),
            reprintOf: selected.jobId,
            reprintReason: built.plan.reason,
          });
          auditResult(built, "sent");
          setStatus({ type: "ok", message: zh ? "已发送重印作业" : "Reprint sent" });
        };
        if (selected.channel === "network" && selected.host && selected.port) {
          const result = await sendViaNetwork(selected.host, selected.port, payload);
          if (isNetworkOk(result)) sentOk("network");
          else fail(zh ? "重印发送失败" : "Reprint failed");
          return;
        }
        if (selected.channel === "usb" && selected.printer) {
          const result = await sendZplUsb(selected.printer, payload);
          if (result.kind === "sent") sentOk("usb");
          else fail(zh ? "USB 重印发送失败" : "USB reprint failed");
          return;
        }
        if (selected.channel === "server" && selected.printer) {
          const result = await sendZplServer(selected.printer, payload);
          if (result.kind === "sent") sentOk("server");
          else fail(zh ? "服务端重印发送失败" : "Server reprint failed");
          return;
        }
        if (selected.printer && (!selected.channel || selected.channel === "local")) {
          printQueue.enqueue({
            title: `重印 ${selected.title}`.slice(0, 60),
            printer: selected.printer,
            kind: "zpl",
            payload,
            format: "zpl",
            reprintOf: selected.jobId,
            reprintReason: built.plan.reason,
          });
          auditResult(built, "queued");
          setStatus({ type: "ok", message: zh ? "重印作业已加入打印队列" : "Reprint queued" });
          return;
        }
        fail(zh ? "该作业缺少可用的打印机或通道信息" : "This job has no usable printer or channel");
        return;
      }

      const bytes = decodeHistoryBytes(selected);
      if (!bytes) {
        fail(zh ? "该历史记录缺少可重印的原始数据" : "This history entry has no stored bytes");
        return;
      }
      const copyRawHistory = (channel: PrintHistoryEntry["channel"]) => {
        recordPrintJob({
          title: selected.title,
          printer: selected.printer,
          kind: "raw",
          payload: "",
          format,
          ...(selected.binaryBase64 ? { binaryBase64: selected.binaryBase64 } : {}),
          ...(selected.bitmap ? { bitmap: selected.bitmap } : {}),
          ...(channel ? { channel } : {}),
          ...(selected.host ? { host: selected.host } : {}),
          ...(selected.port !== undefined ? { port: selected.port } : {}),
          reprintOf: selected.jobId,
          reprintReason: built.plan.reason,
        });
      };

      if (format === "gdi") {
        const bm = selected.bitmap;
        if (!bm) {
          fail(zh ? "GDI 作业缺少位图尺寸信息" : "GDI job has no bitmap geometry");
          return;
        }
        if (!selected.printer || (selected.channel && selected.channel !== "local")) {
          fail(zh ? "GDI 重印仅支持本机打印队列" : "GDI reprint only supports local queues");
          return;
        }
        const result = await sendGdiLocal(selected.printer, bytes, bm.width, bm.height, bm.dpi);
        if (result.kind === "error") {
          fail(result.message);
          return;
        }
        copyRawHistory("local");
        auditResult(built, "sent");
        setStatus({ type: "ok", message: zh ? "已通过 GDI 通道重印" : "GDI reprint sent" });
        return;
      }

      if (selected.channel === "network" && selected.host && selected.port) {
        const result = await sendRawViaNetwork(selected.host, selected.port, bytes);
        if (isNetworkOk(result)) {
          copyRawHistory("network");
          auditResult(built, "sent");
          setStatus({ type: "ok", message: zh ? `已发送 ${format.toUpperCase()} 重印作业` : `${format.toUpperCase()} reprint sent` });
        } else {
          fail(zh ? "重印发送失败" : "Reprint failed");
        }
        return;
      }
      if (selected.channel === "usb" && selected.printer) {
        const result = await sendRawUsb(selected.printer, bytes);
        if (result.kind === "sent") {
          copyRawHistory("usb");
          auditResult(built, "sent");
          setStatus({ type: "ok", message: zh ? `已通过 USB 发送 ${format.toUpperCase()} 重印` : `${format.toUpperCase()} USB reprint sent` });
        } else {
          fail(zh ? "USB 重印发送失败" : "USB reprint failed");
        }
        return;
      }
      if (selected.printer && (!selected.channel || selected.channel === "local")) {
        printQueue.enqueue({
          title: `重印 ${selected.title}`.slice(0, 60),
          printer: selected.printer,
          kind: "raw",
          payload: bytes,
          format,
          reprintOf: selected.jobId,
          reprintReason: built.plan.reason,
        });
        auditResult(built, "queued");
        setStatus({ type: "ok", message: zh ? `重印作业已加入打印队列（${format.toUpperCase()}）` : `Reprint queued (${format.toUpperCase()})` });
        return;
      }
      fail(zh ? "该作业缺少可用的打印机或通道信息" : "This job has no usable printer or channel");
    } catch (e) {
      fail(e instanceof Error ? e.message : String(e));
    }
  };

  const exportZpl = () => {
    const built = buildPlan();
    if (!built.ok) {
      setStatus({ type: "error", message: built.error });
      return;
    }
    if (!selected) return;
    if (isZpl) {
      const payload = reprintPlanPayload(built.plan);
      const blob = new Blob([payload], { type: "text/plain;charset=utf-8" });
      const url = URL.createObjectURL(blob);
      const a = document.createElement("a");
      a.href = url;
      a.download = `reprint-${selected.jobId}.zpl`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      return;
    }
    const bytes = decodeHistoryBytes(selected);
    if (!bytes) {
      setStatus({ type: "error", message: zh ? "该历史记录缺少可导出的原始数据" : "No bytes to export" });
      return;
    }
    const blob = new Blob([bytes as BlobPart], { type: "application/octet-stream" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `reprint-${selected.jobId}.${format === "tspl" ? "tspl" : "bin"}`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  const recentAudit = [...audit].reverse().slice(0, 6);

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
                    {formatHistoryTime(entry.createdAt)} · {entry.title} · {historyFormatOf(entry).toUpperCase()} · {entry.pages.length}{zh ? " 页" : "p"} · {entry.printer || (zh ? "未知打印机" : "unknown")}
                  </option>
                ))}
              </select>
            </div>
            {selected && (
              <p className="text-[11px] text-muted">
                {zh ? "作业号" : "Job"} {selected.jobId} · {format.toUpperCase()} · {selected.pages.length} {zh ? "页" : "pages"} · {(selected.totalBytes / 1024).toFixed(1)} KB
                {selected.channel ? ` · ${selected.channel}` : ""}
                {selected.reprintOf ? (zh ? ` · 重印自 ${selected.reprintOf}` : ` · reprint of ${selected.reprintOf}`) : ""}
              </p>
            )}
            {isZpl ? (
              <label className="flex flex-col gap-1">
                <span className={sectionHeadingCls}>{zh ? "重印页码（留空=全部）" : "Pages (blank = all)"}</span>
                <input
                  value={selection}
                  onChange={(e) => setSelection(e.target.value)}
                  placeholder={selected ? `1-${selected.pages.length}` : "1"}
                  className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text"
                />
              </label>
            ) : (
              <p className="text-[11px] text-muted">
                {zh ? `${format.toUpperCase()} 原始作业按整份重印，原始位图不支持挑页或叠加文字水印。` : `${format.toUpperCase()} raw jobs reprint the whole stream; bitmap data cannot be page-selected or watermarked.`}
              </p>
            )}
            <label className="flex flex-col gap-1">
              <span className={sectionHeadingCls}>{zh ? "重印原因（必填）" : "Reason (required)"}</span>
              <input
                value={reason}
                onChange={(e) => setReason(e.target.value)}
                placeholder={zh ? "如：标签破损 / 打印模糊" : "e.g. damaged label"}
                className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text"
              />
            </label>
            {isZpl && (
              <label className="flex items-center gap-2 text-xs text-text">
                <input type="checkbox" checked={watermark} onChange={(e) => setWatermark(e.target.checked)} className="h-3.5 w-3.5 accent-accent" />
                {zh ? "在 ZPL 中加入重印水印标记" : "Add reprint watermark marker"}
              </label>
            )}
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
                  {zh ? (isZpl ? "导出重印 ZPL" : "导出原始数据") : isZpl ? "Export ZPL" : "Export bytes"}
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
        <div className="flex flex-col gap-1.5 border-t border-border pt-2.5">
          <div className="flex items-center justify-between">
            <span className={sectionHeadingCls}>{zh ? "重印审计记录" : "Reprint audit trail"}</span>
            {audit.length > 0 && (
              <button
                type="button"
                className="text-[11px] text-muted hover:text-red-400"
                onClick={() => { clearReprintAudit(); refreshAudit(); }}
              >
                {zh ? "清空审计" : "Clear audit"}
              </button>
            )}
          </div>
          {recentAudit.length === 0 ? (
            <p className="text-[11px] text-muted">{zh ? "暂无重印审计记录。" : "No reprint audit entries yet."}</p>
          ) : (
            <ul className="max-h-28 overflow-y-auto rounded border border-border bg-surface-2/40 px-2 py-1 text-[11px] text-muted">
              {recentAudit.map((event) => (
                <li key={event.id} className="truncate py-0.5" title={event.error ?? ""}>
                  {formatHistoryTime(event.at)} · {event.result} · {event.format.toUpperCase()} · {event.channel} · {event.reason}
                  {event.error ? ` · ${event.error}` : ""}
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </DialogShell>
  );
}