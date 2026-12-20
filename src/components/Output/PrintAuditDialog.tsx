import { useCallback, useEffect, useId, useState } from "react";
import { XMarkIcon } from "@heroicons/react/16/solid";
import { DialogShell } from "../ui/DialogShell";
import { buttonCls } from "../ui/formStyles";
import {
  clearPrintLog,
  exportPrintLog,
  readFailedPayload,
  readPrintLog,
  type PrintLogEntry,
} from "../../lib/printAudit";
import { sendViaNetwork } from "../../lib/zebraPrint";
import { useLabelStore } from "../../store/labelStore";
import { printAuditStrings } from "../../locales/printAuditStrings";
import { printDiagnosisStrings } from "../../locales/printDiagnosisStrings";
import { diagnosePrintFailure } from "../../lib/printDiagnosis";

const RESULT_TONE: Record<string, string> = {
  sent: "text-green-400",
  refused: "text-red-400",
  unreachable: "text-red-400",
  error: "text-red-400",
};

function stamp(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
}

/** `host:port` -> host and port; null when the row came from a local queue. */
function splitTarget(target: string): { host: string; port: number } | null {
  const at = target.lastIndexOf(":");
  if (at <= 0) return null;
  const port = Number(target.slice(at + 1));
  if (!Number.isInteger(port) || port <= 0 || port > 65535) return null;
  return { host: target.slice(0, at), port };
}

interface RowState {
  /* reserved for per-row progress when a reprint runs */
  busy?: boolean;
  message?: string;
}

