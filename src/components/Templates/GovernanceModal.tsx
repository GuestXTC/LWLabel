import { useCallback, useEffect, useMemo, useState } from "react";
import * as api from "../../lib/governanceApi";
import type { AclRule, ApiTokenSummary, GovernanceRoleInfo } from "../../lib/governanceApi";
import type { ServerFailure } from "../../lib/serverClient";
import { governanceStrings } from "../../locales/governanceStrings";
import { useLabelStore } from "../../store/labelStore";

export function GovernanceModal({ onClose }: { onClose: () => void }) {
  const locale = useLabelStore((s) => s.locale);
  const t = useMemo(() => governanceStrings(locale), [locale]);
  const [tab, setTab] = useState<"roles" | "acl" | "tokens" | "compliance">("roles");
  const [roles, setRoles] = useState<GovernanceRoleInfo[]>([]);
  const [configured, setConfigured] = useState<string[]>([]);
  const [rules, setRules] = useState<AclRule[]>([]);
  const [tokens, setTokens] = useState<ApiTokenSummary[]>([]);
  const [chain, setChain] = useState<api.AuditChainStatus | null>(null);
  const [retention, setRetention] = useState<api.RetentionPreview | null>(null);
  const [signatures, setSignatures] = useState<api.ElectronicSignature[]>([]);
  const [auditDays, setAuditDays] = useState("2555");
  const [printDays, setPrintDays] = useState("730");
  const [signatureDays, setSignatureDays] = useState("2555");
  const [complianceNotice, setComplianceNotice] = useState("");
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const [aclType, setAclType] = useState<"folder" | "template">("folder");
  const [aclResource, setAclResource] = useState("/");
  const [aclPrincipal, setAclPrincipal] = useState("role:designer");
  const [aclPermission, setAclPermission] = useState<"read" | "write" | "review">("read");

  const [tokenName, setTokenName] = useState("");
  const [tokenRole, setTokenRole] = useState("designer");
  const [tokenScopes, setTokenScopes] = useState("");
  const [tokenExpires, setTokenExpires] = useState("");
  const [revealed, setRevealed] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const failText = useCallback(
    (failure: ServerFailure) =>
      failure.kind === "no_server"
        ? "No server is configured."
        : failure.kind === "unauthorized"
          ? "The server refused the token."
          : failure.kind === "unreachable"
            ? "The server is out of reach."
            : t.failedFmt.replace("{error}", failure.message),
    [t.failedFmt],
  );

  const load = useCallback(async () => {
    setLoading(true);
    const [rolesResult, aclResult, tokensResult, chainResult, retentionResult, signaturesResult] = await Promise.all([
      api.listGovernanceRoles(),
      api.listAclRules(),
      api.listApiTokens(),
      api.verifyAuditChain(),
      api.getRetentionPolicy(),
      api.listElectronicSignatures({ limit: 10 }),
    ]);
    const errors: string[] = [];
    if (rolesResult.kind === "ok") {
      setRoles(rolesResult.value.roles);
      setConfigured(rolesResult.value.configuredTokens);
    } else errors.push(failText(rolesResult));
    if (aclResult.kind === "ok") setRules(aclResult.value);
    else errors.push(failText(aclResult));
    if (tokensResult.kind === "ok") setTokens(tokensResult.value);
    else errors.push(failText(tokensResult));
    if (chainResult.kind === "ok") setChain(chainResult.value);
    else errors.push(failText(chainResult));
    if (retentionResult.kind === "ok") {
      setRetention(retentionResult.value);
      setAuditDays(String(retentionResult.value.settings.auditDays));
      setPrintDays(String(retentionResult.value.settings.printDays));
      setSignatureDays(String(retentionResult.value.settings.signatureDays));
    } else errors.push(failText(retentionResult));
    if (signaturesResult.kind === "ok") setSignatures(signaturesResult.value);
    else errors.push(failText(signaturesResult));
    setError(errors.length > 0 ? [...new Set(errors)].join(" · ") : "");
    setLoading(false);
  }, [failText]);

  useEffect(() => {
    const timer = globalThis.setTimeout(() => void load(), 0);
    return () => globalThis.clearTimeout(timer);
  }, [load]);

  const runAction = async (call: () => Promise<{ kind: "ok" } | ServerFailure>) => {
    setBusy(true);
    const result = await call();
    setBusy(false);
    if ("kind" in result && result.kind !== "ok") {
      setError(failText(result));
      return false;
    }
    setError("");
    await load();
    return true;
  };

  const addRule = async () => {
    if (!aclResource.trim() || !aclPrincipal.trim()) return;
    await runAction(() =>
      api.addAclRule({
        resourceType: aclType,
        resourceId: aclResource.trim(),
        principal: aclPrincipal.trim(),
        permission: aclPermission,
      }),
    );
  };

  const createToken = async () => {
    const name = tokenName.trim();
    if (!name) return;
    setBusy(true);
    const scopes = tokenScopes
      .split(/[,\s]+/)
      .map((s) => s.trim())
      .filter(Boolean);
    const result = await api.createApiToken({
      name,
      role: tokenRole,
      ...(scopes.length > 0 ? { scopes } : {}),
      ...(tokenExpires.trim() ? { expiresAt: tokenExpires.trim() } : {}),
    });
    setBusy(false);
    if (result.kind !== "ok") {
      setError(failText(result));
      return;
    }
    setError("");
    setTokenName("");
    setTokenScopes("");
    setTokenExpires("");
    setRevealed(result.value.token);
    setCopied(false);
    await load();
  };

  const rotate = async (token: ApiTokenSummary) => {
    setBusy(true);
    const result = await api.rotateApiToken(token.id);
    setBusy(false);
    if (result.kind !== "ok") {
      setError(failText(result));
      return;
    }
    setError("");
    setRevealed(result.value.token);
    setCopied(false);
    await load();
  };

  const copyRevealed = async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed);
      setCopied(true);
    } catch {
      setCopied(false);
    }
  };

  const saveRetention = async () => {
    const parsed = {
      auditDays: Number.parseInt(auditDays, 10),
      printDays: Number.parseInt(printDays, 10),
      signatureDays: Number.parseInt(signatureDays, 10),
    };
    if (Object.values(parsed).some((value) => !Number.isFinite(value))) {
      setError(t.failedFmt.replace("{error}", "days must be numbers"));
      return;
    }
    setBusy(true);
    const result = await api.setRetentionPolicy(parsed);
    setBusy(false);
    if (result.kind !== "ok") {
      setError(failText(result));
      return;
    }
    setError("");
    setRetention(result.value);
    setComplianceNotice(t.eligibleFmt
      .replace("{audit}", String(result.value.auditRows))
      .replace("{print}", String(result.value.printJobs))
      .replace("{signatures}", String(result.value.signatures)));
  };

  const applyRetention = async (dryRun: boolean) => {
    setBusy(true);
    const result = await api.applyRetentionPolicy(dryRun);
    setBusy(false);
    if (result.kind !== "ok") {
      setError(failText(result));
      return;
    }
    setError("");
    setRetention(result.value.preview);
    if (result.value.deleted) {
      setComplianceNotice(
        t.appliedFmt
          .replace("{audit}", String(result.value.deleted.auditRows))
          .replace("{print}", String(result.value.deleted.printJobs))
          .replace("{signatures}", String(result.value.deleted.signatures)),
      );
    } else {
      setComplianceNotice(
        t.eligibleFmt
          .replace("{audit}", String(result.value.preview.auditRows))
          .replace("{print}", String(result.value.preview.printJobs))
          .replace("{signatures}", String(result.value.preview.signatures)),
      );
    }
  };

  const exportReport = async (type: api.ComplianceReportType, format: "csv" | "pdf") => {
    setBusy(true);
    const result = await api.downloadComplianceReport(type, format);
    setBusy(false);
    if (result.kind !== "ok") {
      setError(failText(result));
      return;
    }
    setError("");
    const url = URL.createObjectURL(result.value.blob);
    const anchor = document.createElement("a");
    anchor.href = url;
    anchor.download = result.value.filename ?? `lwlabel-${type}-report.${format}`;
    anchor.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" role="dialog" aria-modal="true">
      <div className="flex max-h-[86vh] w-full max-w-3xl flex-col overflow-hidden rounded-lg border border-border bg-surface shadow-xl">
        <div className="flex items-center gap-2 border-b border-border px-4 py-2.5">
          <h2 className="text-sm font-semibold text-text">{t.title}</h2>
          <button
            type="button"
            disabled={busy}
            onClick={() => void load()}
            className="ml-auto rounded border border-border px-2 py-0.5 text-[11px] text-muted hover:text-text disabled:opacity-40"
          >
            {t.refresh}
          </button>
          <button
            type="button"
            onClick={onClose}
            className="rounded px-2 py-0.5 text-[11px] text-muted hover:text-text"
          >
            {t.close}
          </button>
        </div>
        <div className="flex gap-1 border-b border-border px-4 py-1.5 text-xs">
          {(
            [
              ["roles", t.tabRoles],
              ["acl", t.tabAcl],
              ["tokens", t.tabTokens],
              ["compliance", t.tabCompliance],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              onClick={() => setTab(key)}
              className={`rounded px-2.5 py-1 ${tab === key ? "bg-accent text-white" : "text-muted hover:bg-surface-2 hover:text-text"}`}
            >
              {label}
            </button>
          ))}
        </div>

        <div className="min-h-0 flex-1 overflow-auto p-4 text-xs">
          {error && (
            <p role="alert" className="mb-3 rounded border border-red-300 bg-red-50 px-2 py-1.5 text-[11px] text-red-700 dark:border-red-800 dark:bg-red-950/40 dark:text-red-300">
              {error}
            </p>
          )}
          {loading ? (
            <p className="text-muted">{t.loading}</p>
          ) : tab === "roles" ? (
            <div className="flex flex-col gap-3">
              <div>
                <div className="mb-1.5 text-[11px] font-medium text-text">{t.configuredTokens}</div>
                <div className="flex flex-wrap gap-1.5">
                  {configured.length === 0 ? (
                    <span className="text-[11px] text-muted">{t.noConfiguredTokens}</span>
                  ) : (
                    configured.map((role) => (
                      <span key={role} className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-text">
                        {role}
                      </span>
                    ))
                  )}
                </div>
              </div>
              <table className="w-full border-collapse text-[11px]">
                <thead>
                  <tr className="border-b border-border text-left text-muted">
                    <th className="py-1.5 pr-3 font-medium">{t.roleHeader}</th>
                    <th className="py-1.5 font-medium">{t.permissionsHeader}</th>
                  </tr>
                </thead>
                <tbody>
                  {roles.map((row) => (
                    <tr key={row.role} className="border-b border-border/60 align-top">
                      <td className="py-1.5 pr-3 font-medium text-text">{row.role}</td>
                      <td className="py-1.5">
                        <div className="flex flex-wrap gap-1">
                          {row.permissions.map((permission) => (
                            <span key={permission} className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">
                              {permission}
                            </span>
                          ))}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : tab === "acl" ? (
            <div className="flex flex-col gap-3">
              <p className="text-[11px] leading-snug text-muted">{t.aclHint}</p>
              {rules.length === 0 ? (
                <p className="text-[11px] text-muted">{t.noRules}</p>
              ) : (
                <table className="w-full border-collapse text-[11px]">
                  <thead>
                    <tr className="border-b border-border text-left text-muted">
                      <th className="py-1.5 pr-2 font-medium">{t.resourceType}</th>
                      <th className="py-1.5 pr-2 font-medium">ID</th>
                      <th className="py-1.5 pr-2 font-medium">{t.principal}</th>
                      <th className="py-1.5 pr-2 font-medium">{t.permission}</th>
                      <th className="py-1.5" />
                    </tr>
                  </thead>
                  <tbody>
                    {rules.map((rule) => (
                      <tr key={rule.id} className="border-b border-border/60">
                        <td className="py-1.5 pr-2 text-muted">{rule.resourceType === "folder" ? t.folder : t.template}</td>
                        <td className="break-all py-1.5 pr-2 text-text">{rule.resourceId}</td>
                        <td className="break-all py-1.5 pr-2 text-text">{rule.principal}</td>
                        <td className="py-1.5 pr-2 text-muted">{rule.permission}</td>
                        <td className="py-1.5 text-right">
                          <button
                            type="button"
                            disabled={busy}
                            onClick={() => void runAction(() => api.removeAclRule(rule.id))}
                            className="rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
                          >
                            {t.remove}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
              <div className="flex flex-wrap items-end gap-2 rounded border border-border bg-surface-2/40 p-2.5">
                <label className="flex flex-col gap-1 text-[10px] text-muted">
                  {t.resourceType}
                  <select
                    value={aclType}
                    onChange={(e) => setAclType(e.target.value as "folder" | "template")}
                    className="rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text"
                  >
                    <option value="folder">{t.folder}</option>
                    <option value="template">{t.template}</option>
                  </select>
                </label>
                <label className="flex min-w-[140px] flex-1 flex-col gap-1 text-[10px] text-muted">
                  {t.resourceId}
                  <input
                    value={aclResource}
                    onChange={(e) => setAclResource(e.target.value)}
                    placeholder={aclType === "folder" ? "/销售/华东" : "template-id"}
                    className="w-full rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text outline-none focus:border-accent"
                  />
                </label>
                <label className="flex min-w-[140px] flex-1 flex-col gap-1 text-[10px] text-muted">
                  {t.principal}
                  <input
                    value={aclPrincipal}
                    onChange={(e) => setAclPrincipal(e.target.value)}
                    className="w-full rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text outline-none focus:border-accent"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[10px] text-muted">
                  {t.permission}
                  <select
                    value={aclPermission}
                    onChange={(e) => setAclPermission(e.target.value as "read" | "write" | "review")}
                    className="rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text"
                  >
                    <option value="read">{t.read}</option>
                    <option value="write">{t.write}</option>
                    <option value="review">{t.review}</option>
                  </select>
                </label>
                <button
                  type="button"
                  disabled={busy || !aclResource.trim() || !aclPrincipal.trim()}
                  onClick={() => void addRule()}
                  className="rounded bg-accent px-2.5 py-1 text-[11px] text-white disabled:opacity-40"
                >
                  {t.addRule}
                </button>
              </div>
            </div>
          ) : tab === "tokens" ? (
            <div className="flex flex-col gap-3">
              {revealed && (
                <div className="rounded border border-amber-400 bg-amber-50 p-2.5 text-[11px] text-amber-900 dark:border-amber-700 dark:bg-amber-950/40 dark:text-amber-200">
                  <div className="mb-1 font-medium">{t.tokenRevealTitle}</div>
                  <div className="flex flex-wrap items-center gap-2">
                    <code className="min-w-0 flex-1 break-all rounded bg-white/70 px-1.5 py-1 font-mono text-[11px] dark:bg-black/30">
                      {revealed}
                    </code>
                    <button
                      type="button"
                      onClick={() => void copyRevealed()}
                      className="rounded border border-amber-500 px-2 py-0.5 text-[10px] hover:bg-amber-100 dark:hover:bg-amber-900/40"
                    >
                      {copied ? t.copied : t.copy}
                    </button>
                  </div>
                </div>
              )}
              {tokens.length === 0 ? (
                <p className="text-[11px] text-muted">{t.noTokens}</p>
              ) : (
                <ul className="flex flex-col gap-1.5">
                  {tokens.map((token) => {
                    const revoked = token.revokedAt !== null;
                    return (
                      <li key={token.id} className={`rounded border border-border p-2 text-[11px] ${revoked ? "opacity-60" : ""}`}>
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-medium text-text">{token.name}</span>
                          <span className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-text">{token.role}</span>
                          <span className={revoked ? "text-red-600" : "text-emerald-600"}>{revoked ? t.revoked : t.active}</span>
                          <span className="text-[10px] text-muted">{token.prefix}_…</span>
                          <span className="ml-auto text-[10px] text-muted">
                            {token.lastUsedAt ? new Date(token.lastUsedAt).toLocaleString() : t.neverUsed}
                          </span>
                        </div>
                        <div className="mt-1 flex flex-wrap gap-1">
                          {token.permissions.map((permission) => (
                            <span key={permission} className="rounded bg-surface-2 px-1.5 py-0.5 text-[10px] text-muted">
                              {permission}
                            </span>
                          ))}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-2 text-[10px] text-muted">
                          <span>
                            {new Date(token.createdAt).toLocaleString()} · {token.createdBy}
                          </span>
                          {token.expiresAt && <span>exp {new Date(token.expiresAt).toLocaleString()}</span>}
                          {!revoked && (
                            <span className="ml-auto flex gap-1.5">
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void rotate(token)}
                                className="rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
                              >
                                {t.rotate}
                              </button>
                              <button
                                type="button"
                                disabled={busy}
                                onClick={() => void runAction(() => api.revokeApiToken(token.id))}
                                className="rounded border border-border px-2 py-0.5 text-[10px] text-red-600 hover:bg-surface-2 disabled:opacity-40"
                              >
                                {t.revoke}
                              </button>
                            </span>
                          )}
                        </div>
                      </li>
                    );
                  })}
                </ul>
              )}
              <div className="flex flex-wrap items-end gap-2 rounded border border-border bg-surface-2/40 p-2.5">
                <label className="flex min-w-[130px] flex-1 flex-col gap-1 text-[10px] text-muted">
                  {t.tokenName}
                  <input
                    value={tokenName}
                    onChange={(e) => setTokenName(e.target.value)}
                    className="w-full rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text outline-none focus:border-accent"
                  />
                </label>
                <label className="flex flex-col gap-1 text-[10px] text-muted">
                  {t.tokenRole}
                  <select
                    value={tokenRole}
                    onChange={(e) => setTokenRole(e.target.value)}
                    className="rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text"
                  >
                    {["admin", "designer", "reviewer", "operator", "auditor", "viewer"].map((role) => (
                      <option key={role} value={role}>
                        {role}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-[10px] text-muted">
                  {t.tokenScopes}
                  <input
                    value={tokenScopes}
                    onChange={(e) => setTokenScopes(e.target.value)}
                    placeholder="template:write, print:run"
                    className="w-full rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text outline-none focus:border-accent"
                  />
                </label>
                <label className="flex min-w-[160px] flex-1 flex-col gap-1 text-[10px] text-muted">
                  {t.tokenExpires}
                  <input
                    value={tokenExpires}
                    onChange={(e) => setTokenExpires(e.target.value)}
                    placeholder="2027-01-01T00:00:00Z"
                    className="w-full rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text outline-none focus:border-accent"
                  />
                </label>
                <button
                  type="button"
                  disabled={busy || !tokenName.trim()}
                  onClick={() => void createToken()}
                  className="rounded bg-accent px-2.5 py-1 text-[11px] text-white disabled:opacity-40"
                >
                  {t.createToken}
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-4" data-testid="governance-compliance">
              <div className="rounded border border-border bg-surface-2/40 p-2.5">
                <div className="mb-1.5 flex items-center gap-2">
                  <span className="font-medium text-text">{t.chainTitle}</span>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void runAction(() => api.verifyAuditChain())}
                    className="ml-auto rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
                  >
                    {t.chainVerify}
                  </button>
                </div>
                {chain === null ? (
                  <p className="text-[11px] text-muted">{t.chainNotChecked}</p>
                ) : chain.ok ? (
                  <p className="break-all text-[11px] text-emerald-600 dark:text-emerald-400">
                    {t.chainOkFmt.replace("{chained}", String(chain.chained))}
                    {chain.lastHash && <span className="mt-1 block font-mono text-[10px] text-muted">{chain.lastHash}</span>}
                  </p>
                ) : (
                  <p className="break-all text-[11px] text-red-600">
                    {t.chainBrokenFmt.replace("{id}", String(chain.brokenAt)).replace("{reason}", chain.reason ?? "")}
                  </p>
                )}
              </div>

              <div className="rounded border border-border bg-surface-2/40 p-2.5">
                <div className="mb-1.5 font-medium text-text">{t.retentionTitle}</div>
                <div className="flex flex-wrap items-end gap-2">
                  <label className="flex flex-col gap-1 text-[10px] text-muted">
                    {t.auditDays}
                    <input
                      type="number"
                      min={365}
                      value={auditDays}
                      onChange={(e) => setAuditDays(e.target.value)}
                      className="w-24 rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text outline-none focus:border-accent"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-muted">
                    {t.printDays}
                    <input
                      type="number"
                      min={30}
                      value={printDays}
                      onChange={(e) => setPrintDays(e.target.value)}
                      className="w-24 rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text outline-none focus:border-accent"
                    />
                  </label>
                  <label className="flex flex-col gap-1 text-[10px] text-muted">
                    {t.signatureDays}
                    <input
                      type="number"
                      min={365}
                      value={signatureDays}
                      onChange={(e) => setSignatureDays(e.target.value)}
                      className="w-24 rounded border border-border bg-surface px-1.5 py-1 text-[11px] text-text outline-none focus:border-accent"
                    />
                  </label>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void saveRetention()}
                    className="rounded bg-accent px-2.5 py-1 text-[11px] text-white disabled:opacity-40"
                  >
                    {t.saveRetention}
                  </button>
                </div>
                {retention && (
                  <p className="mt-2 text-[11px] text-muted">
                    {t.eligibleFmt
                      .replace("{audit}", String(retention.auditRows))
                      .replace("{print}", String(retention.printJobs))
                      .replace("{signatures}", String(retention.signatures))}
                  </p>
                )}
                <div className="mt-2 flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void applyRetention(true)}
                    className="rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
                  >
                    {t.dryRun}
                  </button>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => void applyRetention(false)}
                    className="rounded border border-border px-2 py-0.5 text-[10px] text-red-600 hover:bg-surface-2 disabled:opacity-40"
                  >
                    {t.applyRetention}
                  </button>
                  {complianceNotice && <span className="text-[10px] text-muted">{complianceNotice}</span>}
                </div>
              </div>

              <div className="rounded border border-border bg-surface-2/40 p-2.5">
                <div className="mb-1.5 font-medium text-text">{t.exportTitle}</div>
                <div className="flex flex-col gap-1.5">
                  {(
                    [
                      ["audit", t.exportAudit],
                      ["print", t.exportPrint],
                      ["signatures", t.exportSignatures],
                    ] as const
                  ).map(([type, label]) => (
                    <div key={type} className="flex items-center gap-2 text-[11px]">
                      <span className="min-w-[84px] text-text">{label}</span>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void exportReport(type, "csv")}
                        className="rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
                      >
                        {t.exportCsv}
                      </button>
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => void exportReport(type, "pdf")}
                        className="rounded border border-border px-2 py-0.5 text-[10px] text-text hover:bg-surface-2 disabled:opacity-40"
                      >
                        {t.exportPdf}
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded border border-border bg-surface-2/40 p-2.5">
                <div className="mb-1.5 font-medium text-text">{t.recentSignatures}</div>
                {signatures.length === 0 ? (
                  <p className="text-[11px] text-muted">{t.noSignatures}</p>
                ) : (
                  <ul className="flex flex-col gap-1">
                    {signatures.map((sig) => (
                      <li key={sig.id} className="rounded border border-border px-2 py-1 text-[10px] text-muted">
                        <div className="flex flex-wrap items-center gap-x-2">
                          <span className="font-medium text-text">{sig.actor}</span>
                          <span>{sig.meaning}</span>
                          <span>{sig.targetType}:{sig.targetId}</span>
                          <span className="ml-auto">{new Date(sig.ts).toLocaleString()}</span>
                        </div>
                        <p className="mt-0.5 break-words text-text">{sig.reason}</p>
                        <p className="mt-0.5 break-all font-mono opacity-70">{sig.signatureHash}</p>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
              <p className="text-[10px] text-muted">{t.evidenceDisclaimer}</p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}