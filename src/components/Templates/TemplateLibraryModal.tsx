import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { ArrowPathIcon, PlusIcon } from "@heroicons/react/24/outline";
import { serializeDesign } from "@lwlabel/core/lib/designFile";
import { designStamp, isConflictStatus, syncStateOf } from "@lwlabel/core/lib/cloudSync";
import { useLabelStore } from "../../store/labelStore";
import { templateStringsFor, type TemplateStrings } from "../../locales/templateStrings";
import { failureText, type TemplateFailure, type TemplateResult, type TemplateSummary, type TemplateVersionDiff, type TemplateVersionSummary } from "../../lib/templateApi";
import * as api from "../../lib/templateApi";
import { openDocument } from "../../lib/documentTabs";
import { openLabelFileText } from "../../lib/openLabelFile";
import { designFileFromText } from "../../lib/templateImport";
import { DESIGN_OPEN_FILTER, pickFileText } from "../../lib/fileDialogs";
import { DialogShell } from "../ui/DialogShell";
import { DialogHeader } from "../ui/DialogHeader";
import { LocalTemplatePanel } from "./LocalTemplatePanel";
import { TemplateCollaborationPanel } from "./TemplateCollaborationPanel";
import { GovernanceModal } from "./GovernanceModal";
import { governanceStrings } from "../../locales/governanceStrings";
import { useIsMobile } from "../../hooks/useIsMobile";

/** The library drawer; renders nothing while closed, so its state resets each open. */
export function TemplateLibraryModal() {
  const open = useLabelStore((s) => s.templateLibraryOpen);
  const setOpen = useLabelStore((s) => s.setTemplateLibraryOpen);
  const locale = useLabelStore((s) => s.locale);
  const t = useMemo(() => templateStringsFor(locale), [locale]);
  if (!open) return null;
  return <Drawer t={t} onClose={() => setOpen(false)} />;
}

/** The canvas as the server stores a version: the same JSON a .prn save writes. */
function snapshot(): unknown {
  const s = useLabelStore.getState();
  return JSON.parse(serializeDesign(s.label, s.pages, s.variables, s.columnMapping, s.dataSourceRef)) as unknown;
}

/** The server's own error line, for sniffing a 409; empty for transport failures. */
const failureMessage = (failure: TemplateFailure): string =>
  failure.kind === "error" ? failure.message : "";

const statusClass = (status: TemplateSummary["status"]): string =>
  status === "approved"
    ? "bg-emerald-100 text-emerald-800 dark:bg-emerald-900/40 dark:text-emerald-300"
    : status === "in_review"
      ? "bg-sky-100 text-sky-800 dark:bg-sky-900/40 dark:text-sky-300"
      : status === "archived"
        ? "bg-neutral-200 text-neutral-600 dark:bg-neutral-800 dark:text-neutral-400"
        : "bg-amber-100 text-amber-800 dark:bg-amber-900/40 dark:text-amber-300";

function Drawer({ t, onClose }: { t: TemplateStrings; onClose: () => void }) {
  const titleId = useId();
  const subtitleId = useId();
  const [tab, setTab] = useState<"local" | "cloud">("local");
  const isMobile = useIsMobile();
  return (
    <DialogShell
      onClose={onClose}
      labelledBy={titleId}
      describedBy={subtitleId}
      portal={isMobile}
      boxClassName={`${isMobile ? "m-tpl-modal border-0 rounded-none " : "border border-border rounded-lg "}bg-surface shadow-2xl w-[960px] max-w-[96vw] h-[82vh] max-h-[88vh] flex flex-col overflow-hidden`}
    >
      <DialogHeader titleId={titleId} subtitleId={subtitleId} title={t.title} subtitle={t.openReplaces} onClose={onClose} closeLabel={t.close} />
      <div role="tablist" aria-label={t.title} className="flex shrink-0 items-center gap-1 border-b border-border px-4">
        <button
          type="button"
          role="tab"
          aria-selected={tab === "local"}
          onClick={() => setTab("local")}
          className={`-mb-px border-b-2 px-2.5 py-2 text-xs ${tab === "local" ? "border-accent font-medium text-text" : "border-transparent text-muted hover:text-text"}`}
        >
          {t.localTab}
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === "cloud"}
          onClick={() => setTab("cloud")}
          className={`-mb-px border-b-2 px-2.5 py-2 text-xs ${tab === "cloud" ? "border-accent font-medium text-text" : "border-transparent text-muted hover:text-text"}`}
        >
          {t.cloudTab}
        </button>
      </div>
      {tab === "local" ? <LocalTemplatePanel t={t} onClose={onClose} /> : <CloudTemplatePanel t={t} onClose={onClose} />}
    </DialogShell>
  );
}