/** 打印审计：每次发送的通道、目标、结果与耗时，失败件可原样重发。 */
export function PrintAuditDialog({ onClose }: { onClose: () => void }) {
  const titleId = useId();
  const locale = useLabelStore((x) => x.locale);
  const a = printAuditStrings(locale);
  const ds = printDiagnosisStrings(locale);
  const resultText = (kind: string): string =>
    kind === "sent"
      ? a.resultSent
      : kind === "refused"
        ? a.resultRefused
        : kind === "unreachable"
          ? a.resultUnreachable
          : kind === "error"
            ? a.resultError
            : kind;
  const [entries, setEntries] = useState<PrintLogEntry[]>([]);
  const [note, setNote] = useState("");
  const [rows, setRows] = useState<Record<string, RowState>>({});

  const refresh = useCallback(async () => {
    setEntries(await readPrintLog());
  }, []);

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function handleExport() {
    try {
      const saved = await exportPrintLog(entries);
      setNote(saved ? a.exported : "");
    } catch {
      setNote(a.exportFailed);
    }
  }

  async function handleClear() {
    if (!window.confirm(a.confirmClear)) return;
    await clearPrintLog();
    setNote(a.cleared);
    await refresh();
  }

  async function handleResend(entry: PrintLogEntry) {
    const payloadPath = entry.payloadPath;
    if (!payloadPath) return;
    const target = splitTarget(entry.target);
    if (!target) {
      setRows((r) => ({ ...r, [payloadPath]: { message: a.networkOnly } }));
      return;
    }
    setRows((r) => ({ ...r, [payloadPath]: { busy: true } }));
    try {
      const zpl = await readFailedPayload(payloadPath);
      // Resending keeps the original file identity, so the log still points at the design.
      const result = await sendViaNetwork(target.host, target.port, zpl, {
        fileName: entry.fileName,
        filePath: entry.filePath,
        copies: entry.copies,
      });
      const ok = result.kind === "sent" || result.kind === "no_response";
      setRows((r) => ({
        ...r,
        [payloadPath]: {
          message: ok ? a.resent : a.resendFailedFmt.replace("{e}", String(result.kind)),
        },
      }));
      if (ok) await refresh();
    } catch (e) {
      setRows((r) => ({
        ...r,
        [payloadPath]: {
          message: a.resendFailedFmt.replace("{e}", e instanceof Error ? e.message : String(e)),
        },
      }));
    }
  }

  const failed = entries.filter((e) => e.result !== "sent").length;

  return (
    <DialogShell
      onClose={onClose}
      labelledBy={titleId}
      portal
      boxClassName="bg-surface border border-border rounded-lg w-[58rem] max-w-[95vw] max-h-[85vh] flex flex-col shadow-2xl"
    >
      <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-3 border-b border-border">
        <h2 id={titleId} className="text-sm font-medium text-text">
          {a.title}
        </h2>
        <button
          type="button"
          onClick={onClose}
          aria-label={a.close}
          className="p-0.5 rounded text-muted hover:text-text hover:bg-surface-2 transition-colors"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex shrink-0 items-center justify-between gap-2 px-4 py-2 border-b border-border">
        <span className="font-mono text-[10px] text-muted">
          {a.summaryFmt.replace("{t}", String(entries.length)).replace("{f}", String(failed))}
          {note && <span className="ml-2 text-green-400">{note}</span>}
        </span>
        <div className="flex items-center gap-2">
          <button type="button" className={buttonCls} onClick={() => void refresh()}>
            {a.refresh}
          </button>
          <button type="button" className={buttonCls} onClick={() => void handleExport()} disabled={entries.length === 0}>
            {a.exportCsv}
          </button>
          <button type="button" className={buttonCls} onClick={() => void handleClear()} disabled={entries.length === 0}>
            {a.clear}
          </button>
        </div>
      </div>

      <div className="flex min-h-0 flex-col gap-1 overflow-auto px-4 py-3">
        {entries.length === 0 ? (
          <p className="font-mono text-[10px] text-muted">{a.empty}</p>
        ) : (
          [...entries].reverse().map((e, i) => {
            const key = e.payloadPath ?? `${e.ts}-${i}`;
            const row = rows[key];
            return (
              <div
                key={key}
                className="flex flex-col gap-0.5 rounded border border-border px-2.5 py-1.5 font-mono text-[10px]"
              >
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-muted">{stamp(e.ts)}</span>
                  <span
                    className="min-w-0 truncate text-text"
                    title={e.fileName ?? a.noFile}
                  >
                    {e.fileName ?? a.noFile}
                  </span>
                  {e.copies != null && (
                    <span
                      className="shrink-0 rounded bg-surface-2 px-1 text-muted"
                      title={a.colCopies}
                    >
                      {a.copiesFmt.replace("{n}", String(e.copies))}
                    </span>
                  )}
                  <span className={`shrink-0 ${RESULT_TONE[e.result] ?? "text-text"}`}>{resultText(e.result)}</span>
                  <span className="ml-auto shrink-0 text-muted">
                    {e.bytes} B · {a.attemptsFmt.replace("{n}", String(e.attempts))} · {e.durationMs} ms
                  </span>
                  {row?.message && <span className="shrink-0 text-green-400">{row.message}</span>}
                  {e.payloadPath && e.result !== "sent" ? (
                    <button
                      type="button"
                      className={`${buttonCls} shrink-0 whitespace-nowrap`}
                      disabled={row?.busy}
                      onClick={() => void handleResend(e)}
                    >
                      {row?.busy ? a.resending : a.resend}
                    </button>
                  ) : null}
                </div>
                <div className="flex min-w-0 items-center gap-2 text-muted">
                  <span className="min-w-0 max-w-[60%] truncate" title={e.filePath ?? a.noPath}>
                    {e.filePath ?? a.noPath}
                  </span>
                  <span className="shrink-0 text-border">·</span>
                  <span className="min-w-0 truncate" title={e.target}>
                    {e.target}
                  </span>
                  {e.detail && (
                    <>
                      <span className="shrink-0 text-border">·</span>
                      <span className="min-w-0 truncate text-red-400" title={e.detail}>
                        {e.detail}
                      </span>
                    </>
                  )}
                </div>
                {e.result !== "sent" && (() => {
                  const diag = ds.kinds[diagnosePrintFailure(e.detail, e.result)];
                  return (
                    <div className="flex flex-wrap items-baseline gap-x-2 text-muted">
                      <span className="font-medium text-amber-500">{ds.title} · {diag.title}</span>
                      <span className="min-w-0 truncate" title={diag.hint}>{diag.hint}</span>
                    </div>
                  );
                })()}
              </div>
            );
          })
        )}
      </div>
    </DialogShell>
  );
}
