import { useEffect, useMemo, useRef, useState } from "react";
import { SparklesIcon, XMarkIcon } from "@heroicons/react/16/solid";
import { getAllLeaves } from "@lwlabel/core/types/Group";
import { useLabelStore } from "../../store/labelStore";
import { loadAiConfig } from "../../lib/ai/api";
import type { AiConfigView, AiTaskKind } from "../../lib/ai/types";
import {
  applyValidatedResult,
  buildTaskPrompt,
  currentValidationContext,
  estimateTokens,
  runAiTask,
  undoAppliedResult,
  validateManualJson,
  type AiRunResult,
} from "../../lib/ai/engine";
import { prettyRawJson, type ValidatedAiResult } from "../../lib/ai/validate";
import { aiFmt, aiStrings } from "../../locales/aiStrings";
import { DialogShell } from "../ui/DialogShell";
import { buttonCls, primaryButtonCls } from "../ui/formStyles";
import { AiSettingsPanel } from "./AiSettingsPanel";

interface Props {
  onClose: () => void;
}

interface LogEntry {
  role: "user" | "assistant";
  text: string;
  tone?: "ok" | "error";
}

interface AttemptInfo {
  attempt: number;
  schemeName: string;
  fallbackFrom?: string;
  reason?: string;
}

export function AiAssistantModal({ onClose }: Props) {
  const locale = useLabelStore((s) => s.locale);
  const s = aiStrings(locale);
  const [view, setView] = useState<"chat" | "settings">("chat");
  const [configView, setConfigView] = useState<AiConfigView | null>(null);
  const [configError, setConfigError] = useState("");
  const [loadingConfig, setLoadingConfig] = useState(true);

  const [task, setTask] = useState<AiTaskKind>("create");
  const [instruction, setInstruction] = useState("");
  const [running, setRunning] = useState(false);
  const [draft, setDraft] = useState("");
  const [attemptInfo, setAttemptInfo] = useState<AttemptInfo | null>(null);
  const [retryErrors, setRetryErrors] = useState<string[]>([]);
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [fallbackNote, setFallbackNote] = useState("");
  const [lastRun, setLastRun] = useState<AiRunResult | null>(null);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [chatError, setChatError] = useState("");
  const [applied, setApplied] = useState<{ undo: "history" | "restore" | null } | null>(null);
  const [applyError, setApplyError] = useState("");
  const [manualText, setManualText] = useState("");
  const [manualErrors, setManualErrors] = useState<string[]>([]);
  const [manualResult, setManualResult] = useState<ValidatedAiResult | null>(null);

  const abortRef = useRef<AbortController | null>(null);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let alive = true;
    loadAiConfig()
      .then((v) => {
        if (!alive) return;
        setConfigView(v);
        setConfigError("");
      })
      .catch((e: unknown) => {
        if (!alive) return;
        setConfigError(e instanceof Error ? e.message : String(e));
      })
      .finally(() => {
        if (alive) setLoadingConfig(false);
      });
    return () => {
      alive = false;
      abortRef.current?.abort();
    };
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, [log, draft, retryErrors, lastRun, running, attemptInfo, fallbackNote, applied, manualErrors, applyError]);

  const promptPreview = useMemo(() => {
    if (!configView || view !== "chat") return null;
    const built = buildTaskPrompt(task, instruction || " ", currentValidationContext(), configView.config);
    const chars = built.messages.reduce((n, m) => n + m.content.length, 0);
    const tokens = built.messages.reduce((n, m) => n + estimateTokens(m.content), 0);
    return { chars, tokens, limit: configView.config.maxContextChars };
  }, [configView, view, task, instruction]);

  const chooseTask = (next: AiTaskKind) => {
    setTask(next);
    setChatError("");
    setApplyError("");
    // Results and the manual-fix editor belong to the previous task. Hide them
    // on task switch so stale JSON is never validated against the new task.
    setLastRun(null);
    setLog([]);
    setManualText("");
    setManualErrors([]);
    setManualResult(null);
    setRetryErrors([]);
    setRetryAttempt(0);
    setFallbackNote("");
    setAttemptInfo(null);
    setDraft("");
    setApplied(null);
  };

  const handleSend = async () => {
    if (!configView || running) return;
    const text = instruction.trim();
    if (!text) return;
    const state = useLabelStore.getState();
    if (task === "modify" && state.pages.every((p) => getAllLeaves(p.objects).length === 0)) {
      setChatError(s.noDesignObjects);
      return;
    }
    if (task === "map_fields" && !state.dataset) {
      setChatError(s.noDataset);
      return;
    }
    if (configView.config.schemes.length === 0) {
      setChatError(s.noSchemes);
      return;
    }
    const runTask = task;
    setChatError("");
    setApplyError("");
    setApplied(null);
    setLastRun(null);
    setManualText("");
    setManualErrors([]);
    setManualResult(null);
    setRetryErrors([]);
    setRetryAttempt(0);
    setFallbackNote("");
    setAttemptInfo(null);
    setDraft("");
    setLog((prev) => [...prev, { role: "user", text }]);
    setInstruction("");
    setRunning(true);
    const controller = new AbortController();
    abortRef.current = controller;
    let res: AiRunResult;
    try {
      res = await runAiTask(runTask, text, configView.config, {
        signal: controller.signal,
        onDraft: (d) => setDraft(d),
        onAttempt: (info) => {
          setAttemptInfo(info);
          if (info.fallbackFrom) {
            setFallbackNote(
              aiFmt(s.fallbackTo, {
                from: info.fallbackFrom,
                to: info.schemeName,
                reason: info.reason ?? "",
              }),
            );
          }
        },
        onRetry: (errors, attempt) => {
          setRetryErrors(errors);
          setRetryAttempt(attempt);
          setDraft("");
        },
      });
    } catch (e) {
      res = {
        ok: false,
        task: runTask,
        errors: [e instanceof Error ? e.message : String(e)],
        rawText: "",
        attempts: 1,
        retries: 0,
        tokenEstimate: { inputTokens: 0, outputTokens: 0, totalTokens: 0, exact: false },
        promptChars: 0,
        contextLimit: configView.config.maxContextChars,
        errorKind: "provider",
      };
    }
    abortRef.current = null;
    setRunning(false);
    setDraft("");
    setLastRun(res);
    if (res.ok) {
      setLog((prev) => [...prev, { role: "assistant", text: res.result.summary.join("\n"), tone: "ok" }]);
    } else if (res.errorKind === "validation") {
      setManualText(prettyRawJson(res.rawText));
      setLog((prev) => [
        ...prev,
        { role: "assistant", text: aiFmt(s.validationFailed, { n: res.attempts }), tone: "error" },
      ]);
    } else if (res.errorKind === "aborted") {
      setLog((prev) => [...prev, { role: "assistant", text: s.stop, tone: "error" }]);
    } else {
      setLog((prev) => [
        ...prev,
        {
          role: "assistant",
          text: `${res.errorKind === "config" ? s.noSchemes : s.networkError}\n${res.errors.join("\n")}`,
          tone: "error",
        },
      ]);
    }
  };

  const handleStop = () => {
    abortRef.current?.abort();
  };

  const applyResult = (result: ValidatedAiResult) => {
    const r = applyValidatedResult(result);
    if (!r.ok) {
      setApplyError(r.errors.join("；"));
      return false;
    }
    setApplied({ undo: r.undo });
    setApplyError("");
    return true;
  };

  const handleManualValidateApply = () => {
    const manualTask = lastRun?.task ?? task;
    const v = validateManualJson(manualTask, manualText);
    if (!v.ok) {
      setManualErrors(v.errors);
      setManualResult(null);
      return;
    }
    setManualErrors([]);
    setManualResult(v.result);
    if (!applyResult(v.result)) {
      setManualResult(null);
    }
  };

  const handleUndo = () => {
    if (!applied?.undo) return;
    if (undoAppliedResult(applied.undo)) {
      setApplied(null);
      setApplyError("");
      setLog((prev) => [...prev, { role: "assistant", text: s.undoDone, tone: "ok" }]);
    } else {
      setApplyError(s.undoFailed);
    }
  };

  const taskHint = task === "create" ? s.taskCreateHint : task === "modify" ? s.taskModifyHint : s.taskMapHint;
  const presets =
    task === "create"
      ? [
          { key: "shipping", label: s.presetShipping, text: s.presetShippingText },
          { key: "carton", label: s.presetCarton, text: s.presetCartonText },
          { key: "asset", label: s.presetAsset, text: s.presetAssetText },
          { key: "retail", label: s.presetRetail, text: s.presetRetailText },
        ]
      : task === "modify"
        ? [
            { key: "barcode", label: s.presetEnlargeBarcode, text: s.presetEnlargeBarcodeText },
            { key: "border", label: s.presetAddBorder, text: s.presetAddBorderText },
            { key: "center", label: s.presetCenter, text: s.presetCenterText },
          ]
        : [];
  const placeholder =
    task === "create" ? s.placeholderCreate : task === "modify" ? s.placeholderModify : s.placeholderMap;
  const showManual =
    lastRun !== null && !lastRun.ok && lastRun.errorKind === "validation" && lastRun.task === task && !running;
  const tokenText =
    lastRun && lastRun.attempts > 0
      ? aiFmt(s.tokenEstimate, {
          in: lastRun.tokenEstimate.inputTokens,
          out: lastRun.tokenEstimate.outputTokens,
          total: lastRun.tokenEstimate.totalTokens,
          exact: lastRun.tokenEstimate.exact ? s.exactNote : s.estimateNote,
        })
      : "";

  return (
    <DialogShell
      labelledBy="ai-assistant-title"
      onClose={onClose}
      portal
      boxClassName="flex h-[680px] max-h-[88vh] w-[900px] max-w-[95vw] flex-col overflow-hidden rounded-xl border border-border bg-surface text-text shadow-2xl"
    >
      {/* Header */}
      <div className="flex shrink-0 items-center gap-2 border-b border-border bg-surface-2/40 px-3 py-2">
        <SparklesIcon className="h-4 w-4 text-accent" />
        <h2 id="ai-assistant-title" className="text-sm font-semibold text-text">
          {s.title}
        </h2>
        <div className="ml-3 flex items-center gap-1 rounded-lg bg-surface p-0.5">
          <button
            type="button"
            onClick={() => setView("chat")}
            className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
              view === "chat" ? "bg-accent-dim font-medium text-accent" : "text-muted hover:text-text"
            }`}
          >
            {s.tabChat}
          </button>
          <button
            type="button"
            onClick={() => setView("settings")}
            className={`rounded-md px-2.5 py-1 text-xs transition-colors ${
              view === "settings" ? "bg-accent-dim font-medium text-accent" : "text-muted hover:text-text"
            }`}
          >
            {s.tabSettings}
          </button>
        </div>
        <div className="ml-auto flex items-center gap-2">
          {configView && configView.config.schemes.length > 0 && view === "chat" && (
            <span className="hidden max-w-[260px] truncate font-mono text-[10px] text-muted sm:inline">
              {configView.config.schemes.find((x) => x.id === configView.config.defaultChatSchemeId)?.name ??
                configView.config.schemes[0]?.name}
            </span>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label={s.close}
            className="rounded p-1 text-muted transition-colors hover:bg-surface-2 hover:text-text"
          >
            <XMarkIcon className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Body: keep settings mounted so unsaved edits survive tab switches. */}
      <div className={view === "settings" ? "flex min-h-0 flex-1 flex-col" : "hidden"}>
        {loadingConfig ? (
          <div className="flex flex-1 items-center justify-center text-xs text-muted">…</div>
        ) : configView ? (
          <AiSettingsPanel
            configView={configView}
            strings={s}
            onSaved={setConfigView}
            onKeyStatusChange={(keyStatus) =>
              setConfigView((prev) => (prev ? { ...prev, keyStatus } : prev))
            }
          />
        ) : (
          <div className="flex flex-1 flex-col items-center justify-center gap-3 p-6 text-center">
            <p className="max-w-md text-xs leading-relaxed text-muted">
              {configError === s.desktopOnly || /桌面版|desktop/i.test(configError) ? s.desktopOnly : configError}
            </p>
          </div>
        )}
      </div>
      <div className={view === "chat" ? "flex min-h-0 flex-1 flex-col gap-2 p-3" : "hidden"}>
          {/* Task selector */}
          <div className="flex shrink-0 flex-wrap items-center gap-1.5">
            {(
              [
                ["create", s.taskCreate],
                ["modify", s.taskModify],
                ["map_fields", s.taskMap],
              ] as [AiTaskKind, string][]
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                disabled={running}
                onClick={() => chooseTask(id)}
                className={`rounded-md border px-2.5 py-1 text-xs transition-colors disabled:opacity-50 ${
                  task === id
                    ? "border-accent bg-accent-dim font-medium text-accent"
                    : "border-border bg-surface-2 text-text hover:border-accent/50"
                }`}
              >
                {label}
              </button>
            ))}
            <span className="ml-1 min-w-0 flex-1 text-[11px] leading-snug text-muted">{taskHint}</span>
          </div>

          {/* Chat transcript */}
          <div
            ref={scrollRef}
            className="min-h-0 flex-1 space-y-2.5 overflow-y-auto rounded-lg border border-border bg-surface-2/25 p-3"
          >
            {log.length === 0 && !running && !lastRun && (
              <div className="flex h-full flex-col items-center justify-center gap-2 text-center">
                <SparklesIcon className="h-7 w-7 text-accent/70" />
                <p className="max-w-md text-xs leading-relaxed text-muted">{taskHint}</p>
                {configView && configView.config.schemes.length === 0 && (
                  <>
                    <p className="max-w-lg text-[11px] leading-relaxed text-muted">{s.noSchemes}</p>
                    <button type="button" onClick={() => setView("settings")} className={buttonCls}>
                      {s.openSettings}
                    </button>
                  </>
                )}
              </div>
            )}

            {log.map((entry, i) => (
              <div key={i} className={`flex ${entry.role === "user" ? "justify-end" : "justify-start"}`}>
                <div
                  className={`max-w-[88%] whitespace-pre-wrap break-words rounded-lg px-2.5 py-1.5 text-xs leading-relaxed ${
                    entry.role === "user"
                      ? "bg-accent text-bg"
                      : entry.tone === "error"
                        ? "border border-red-500/35 bg-red-500/10 text-red-600 dark:text-red-300"
                        : "border border-border bg-surface text-text"
                  }`}
                >
                  {entry.text}
                </div>
              </div>
            ))}

            {running && (
              <div className="rounded-lg border border-border bg-surface p-2.5 text-xs">
                <div className="flex flex-wrap items-center gap-2 text-[11px] text-muted">
                  <span className="inline-block h-2 w-2 animate-pulse rounded-full bg-accent" />
                  <span>{s.streaming}</span>
                  {attemptInfo && (
                    <span className="font-mono">
                      {aiFmt(s.attempt, { n: attemptInfo.attempt })} · {s.scheme}: {attemptInfo.schemeName}
                    </span>
                  )}
                </div>
                {fallbackNote && (
                  <p className="mt-1.5 rounded bg-amber-500/10 px-2 py-1 text-[11px] text-amber-700 dark:text-amber-300">
                    {fallbackNote}
                  </p>
                )}
                {retryErrors.length > 0 && (
                  <div className="mt-2 rounded border border-amber-500/30 bg-amber-500/5 p-2">
                    <p className="text-[11px] font-medium text-amber-700 dark:text-amber-300">
                      {aiFmt(s.retrying, { n: retryAttempt })}
                    </p>
                    <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] leading-snug text-amber-700 dark:text-amber-300">
                      {retryErrors.slice(0, 8).map((e, i) => (
                        <li key={i}>{e}</li>
                      ))}
                    </ul>
                  </div>
                )}
                <pre className="mt-2 max-h-[180px] overflow-auto whitespace-pre-wrap break-all font-mono text-[11px] leading-relaxed text-text">
                  {draft || s.thinking}
                </pre>
              </div>
            )}

            {chatError && (
              <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-2.5 text-xs leading-relaxed text-red-600 dark:text-red-300">
                <p>{chatError}</p>
                {configView && configView.config.schemes.length === 0 && (
                  <button type="button" onClick={() => setView("settings")} className={`${buttonCls} mt-2`}>
                    {s.openSettings}
                  </button>
                )}
              </div>
            )}

            {lastRun?.ok && (
              <div className="rounded-lg border border-emerald-500/40 bg-emerald-500/5 p-3 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-semibold text-emerald-700 dark:text-emerald-300">{s.resultReady}</span>
                  <span className="font-mono text-[10px] text-muted">
                    {s.scheme}: {lastRun.schemeName} · {aiFmt(s.attempt, { n: lastRun.attempts })}
                    {lastRun.retries > 0 ? ` · retry ×${lastRun.retries}` : ""}
                  </span>
                </div>
                <ul className="mt-2 list-inside list-disc space-y-1 text-[11px] leading-relaxed text-text">
                  {lastRun.result.summary.slice(-1).map((line, i) => (
                    <li key={i}>{line}</li>
                  ))}
                </ul>
                {tokenText && <p className="mt-2 font-mono text-[10px] leading-snug text-muted">{tokenText}</p>}
                <div className="mt-2.5 flex flex-wrap items-center gap-2">
                  {applied ? (
                    <>
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300">
                        ✓ {s.applied}
                      </span>
                      {applied.undo && (
                        <button type="button" onClick={handleUndo} className={buttonCls}>
                          {s.undo}
                        </button>
                      )}
                    </>
                  ) : (
                    <button type="button" onClick={() => applyResult(lastRun.result)} className={primaryButtonCls}>
                      {s.apply}
                    </button>
                  )}
                </div>
                {applyError && <p className="mt-1.5 text-[11px] text-red-500">{applyError}</p>}
                <details className="mt-2">
                  <summary className="cursor-pointer select-none text-[11px] text-muted hover:text-text">
                    JSON
                  </summary>
                  <pre className="mt-1.5 max-h-[220px] overflow-auto rounded border border-border bg-surface p-2 font-mono text-[10px] leading-relaxed text-text">
                    {prettyRawJson(lastRun.rawText)}
                  </pre>
                </details>
              </div>
            )}

            {lastRun && !lastRun.ok && lastRun.errorKind === "validation" && (
              <div className="rounded-lg border border-red-500/35 bg-red-500/5 p-3 text-xs">
                <p className="font-semibold text-red-600 dark:text-red-300">
                  {aiFmt(s.validationFailed, { n: lastRun.attempts })}
                </p>
                {tokenText && <p className="mt-1.5 font-mono text-[10px] leading-snug text-muted">{tokenText}</p>}
                <ul className="mt-2 list-inside list-disc space-y-0.5 text-[11px] leading-snug text-red-600 dark:text-red-300">
                  {lastRun.errors.slice(0, 12).map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
                {showManual && (
                  <div className="mt-3 rounded-md border border-border bg-surface p-2.5">
                    <div className="text-xs font-medium text-text">{s.manualTitle}</div>
                    <p className="mt-1 text-[11px] leading-relaxed text-muted">{s.manualHint}</p>
                    <textarea
                      value={manualText}
                      spellCheck={false}
                      onChange={(e) => {
                        setManualText(e.target.value);
                        setManualErrors([]);
                        setManualResult(null);
                      }}
                      className="mt-2 h-[190px] w-full resize-y rounded border border-border bg-surface-2 p-2 font-mono text-[11px] leading-relaxed text-text outline-none focus:border-accent"
                    />
                    {manualErrors.length > 0 && (
                      <div className="mt-2 rounded border border-red-500/30 bg-red-500/10 p-2">
                        <div className="text-[11px] font-medium text-red-600 dark:text-red-300">{s.manualInvalid}</div>
                        <ul className="mt-1 list-inside list-disc space-y-0.5 text-[11px] leading-snug text-red-600 dark:text-red-300">
                          {manualErrors.slice(0, 10).map((e, i) => (
                            <li key={i}>{e}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                    {manualResult && (
                      <ul className="mt-2 list-inside list-disc space-y-0.5 text-[11px] leading-snug text-emerald-700 dark:text-emerald-300">
                        {manualResult.summary.map((line, i) => (
                          <li key={i}>{line}</li>
                        ))}
                      </ul>
                    )}
                    <div className="mt-2 flex flex-wrap items-center gap-2">
                      <button type="button" onClick={handleManualValidateApply} className={primaryButtonCls}>
                        {s.validateApply}
                      </button>
                      {applied && (
                        <>
                          <span className="text-[11px] text-emerald-700 dark:text-emerald-300">✓ {s.applied}</span>
                          {applied.undo && (
                            <button type="button" onClick={handleUndo} className={buttonCls}>
                              {s.undo}
                            </button>
                          )}
                        </>
                      )}
                    </div>
                    {applyError && <p className="mt-1.5 text-[11px] text-red-500">{applyError}</p>}
                  </div>
                )}
              </div>
            )}

            {lastRun && !lastRun.ok && lastRun.errorKind !== "validation" && lastRun.errorKind !== "aborted" && (
              <div className="rounded-lg border border-red-500/35 bg-red-500/10 p-3 text-xs leading-relaxed text-red-600 dark:text-red-300">
                <p className="font-semibold">{lastRun.errorKind === "config" ? s.noSchemes : s.networkError}</p>
                {tokenText && <p className="mt-1 font-mono text-[10px] text-muted">{tokenText}</p>}
                <ul className="mt-1.5 list-inside list-disc space-y-0.5 text-[11px]">
                  {lastRun.errors.map((e, i) => (
                    <li key={i}>{e}</li>
                  ))}
                </ul>
                {lastRun.errorKind === "config" && (
                  <button type="button" onClick={() => setView("settings")} className={`${buttonCls} mt-2`}>
                    {s.openSettings}
                  </button>
                )}
              </div>
            )}
          </div>

          {/* Composer */}
          <div className="shrink-0">
            {presets.length > 0 && (
              <div className="mb-1.5 flex flex-wrap items-center gap-1">
                <span className="mr-0.5 text-[10px] text-muted">{s.quickStart}</span>
                {presets.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    disabled={running}
                    onClick={() => setInstruction(preset.text)}
                    className="rounded-full border border-border bg-surface px-2 py-0.5 text-[10px] text-text transition-colors hover:border-accent hover:text-accent disabled:opacity-40"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>
            )}
            <textarea
              value={instruction}
              onChange={(e) => setInstruction(e.target.value)}
              onKeyDown={(e) => {
                if ((e.ctrlKey || e.metaKey) && e.key === "Enter" && !running) {
                  e.preventDefault();
                  void handleSend();
                }
              }}
              disabled={running}
              rows={2}
              placeholder={placeholder}
              className="w-full resize-none rounded-lg border border-border bg-surface-2 px-2.5 py-2 text-xs leading-relaxed text-text outline-none placeholder:text-muted/70 focus:border-accent disabled:opacity-60"
            />
            <div className="mt-1.5 flex flex-wrap items-center gap-2">
              <p className="max-w-[440px] text-[10px] leading-snug text-muted">{s.draftNote}</p>
              {promptPreview && (
                <span className="font-mono text-[10px] leading-snug text-muted">
                  {aiFmt(s.contextHint, {
                    chars: promptPreview.limit,
                    tokens: promptPreview.tokens,
                  })}
                </span>
              )}
              <div className="ml-auto flex items-center gap-1.5">
                {running ? (
                  <button type="button" onClick={handleStop} className={buttonCls}>
                    {s.stop}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => void handleSend()}
                    disabled={!instruction.trim() || !configView}
                    className={primaryButtonCls}
                  >
                    {s.send}
                  </button>
                )}
              </div>
            </div>
          </div>
      </div>
    </DialogShell>
  );
}