function CloudTemplatePanel({ t, onClose }: { t: TemplateStrings; onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const g = useMemo(() => governanceStrings(locale), [locale]);
  const [governanceOpen, setGovernanceOpen] = useState(false);
  const [state, setState] = useState<"loading" | "ready" | "failed">("loading");
  const [failure, setFailure] = useState<TemplateFailure | null>(null);
  const [rows, setRows] = useState<TemplateSummary[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [versions, setVersions] = useState<{ tid: string; items: TemplateVersionSummary[] } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftFolder, setDraftFolder] = useState("/");
  const [diff, setDiff] = useState<{ tid: string; data: TemplateVersionDiff } | null>(null);
  const [variants, setVariants] = useState<{ tid: string; items: TemplateSummary[] } | null>(null);
  const [variantFormOpen, setVariantFormOpen] = useState(false);
  const [variantW, setVariantW] = useState("60");
  const [variantH, setVariantH] = useState("40");
  // Live view of the design, so the sync line can tell whether the canvas still
  // matches the version it was saved from.
  const label = useLabelStore((s) => s.label);
  const pages = useLabelStore((s) => s.pages);
  const variables = useLabelStore((s) => s.variables);
  const columnMapping = useLabelStore((s) => s.columnMapping);
  const dataSourceRef = useLabelStore((s) => s.dataSourceRef);
  const cloudLink = useLabelStore((s) => s.cloudLink);
  const setCloudLink = useLabelStore((s) => s.setCloudLink);
  const currentStamp = useMemo(
    // Serialised here rather than through snapshot(): naming the inputs makes
    // the memo dependency list honest, and an edit is exactly what re-runs it.
    () => designStamp(JSON.parse(serializeDesign(label, pages, variables, columnMapping, dataSourceRef)) as unknown),
    [label, pages, variables, columnMapping, dataSourceRef],
  );
  const syncState = syncStateOf(cloudLink, currentStamp);

  const load = useCallback(async () => {
    setState("loading");
    setFailure(null);
    const result = await api.listTemplates();
    if (result.kind !== "ok") {
      setFailure(result);
      setState("failed");
      return;
    }
    setRows(result.value);
    setState("ready");
  }, []);

  useEffect(() => {
    let alive = true;
    void api.listTemplates().then((result) => {
      if (!alive) return;
      if (result.kind !== "ok") {
        setFailure(result);
        setState("failed");
        return;
      }
      setRows(result.value);
      setState("ready");
    });
    return () => {
      alive = false;
    };
  }, []);

  useEffect(() => {
    if (!selected) return;
    let alive = true;
    void api.listTemplateVersions(selected).then((result) => {
      if (alive && result.kind === "ok") setVersions({ tid: selected, items: result.value });
    });
    void api.listTemplateVariants(selected).then((result) => {
      if (alive && result.kind === "ok") setVariants({ tid: selected, items: result.value });
    });
    return () => {
      alive = false;
      setDiff(null);
      setVariantFormOpen(false);
    };
  }, [selected]);

  const statusLabel = (status: TemplateSummary["status"]) =>
    status === "approved"
      ? t.approved
      : status === "archived"
        ? t.archived
        : status === "in_review"
          ? t.inReview
          : t.draft;

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter((row) => row.name.toLowerCase().includes(needle) || row.folder.toLowerCase().includes(needle));
  }, [rows, query]);

  const selectedRow = rows.find((row) => row.id === selected) ?? null;
  /** Versions belong to one template; a stale list from the previous one must not paint. */
  const versionItems = selected && versions && versions.tid === selected ? versions.items : null;

  /** Runs one request with the busy flag and turns a failure into the notice line. */
  const run = async <T,>(call: () => Promise<TemplateResult<T>>): Promise<T | null> => {
    setBusy(true);
    setNotice("");
    const result = await call();
    setBusy(false);
    if (result.kind !== "ok") {
      setNotice(isConflictStatus(failureMessage(result)) ? t.cloudConflict : failureText(result, t));
      return null;
    }
    return result.value;
  };

  const openTemplate = async (row: TemplateSummary) => {
    const detail = await run(() => api.getTemplate(row.id));
    if (!detail) return;
    openDocument(`${row.name}.lw`, openLabelFileText, JSON.stringify(detail.current.designFile));
    // Opening a template links the canvas to the version it just loaded, so the
    // sync line starts out honest ("up to date") instead of unlinked.
    setCloudLink({
      templateId: row.id,
      name: row.name,
      version: detail.current.version,
      stamp: designStamp(detail.current.designFile),
    });
    onClose();
  };

  const saveVersion = async (row: TemplateSummary) => {
    const design = snapshot();
    const version = await run(() => api.addTemplateVersion(row.id, { designFile: design }));
    if (!version) return;
    setCloudLink({ templateId: row.id, name: row.name, version: version.version, stamp: designStamp(design) });
    setNotice(t.versionSavedFmt.replace("{version}", String(version.version)));
    await load();
    setSelected(row.id);
  };

  /**
   * The one-button sync: create nothing, update the linked template — or, when
   * the design is not linked yet, attach it to the selected row so a single
   * click is enough after picking a template.
   */
  const syncNow = async () => {
    if (syncState === "synced") return;
    const design = snapshot();
    const stamp = designStamp(design);
    // Linked wins over the row: syncing must land on the template this canvas
    // claims to mirror, not on whatever happens to be highlighted.
    const templateId = cloudLink?.templateId ?? selectedRow?.id;
    const name = cloudLink?.name ?? selectedRow?.name;
    if (!templateId || !name) {
      setNotice(t.cloudUnlinked);
      return;
    }
    const version = await run(() => api.addTemplateVersion(templateId, { designFile: design }));
    if (!version) return;
    setCloudLink({ templateId, name, version: version.version, stamp });
    setNotice(t.versionSavedFmt.replace("{version}", String(version.version)));
    await load();
    setSelected(templateId);
  };

  /** Imports a saved design or raw ZPL as a new version without replacing the open canvas. */
  const importVersion = async (row: TemplateSummary) => {
    const picked = await pickFileText(DESIGN_OPEN_FILTER);
    if (!picked) return;
    const designFile = designFileFromText(picked.text);
    if (!designFile) {
      setNotice(t.importDesignOnly);
      return;
    }
    const version = await run(() => api.addTemplateVersion(row.id, { designFile }));
    if (!version) return;
    // Only bump the version we claim when the import landed on the linked
    // template; importing into another one leaves this canvas untouched.
    if (cloudLink?.templateId === row.id) {
      setCloudLink({ ...cloudLink, version: version.version });
    }
    setNotice(t.versionSavedFmt.replace("{version}", String(version.version)));
    await load();
    setSelected(row.id);
  };

  const createTemplate = async () => {
    const name = draftName.trim();
    if (!name) return;
    const design = snapshot();
    const created = await run(() =>
      api.createTemplate({ name, folder: draftFolder.trim() || "/", designFile: design }),
    );
    if (!created) return;
    setCloudLink({ templateId: created.id, name: created.name, version: created.currentVersion, stamp: designStamp(design) });
    setCreating(false);
    setDraftName("");
    await load();
    setSelected(created.id);
  };

  const publish = async (row: TemplateSummary) => {
    const updated = await run(() => api.publishTemplate(row.id));
    if (updated) await load();
  };

  const archive = async (row: TemplateSummary) => {
    if (!window.confirm(t.archiveConfirm)) return;
    const updated = await run(() => api.archiveTemplate(row.id));
    if (updated) {
      setSelected(null);
      await load();
    }
  };

  const rollback = async (row: TemplateSummary, version: number) => {
    const made = await run(() => api.rollbackTemplate(row.id, version));
    if (!made) return;
    if (cloudLink?.templateId === row.id) {
      // A rollback rewrote the cloud copy to older content, so the canvas no
      // longer matches it: blank stamp, and the sync button offers to push back.
      setCloudLink({ ...cloudLink, version: made.version, stamp: "" });
    }
    setNotice(t.versionSavedFmt.replace("{version}", String(made.version)));
    await load();
    setSelected(row.id);
  };

  const unlock = async (row: TemplateSummary) => {
    const updated = await run(() => api.updateTemplate(row.id, { status: "draft" }));
    if (updated) await load();
  };

  const compare = async (row: TemplateSummary, fromVersion: number) => {
    const result = await run(() => api.diffTemplateVersions(row.id, fromVersion, row.currentVersion));
    if (result) setDiff({ tid: row.id, data: result });
  };

  const createVariant = async (row: TemplateSummary) => {
    const w = Number(variantW);
    const h = Number(variantH);
    if (!(w > 0) || !(h > 0)) return;
    const design = snapshot() as { label?: Record<string, unknown> };
    const patched = {
      ...design,
      label: { ...(design.label ?? {}), widthMm: w, heightMm: h },
    };
    const label = `${w}×${h}`;
    const created = await run(() =>
      api.createTemplate({
        name: `${row.name} ${label}`,
        folder: row.folder,
        designFile: patched,
        variantGroup: row.variantGroup ?? row.id,
        variantLabel: label,
      }),
    );
    if (!created) return;
    setVariantFormOpen(false);
    setNotice(t.variantCreatedFmt.replace("{label}", label));
    await load();
    setSelected(created.id);
  };

  const body = () => {
    if (state === "failed" && failure) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="text-sm text-text">{failureText(failure, t)}</p>
          {failure.kind !== "no_server" && (
            <button type="button" onClick={() => void load()} className="rounded border border-border px-3 py-1.5 text-xs text-text hover:bg-surface-2">
              {t.refresh}
            </button>
          )}
        </div>
      );
    }
    if (state === "loading") {
      return <div className="flex flex-1 items-center justify-center p-8 text-sm text-muted">{t.loading}</div>;
    }
    return (
      <div className="m-tpl-split flex min-h-0 flex-1">
        <div className="m-tpl-left flex min-h-0 w-[58%] flex-col border-r border-border">
          <div className="flex min-h-0 flex-1 flex-col overflow-auto">
            {shown.length === 0 ? (
              <p className="p-6 text-xs text-muted">{t.empty}</p>
            ) : (
              <table className="m-tpl-table w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-border text-left text-muted">
                    <th className="px-3 py-2 font-medium">{t.name}</th>
                    <th className="px-2 py-2 font-medium">{t.size}</th>
                    <th className="px-2 py-2 font-medium">{t.version}</th>
                    <th className="px-2 py-2 font-medium">{t.status}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row) => (
                    <tr
                      key={row.id}
                      onClick={() => setSelected(row.id)}
                      className={`cursor-pointer border-b border-border/60 hover:bg-surface-2 ${selected === row.id ? "bg-surface-2" : ""}`}
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium text-text">{row.name}</div>
                        <div className="text-[11px] text-muted">{row.folder}</div>
                      </td>
                      <td className="px-2 py-2 text-muted">
                        {row.widthMm}×{row.heightMm} mm · {row.dpi} dpi
                      </td>
                      <td className="px-2 py-2 text-muted">v{row.currentVersion}</td>
                      <td className="px-2 py-2">
                        <span className={`rounded px-1.5 py-0.5 text-[11px] ${statusClass(row.status)}`}>
                          {statusLabel(row.status)}
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
          {creating && (
            <div className="border-t border-border p-3">
              <div className="flex flex-col gap-2">
                <input
                  autoFocus
                  value={draftName}
                  onChange={(e) => setDraftName(e.target.value)}
                  placeholder={t.namePlaceholder}
                  className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text outline-none focus:border-accent"
                />
                <input
                  value={draftFolder}
                  onChange={(e) => setDraftFolder(e.target.value)}
                  placeholder={t.folderPlaceholder}
                  className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text outline-none focus:border-accent"
                />
                <div className="flex justify-end gap-2">
                  <button type="button" onClick={() => setCreating(false)} className="rounded px-2.5 py-1 text-xs text-muted hover:text-text">
                    {t.cancel}
                  </button>
                  <button
                    type="button"
                    disabled={busy || !draftName.trim()}
                    onClick={() => void createTemplate()}
                    className="rounded bg-accent px-2.5 py-1 text-xs text-white disabled:opacity-40"
                  >
                    {t.create}
                  </button>
                </div>
              </div>
            </div>
          )}
        </div>

        <div className={`m-tpl-right flex min-h-0 w-[42%] flex-col${selectedRow ? "" : " m-tpl-right--empty"}`}>
          {!selectedRow ? (
            <p className="p-6 text-xs text-muted">{t.versions}</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 border-b border-border p-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void openTemplate(selectedRow)}
                  className="rounded bg-accent px-2.5 py-1 text-xs text-white disabled:opacity-40"
                >
                  {t.open}
                </button>
                <button
                  type="button"
                  disabled={busy || selectedRow.status !== "draft"}
                  title={selectedRow.status !== "draft" ? t.lockedHint : undefined}
                  onClick={() => void saveVersion(selectedRow)}
                  className="rounded border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
                >
                  {t.saveVersion}
                </button>
                <button
                  type="button"
                  disabled={busy || selectedRow.status !== "draft"}
                  title={selectedRow.status !== "draft" ? t.lockedHint : undefined}
                  onClick={() => void importVersion(selectedRow)}
                  className="rounded border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
                >
                  {t.importFromFile}
                </button>
                {selectedRow.status === "draft" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void publish(selectedRow)}
                    className="rounded border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
                  >
                    {t.publish}
                  </button>
                )}
                {selectedRow.status === "approved" && (
                  <button
                    type="button"
                    disabled={busy}
                    title={t.lockedHint}
                    onClick={() => void unlock(selectedRow)}
                    className="rounded border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
                  >
                    {t.unlockDraft}
                  </button>
                )}
                {selectedRow.status !== "archived" && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void archive(selectedRow)}
                    className="rounded border border-border px-2.5 py-1 text-xs text-muted hover:text-text disabled:opacity-40"
                  >
                    {t.archive}
                  </button>
                )}
              </div>
              <div className="min-h-0 flex-1 overflow-auto p-3">
                <h3 className="mb-2 text-xs font-medium text-text">{t.versions}</h3>
                {diff && diff.tid === selectedRow.id && (
                  <div className="mb-3 rounded border border-border bg-surface-2 p-2.5 text-[11px] text-text">
                    <div className="flex items-start justify-between gap-2">
                      <span className="font-medium">
                        {diff.data.identical
                          ? t.diffSame
                          : t.diffSummaryFmt
                              .replace("{from}", String(diff.data.fromVersion))
                              .replace("{to}", String(diff.data.toVersion))
                              .replace("{added}", String(diff.data.added.length))
                              .replace("{removed}", String(diff.data.removed.length))
                              .replace("{changed}", String(diff.data.changed.length))
                              .replace("{label}", String(diff.data.labelChanges.length))
                              .replace(
                                "{vars}",
                                String(
                                  diff.data.variables.added.length +
                                    diff.data.variables.removed.length +
                                    diff.data.variables.changed.length,
                                ),
                              )}
                      </span>
                      <button type="button" onClick={() => setDiff(null)} className="shrink-0 text-muted hover:text-text">
                        {t.diffClose}
                      </button>
                    </div>
                    {!diff.data.identical && (
                      <ul className="mt-1.5 pl-4 list-disc text-muted">
                        {diff.data.labelChanges.map((c) => (
                          <li key={`l-${c.path}`}>{c.path}: {JSON.stringify(c.from)} → {JSON.stringify(c.to)}</li>
                        ))}
                        {diff.data.added.map((o) => (
                          <li key={`a-${o.id}`}>+ {o.type} ({o.id})</li>
                        ))}
                        {diff.data.removed.map((o) => (
                          <li key={`r-${o.id}`}>- {o.type} ({o.id})</li>
                        ))}
                        {diff.data.changed.map((o) => (
                          <li key={`c-${o.id}`}>
                            ~ {o.type} ({o.id}): {o.fields.map((f) => f.path).join(", ")}
                          </li>
                        ))}
                        {diff.data.variables.added.map((v) => <li key={`va-${v}`}>+ 变量 {v}</li>)}
                        {diff.data.variables.removed.map((v) => <li key={`vr-${v}`}>- 变量 {v}</li>)}
                        {diff.data.variables.changed.map((v) => <li key={`vc-${v}`}>~ 变量 {v}</li>)}
                      </ul>
                    )}
                  </div>
                )}
                <ul className="flex flex-col gap-1.5">
                  {versionItems === null ? (
                    <li className="text-xs text-muted">{t.loading}</li>
                  ) : (
                    versionItems.map((version) => (
                    <li key={version.id} className="rounded border border-border px-2.5 py-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-xs text-text">
                          v{version.version}
                          {version.version === selectedRow.currentVersion && (
                            <span className="ml-1.5 rounded bg-accent/10 px-1 py-0.5 text-[10px] text-accent">{t.current}</span>
                          )}
                        </span>
                        <span className="flex items-center gap-2">
                          {version.version !== selectedRow.currentVersion && (
                            <button
                              type="button"
                              disabled={busy || selectedRow.status === "archived"}
                              onClick={() => void compare(selectedRow, version.version)}
                              className="shrink-0 whitespace-nowrap text-[11px] text-muted hover:text-text disabled:opacity-40"
                            >
                              {t.compareCurrent}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={busy || selectedRow.status !== "draft"}
                            title={selectedRow.status !== "draft" ? t.lockedHint : undefined}
                            onClick={() => void rollback(selectedRow, version.version)}
                            className="shrink-0 whitespace-nowrap text-[11px] text-muted hover:text-text disabled:opacity-40"
                          >
                            {t.rollback}
                          </button>
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] text-muted">
                        {version.note ?? "—"}
                        {version.author && ` · ${version.author}`}
                        {version.createdAt && ` · ${new Date(version.createdAt).toLocaleString()}`}
                      </div>
                    </li>
                    ))
                  )}
                </ul>

                <div className="mt-4 border-t border-border pt-3">
                  <div className="mb-2 flex items-center justify-between gap-2">
                    <h3 className="text-xs font-medium text-text">{t.variants}</h3>
                    {selectedRow.status !== "archived" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => setVariantFormOpen((v) => !v)}
                        className="rounded border border-border px-2 py-0.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
                      >
                        {t.createVariant}
                      </button>
                    )}
                  </div>
                  {variantFormOpen && (
                    <div className="mb-2 flex flex-wrap items-end gap-2 rounded border border-border p-2">
                      <label className="flex flex-col gap-0.5 text-[10px] text-muted">
                        {t.variantWidth}
                        <input value={variantW} onChange={(e) => setVariantW(e.target.value)} className="w-20 rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent" />
                      </label>
                      <label className="flex flex-col gap-0.5 text-[10px] text-muted">
                        {t.variantHeight}
                        <input value={variantH} onChange={(e) => setVariantH(e.target.value)} className="w-20 rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent" />
                      </label>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void createVariant(selectedRow)}
                        className="rounded bg-accent px-2.5 py-1 text-xs text-white disabled:opacity-40"
                      >
                        {t.variantCreate}
                      </button>
                    </div>
                  )}
                  <ul className="flex flex-wrap gap-1.5">
                    {(variants && variants.tid === selectedRow.id ? variants.items : [selectedRow]).map((v) => (
                      <li key={v.id}>
                        <button
                          type="button"
                          disabled={busy || v.id === selectedRow.id}
                          onClick={() => setSelected(v.id)}
                          className={`rounded border px-2 py-1 text-[11px] ${v.id === selectedRow.id ? "border-accent text-accent" : "border-border text-muted hover:text-text"} disabled:cursor-default`}
                        >
                          {v.variantLabel ?? `${v.widthMm}×${v.heightMm}`}
                          <span className="ml-1 opacity-70">{v.name}</span>
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>

                <TemplateCollaborationPanel key={selectedRow.id} template={selectedRow} onChanged={load} />
              </div>
            </>
          )}
        </div>
      </div>
    );
  };

  return (
    <>
      <div className="m-tpl-toolbar flex items-center gap-2 border-b border-border px-4 py-2.5">
        <input
          value={query}
          onChange={(e) => setQuery(e.target.value)}
          placeholder={t.searchPlaceholder}
          className="m-tpl-search w-64 rounded border border-border bg-surface px-2 py-1.5 text-xs text-text outline-none focus:border-accent"
        />
        <button
          type="button"
          disabled={busy}
          onClick={() => {
            setCreating(true);
            setDraftName("");
            setDraftFolder("/");
          }}
          className="flex items-center gap-1 rounded border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
        >
          <PlusIcon className="h-3.5 w-3.5" />
          {t.newFromCurrent}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => setGovernanceOpen(true)}
          className="rounded border border-border px-2.5 py-1.5 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
        >
          {g.button}
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => void load()}
          title={t.refresh}
          aria-label={t.refresh}
          className="ml-auto flex items-center gap-1 rounded border border-border px-2 py-1.5 text-xs text-muted hover:text-text disabled:opacity-40"
        >
          <ArrowPathIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      <div className="m-tpl-dirbar flex flex-wrap items-center gap-2 border-b border-border px-4 py-1.5 text-[11px]">
        {cloudLink ? (
          <>
            <span className="text-text">
              {t.cloudLinkedFmt.replace("{name}", cloudLink.name).replace("{version}", String(cloudLink.version))}
            </span>
            <span className={syncState === "synced" ? "text-emerald-600 dark:text-emerald-400" : "text-amber-700 dark:text-amber-400"}>
              {syncState === "synced" ? t.cloudSyncedHint : t.cloudChangedHint}
            </span>
          </>
        ) : (
          <span className="text-muted">{t.cloudUnlinked}</span>
        )}
        <button
          type="button"
          disabled={busy || syncState === "synced"}
          onClick={() => void syncNow()}
          className="ml-auto shrink-0 whitespace-nowrap rounded border border-border px-2 py-0.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
        >
          {t.cloudSync}
        </button>
        {cloudLink && (
          <button
            type="button"
            disabled={busy}
            onClick={() => setCloudLink(null)}
            className="shrink-0 whitespace-nowrap rounded px-2 py-0.5 text-[11px] text-muted hover:text-text disabled:opacity-40"
          >
            {t.cloudUnlink}
          </button>
        )}
      </div>
      {body()}
      {notice && (
        <div className="border-t border-border px-4 py-2 text-xs text-amber-700 dark:text-amber-400">{notice}</div>
      )}
      {governanceOpen && <GovernanceModal onClose={() => setGovernanceOpen(false)} />}
    </>
  );
}
