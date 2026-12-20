import { useCallback, useEffect, useMemo, useState } from "react";
import * as api from "../../lib/templateApi";
import { failureText, type TemplateComment, type TemplateFailure, type TemplateSummary } from "../../lib/templateApi";
import { templateCollabStrings } from "../../locales/templateCollabStrings";
import { templateStringsFor } from "../../locales/templateStrings";
import { useLabelStore } from "../../store/labelStore";

interface Props {
  template: TemplateSummary;
  /** Called after a review transition so the parent can reload its list. */
  onChanged: () => Promise<void> | void;
}

export function TemplateCollaborationPanel({ template, onChanged }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const t = useMemo(() => templateCollabStrings(locale), [locale]);
  const ts = useMemo(() => templateStringsFor(locale), [locale]);
  const [comments, setComments] = useState<TemplateComment[] | null>(null);
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const failText = useCallback(
    (failure: TemplateFailure) =>
      failureText(failure, { noServer: t.noServer, unauthorized: t.unauthorized, unreachable: t.unreachable }),
    [t.noServer, t.unauthorized, t.unreachable],
  );

  const load = useCallback(async () => {
    const result = await api.listTemplateComments(template.id);
    if (result.kind !== "ok") {
      setError(failText(result));
      setComments([]);
      return;
    }
    setError("");
    setComments(result.value);
  }, [template.id, failText]);

  useEffect(() => {
    let alive = true;
    void api.listTemplateComments(template.id).then((result) => {
      if (!alive) return;
      if (result.kind !== "ok") {
        setError(failText(result));
        setComments([]);
        return;
      }
      setError("");
      setComments(result.value);
    });
    return () => {
      alive = false;
    };
  }, [template.id, failText]);

  const statusLabel =
    template.status === "approved"
      ? ts.approved
      : template.status === "archived"
        ? ts.archived
        : template.status === "in_review"
          ? ts.inReview
          : ts.draft;

  const run = async (call: () => Promise<api.TemplateResult<unknown>>, reloadParent: boolean) => {
    setBusy(true);
    setError("");
    const result = await call();
    setBusy(false);
    if (result.kind !== "ok") {
      setError(failText(result));
      return;
    }
    setNote("");
    await load();
    if (reloadParent) await onChanged();
  };

  const review = (action: api.TemplateReviewAction) =>
    run(
      () =>
        api.reviewTemplate(template.id, {
          action,
          note: note.trim() || undefined,
        }),
      true,
    );

  const postComment = () => {
    const body = note.trim();
    if (!body) return;
    void run(() => api.addTemplateComment(template.id, { body }), false);
  };

  const toggleResolved = (comment: TemplateComment) =>
    run(() => api.setTemplateCommentResolved(template.id, comment.id, !comment.resolved), false);

  return (
    <div className="mt-4 border-t border-border pt-3" data-testid="template-collab">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-text">{t.title}</h3>
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">{statusLabel}</span>
      </div>
      <p className="mb-2 text-[10px] leading-snug text-muted">{template.status === "in_review" ? t.lockedHint : t.hint}</p>

      {template.status === "draft" && (
        <button
          type="button"
          disabled={busy}
          onClick={() => void review("submit")}
          className="mb-2 rounded border border-border px-2 py-0.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
        >
          {t.submit}
        </button>
      )}
      {template.status === "in_review" && (
        <div className="mb-2 flex flex-wrap gap-1.5">
          <button
            type="button"
            disabled={busy}
            onClick={() => void review("approve")}
            className="rounded bg-accent px-2 py-0.5 text-[11px] text-white disabled:opacity-40"
          >
            {t.approve}
          </button>
          <button
            type="button"
            disabled={busy}
            onClick={() => void review("reject")}
            className="rounded border border-border px-2 py-0.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
          >
            {t.reject}
          </button>
        </div>
      )}

      {template.status !== "archived" && (
        <div className="mb-2 flex flex-col gap-1.5">
          <textarea
            aria-label={t.notePlaceholder}
            placeholder={t.notePlaceholder}
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            className="w-full resize-y rounded border border-border bg-surface px-2 py-1 text-xs text-text outline-none focus:border-accent"
          />
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={busy || !note.trim()}
              onClick={postComment}
              className="rounded border border-border px-2 py-0.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
            >
              {t.postComment}
            </button>
            {error && (
              <span role="alert" className="min-w-0 flex-1 truncate text-[10px] text-red-600" title={error}>
                {error}
              </span>
            )}
          </div>
        </div>
      )}

      {comments === null ? (
        <p className="text-[11px] text-muted">{t.loading}</p>
      ) : comments.length === 0 ? (
        <p className="text-[11px] text-muted">{t.empty}</p>
      ) : (
        <ul className="flex flex-col gap-1.5">
          {comments.map((comment) => (
            <li
              key={comment.id}
              className={`rounded border border-border px-2 py-1.5 text-[11px] ${comment.resolved ? "opacity-60" : ""}`}
            >
              <div className="flex flex-wrap items-center gap-x-1.5 text-[10px] text-muted">
                <span className="font-medium text-text">{comment.author}</span>
                {comment.version !== null && <span>v{comment.version}</span>}
                <span>{new Date(comment.createdAt).toLocaleString()}</span>
                {comment.resolved && (
                  <span className="rounded bg-emerald-500/10 px-1 text-emerald-600">{t.resolved}</span>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void toggleResolved(comment)}
                  className="ml-auto text-muted hover:text-text disabled:opacity-40"
                >
                  {comment.resolved ? t.reopen : t.resolve}
                </button>
              </div>
              <p className="mt-1 whitespace-pre-wrap break-words text-text">{comment.body}</p>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}