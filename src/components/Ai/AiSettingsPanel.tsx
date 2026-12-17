import { useMemo, useRef, useState } from "react";
import { AI_PROVIDER_PRESETS, createSchemeFromPreset, providerPreset } from "../../lib/ai/providers";
import type { AiConfig, AiConfigView, AiScheme, AiStructuredOutput } from "../../lib/ai/types";
import { deleteAiKey, saveAiConfig, setAiKey, testAiConnection } from "../../lib/ai/api";
import type { AiStrings } from "../../locales/aiStrings";
import { aiFmt } from "../../locales/aiStrings";
import { buttonCls, inputCls, labelCls, primaryButtonCls, sectionHeadingCls } from "../ui/formStyles";

interface Props {
  configView: AiConfigView;
  strings: AiStrings;
  onSaved: (view: AiConfigView) => void;
  onKeyStatusChange?: (keyStatus: Record<string, boolean>) => void;
}

function cloneConfig(c: AiConfig): AiConfig {
  return JSON.parse(JSON.stringify(c)) as AiConfig;
}

function normalizeConfig(c: AiConfig): AiConfig {
  const maxContextChars = Math.max(2000, Math.min(200000, Math.round(Number(c.maxContextChars) || 12000)));
  const maxRetries = Math.max(0, Math.min(3, Math.round(Number(c.maxRetries) || 0)));
  return { ...c, maxContextChars, maxRetries };
}

