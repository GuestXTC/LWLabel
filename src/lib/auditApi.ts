import { serverRequest, type ServerResult } from "./serverClient";

export interface AuditEntry {
  id: number;
  ts: string;
  role: "admin" | "viewer";
  actor: string;
  action: string;
  targetType: string;
  targetId: string | null;
  detail: string | null;
}

export interface AuditFilter {
  limit?: number;
  action?: string;
  targetType?: string;
  targetId?: string;
}

export const listAuditEntries = (
  filter: AuditFilter = {},
): Promise<ServerResult<{ entries: AuditEntry[]; total: number }>> => {
  const query = new URLSearchParams();
  if (filter.limit) query.set("limit", String(filter.limit));
  if (filter.action) query.set("action", filter.action);
  if (filter.targetType) query.set("targetType", filter.targetType);
  if (filter.targetId) query.set("targetId", filter.targetId);
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  return serverRequest<{ entries: AuditEntry[]; total: number }>(`/audit${suffix}`);
};