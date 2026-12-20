import { useMemo, useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { serverStringsFor } from "../../locales/serverStrings";
import { listAuditEntries, type AuditEntry } from "../../lib/auditApi";
import { formatTemplate } from "../../lib/formatTemplate";
import { buttonCls, disabledCls, labelCls } from "../ui/formStyles";

type TargetFilter = "all" | "template" | "print_job";

/**
 * Settings → App → My server → Roles & audit. Reads `/audit` only when the
 * operator asks, so installing the app never makes an unsolicited request.
 * The read-only token (`LWLABEL_READONLY_TOKEN`) can browse data but this
 * endpoint stays admin-only and answers 403 for it.
 */
export function ServerAuditSection() {
  const locale = useLabelStore((s) => s.locale);
  const loc = useMemo(() => serverStringsFor(locale), [locale]);
  const [entries, setEntries] = useState<AuditEntry[] | null>(null);
  const [total, setTotal] = useState(0);
  const [filter, setFilter] = useState<TargetFilter>("all");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = async (next: TargetFilter = filter) => {
    setLoading(true);
    setError(null);
    const result = await listAuditEntries({
      limit: 50,
      ...(next === "all" ? {} : { targetType: next }),
    });
    if (result.kind === "ok") {
      setEntries(result.value.entries);
      setTotal(result.value.total);
    } else {
      setEntries([]);
      setTotal(0);
      if (result.kind === "no_server") setError(loc.auditNoServer);
      else if (result.kind === "unauthorized") setError(loc.auditUnauthorized);
      else if (result.kind === "unreachable") setError(loc.auditUnreachable);
      else setError(formatTemplate(loc.auditErrorFmt, { e: result.message }));
    }
    setLoading(false);
  };

  const pickFilter = (next: TargetFilter) => {
    setFilter(next);
    void load(next);
  };

  const actionLabel = (action: string): string => loc.auditActions[action] ?? action;

  return (
    <section className="flex flex-col gap-2">
      <h3 className={labelCls}>{loc.auditHeading}</h3>
      <span className="text-[10px] text-muted max-w-md">{loc.auditHint}</span>

      <div className="flex flex-wrap items-center gap-1.5">
        {(
          [
            ["all", loc.auditFilterAll],
            ["template", loc.auditFilterTemplates],
            ["print_job", loc.auditFilterPrints],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            aria-pressed={filter === id}
            onClick={() => pickFilter(id)}
            className={`rounded border px-2 py-0.5 text-[11px] transition-colors ${
              filter === id
                ? "border-accent/50 bg-accent/10 text-accent"
                : "border-border bg-surface-2 text-muted hover:text-text"
            }`}
          >
            {label}
          </button>
        ))}
        <button
          type="button"
          className={`${buttonCls} ${disabledCls} ml-auto`}
          disabled={loading}
          onClick={() => void load()}
        >
          {loading ? loc.auditLoading : loc.auditRefresh}
        </button>
      </div>

      {error && <span className="text-[10px] font-mono text-error">{error}</span>}
      {entries !== null && !error && entries.length === 0 && (
        <span className="text-[10px] font-mono text-muted">{loc.auditEmpty}</span>
      )}
      {entries !== null && !error && entries.length > 0 && (
        <>
          <span className="text-[10px] font-mono text-muted">
            {formatTemplate(loc.auditCountFmt, { shown: String(entries.length), total: String(total) })}
          </span>
          <div className="flex max-h-56 max-w-2xl flex-col gap-1 overflow-auto">
            {entries.map((entry) => (
              <div key={entry.id} className="rounded border border-border px-2.5 py-1.5 font-mono text-[10px]">
                <div className="flex min-w-0 items-center gap-2">
                  <span className="shrink-0 text-muted">{new Date(entry.ts).toLocaleString()}</span>
                  <span className="shrink-0 text-text">{actionLabel(entry.action)}</span>
                  <span className="min-w-0 truncate text-muted" title={entry.targetId ?? undefined}>
                    {entry.targetType}
                    {entry.targetId ? ` · ${entry.targetId}` : ""}
                  </span>
                  <span className="ml-auto shrink-0 rounded bg-surface-2 px-1 text-muted">
                    {entry.actor} · {entry.role === "admin" ? loc.auditRoleAdmin : loc.auditRoleViewer}
                  </span>
                </div>
                {entry.detail && (
                  <div className="mt-0.5 truncate text-muted" title={entry.detail}>
                    {entry.detail}
                  </div>
                )}
              </div>
            ))}
          </div>
        </>
      )}
    </section>
  );
}