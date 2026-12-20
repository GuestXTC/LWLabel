import { useId, useMemo, useState } from "react";
import { useLabelStore } from "../../store/labelStore";
import { serverStringsFor } from "../../locales/serverStrings";
import { formatTemplate } from "../../lib/formatTemplate";
import { normalizeServerUrl, isValidServerUrl } from "../../lib/serverUrl";
import { buildServerBase, probeServer } from "../../lib/serverEndpoint";
import { saveServerToken } from "../../lib/serverPrint";
import { buttonCls, disabledCls, inputCls, labelCls } from "../ui/formStyles";
import { ServerAuditSection } from "./ServerAuditSection";

/**
 * 设置 → 应用 → 我的服务器 (v0.12). Each install keeps its own endpoint and
 * token: the address lives in the persisted session, the token in the OS
 * credential store. No rebuild is needed to switch servers.
 */
export function ServerSettingsSection() {
  const locale = useLabelStore((s) => s.locale);
  const loc = useMemo(() => serverStringsFor(locale), [locale]);
  const serverUrl = useLabelStore((s) => s.serverUrl);
  const setServerUrl = useLabelStore((s) => s.setServerUrl);

  const [draft, setDraft] = useState(serverUrl);
  const [tokenDraft, setTokenDraft] = useState("");
  const [status, setStatus] = useState<
    { kind: "idle" } | { kind: "saved" } | { kind: "invalid" } | { kind: "testing" } | { kind: "ok"; version: string } | { kind: "fail"; reason: string }
  >({ kind: "idle" });

  const urlId = useId();
  const tokenId = useId();

  const effective = normalizeServerUrl(draft) || buildServerBase || "";
  const dirty = normalizeServerUrl(draft) !== serverUrl;

  const save = async () => {
    const next = normalizeServerUrl(draft);
    if (draft.trim() && !next) {
      setStatus({ kind: "invalid" });
      return;
    }
    setServerUrl(draft);
    setDraft(next);
    if (tokenDraft.trim()) {
      const stored = await saveServerToken(tokenDraft).then(
        () => true,
        () => false,
      );
      if (stored) setTokenDraft("");
    }
    setStatus({ kind: "saved" });
  };

  const test = async () => {
    if (!effective) return;
    setStatus({ kind: "testing" });
    const probe = await probeServer(effective);
    setStatus(probe.ok ? { kind: "ok", version: probe.version } : { kind: "fail", reason: probe.reason });
  };

  return (
    <section className="flex flex-col gap-2">
      <h3 className={labelCls}>{loc.heading}</h3>
      <span className="text-[10px] text-muted max-w-md">{loc.intro}</span>

      <div className="flex flex-col gap-1 max-w-md">
        <label htmlFor={urlId} className={labelCls}>
          {loc.urlLabel}
        </label>
        <input
          id={urlId}
          type="text"
          value={draft}
          onChange={(e) => {
            setDraft(e.target.value);
            setStatus({ kind: "idle" });
          }}
          placeholder={loc.urlPlaceholder}
          spellCheck={false}
          autoComplete="off"
          className={inputCls}
        />
        <span className="text-[10px] text-muted">{loc.urlHint}</span>
        {effective && <span className="text-[10px] font-mono text-muted break-all">{effective}</span>}
      </div>

      <div className="flex flex-col gap-1 max-w-md">
        <label htmlFor={tokenId} className={labelCls}>
          {loc.tokenLabel}
        </label>
        <input
          id={tokenId}
          type="password"
          value={tokenDraft}
          onChange={(e) => setTokenDraft(e.target.value)}
          autoComplete="off"
          className={inputCls}
        />
        <span className="text-[10px] text-muted">{loc.tokenHint}</span>
      </div>

      <div className="flex items-center gap-2">
        <button type="button" className={`${buttonCls} ${disabledCls}`} disabled={!dirty && !tokenDraft.trim()} onClick={() => void save()}>
          {loc.save}
        </button>
        <button
          type="button"
          className={`${buttonCls} ${disabledCls}`}
          disabled={!effective || status.kind === "testing"}
          onClick={() => void test()}
        >
          {status.kind === "testing" ? loc.testing : loc.test}
        </button>
        {serverUrl && (
          <button
            type="button"
            className={`${buttonCls} ${disabledCls}`}
            onClick={() => {
              setServerUrl("");
              setDraft("");
              setStatus({ kind: "idle" });
            }}
          >
            {loc.clear}
          </button>
        )}
      </div>

      {status.kind === "saved" && <span className="text-[10px] font-mono text-muted">{loc.saved}</span>}
      {status.kind === "invalid" && <span className="text-[10px] font-mono text-error">{loc.invalid}</span>}
      {status.kind === "ok" && (
        <span className="text-[10px] font-mono text-accent">{formatTemplate(loc.testOkFmt, { version: status.version })}</span>
      )}
      {status.kind === "fail" && <span className="text-[10px] font-mono text-error">{formatTemplate(loc.testFailFmt, { reason: status.reason })}</span>}
      {!isValidServerUrl(draft) && draft.trim() !== "" && status.kind === "idle" && (
        <span className="text-[10px] font-mono text-error">{loc.invalid}</span>
      )}

      <div className="mt-3 border-t border-border pt-3">
        <ServerAuditSection />
      </div>
    </section>
  );
}
