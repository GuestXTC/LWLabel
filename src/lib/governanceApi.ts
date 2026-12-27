import { jsonInit, serverDownload, serverRequest, type ServerResult } from "./serverClient";

export interface GovernanceRoleInfo {
  role: string;
  permissions: string[];
}

export interface GovernanceRolesResponse {
  roles: GovernanceRoleInfo[];
  permissions: string[];
  configuredTokens: string[];
}

export interface AclRule {
  id: number;
  resourceType: "folder" | "template";
  resourceId: string;
  principal: string;
  permission: "read" | "write" | "review";
  createdAt: string;
}

export interface ApiTokenSummary {
  id: string;
  name: string;
  role: string;
  permissions: string[];
  prefix: string;
  expiresAt: string | null;
  revokedAt: string | null;
  lastUsedAt: string | null;
  createdAt: string;
  createdBy: string;
}

export interface ApiTokenCreated {
  token: string;
  record: ApiTokenSummary;
}

export interface GovernanceNotification {
  id: number;
  ts: string;
  actor: string;
  role: string;
  event: string;
  templateId: string | null;
  version: number | null;
  detail: string;
}

export const listGovernanceRoles = (): Promise<ServerResult<GovernanceRolesResponse>> =>
  serverRequest<GovernanceRolesResponse>("/governance/roles");

export const listAclRules = (): Promise<ServerResult<AclRule[]>> =>
  serverRequest<{ rules: AclRule[] }>("/governance/acl").then((r) =>
    r.kind === "ok" ? { kind: "ok" as const, value: r.value.rules } : r,
  );

export const addAclRule = (input: {
  resourceType: "folder" | "template";
  resourceId: string;
  principal: string;
  permission: "read" | "write" | "review";
}): Promise<ServerResult<AclRule>> => serverRequest<AclRule>("/governance/acl", jsonInit("POST", input));

export const removeAclRule = (id: number): Promise<ServerResult<boolean>> =>
  serverRequest<{ removed: boolean }>(`/governance/acl/${id}`, { method: "DELETE" }).then((r) =>
    r.kind === "ok" ? { kind: "ok" as const, value: r.value.removed } : r,
  );

export const listApiTokens = (): Promise<ServerResult<ApiTokenSummary[]>> =>
  serverRequest<{ tokens: ApiTokenSummary[] }>("/api-tokens").then((r) =>
    r.kind === "ok" ? { kind: "ok" as const, value: r.value.tokens } : r,
  );

export const createApiToken = (input: {
  name: string;
  role: string;
  scopes?: string[];
  expiresAt?: string | null;
}): Promise<ServerResult<ApiTokenCreated>> => serverRequest<ApiTokenCreated>("/api-tokens", jsonInit("POST", input));

export const rotateApiToken = (
  id: string,
  expiresAt?: string | null,
): Promise<ServerResult<ApiTokenCreated>> =>
  serverRequest<ApiTokenCreated>(
    `/api-tokens/${encodeURIComponent(id)}/rotate`,
    jsonInit("POST", { ...(expiresAt === undefined ? {} : { expiresAt }) }),
  );

export const revokeApiToken = (id: string): Promise<ServerResult<ApiTokenSummary>> =>
  serverRequest<ApiTokenSummary>(`/api-tokens/${encodeURIComponent(id)}`, { method: "DELETE" });

export const listGovernanceNotifications = async (
  templateId?: string,
): Promise<ServerResult<GovernanceNotification[]>> => {
  const suffix = templateId ? `?templateId=${encodeURIComponent(templateId)}` : "";
  const result = await serverRequest<{ notifications: GovernanceNotification[] }>(
    `/governance/notifications${suffix}`,
  );
  return result.kind === "ok" ? { kind: "ok", value: result.value.notifications } : result;
};

export interface AuditChainStatus {
  ok: boolean;
  total: number;
  chained: number;
  legacy: number;
  lastHash: string | null;
  anchor: string | null;
  brokenAt: number | null;
  reason: string | null;
}

export interface RetentionSettings {
  auditDays: number;
  printDays: number;
  signatureDays: number;
  updatedAt: string;
  updatedBy: string;
}

export interface RetentionPreview {
  settings: RetentionSettings;
  cutoffs: { audit: string; print: string; signatures: string };
  auditRows: number;
  printJobs: number;
  signatures: number;
}

export interface RetentionCounts {
  auditRows: number;
  printJobs: number;
  signatures: number;
}

export interface ElectronicSignature {
  id: number;
  ts: string;
  actor: string;
  role: string;
  meaning: string;
  reason: string;
  targetType: string;
  targetId: string;
  targetHash: string;
  signatureHash: string;
}

export type ComplianceReportType = "audit" | "print" | "signatures";

export const verifyAuditChain = (): Promise<ServerResult<AuditChainStatus>> =>
  serverRequest<AuditChainStatus>("/compliance/audit/verify");

export const getRetentionPolicy = (): Promise<ServerResult<RetentionPreview>> =>
  serverRequest<RetentionPreview>("/compliance/retention");

export const setRetentionPolicy = (input: {
  auditDays: number;
  printDays: number;
  signatureDays: number;
}): Promise<ServerResult<RetentionPreview>> =>
  serverRequest<RetentionPreview>("/compliance/retention", jsonInit("PUT", input));

export const applyRetentionPolicy = (
  dryRun: boolean,
): Promise<ServerResult<{ dryRun: boolean; deleted: RetentionCounts | null; preview: RetentionPreview }>> =>
  serverRequest("/compliance/retention/apply", jsonInit("POST", { dryRun }));

export const listElectronicSignatures = async (
  filter: { from?: string; to?: string; targetType?: string; targetId?: string; limit?: number } = {},
): Promise<ServerResult<ElectronicSignature[]>> => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(filter)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await serverRequest<{ signatures: ElectronicSignature[] }>(`/signatures${suffix}`);
  return result.kind === "ok" ? { kind: "ok", value: result.value.signatures } : result;
};

export const recordElectronicSignature = (input: {
  meaning: string;
  reason: string;
  targetType: string;
  targetId: string;
  confirmation: string;
}): Promise<ServerResult<ElectronicSignature>> =>
  serverRequest<ElectronicSignature>("/signatures", jsonInit("POST", input));

export const downloadComplianceReport = (
  type: ComplianceReportType,
  format: "csv" | "pdf",
  filter: { from?: string; to?: string; templateId?: string; printer?: string; operator?: string } = {},
): Promise<ServerResult<{ blob: Blob; filename: string | null }>> => {
  const query = new URLSearchParams({ type, format });
  for (const [key, value] of Object.entries(filter)) {
    if (value !== undefined && value !== "") query.set(key, value);
  }
  return serverDownload(`/compliance/report?${query.toString()}`);
};