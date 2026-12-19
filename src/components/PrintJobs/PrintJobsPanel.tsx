import { useEffect, useId, useMemo, useState } from "react";
import { ArrowPathIcon } from "@heroicons/react/24/outline";
import { useLabelStore } from "../../store/labelStore";
import { printJobsStringsFor, type PrintJobsStrings } from "../../locales/printJobsStrings";
import { mergeRows, printJobsFailureText, type Row } from "./rows";
import type { ServerFailure } from "../../lib/serverClient";
import * as api from "../../lib/printJobsApi";
import { exportPrintRows } from "./exportRows";
import { readPrintLog } from "../../lib/printAudit";
import { DialogShell } from "../ui/DialogShell";
import { DialogHeader } from "../ui/DialogHeader";
import { StatsView } from "./StatsView";
import { printStatsStrings } from "../../locales/printStatsStrings";
import { DeviceOpsView } from "./DeviceOpsView";
import { deviceOpsStrings, type DeviceOpsStrings } from "../../locales/deviceOpsStrings";

/** The print-log drawer; renders nothing while closed, so its state resets each open. */
export function PrintJobsPanel() {
  const open = useLabelStore((s) => s.printJobsOpen);
  const setOpen = useLabelStore((s) => s.setPrintJobsOpen);
  const locale = useLabelStore((s) => s.locale);
  const t = useMemo(() => printJobsStringsFor(locale), [locale]);
  if (!open) return null;
  return <Drawer t={t} s={printStatsStrings(locale)} ops={deviceOpsStrings(locale)} onClose={() => setOpen(false)} />;
}

const statusClass = (status: string): string =>
  status === "sent"
    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
    : status === "failed"
      ? "bg-rose-100 text-rose-800 dark:bg-rose-900/40 dark:text-rose-300"
      : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";

const stamp = (iso: string): string => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
};

