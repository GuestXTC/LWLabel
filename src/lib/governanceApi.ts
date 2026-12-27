import { jsonInit, serverRequest, type ServerResult } from "./serverClient";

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