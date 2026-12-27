import { jsonInit, serverRequest, type ServerFailure, type ServerResult } from "./serverClient";

export type TemplateStatus = "draft" | "in_review" | "approved" | "archived";

export interface TemplateSummary {
  id: string;
  name: string;
  folder: string;
  widthMm: number;
  heightMm: number;
  dpi: number;
  status: TemplateStatus;
  currentVersion: number;
  variantGroup: string | null;
  variantLabel: string | null;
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

export interface TemplateFieldChange {
  path: string;
  from: unknown;
  to: unknown;
}

export interface TemplateVersionDiff {
  templateId: string;
  fromVersion: number;
  toVersion: number;
  identical: boolean;
  labelChanges: TemplateFieldChange[];
  variables: { added: string[]; removed: string[]; changed: string[] };
  added: { id: string; type: string }[];
  removed: { id: string; type: string }[];
  changed: { id: string; type: string; fields: TemplateFieldChange[] }[];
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
  variantGroup?: string;
  variantLabel?: string;
}

export const diffTemplateVersions = async (
  id: string,
  from: number,
  to: number,
): Promise<TemplateResult<TemplateVersionDiff>> => {
  const result = await serverRequest<{ diff: TemplateVersionDiff }>(
    `/templates/${encodeURIComponent(id)}/diff?from=${from}&to=${to}`,
  );
  return result.kind === "ok" ? { kind: "ok", value: result.value.diff } : result;
};

export const listTemplateVariants = (id: string): Promise<TemplateResult<TemplateSummary[]>> => {
  return serverRequest<{ group: string | null; variants: TemplateSummary[] }>(
    `/templates/${encodeURIComponent(id)}/variants`,
  ).then((result) => (result.kind === "ok" ? { kind: "ok" as const, value: result.value.variants } : result));
};

export const createTemplate = (input: NewTemplateInput): Promise<TemplateResult<TemplateSummary>> =>
  serverRequest<TemplateSummary>("/templates", jsonInit("POST", input));

export const updateTemplate = (
  id: string,
  patch: { name?: string; folder?: string; status?: TemplateStatus },
): Promise<TemplateResult<TemplateSummary>> =>
  serverRequest<TemplateSummary>(`/templates/${encodeURIComponent(id)}`, jsonInit("PATCH", patch));

export const addTemplateVersion = (
  id: string,
  input: { designFile: unknown; note?: string; author?: string },
): Promise<TemplateResult<TemplateVersionSummary>> =>
  serverRequest<TemplateVersionSummary>(`/templates/${encodeURIComponent(id)}/versions`, jsonInit("POST", input));

export const rollbackTemplate = (id: string, version: number): Promise<TemplateResult<TemplateVersionSummary>> =>
  serverRequest<TemplateVersionSummary>(`/templates/${encodeURIComponent(id)}/rollback/${version}`, { method: "POST" });

export const publishTemplate = (id: string): Promise<TemplateResult<TemplateSummary>> =>
  serverRequest<TemplateSummary>(`/templates/${encodeURIComponent(id)}/publish`, { method: "POST" });

export type TemplateReviewAction = "submit" | "approve" | "reject";

export interface TemplateComment {
  id: number;
  templateId: string;
  version: number | null;
  author: string;
  body: string;
  resolved: boolean;
  createdAt: string;
}

export const reviewTemplate = (
  id: string,
  input: { action: TemplateReviewAction; actor?: string; note?: string },
): Promise<TemplateResult<TemplateSummary>> =>
  serverRequest<TemplateSummary>(`/templates/${encodeURIComponent(id)}/review`, jsonInit("POST", input));

export const listTemplateComments = async (id: string): Promise<TemplateResult<TemplateComment[]>> => {
  const result = await serverRequest<{ comments: TemplateComment[] }>(
    `/templates/${encodeURIComponent(id)}/comments`,
  );
  return result.kind === "ok" ? { kind: "ok", value: result.value.comments } : result;
};

export const addTemplateComment = (
  id: string,
  input: { body: string; author?: string; version?: number },
): Promise<TemplateResult<TemplateComment>> =>
  serverRequest<TemplateComment>(`/templates/${encodeURIComponent(id)}/comments`, jsonInit("POST", input));

export const setTemplateCommentResolved = (
  id: string,
  commentId: number,
  resolved: boolean,
): Promise<TemplateResult<TemplateComment>> =>
  serverRequest<TemplateComment>(
    `/templates/${encodeURIComponent(id)}/comments/${commentId}`,
    jsonInit("PATCH", { resolved }),
  );

export const archiveTemplate = (id: string): Promise<TemplateResult<TemplateSummary>> =>
  serverRequest<TemplateSummary>(`/templates/${encodeURIComponent(id)}`, { method: "DELETE" });

export interface TemplateLock {
  templateId: string;
  holder: string;
  note: string | null;
  createdAt: string;
}

export interface TemplateReviewEvent {
  id: number;
  templateId: string;
  version: number;
  action: TemplateReviewAction;
  actor: string;
  role: string;
  note: string | null;
  createdAt: string;
}

export type DeployEnvironment = "dev" | "qa" | "prod";

export interface TemplateEnvironmentRecord {
  templateId: string;
  environment: DeployEnvironment;
  version: number;
  promotedBy: string;
  promotedAt: string;
}

export const getTemplateLock = async (id: string): Promise<TemplateResult<TemplateLock | null>> => {
  const result = await serverRequest<{ lock: TemplateLock | null }>(`/templates/${encodeURIComponent(id)}/lock`);
  return result.kind === "ok" ? { kind: "ok", value: result.value.lock } : result;
};

export const checkoutTemplate = (id: string, note?: string): Promise<TemplateResult<TemplateLock>> =>
  serverRequest<TemplateLock>(`/templates/${encodeURIComponent(id)}/checkout`, jsonInit("POST", { ...(note ? { note } : {}) }));

export const checkinTemplate = async (id: string, force = false): Promise<TemplateResult<boolean>> => {
  const result = await serverRequest<{ released: boolean }>(
    `/templates/${encodeURIComponent(id)}/checkin`,
    jsonInit("POST", { ...(force ? { force: true } : {}) }),
  );
  return result.kind === "ok" ? { kind: "ok", value: result.value.released } : result;
};

export const listTemplateReviews = async (id: string): Promise<TemplateResult<TemplateReviewEvent[]>> => {
  const result = await serverRequest<{ reviews: TemplateReviewEvent[] }>(`/templates/${encodeURIComponent(id)}/reviews`);
  return result.kind === "ok" ? { kind: "ok", value: result.value.reviews } : result;
};

export const listTemplateEnvironments = async (id: string): Promise<TemplateResult<TemplateEnvironmentRecord[]>> => {
  const result = await serverRequest<{ environments: TemplateEnvironmentRecord[] }>(`/templates/${encodeURIComponent(id)}/environments`);
  return result.kind === "ok" ? { kind: "ok", value: result.value.environments } : result;
};

export const promoteTemplate = (
  id: string,
  environment: DeployEnvironment,
  version?: number,
): Promise<TemplateResult<TemplateEnvironmentRecord>> =>
  serverRequest<TemplateEnvironmentRecord>(
    `/templates/${encodeURIComponent(id)}/promote`,
    jsonInit("POST", { environment, ...(version === undefined ? {} : { version }) }),
  );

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
