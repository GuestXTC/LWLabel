import { getCredential } from "./credentialStore";
import { currentServerBase } from "./serverEndpoint";

/** The token the print routes already use; one server, one bearer. */
export const SERVER_TOKEN_CRED = "server-token";

const ANSWER_MS = 20_000;

/**
 * Why a call did not land. `no_server` is this build having no server at all
 * (the desktop shell), which is a different message from a server out of reach.
 */
export type ServerFailure =
  | { kind: "no_server" }
  | { kind: "unauthorized" }
  | { kind: "unreachable" }
  | { kind: "error"; message: string };

export type ServerResult<T> = { kind: "ok"; value: T } | ServerFailure;

const UNEXPECTED: ServerFailure = { kind: "error", message: "unexpected answer from the server" };

async function authorization(): Promise<Record<string, string>> {
  const token = await getCredential(SERVER_TOKEN_CRED);
  if (!token) return {};
  try {
    return { Authorization: `Bearer ${token}` };
  } catch {
    return {};
  }
}

/** Reads the server's ToolError message, so a panel can say what a 409 was about. */
async function failureOf(res: Response): Promise<ServerFailure> {
  if (res.status === 401) return { kind: "unauthorized" };
  const text = await res.text().catch(() => "");
  try {
    const body: unknown = JSON.parse(text);
    if (typeof body === "object" && body !== null && "errors" in body) {
      const errors = (body as { errors: unknown }).errors;
      if (Array.isArray(errors) && typeof errors[0] === "string") return { kind: "error", message: errors[0] };
    }
  } catch {
    // Not the ToolError shape; the status alone has to do.
  }
  return { kind: "error", message: `HTTP ${res.status}` };
}

/** One request against the configured server, with every failure turned into a value. */
export async function serverRequest<T>(path: string, init: RequestInit = {}): Promise<ServerResult<T>> {
  const base = currentServerBase();
  if (base === undefined) return { kind: "no_server" };
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      ...init,
      headers: { ...init.headers, ...(await authorization()) },
      signal: AbortSignal.timeout(ANSWER_MS),
    });
  } catch {
    return { kind: "unreachable" };
  }
  if (!res.ok) return failureOf(res);
  try {
    return { kind: "ok", value: (await res.json()) as T };
  } catch {
    return UNEXPECTED;
  }
}

/** Downloads a non-JSON response (CSV/PDF evidence report) with the same auth and failure mapping. */
export async function serverDownload(
  path: string,
): Promise<ServerResult<{ blob: Blob; filename: string | null }>> {
  const base = currentServerBase();
  if (base === undefined) return { kind: "no_server" };
  let res: Response;
  try {
    res = await fetch(`${base}${path}`, {
      headers: { ...(await authorization()) },
      signal: AbortSignal.timeout(ANSWER_MS),
    });
  } catch {
    return { kind: "unreachable" };
  }
  if (!res.ok) return failureOf(res);
  try {
    const disposition = res.headers.get("content-disposition") ?? "";
    const match = /filename="([^"]+)"/.exec(disposition);
    return { kind: "ok", value: { blob: await res.blob(), filename: match?.[1] ?? null } };
  } catch {
    return UNEXPECTED;
  }
}

export const jsonInit = (method: string, body: unknown): RequestInit => ({
  method,
  headers: { "Content-Type": "application/json" },
  body: JSON.stringify(body),
});