export function AiSettingsPanel({ configView, strings: s, onSaved, onKeyStatusChange }: Props) {
  const [config, setConfig] = useState<AiConfig>(() => cloneConfig(configView.config));
  const [keyStatus, setKeyStatus] = useState<Record<string, boolean>>({ ...configView.keyStatus });
  const keyStatusRef = useRef<Record<string, boolean>>({ ...configView.keyStatus });
  // Keys are deleted only after the config without the scheme has been saved;
  // reloading or abandoning unsaved edits must leave saved keys intact.
  const pendingKeyDeletesRef = useRef<Set<string>>(new Set());
  const commitKeyStatus = (next: Record<string, boolean>) => {
    keyStatusRef.current = next;
    setKeyStatus(next);
    onKeyStatusChange?.(next);
  };
  const patchKeyStatus = (id: string, value: boolean) => {
    commitKeyStatus({ ...keyStatusRef.current, [id]: value });
  };
  const [dirty, setDirty] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(configView.config.schemes[0]?.id ?? null);
  const [presetId, setPresetId] = useState<string>("deepseek");
  const [keyInput, setKeyInput] = useState("");
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState<string | null>(null);
  const [testMessage, setTestMessage] = useState<{ ok: boolean; text: string } | null>(null);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const scheme = useMemo(
    () => config.schemes.find((x) => x.id === selectedId) ?? null,
    [config.schemes, selectedId],
  );

  const mutate = (next: AiConfig) => {
    setConfig(next);
    setDirty(true);
    setNotice("");
    setError("");
  };

  const patchScheme = (id: string, patch: Partial<AiScheme>) => {
    mutate({ ...config, schemes: config.schemes.map((x) => (x.id === id ? { ...x, ...patch } : x)) });
  };

  const handleAdd = () => {
    const created = createSchemeFromPreset(presetId);
    const next: AiConfig = {
      ...config,
      schemes: [...config.schemes, created],
      defaultChatSchemeId: config.defaultChatSchemeId ?? created.id,
      defaultEmbeddingSchemeId:
        config.defaultEmbeddingSchemeId ?? (created.embeddingModel.trim() ? created.id : null),
    };
    mutate(next);
    setSelectedId(created.id);
    setKeyInput("");
    setTestMessage(null);
  };

  const handleDelete = (id: string) => {
    const next: AiConfig = {
      ...config,
      schemes: config.schemes.filter((x) => x.id !== id),
      defaultChatSchemeId: config.defaultChatSchemeId === id ? null : config.defaultChatSchemeId,
      defaultEmbeddingSchemeId: config.defaultEmbeddingSchemeId === id ? null : config.defaultEmbeddingSchemeId,
      fallbackSchemeIds: config.fallbackSchemeIds.filter((x) => x !== id),
    };
    mutate(next);
    if (selectedId === id) {
      setSelectedId(next.schemes[0]?.id ?? null);
      setKeyInput("");
      setTestMessage(null);
    }
    if (keyStatusRef.current[id]) {
      pendingKeyDeletesRef.current.add(id);
    }
  };

  const persist = async (showNotice: boolean): Promise<AiConfigView> => {
    setSaving(true);
    setError("");
    try {
      const next = normalizeConfig(config);
      const view = await saveAiConfig(next);
      const pendingKeyDeletes = [...pendingKeyDeletesRef.current];
      pendingKeyDeletesRef.current.clear();
      if (pendingKeyDeletes.length > 0) {
        await Promise.all(pendingKeyDeletes.map((id) => deleteAiKey(id).catch(() => undefined)));
      }
      setConfig(cloneConfig(view.config));
      commitKeyStatus({ ...view.keyStatus });
      setDirty(false);
      setSaving(false);
      onSaved(view);
      if (showNotice) setNotice(s.saved);
      return view;
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
      throw e;
    }
  };

  const handleSave = async () => {
    try {
      await persist(true);
    } catch {
      // error already shown
    }
  };

  const handleSaveKey = async () => {
    if (!scheme) return;
    if (keyInput.trim() === "") {
      setError(s.keyMissingPlaceholder);
      return;
    }
    setError("");
    try {
      // The backend stores keys per saved scheme id, so flush unsaved edits first.
      if (dirty) await persist(false);
      await setAiKey(scheme.id, keyInput.trim());
      patchKeyStatus(scheme.id, true);
      setKeyInput("");
      setNotice(s.keySavedNote);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleDeleteKey = async () => {
    if (!scheme) return;
    try {
      await deleteAiKey(scheme.id);
      patchKeyStatus(scheme.id, false);
      setKeyInput("");
      setNotice("");
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const handleTest = async (kind: "chat" | "embedding") => {
    if (!scheme) return;
    setTesting(kind);
    setTestMessage(null);
    setError("");
    try {
      await persist(false);
      const res = await testAiConnection(scheme.id, kind);
      if (res.ok) {
        const extra = res.models?.length ? ` · ${res.models.slice(0, 4).join(", ")}` : "";
        setTestMessage({
          ok: true,
          text: aiFmt(s.testOk, { ms: res.latencyMs, extra }) + (res.message ? ` · ${res.message}` : ""),
        });
      } else {
        setTestMessage({ ok: false, text: aiFmt(s.testFail, { msg: res.message }) });
      }
      setTesting(null);
    } catch (e) {
      setTestMessage({ ok: false, text: aiFmt(s.testFail, { msg: e instanceof Error ? e.message : String(e) }) });
      setTesting(null);
    }
  };

  const isFallback = scheme ? config.fallbackSchemeIds.includes(scheme.id) : false;

  return (
    <div className="flex min-h-0 flex-1">
      {/* Scheme list */}
      <aside className="flex w-[236px] shrink-0 flex-col border-r border-border bg-surface-2/30">
        <div className="border-b border-border p-2.5">
          <div className={sectionHeadingCls}>{s.schemeSettings}</div>
          <div className="mt-2 flex gap-1.5">
            <select
              aria-label={s.addPreset}
              value={presetId}
              onChange={(e) => setPresetId(e.target.value)}
              className={`${inputCls} min-w-0 flex-1 font-sans`}
            >
              {AI_PROVIDER_PRESETS.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
            <button type="button" onClick={handleAdd} className={primaryButtonCls}>
              {s.add}
            </button>
          </div>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto p-1.5">
          {config.schemes.length === 0 ? (
            <p className="p-2 text-[11px] leading-relaxed text-muted">{s.emptySchemes}</p>
          ) : (
            <ul className="space-y-1">
              {config.schemes.map((x) => {
                const active = x.id === selectedId;
                const preset = providerPreset(x.provider);
                return (
                  <li key={x.id}>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedId(x.id);
                        setKeyInput("");
                        setTestMessage(null);
                        setError("");
                        setNotice("");
                      }}
                      className={`w-full rounded-md border px-2 py-1.5 text-left transition-colors ${
                        active
                          ? "border-accent/60 bg-accent-dim"
                          : "border-transparent hover:bg-surface-2"
                      }`}
                    >
                      <div className="flex items-center gap-1.5">
                        <span className="min-w-0 flex-1 truncate text-xs font-medium text-text">{x.name}</span>
                        <span
                          className={`shrink-0 rounded px-1 py-px font-mono text-[10px] ${
                            x.mode === "local"
                              ? "bg-emerald-500/15 text-emerald-600 dark:text-emerald-400"
                              : "bg-sky-500/15 text-sky-600 dark:text-sky-400"
                          }`}
                        >
                          {x.mode === "local" ? s.local : s.online}
                        </span>
                      </div>
                      <div className="mt-0.5 truncate font-mono text-[10px] text-muted">
                        {preset.name} · {x.chatModel || "—"}
                      </div>
                      <div className="mt-1 flex flex-wrap gap-1">
                        {config.defaultChatSchemeId === x.id && (
                          <span className="rounded bg-accent/15 px-1 font-mono text-[9px] text-accent">{s.isDefaultChat}</span>
                        )}
                        {config.defaultEmbeddingSchemeId === x.id && (
                          <span className="rounded bg-accent/15 px-1 font-mono text-[9px] text-accent">{s.isDefaultEmbedding}</span>
                        )}
                        {config.fallbackSchemeIds.includes(x.id) && (
                          <span className="rounded bg-surface-2 px-1 font-mono text-[9px] text-muted">{s.fallback}</span>
                        )}
                      </div>
                    </button>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </aside>

      {/* Right editor */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="min-h-0 flex-1 overflow-y-auto p-4">
          {scheme ? (
            <div className="space-y-4">
              <div>
                <div className="flex items-center justify-between gap-2">
                  <h3 className="text-sm font-semibold text-text">{scheme.name || providerPreset(scheme.provider).name}</h3>
                  <button
                    type="button"
                    onClick={() => handleDelete(scheme.id)}
                    className="text-[11px] text-muted transition-colors hover:text-red-500"
                  >
                    {s.deleteScheme}
                  </button>
                </div>
                <p className="mt-1 text-[11px] leading-relaxed text-muted">{providerPreset(scheme.provider).note}</p>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className={labelCls}>{s.schemeName}</span>
                  <input
                    value={scheme.name}
                    onChange={(e) => patchScheme(scheme.id, { name: e.target.value })}
                    className={`${inputCls} mt-1 font-sans`}
                  />
                </label>
                <label className="block">
                  <span className={labelCls}>{s.mode}</span>
                  <select
                    value={scheme.mode}
                    onChange={(e) => patchScheme(scheme.id, { mode: e.target.value as AiScheme["mode"] })}
                    className={`${inputCls} mt-1 font-sans`}
                  >
                    <option value="online">{s.online}</option>
                    <option value="local">{s.local}</option>
                  </select>
                </label>
              </div>

              <label className="block">
                <span className={labelCls}>{s.baseUrl}</span>
                <input
                  value={scheme.baseUrl}
                  spellCheck={false}
                  onChange={(e) => patchScheme(scheme.id, { baseUrl: e.target.value })}
                  className={`${inputCls} mt-1`}
                  placeholder="https://api.deepseek.com/v1"
                />
                <span className="mt-1 block text-[10px] leading-snug text-muted">{s.baseUrlHint}</span>
              </label>

              <div className="grid grid-cols-2 gap-3">
                <label className="block">
                  <span className={labelCls}>{s.chatModel}</span>
                  <input
                    value={scheme.chatModel}
                    spellCheck={false}
                    onChange={(e) => patchScheme(scheme.id, { chatModel: e.target.value })}
                    className={`${inputCls} mt-1`}
                  />
                </label>
                <label className="block">
                  <span className={labelCls}>{s.embeddingModel}</span>
                  <input
                    value={scheme.embeddingModel}
                    spellCheck={false}
                    onChange={(e) => patchScheme(scheme.id, { embeddingModel: e.target.value })}
                    className={`${inputCls} mt-1`}
                  />
                </label>
              </div>
              <p className="-mt-2 text-[10px] leading-snug text-muted">{s.embeddingHint}</p>

              <label className="block">
                <span className={labelCls}>{s.structuredOutput}</span>
                <select
                  value={scheme.structuredOutput}
                  onChange={(e) =>
                    patchScheme(scheme.id, { structuredOutput: e.target.value as AiStructuredOutput })
                  }
                  className={`${inputCls} mt-1 font-sans`}
                >
                  <option value="json_schema">{s.soSchema}</option>
                  <option value="json_object">{s.soJsonObject}</option>
                  <option value="none">{s.soNone}</option>
                </select>
              </label>

              <div>
                <span className={labelCls}>{s.apiKey}</span>
                <div className="mt-1 flex gap-1.5">
                  <input
                    type="password"
                    value={keyInput}
                    autoComplete="off"
                    onChange={(e) => setKeyInput(e.target.value)}
                    placeholder={keyStatus[scheme.id] ? s.keySavedPlaceholder : s.keyMissingPlaceholder}
                    className={`${inputCls} min-w-0 flex-1`}
                  />
                  <button type="button" onClick={() => void handleSaveKey()} className={buttonCls}>
                    {s.saveKey}
                  </button>
                  {keyStatus[scheme.id] && (
                    <button type="button" onClick={() => void handleDeleteKey()} className={buttonCls}>
                      {s.deleteKey}
                    </button>
                  )}
                </div>
                <span className="mt-1 block text-[10px] text-muted">{s.keySavedNote}</span>
              </div>

              <div className="flex flex-wrap gap-2">
                <button
                  type="button"
                  onClick={() => void handleTest("chat")}
                  disabled={testing !== null}
                  className={buttonCls}
                >
                  {testing === "chat" ? s.testing : s.testChat}
                </button>
                <button
                  type="button"
                  onClick={() => void handleTest("embedding")}
                  disabled={testing !== null || !scheme.embeddingModel.trim()}
                  className={`${buttonCls} disabled:cursor-not-allowed disabled:opacity-40`}
                >
                  {testing === "embedding" ? s.testing : s.testEmbedding}
                </button>
              </div>
              {testMessage && (
                <div
                  className={`rounded-md border px-2.5 py-1.5 text-[11px] leading-relaxed ${
                    testMessage.ok
                      ? "border-emerald-500/40 bg-emerald-500/10 text-emerald-700 dark:text-emerald-300"
                      : "border-red-500/40 bg-red-500/10 text-red-600 dark:text-red-300"
                  }`}
                >
                  {testMessage.text}
                </div>
              )}

              <div className="rounded-md border border-border bg-surface-2/40 p-3">
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => mutate({ ...config, defaultChatSchemeId: scheme.id })}
                    className={`${buttonCls} ${config.defaultChatSchemeId === scheme.id ? "border-accent text-accent" : ""}`}
                  >
                    {config.defaultChatSchemeId === scheme.id ? `✓ ${s.isDefaultChat}` : s.defaultChat}
                  </button>
                  <button
                    type="button"
                    onClick={() => mutate({ ...config, defaultEmbeddingSchemeId: scheme.id })}
                    className={`${buttonCls} ${config.defaultEmbeddingSchemeId === scheme.id ? "border-accent text-accent" : ""}`}
                  >
                    {config.defaultEmbeddingSchemeId === scheme.id ? `✓ ${s.isDefaultEmbedding}` : s.defaultEmbedding}
                  </button>
                  <label className="flex cursor-pointer items-center gap-1.5 text-xs text-text">
                    <input
                      type="checkbox"
                      checked={isFallback}
                      onChange={(e) => {
                        const ids = e.target.checked
                          ? [...config.fallbackSchemeIds.filter((x) => x !== scheme.id), scheme.id]
                          : config.fallbackSchemeIds.filter((x) => x !== scheme.id);
                        mutate({ ...config, fallbackSchemeIds: ids });
                      }}
                    />
                    {s.fallback}
                  </label>
                </div>
                <p className="mt-2 text-[10px] leading-snug text-muted">{s.fallbackHint}</p>
              </div>

              <div className="border-t border-border pt-3">
                <div className={`${sectionHeadingCls} mb-2`}>{s.general}</div>
                <div className="grid grid-cols-2 gap-3">
                  <label className="block">
                    <span className={labelCls}>{s.maxContextChars}</span>
                    <input
                      type="number"
                      min={2000}
                      max={200000}
                      step={1000}
                      value={config.maxContextChars}
                      onChange={(e) => mutate({ ...config, maxContextChars: Number(e.target.value) })}
                      className={`${inputCls} mt-1`}
                    />
                  </label>
                  <label className="block">
                    <span className={labelCls}>{s.maxRetries}</span>
                    <input
                      type="number"
                      min={0}
                      max={3}
                      step={1}
                      value={config.maxRetries}
                      onChange={(e) => mutate({ ...config, maxRetries: Number(e.target.value) })}
                      className={`${inputCls} mt-1`}
                    />
                  </label>
                </div>
                <p className="mt-1.5 text-[10px] leading-snug text-muted">{s.maxContextCharsHint}</p>
                <p className="mt-1 text-[10px] leading-snug text-muted">{s.maxRetriesHint}</p>
              </div>
            </div>
          ) : (
            <div className="flex h-full items-center justify-center p-6 text-center text-xs leading-relaxed text-muted">
              {s.emptySchemes}
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex shrink-0 items-center gap-2 border-t border-border bg-surface-2/30 px-3 py-2">
          {dirty && <span className="font-mono text-[11px] text-amber-600 dark:text-amber-400">{s.unsaved}</span>}
          {notice && <span className="text-[11px] text-emerald-600 dark:text-emerald-400">{notice}</span>}
          {error && <span className="min-w-0 flex-1 truncate text-[11px] text-red-500" title={error}>{error}</span>}
          <button
            type="button"
            onClick={() => {
              const restored = cloneConfig(configView.config);
              pendingKeyDeletesRef.current.clear();
              setConfig(restored);
              setSelectedId((cur) =>
                restored.schemes.some((x) => x.id === cur) ? cur : (restored.schemes[0]?.id ?? null),
              );
              setKeyInput("");
              setTestMessage(null);
              keyStatusRef.current = { ...configView.keyStatus };
              setKeyStatus({ ...configView.keyStatus });
              setDirty(false);
              setError("");
              setNotice("");
            }}
            disabled={!dirty || saving}
            className={`${buttonCls} ml-auto disabled:cursor-not-allowed disabled:opacity-40`}
          >
            {s.reload}
          </button>
          <button
            type="button"
            onClick={() => void handleSave()}
            disabled={saving || !dirty}
            className={primaryButtonCls}
          >
            {saving ? "…" : s.saveConfig}
          </button>
        </div>
      </div>
    </div>
  );
}