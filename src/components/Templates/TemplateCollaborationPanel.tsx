import { useCallback, useEffect, useMemo, useState } from "react";
import * as api from "../../lib/templateApi";
import { recordElectronicSignature } from "../../lib/governanceApi";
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
  const [lock, setLock] = useState<api.TemplateLock | null>(null);
  const [lockNote, setLockNote] = useState("");
  const [environments, setEnvironments] = useState<api.TemplateEnvironmentRecord[]>([]);
  const [reviews, setReviews] = useState<api.TemplateReviewEvent[]>([]);
  const [note, setNote] = useState("");
  const [signMeaning, setSignMeaning] = useState("approved");
  const [signReason, setSignReason] = useState("");
  const [signConfirm, setSignConfirm] = useState("");
  const [signNotice, setSignNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const failText = useCallback(
    (failure: TemplateFailure) =>
      failureText(failure, { noServer: t.noServer, unauthorized: t.unauthorized, unreachable: t.unreachable }),
    [t.noServer, t.unauthorized, t.unreachable],
  );

  const load = useCallback(async () => {
    const [commentsResult, lockResult, reviewsResult, envResult] = await Promise.all([
      api.listTemplateComments(template.id),
      api.getTemplateLock(template.id),
      api.listTemplateReviews(template.id),
      api.listTemplateEnvironments(template.id),
    ]);
    if (commentsResult.kind !== "ok") {
      setError(failText(commentsResult));
      setComments([]);
    } else {
      setError("");
      setComments(commentsResult.value);
    }
    setLock(lockResult.kind === "ok" ? lockResult.value : null);
    setReviews(reviewsResult.kind === "ok" ? reviewsResult.value : []);
    setEnvironments(envResult.kind === "ok" ? envResult.value : []);
  }, [template.id, failText]);

  useEffect(() => {
    const timer = globalThis.setTimeout(() => void load(), 0);
    return () => globalThis.clearTimeout(timer);
  }, [load]);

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

  const envVersion = (env: api.DeployEnvironment) => environments.find((row) => row.environment === env)?.version ?? null;
  const actionLabel = (action: api.TemplateReviewAction) =>
    action === "submit" ? t.actionSubmit : action === "approve" ? t.actionApprove : t.actionReject;
  const promote = (env: api.DeployEnvironment) => run(() => api.promoteTemplate(template.id, env), true);
  const sign = async () => {
    const reason = signReason.trim();
    const confirmation = signConfirm.trim();
    if (reason.length < 2 || !confirmation) return;
    setBusy(true);
    setError("");
    setSignNotice("");
    const result = await recordElectronicSignature({
      meaning: signMeaning,
      reason,
      targetType: "template",
      targetId: template.id,
      confirmation,
    });
    setBusy(false);
    if (result.kind !== "ok") {
      setError(failText(result));
      return;
    }
    setSignReason("");
    setSignConfirm("");
    setSignNotice(t.signedNotice);
  };

  return (
    <div className="mt-4 border-t border-border pt-3" data-testid="template-collab">
      <div className="mb-1.5 flex items-center justify-between gap-2">
        <h3 className="text-xs font-medium text-text">{t.title}</h3>
        <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">{statusLabel}</span>
      </div>
      <p className="mb-2 text-[10px] leading-snug text-muted">{template.status === "in_review" ? t.lockedHint : t.hint}</p>

      {template.status !== "archived" && (
        <div className="mb-2 rounded border border-border bg-surface-2/40 p-2 text-[11px]" data-testid="template-lock">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-medium text-text">{t.lockTitle}</span>
            <span className={lock ? "text-amber-600" : "text-muted"}>
              {lock ? t.lockedByFmt.replace("{holder}", lock.holder) : t.unlocked}
            </span>
          </div>
          {lock ? (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              {lock.note && <span className="min-w-0 flex-1 truncate text-[10px] text-muted">{lock.note}</span>}
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => api.checkinTemplate(template.id), true)}
                className="ml-auto rounded border border-border px-2 py-0.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
              >
                {t.checkin}
              </button>
            </div>
          ) : (
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <input
                value={lockNote}
                onChange={(e) => setLockNote(e.target.value)}
                placeholder={t.lockNotePlaceholder}
                className="min-w-0 flex-1 rounded border border-border bg-surface px-2 py-1 text-[11px] text-text outline-none focus:border-accent"
              />
              <button
                type="button"
                disabled={busy}
                onClick={() => void run(() => api.checkoutTemplate(template.id, lockNote.trim() || undefined), false)}
                className="rounded border border-border px-2 py-0.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
              >
                {t.checkout}
              </button>
            </div>
          )}
        </div>
      )}

      {template.status !== "archived" && (
        <div className="mb-2 rounded border border-border bg-surface-2/40 p-2 text-[11px]" data-testid="template-signature">
          <div className="mb-1 font-medium text-text">{t.signTitle}</div>
          <p className="mb-1.5 text-[10px] leading-snug text-muted">{t.signHint}</p>
          <div className="flex flex-wrap items-center gap-1.5">
            <label className="flex items-center gap-1 text-[10px] text-muted">
              {t.signMeaning}
              <select
                value={signMeaning}
                onChange={(e) => setSignMeaning(e.target.value)}
                className="rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text"
              >
                <option value="approved">{t.meaningApproved}</option>
                <option value="reviewed">{t.meaningReviewed}</option>
                <option value="released">{t.meaningReleased}</option>
                <option value="acknowledged">{t.meaningAcknowledged}</option>
              </select>
            </label>
            <input
              value={signReason}
              onChange={(e) => setSignReason(e.target.value)}
              placeholder={t.signReasonPlaceholder}
              className="min-w-[140px] flex-1 rounded border border-border bg-surface px-2 py-1 text-[11px] text-text outline-none focus:border-accent"
            />
          </div>
          <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
            <input
              type="password"
              autoComplete="off"
              value={signConfirm}
              onChange={(e) => setSignConfirm(e.target.value)}
              placeholder={t.signConfirmPlaceholder}
              className="min-w-[160px] flex-1 rounded border border-border bg-surface px-2 py-1 text-[11px] text-text outline-none focus:border-accent"
            />
            <button
              type="button"
              disabled={busy || signReason.trim().length < 2 || !signConfirm.trim()}
              onClick={() => void sign()}
              className="rounded border border-border px-2.5 py-0.5 text-[11px] text-text hover:bg-surface-2 disabled:opacity-40"
            >
              {t.signButton}
            </button>
          </div>
          {signNotice && <p className="mt-1 text-[10px] text-emerald-600 dark:text-emerald-400">{signNotice}</p>}
        </div>
      )}

      {template.status !== "archived" && (
        <div className="mb-2 rounded border border-border bg-surface-2/40 p-2 text-[11px]" data-testid="template-environments">
          <div className="mb-1.5 font-medium text-text">{t.envTitle}</div>
          <div className="mb-1.5 flex flex-wrap gap-1.5">
            {(["dev", "qa", "prod"] as const).map((env) => {
              const version = envVersion(env);
              return (
                <span key={env} className="rounded bg-surface px-1.5 py-0.5 text-[10px] text-muted">
                  {env.toUpperCase()} · {version === null ? t.envNotPromoted : `v${version}`}
                </span>
              );
            })}
          </div>
          <div className="flex flex-wrap gap-1.5">
            <button
              type="button"
              disabled={busy}
              onClick={() => void promote("dev")}
              className="rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
            >
              {t.envDev}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void promote("qa")}
              className="rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
            >
              {t.envQa}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => void promote("prod")}
              className="rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
            >
              {t.envProd}
            </button>
          </div>
        </div>
      )}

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

      <div className="mt-3 border-t border-border pt-2" data-testid="template-review-history">
        <h4 className="mb-1.5 text-[11px] font-medium text-text">{t.reviewHistoryTitle}</h4>
        {reviews.length === 0 ? (
          <p className="text-[10px] text-muted">{t.noReviews}</p>
        ) : (
          <ul className="flex flex-col gap-1">
            {reviews.slice(0, 8).map((event) => (
              <li key={event.id} className="rounded border border-border px-2 py-1 text-[10px] text-muted">
                <div className="flex flex-wrap items-center gap-x-1.5">
                  <span className="font-medium text-text">{event.actor}</span>
                  <span>{actionLabel(event.action)}</span>
                  <span>v{event.version}</span>
                  <span className="ml-auto">{new Date(event.createdAt).toLocaleString()}</span>
                </div>
                <div className="mt-0.5 opacity-80">{t.serverRoleFmt.replace("{role}", event.role)}</div>
                {event.note && <p className="mt-0.5 break-words text-text">{event.note}</p>}
              </li>
            ))}
          </ul>
        )}
      </div>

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