import { jsonInit, serverRequest, type ServerFailure, type ServerResult } from "./serverClient";

export type TemplateStatus = "draft" | "approved" | "archived";

export interface TemplateSummary {
  id: string;
  name: string;
  folder: string;
  widthMm: number;
  heightMm: number;
  dpi: number;
  status: TemplateStatus;
  currentVersion: number;
  createdAt: string;
  updatedAt: string;
}

export interface TemplateVersionSummary {
  id: string;
  templateId: string;
  version: number;
  note: string | null;
  author: string | null;
  sha256: string;
  createdAt: string;
}

export interface TemplateDetail {
  template: TemplateSummary;
  current: TemplateVersionSummary & { designFile: unknown };
}

/** Why a call failed; the drawer turns the kind into its own line. */
export type TemplateFailure = ServerFailure;

export type TemplateResult<T> = ServerResult<T>;

export async function listTemplates(filter: { folder?: string; q?: string } = {}): Promise<TemplateResult<TemplateSummary[]>> {
  const query = new URLSearchParams();
  if (filter.folder) query.set("folder", filter.folder);
  if (filter.q) query.set("q", filter.q);
  const suffix = query.size > 0 ? `?${query.toString()}` : "";
  const result = await serverRequest<{ templates: TemplateSummary[] }>(`/templates${suffix}`);
  return result.kind === "ok" ? { kind: "ok", value: result.value.templates } : result;
}

export const getTemplate = (id: string): Promise<TemplateResult<TemplateDetail>> =>
  serverRequest<TemplateDetail>(`/templates/${encodeURIComponent(id)}`);

export const listTemplateVersions = async (id: string): Promise<TemplateResult<TemplateVersionSummary[]>> => {
  const result = await serverRequest<{ versions: TemplateVersionSummary[] }>(`/templates/${encodeURIComponent(id)}/versions`);
  return result.kind === "ok" ? { kind: "ok", value: result.value.versions } : result;
};

export interface NewTemplateInput {
  name: string;
  folder?: string;
  designFile: unknown;
  note?: string;
  author?: string;
}

export const createTemplate = (input: NewTemplateInput): Promise<TemplateResult<TemplateSummary>> =>
  serverRequest<TemplateSummary>("/templates", jsonInit("POST", input));

export const addTemplateVersion = (
  id: string,
  input: { designFile: unknown; note?: string; author?: string },
): Promise<TemplateResult<TemplateVersionSummary>> =>
  serverRequest<TemplateVersionSummary>(`/templates/${encodeURIComponent(id)}/versions`, jsonInit("POST", input));

export const rollbackTemplate = (id: string, version: number): Promise<TemplateResult<TemplateVersionSummary>> =>
  serverRequest<TemplateVersionSummary>(`/templates/${encodeURIComponent(id)}/rollback/${version}`, { method: "POST" });

export const publishTemplate = (id: string): Promise<TemplateResult<TemplateSummary>> =>
  serverRequest<TemplateSummary>(`/templates/${encodeURIComponent(id)}/publish`, { method: "POST" });

export const archiveTemplate = (id: string): Promise<TemplateResult<TemplateSummary>> =>
  serverRequest<TemplateSummary>(`/templates/${encodeURIComponent(id)}`, { method: "DELETE" });

/** The line a failure shows; the drawer prints it as-is. */
export function failureText(failure: TemplateFailure, t: TemplateStrings): string {
  switch (failure.kind) {
    case "no_server":
      return t.noServer;
    case "unauthorized":
      return t.unauthorized;
    case "unreachable":
      return t.unreachable;
    case "error":
      return failure.message;
  }
}

/** The drawer's own labels, handed in so the component stays dictionary-free. */
export interface TemplateStrings {
  noServer: string;
  unauthorized: string;
  unreachable: string;
}
