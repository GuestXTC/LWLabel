import { useCallback, useEffect, useMemo, useState } from "react";
import { ArrowPathIcon, CloudArrowUpIcon, FolderOpenIcon, PlusIcon } from "@heroicons/react/24/outline";
import { serializeDesign } from "@lwlabel/core/lib/designFile";
import { useLabelStore } from "../../store/labelStore";
import type { TemplateStrings } from "../../locales/templateStrings";
import * as local from "../../lib/localTemplateApi";
import type { LocalTemplateEntry } from "../../lib/localTemplateApi";
import * as cloudApi from "../../lib/templateApi";
import { openDocument } from "../../lib/documentTabs";
import { openLabelFileText } from "../../lib/openLabelFile";
import { cloudTemplateDesignFileFromText } from "../../lib/templateImport";

type LoadState = "idle" | "loading" | "ready" | "failed";

function errorMessage(err: unknown): string {
  return err instanceof Error ? err.message : String(err);
}

/** The current canvas as a saved `.lw` design (same JSON as File → Save). */
function currentDesignText(): string {
  const s = useLabelStore.getState();
  return serializeDesign(s.label, s.pages, s.variables, s.columnMapping, s.dataSourceRef);
}

function sizeText(entry: LocalTemplateEntry): string {
  if (entry.widthMm === null || entry.heightMm === null) return "—";
  const base = `${entry.widthMm}×${entry.heightMm} mm`;
  return entry.dpi === null ? base : `${base} · ${entry.dpi} dpi`;
}

function modifiedText(entry: LocalTemplateEntry): string {
  return entry.modifiedMs === null ? "—" : new Date(entry.modifiedMs).toLocaleString();
}

