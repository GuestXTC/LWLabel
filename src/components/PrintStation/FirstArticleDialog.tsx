import { XMarkIcon, CheckCircleIcon, ExclamationTriangleIcon, ArrowPathIcon } from "@heroicons/react/24/outline";
import { CheckCircleIcon as CheckSolid, ExclamationTriangleIcon as WarnSolid } from "@heroicons/react/16/solid";
import { useMemo, useState, type FormEvent } from "react";
import { applyFormAnswers } from "@lwlabel/core/lib/printForm";
import { useT } from "../../hooks/useT";
import { useLabelStore } from "../../store/labelStore";
import { firstArticleStrings } from "../../locales/firstArticleStrings";
import { firstArticleExpected, firstArticleNow, verifyFirstArticle, findDuplicateCodes, firstArticleCompliance } from "../../lib/firstArticle";
import { DialogShell } from "../ui/DialogShell";
import { primaryButtonCls } from "../ui/formStyles";

/** First-article (首件) check: scan the first printed label and compare it with
 *  the active data row before releasing a batch. Verification is keyed to the
 *  current expected values; any label/data change invalidates a previous pass. */
export function FirstArticleDialog() {
  const open = useLabelStore((s) => s.firstArticleOpen);
  if (!open) return null;
  return <FirstArticleCheck />;
}

function ExpectedGroup({ heading, children }: { heading: string; children: React.ReactNode }) {
  return (
    <div className="flex flex-col gap-1">
      <span className="text-[10px] font-medium uppercase tracking-wide text-muted">{heading}</span>
      <ul className="flex flex-col gap-1">{children}</ul>
    </div>
  );
}