function Drawer({ t, s, ops, onClose }: { t: PrintJobsStrings; s: ReturnType<typeof printStatsStrings>; ops: DeviceOpsStrings; onClose: () => void }) {
  const titleId = useId();
  const subtitleId = useId();
  const [rows, setRows] = useState<Row[]>([]);
  const [failure, setFailure] = useState<ServerFailure | null>(null);
  const [loading, setLoading] = useState(true);
  const [status, setStatus] = useState("");
  const [needle, setNeedle] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [reloadAt, setReloadAt] = useState(0);
  const [statsMode, setStatsMode] = useState(false);
  const [opsMode, setOpsMode] = useState(false);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());

  const toggleChecked = (key: string) =>
    setChecked((prev) => {
      const next = new Set(prev);
      if (next.has(key)) next.delete(key);
      else next.add(key);
      return next;
    });

  useEffect(() => {
    let alive = true;
    void (async () => {
      const [server, local] = await Promise.all([api.listPrintJobs({ limit: 200 }), readPrintLog(300)]);
      if (!alive) return;
      const imported = new Set(
        server.kind === "ok" ? server.value.jobs.filter((j) => j.id.startsWith("local-")).map((j) => j.id) : [],
      );
      const kept = local.filter((row) => !imported.has(`local-${row.ts}`));
      setRows(mergeRows(server, kept));
      setFailure(server.kind === "ok" ? null : server);
      setLoading(false);
    })();
    return () => {
      alive = false;
    };
  }, [reloadAt]);

  const shown = useMemo(() => {
    const q = needle.trim().toLowerCase();
    return rows.filter((row) => {
      if (status && row.status !== status) return false;
      if (!q) return true;
      return [row.printerId, row.operator ?? "", row.template ?? "", row.channel].some((v) => v.toLowerCase().includes(q));
    });
  }, [rows, status, needle]);

  const allVisibleChecked = shown.length > 0 && shown.every((r) => checked.has(r.key));
  const toggleAllVisible = () =>
    setChecked((prev) => {
      if (allVisibleChecked) {
        const next = new Set(prev);
        for (const r of shown) next.delete(r.key);
        return next;
      }
      const next = new Set(prev);
      for (const r of shown) next.add(r.key);
      return next;
    });

  const selectedRow = shown.find((row) => row.key === selected) ?? rows.find((row) => row.key === selected) ?? null;

  const importLocal = async () => {
    setBusy(true);
    setNotice("");
    const local = await readPrintLog(300);
    const made = await api.importLocalPrintJobs(local);
    setBusy(false);
    setNotice(made.kind === "ok" ? t.importedFmt.replace("{imported}", String(made.value.imported)).replace("{skipped}", String(made.value.skipped)) : printJobsFailureText(made, t));
    if (made.kind === "ok") setReloadAt((n) => n + 1);
  };

  const reprint = async (row: Row) => {
    if (!row.job) return;
    setBusy(true);
    setNotice("");
    const made = await api.reprintJob(row.job.id);
    setBusy(false);
    if (made.kind !== "ok") {
      setNotice(printJobsFailureText(made, t));
      return;
    }
    setNotice(t.reprintDoneFmt.replace("{id}", made.value.id.slice(0, 8)));
    setReloadAt((n) => n + 1);
  };

  const bulkReprint = async () => {
    const targets = rows.filter((r) => checked.has(r.key) && r.canReprint && r.job);
    const blocked = checked.size - targets.length;
    setBusy(true);
    setNotice("");
    let done = 0;
    for (const row of targets) {
      if (!row.job) continue;
      const made = await api.reprintJob(row.job.id);
      if (made.kind === "ok") done++;
    }
    setBusy(false);
    setChecked(new Set());
    setNotice(
      blocked > 0
        ? `${t.bulkDoneFmt.replace("{done}", String(done))}；${t.bulkBlockedFmt.replace("{blocked}", String(blocked))}`
        : t.bulkDoneFmt.replace("{done}", String(done)),
    );
    setReloadAt((n) => n + 1);
  };

  const body = () => {
    if (loading) return <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted">{t.loading}</div>;
    return (
      <div className="flex min-h-0 flex-1">
        <div className="flex min-h-0 w-[62%] flex-col border-r border-border">
          {failure && (
            <p className="border-b border-border px-3 py-2 text-[11px] text-amber-700 dark:text-amber-400">
              {printJobsFailureText(failure, t)}
            </p>
          )}
          <div className="min-h-0 flex-1 overflow-auto">
            {shown.length === 0 ? (
              <p className="p-6 text-xs text-muted">{t.empty}</p>
            ) : (
              <table className="w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-border text-left text-muted">
                    <th className="px-2 py-2">
                      <input
                        type="checkbox"
                        checked={allVisibleChecked}
                        onChange={toggleAllVisible}
                        aria-label={t.selectAll}
                      />
                    </th>
                    <th className="px-3 py-2 font-medium">{t.at}</th>
                    <th className="px-2 py-2 font-medium">{t.source}</th>
                    <th className="px-2 py-2 font-medium">{t.printer}</th>
                    <th className="px-2 py-2 font-medium">{t.channel}</th>
                    <th className="px-2 py-2 font-medium">{t.status}</th>
                    <th className="px-2 py-2 font-medium">{t.template}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row) => (
                    <tr
                      key={row.key}
                      onClick={() => setSelected(row.key)}
                      className={`cursor-pointer border-b border-border/60 hover:bg-surface-2 ${selected === row.key ? "bg-surface-2" : ""}`}
                    >
                      <td className="px-2 py-2" onClick={(e) => e.stopPropagation()}>
                        <input
                          type="checkbox"
                          checked={checked.has(row.key)}
                          onChange={() => toggleChecked(row.key)}
                          aria-label={t.select}
                        />
                      </td>
                      <td className="px-3 py-2 text-muted">{stamp(row.at)}</td>
                      <td className="px-2 py-2 text-muted">{row.source === "server" ? t.server : t.local}</td>
                      <td className="px-2 py-2 text-text">{row.printerId}</td>
                      <td className="px-2 py-2 text-muted">{row.channel}</td>
                      <td className="px-2 py-2">
                        <span className={`rounded px-1.5 py-0.5 text-[11px] ${statusClass(row.status)}`}>{rowStatus(row.status, t)}</span>
                      </td>
                      <td className="px-2 py-2 text-muted">{row.template ?? "—"}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        <div className="flex min-h-0 w-[38%] flex-col">
          {!selectedRow ? (
            <p className="p-6 text-xs text-muted">{t.detail}</p>
          ) : (
            <>
              <div className="flex flex-wrap items-center gap-2 border-b border-border p-3">
                <span className="text-xs font-medium text-text">{stamp(selectedRow.at)}</span>
                <button
                  type="button"
                  disabled={busy || !selectedRow.canReprint}
                  title={selectedRow.canReprint ? t.reprint : t.localNoPayload}
                  onClick={() => void reprint(selectedRow)}
                  className="rounded bg-accent px-2.5 py-1 text-xs text-white disabled:opacity-40"
                >
                  {t.reprint}
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto p-3 text-xs">
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5">
                  <dt className="text-muted">{t.printer}</dt>
                  <dd className="text-text">{selectedRow.printerId}</dd>
                  <dt className="text-muted">{t.channel}</dt>
                  <dd className="text-text">{selectedRow.channel}</dd>
                  <dt className="text-muted">{t.status}</dt>
                  <dd className="text-text">{rowStatus(selectedRow.status, t)}</dd>
                  {selectedRow.operator && (
                    <>
                      <dt className="text-muted">{t.operator}</dt>
                      <dd className="text-text">{selectedRow.operator}</dd>
                    </>
                  )}
                  {selectedRow.template && (
                    <>
                      <dt className="text-muted">{t.template}</dt>
                      <dd className="text-text">{selectedRow.template}</dd>
                    </>
                  )}
                  {selectedRow.copies > 1 && (
                    <>
                      <dt className="text-muted">{t.copies}</dt>
                      <dd className="text-text">{selectedRow.copies}</dd>
                    </>
                  )}
                  {selectedRow.reprintOf && (
                    <>
                      <dt className="text-muted">{t.reprint}</dt>
                      <dd className="text-text">{t.reprintOfFmt.replace("{id}", selectedRow.reprintOf.slice(0, 8))}</dd>
                    </>
                  )}
                  {selectedRow.error && (
                    <>
                      <dt className="text-muted">{t.error}</dt>
                      <dd className="text-rose-600 dark:text-rose-400">{selectedRow.error}</dd>
                    </>
                  )}
                </dl>
                {selectedRow.payload && (
                  <>
                    <h3 className="mt-4 mb-1 text-xs font-medium text-text">{t.payload}</h3>
                    <pre className="max-h-64 overflow-auto rounded border border-border bg-surface-2 p-2 text-[11px] whitespace-pre-wrap break-all text-muted">
                      {selectedRow.payload}
                    </pre>
                  </>
                )}
                {selectedRow.dataSnapshot && (
                  <>
                    <h3 className="mt-4 mb-1 text-xs font-medium text-text">{t.data}</h3>
                    <pre className="max-h-32 overflow-auto rounded border border-border bg-surface-2 p-2 text-[11px] whitespace-pre-wrap break-all text-muted">
                      {selectedRow.dataSnapshot}
                    </pre>
                  </>
                )}
                {!selectedRow.canReprint && selectedRow.source === "local" && (
                  <p className="mt-3 text-[11px] text-muted">{t.localNoPayload}</p>
                )}
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <DialogShell onClose={onClose} labelledBy={titleId} describedBy={subtitleId} boxClassName="bg-surface border border-border rounded-lg shadow-2xl w-[1000px] max-w-[96vw] h-[84vh] max-h-[90vh] flex flex-col overflow-hidden">
      <DialogHeader titleId={titleId} subtitleId={subtitleId} title={t.title} subtitle={t.subtitle} onClose={onClose} closeLabel={t.close} />
      <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
        <input
          value={needle}
          onChange={(e) => setNeedle(e.target.value)}
          placeholder={`${t.printer} / ${t.operator}`}
          className="w-56 rounded border border-border bg-surface px-2 py-1.5 text-xs text-text outline-none focus:border-accent"
        />
        <select
          value={status}
          onChange={(e) => setStatus(e.target.value)}
          className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text outline-none focus:border-accent"
        >
          <option value="">{t.all}</option>
          <option value="sent">{t.sent}</option>
          <option value="failed">{t.failed}</option>
          <option value="queued">{t.queued}</option>
        </select>
        <button
          type="button"
          disabled={busy}
          onClick={() => setReloadAt((n) => n + 1)}
          title={t.refresh}
          aria-label={t.refresh}
          className="flex items-center gap-1 rounded border border-border px-2 py-1.5 text-xs text-muted hover:text-text disabled:opacity-40"
        >
          <ArrowPathIcon className="h-3.5 w-3.5" />
        </button>
        {checked.size > 0 && (
          <span className="flex items-center gap-2">
            <span className="text-[11px] text-muted whitespace-nowrap">{t.selectedFmt.replace("{n}", String(checked.size))}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() => void bulkReprint()}
              className="rounded bg-accent px-2.5 py-1.5 text-xs text-white disabled:opacity-40"
            >
              {t.bulkReprint}
            </button>
            <button
              type="button"
              onClick={() => setChecked(new Set())}
              className="rounded border border-border px-2 py-1.5 text-xs text-text hover:bg-surface-2"
            >
              {t.clearSelection}
            </button>
          </span>
        )}
        <button
          type="button"
          disabled={busy}
          onClick={() => void importLocal()}
          className="rounded border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
        >
          {t.importLocal}
        </button>
        <button
          type="button"
          onClick={() => { setStatsMode((v) => !v); setOpsMode(false); }}
          className={`rounded border px-2.5 py-1.5 text-xs ${statsMode ? "border-accent text-accent" : "border-border text-text hover:bg-surface-2"}`}
        >
          {s.open}
        </button>
        <button
          type="button"
          onClick={() => { setOpsMode((v) => !v); setStatsMode(false); }}
          className={`rounded border px-2.5 py-1.5 text-xs ${opsMode ? "border-accent text-accent" : "border-border text-text hover:bg-surface-2"}`}
        >
          {ops.open}
        </button>
        <button
          type="button"
          disabled={busy || shown.length === 0}
          onClick={() => void exportPrintRows(shown, t)}
          className="ml-auto rounded border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
        >
          {t.exportCsv}
        </button>
      </div>
      {opsMode ? <DeviceOpsView /> : statsMode ? <StatsView t={t} s={s} /> : body()}
      {notice && <div className="border-t border-border px-4 py-2 text-xs text-amber-700 dark:text-amber-400">{notice}</div>}
    </DialogShell>
  );
}

const rowStatus = (status: string, t: PrintJobsStrings): string =>
  status === "sent" ? t.sent : status === "failed" ? t.failed : status === "queued" ? t.queued : status;