export function LocalTemplatePanel({ t, onClose }: { t: TemplateStrings; onClose: () => void }) {
  const support = useMemo(() => local.localTemplateSupport(), []);
  const [dir, setDir] = useState<string | null>(() => local.readStoredLocalTemplateDir());
  const [state, setState] = useState<LoadState>(dir ? "loading" : "idle");
  const [failure, setFailure] = useState("");
  const [rows, setRows] = useState<LocalTemplateEntry[]>([]);
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [notice, setNotice] = useState("");
  const [creating, setCreating] = useState(false);
  const [draftName, setDraftName] = useState("");
  const [draftFolder, setDraftFolder] = useState("/");

  const load = useCallback(
    async (targetDir = dir): Promise<LocalTemplateEntry[] | null> => {
      if (!targetDir || support === "none") {
        setRows([]);
        setState("idle");
        setFailure("");
        return null;
      }
      setState("loading");
      setFailure("");
      try {
        const next = await local.listLocalTemplates(targetDir);
        setRows(next);
        setState("ready");
        return next;
      } catch (err) {
        setFailure(errorMessage(err));
        setState("failed");
        return null;
      }
    },
    [dir, support],
  );

  useEffect(() => {
    if (!dir || support === "none") return;
    let alive = true;
    void local.listLocalTemplates(dir).then(
      (next) => {
        if (!alive) return;
        setRows(next);
        setState("ready");
      },
      (err: unknown) => {
        if (!alive) return;
        setFailure(errorMessage(err));
        setState("failed");
      },
    );
    return () => {
      alive = false;
    };
  }, [dir, support]);

  const shown = useMemo(() => {
    const needle = query.trim().toLowerCase();
    if (!needle) return rows;
    return rows.filter(
      (row) =>
        row.name.toLowerCase().includes(needle)
        || row.fileName.toLowerCase().includes(needle)
        || row.folder.toLowerCase().includes(needle),
    );
  }, [rows, query]);

  const selectedRow = rows.find((row) => row.path === selected) ?? null;

  const chooseDir = async () => {
    if (support === "none") return;
    setBusy(true);
    setNotice("");
    try {
      const picked = await local.pickLocalTemplateDir(dir);
      if (picked) {
        setSelected(null);
        setQuery("");
        setCreating(false);
        if (picked === dir) {
          // Re-picking the same folder (e.g. after granting permission again)
          // must still refresh; changing state to the same string would not
          // retrigger the directory effect.
          void load(picked);
        } else {
          setState("loading");
          setRows([]);
          setDir(picked);
        }
      }
    } catch (err) {
      setNotice(t.localDirFailedFmt.replace("{message}", errorMessage(err)));
    }
    setBusy(false);
  };

  const openEntry = async (entry: LocalTemplateEntry) => {
    if (!dir) return;
    setBusy(true);
    setNotice("");
    try {
      const text = await local.readLocalTemplate(dir, entry.path);
      openDocument(entry.fileName, openLabelFileText, text);
      onClose();
    } catch (err) {
      setNotice(t.localReadFailedFmt.replace("{message}", errorMessage(err)));
    }
    setBusy(false);
  };

  const uploadEntry = async (entry: LocalTemplateEntry) => {
    if (!dir) return;
    setBusy(true);
    setUploading(true);
    setNotice("");
    try {
      const eligible = /\.(?:lw|json)$/i.test(entry.fileName);
      const text = eligible ? await local.readLocalTemplate(dir, entry.path) : "";
      const designFile = eligible ? cloudTemplateDesignFileFromText(text) : null;
      if (!designFile) {
        setNotice(t.localUploadInvalidFile);
      } else {
        const result = await cloudApi.createTemplate({
          name: entry.name,
          folder: entry.folder,
          designFile,
        });
        setNotice(
          result.kind === "ok"
            ? t.localUploadedFmt.replace("{name}", result.value.name)
            : cloudApi.failureText(result, t),
        );
      }
    } catch (err) {
      setNotice(t.localReadFailedFmt.replace("{message}", errorMessage(err)));
    }
    setBusy(false);
    setUploading(false);
  };

  const overwriteEntry = async (entry: LocalTemplateEntry) => {
    if (!dir) return;
    setBusy(true);
    setNotice("");
    try {
      await local.writeLocalTemplate(dir, entry.path, currentDesignText());
      await load(dir);
      setSelected(entry.path);
      setNotice(t.localSavedFmt.replace("{path}", entry.path));
    } catch (err) {
      setNotice(t.localWriteFailedFmt.replace("{message}", errorMessage(err)));
    }
    setBusy(false);
  };

  const createTemplate = async () => {
    if (!dir) return;
    const relative = local.localTemplateRelativePath(draftName, draftFolder);
    if (!relative) {
      setNotice(t.localInvalidName);
      return;
    }
    const exists = rows.some((row) => row.path.toLowerCase() === relative.toLowerCase());
    if (exists && !window.confirm(t.localOverwriteConfirm.replace("{name}", relative))) return;
    setBusy(true);
    setNotice("");
    try {
      await local.writeLocalTemplate(dir, relative, currentDesignText());
      setCreating(false);
      setDraftName("");
      setDraftFolder("/");
      const next = await load(dir);
      const landed = next?.find((row) => row.path.toLowerCase() === relative.toLowerCase());
      setSelected(landed?.path ?? relative);
      setNotice(t.localSavedFmt.replace("{path}", landed?.path ?? relative));
    } catch (err) {
      setNotice(t.localWriteFailedFmt.replace("{message}", errorMessage(err)));
    }
    setBusy(false);
  };

  const body = () => {
    if (support === "none") {
      return (
        <div className="flex flex-1 items-center justify-center p-8 text-center text-sm text-muted">
          {t.localUnsupported}
        </div>
      );
    }
    if (!dir) {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="max-w-md text-xs leading-5 text-muted">{t.localNoDir}</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => void chooseDir()}
            className="flex items-center gap-1.5 rounded bg-accent px-3 py-1.5 text-xs text-white disabled:opacity-40"
          >
            <FolderOpenIcon className="h-4 w-4" />
            {t.localChooseDir}
          </button>
        </div>
      );
    }
    if (state === "failed") {
      return (
        <div className="flex flex-1 flex-col items-center justify-center gap-3 p-8 text-center">
          <p className="max-w-md text-sm text-text">{t.localReadFailedFmt.replace("{message}", failure)}</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={busy}
              onClick={() => void load()}
              className="rounded border border-border px-3 py-1.5 text-xs text-text hover:bg-surface-2"
            >
              {t.refresh}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void chooseDir()}
              className="rounded border border-border px-3 py-1.5 text-xs text-text hover:bg-surface-2"
            >
              {t.localChangeDir}
            </button>
          </div>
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
              <p className="p-6 text-xs text-muted">{t.localEmpty}</p>
            ) : (
              <table className="m-tpl-table w-full border-collapse text-xs">
                <thead className="sticky top-0 bg-surface">
                  <tr className="border-b border-border text-left text-muted">
                    <th className="px-3 py-2 font-medium">{t.name}</th>
                    <th className="px-2 py-2 font-medium">{t.size}</th>
                    <th className="px-2 py-2 font-medium">{t.modified}</th>
                  </tr>
                </thead>
                <tbody>
                  {shown.map((row) => (
                    <tr
                      key={row.path}
                      onClick={() => setSelected(row.path)}
                      className={`cursor-pointer border-b border-border/60 hover:bg-surface-2 ${selected === row.path ? "bg-surface-2" : ""}`}
                    >
                      <td className="px-3 py-2">
                        <div className="font-medium text-text">{row.name}</div>
                        <div className="text-[11px] text-muted">{row.folder}</div>
                      </td>
                      <td className="px-2 py-2 text-muted">{sizeText(row)}</td>
                      <td className="px-2 py-2 text-muted">{modifiedText(row)}</td>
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
                  placeholder={t.localFolderPlaceholder}
                  className="rounded border border-border bg-surface px-2 py-1.5 text-xs text-text outline-none focus:border-accent"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => setCreating(false)}
                    className="rounded px-2.5 py-1 text-xs text-muted hover:text-text"
                  >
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
            <p className="p-6 text-xs text-muted">{t.localSelectHint}</p>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 border-b border-border p-3">
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void openEntry(selectedRow)}
                  className="rounded bg-accent px-2.5 py-1 text-xs text-white disabled:opacity-40"
                >
                  {t.open}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void uploadEntry(selectedRow)}
                  className="flex items-center gap-1 rounded border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
                >
                  <CloudArrowUpIcon className="h-3.5 w-3.5" />
                  {uploading ? t.localUploading : t.localUploadToCloud}
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void overwriteEntry(selectedRow)}
                  className="rounded border border-border px-2.5 py-1 text-xs text-text hover:bg-surface-2 disabled:opacity-40"
                >
                  {t.localSaveCurrent}
                </button>
              </div>
              <div className="min-h-0 flex-1 overflow-auto p-3">
                <h3 className="mb-2 break-all text-xs font-medium text-text">{selectedRow.fileName}</h3>
                <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1.5 text-[11px]">
                  <dt className="text-muted">{t.size}</dt>
                  <dd className="text-text">{sizeText(selectedRow)}</dd>
                  <dt className="text-muted">{t.modified}</dt>
                  <dd className="text-text">{modifiedText(selectedRow)}</dd>
                  <dt className="text-muted">{t.localRelativePath}</dt>
                  <dd className="break-all text-text">{selectedRow.path}</dd>
                </dl>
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
          disabled={busy || !dir || support === "none" || state !== "ready"}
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
          disabled={busy || !dir || support === "none"}
          onClick={() => void load()}
          title={t.refresh}
          aria-label={t.refresh}
          className="ml-auto flex items-center gap-1 rounded border border-border px-2 py-1.5 text-xs text-muted hover:text-text disabled:opacity-40"
        >
          <ArrowPathIcon className="h-3.5 w-3.5" />
        </button>
      </div>
      {dir && support !== "none" && (
        <div className="m-tpl-dirbar flex flex-wrap items-center gap-2 border-b border-border px-4 py-1.5 text-[11px]">
          <FolderOpenIcon className="h-3.5 w-3.5 shrink-0 text-muted" />
          <span className="min-w-0 max-w-[46%] truncate text-text" title={dir}>
            {dir}
          </span>
          <span className="text-muted">{t.localDirHint}</span>
          <button
            type="button"
            disabled={busy}
            onClick={() => void chooseDir()}
            className="ml-auto shrink-0 whitespace-nowrap rounded border border-border px-2 py-0.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
          >
            {t.localChangeDir}
          </button>
        </div>
      )}
      {body()}
      {notice && (
        <div className="border-t border-border px-4 py-2 text-xs text-amber-700 dark:text-amber-400">{notice}</div>
      )}
    </>
  );
}