function FirstArticleCheck() {
  const t = useT();
  const locale = useLabelStore((s) => s.locale);
  const fa = firstArticleStrings(locale);
  const setOpen = useLabelStore((s) => s.setFirstArticleOpen);
  const verified = useLabelStore((s) => s.firstArticleVerified);
  const setVerified = useLabelStore((s) => s.setFirstArticleVerified);

  const pages = useLabelStore((s) => s.pages);
  const pageIndex = useLabelStore((s) => s.currentPageIndex);
  const baseVariables = useLabelStore((s) => s.variables);
  const printForm = useLabelStore((s) => s.printForm);
  const runtimeAnswers = useLabelStore((s) => s.runtimeAnswers);
  const columnMapping = useLabelStore((s) => s.columnMapping);
  const dataset = useLabelStore((s) => s.dataset);
  const scripts = useLabelStore((s) => s.label.scripts);

  const variables = useMemo(
    () => (runtimeAnswers && printForm ? applyFormAnswers(baseVariables, printForm, runtimeAnswers) : baseVariables),
    [baseVariables, printForm, runtimeAnswers],
  );
  const state = useMemo(() => ({ pages, variables, columnMapping, dataset, pageIndex, scripts }), [pages, variables, columnMapping, dataset, pageIndex, scripts]);
  const expected = useMemo(() => firstArticleExpected(state), [state]);
  const duplicates = useMemo(() => findDuplicateCodes(state), [state]);
  const isVerified = verified !== null && verified.fingerprint === expected.fingerprint;

  const [scan, setScan] = useState("");
  const [recentScans, setRecentScans] = useState<string[]>([]);
  const [message, setMessage] = useState<{ tone: "ok" | "bad"; text: string; detail?: string; notes?: string[] } | null>(null);

  const close = () => setOpen(false);
  const resetScan = () => {
    setScan("");
    setMessage(null);
    setVerified(null);
  };
  const check = (e?: FormEvent) => {
    e?.preventDefault();
    const verdict = verifyFirstArticle(expected, scan, { seen: recentScans });
    if (verdict.ok) {
      const compliance = firstArticleCompliance(scan);
      if (compliance.blocked) {
        setVerified(null);
        setMessage({
          tone: "bad",
          text: fa.complianceBlocked,
          detail: compliance.issues.map((i) => i.detail).join("; "),
        });
        return;
      }
      const kindLabel = verdict.kind === "barcode" ? fa.kindBarcode : verdict.kind === "text" ? fa.kindText : fa.kindVariable;
      const notes = compliance.issues.map((i) => i.detail);
      if (compliance.hri) notes.unshift(`${fa.hriLabel}: ${compliance.hri}`);
      setVerified({ fingerprint: verdict.fingerprint, value: verdict.value, kind: verdict.kind, label: verdict.label, at: firstArticleNow() });
      setRecentScans((prev) => [...prev, verdict.value]);
      setMessage({
        tone: "ok",
        text: fa.passedFmt.replace("{kind}", kindLabel).replace("{value}", verdict.value),
        ...(notes.length > 0 ? { notes } : {}),
      });
      return;
    }
    setVerified(null);
    if (verdict.reason === "empty") {
      setMessage({ tone: "bad", text: fa.emptyError });
    } else if (verdict.reason === "nothing") {
      setMessage({ tone: "bad", text: fa.nothing });
    } else if (verdict.reason === "duplicate") {
      setMessage({ tone: "bad", text: fa.duplicateScanTitle, detail: verdict.expected.join(" | ") });
    } else {
      setMessage({
        tone: "bad",
        text: fa.mismatchTitle,
        detail: verdict.expected.length > 0 ? `${fa.mismatchFmt.replace("{scan}", scan.trim())} ·  ${fa.expectedHeading}: ${verdict.expected.join(" | ")}` : fa.mismatchFmt.replace("{scan}", scan.trim()),
      });
    }
  };

  const rowLabel = dataset && dataset.rows.length > 0
    ? fa.rowFmt.replace("{row}", String((dataset.activeRowIndex ?? 0) + 1))
    : fa.noData;

  return (
    <DialogShell
      portal
      onClose={close}
      labelledBy="first-article-title"
      boxClassName="bg-surface border border-border rounded-xl shadow-2xl flex flex-col w-[640px] max-w-[94vw] max-h-[88vh] overflow-hidden"
    >
      <div className="flex items-start justify-between gap-4 px-5 py-3.5 border-b border-border shrink-0">
        <div className="min-w-0">
          <span id="first-article-title" className="text-[15px] font-semibold text-text">{fa.title}</span>
          <p className="mt-0.5 text-[11px] leading-relaxed text-muted">{fa.subtitle}</p>
        </div>
        <button
          onClick={close}
          aria-label={t.app.close}
          data-testid="first-article-close"
          className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-muted transition-colors hover:bg-surface-2 hover:text-text"
        >
          <XMarkIcon className="w-4 h-4" />
        </button>
      </div>

      <div className="flex-1 min-h-0 overflow-y-auto px-5 py-4 flex flex-col gap-4">
        {duplicates.length > 0 && (
          <div role="alert" className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-600">
            <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <div className="min-w-0 flex flex-col gap-1">
              <span className="font-medium">{fa.duplicateBatchTitle}</span>
              <ul className="flex flex-col gap-0.5 font-mono">
                {duplicates.slice(0, 5).map((d) => (
                  <li key={`${d.objectId}:${d.value}`} className="break-all">
                    {fa.duplicateBatchFmt.replace("{value}", d.value).replace("{rows}", d.rows.join(", "))}
                  </li>
                ))}
              </ul>
            </div>
          </div>
        )}

        {verified && !isVerified && (
          <div className="flex items-start gap-2 rounded-lg border border-amber-500/40 bg-amber-500/10 px-3 py-2 text-[11px] text-amber-500">
            <ExclamationTriangleIcon className="w-4 h-4 shrink-0 mt-0.5" />
            <span>{fa.staleHint}</span>
          </div>
        )}

        <form onSubmit={check} className="flex flex-col gap-2">
          <label htmlFor="first-article-input" className="text-xs font-medium text-text">{fa.inputLabel}</label>
          <div className="flex gap-2">
            <input
              id="first-article-input"
              autoFocus
              value={scan}
              onChange={(e) => {
                setScan(e.target.value);
                setMessage(null);
              }}
              placeholder={fa.placeholder}
              className="flex-1 min-w-0 rounded-lg border border-border bg-surface-2/50 px-3 py-2 font-mono text-sm text-text outline-none focus:border-accent"
            />
            <button type="submit" className={primaryButtonCls}>{fa.verify}</button>
          </div>
          <span className="font-mono text-[10px] text-muted">{rowLabel}</span>
        </form>

        {message && (
          <div
            role={message.tone === "ok" ? "status" : "alert"}
            className={`flex items-start gap-2 rounded-lg border px-3 py-2.5 text-xs ${
              message.tone === "ok"
                ? "border-green-500/40 bg-green-500/10 text-green-500"
                : "border-red-500/40 bg-red-500/10 text-red-400"
            }`}
          >
            {message.tone === "ok"
              ? <CheckSolid className="w-4 h-4 shrink-0 mt-0.5" />
              : <WarnSolid className="w-4 h-4 shrink-0 mt-0.5" />}
            <div className="min-w-0 flex flex-col gap-1">
              <span className="font-medium">{message.text}</span>
              {message.detail && <span className="font-mono text-[10px] break-all opacity-90">{message.detail}</span>}
              {message.notes && message.notes.length > 0 && (
                <ul className="flex flex-col gap-0.5 font-mono text-[10px] break-all opacity-90">
                  {message.notes.map((note) => <li key={note}>{note}</li>)}
                </ul>
              )}
            </div>
          </div>
        )}

        {isVerified && verified && (
          <div className="flex items-center gap-2 rounded-lg border border-green-500/40 bg-green-500/10 px-3 py-2 text-xs text-green-500">
            <CheckCircleIcon className="w-4 h-4 shrink-0" />
            <span className="font-medium">{fa.passedTitle}</span>
            <span className="font-mono text-[10px] opacity-80">
              {verified.label} · {verified.value} · {new Date(verified.at).toLocaleTimeString()}
            </span>
            <button
              type="button"
              onClick={resetScan}
              className="ml-auto inline-flex items-center gap-1 rounded border border-green-500/40 px-2 py-1 font-mono text-[10px] hover:bg-green-500/10"
            >
              <ArrowPathIcon className="w-3 h-3" />{fa.rescan}
            </button>
          </div>
        )}

        <div className="rounded-lg border border-border">
          <div className="px-3 py-2 border-b border-border text-xs font-medium text-text">{fa.expectedHeading}</div>
          <div className="px-3 py-2.5 flex flex-col gap-2.5 text-[11px]">
            {expected.codes.length > 0 && (
              <ExpectedGroup heading={fa.barcodeHeading}>
                {expected.codes.map((c) => (
                  <li key={c.objectId} className="flex items-baseline gap-2">
                    <span className="shrink-0 font-mono text-[10px] text-muted">{c.type}</span>
                    <span className="font-mono text-text break-all">{c.value}</span>
                  </li>
                ))}
              </ExpectedGroup>
            )}
            {expected.codes.length === 0 && expected.texts.length > 0 && (
              <ExpectedGroup heading={fa.textHeading}>
                {expected.texts.map((c) => (
                  <li key={c.objectId} className="font-mono text-text break-all">{c.value}</li>
                ))}
              </ExpectedGroup>
            )}
            {expected.fields.length > 0 && (
              <ExpectedGroup heading={fa.fieldsHeading}>
                {expected.fields.map((f) => (
                  <li key={f.name} className="flex items-baseline gap-2">
                    <span className="shrink-0 font-mono text-[10px] text-muted">{f.name}</span>
                    <span className="font-mono text-text break-all">{f.value || "—"}</span>
                  </li>
                ))}
              </ExpectedGroup>
            )}
            {expected.codes.length === 0 && expected.texts.length === 0 && expected.fields.length === 0 && (
              <span className="text-muted">{fa.nothing}</span>
            )}
          </div>
        </div>
      </div>

      <div className="flex justify-end px-5 py-3 border-t border-border shrink-0">
        <button type="button" onClick={close} className="rounded-lg border border-border px-3 py-1.5 text-xs text-muted hover:bg-surface-2 hover:text-text transition-colors">
          {fa.close}
        </button>
      </div>
    </DialogShell>
  );
}