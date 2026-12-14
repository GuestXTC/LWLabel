import { normalizeServerUrl } from "./serverUrl";

/** The endpoint the build was compiled against, if any. A server-served web
 *  build names its own relative base here; a desktop build usually has none. */
const configured: unknown = import.meta.env.VITE_SERVER_API_URL;

export const buildServerBase: string | undefined =
  typeof configured === "string" && configured.trim() ? configured.trim().replace(/\/+$/, "") : undefined;

/**
 * Where the person's own endpoint comes from. The store registers a reader at
 * module load (see labelStore), so this module stays free of a store import —
 * the request helpers and the store would otherwise form a cycle.
 */
let ownEndpoint: (() => string | undefined) | null = null;

export function registerServerUrlSource(read: () => string | undefined): void {
  ownEndpoint = read;
}

/**
 * The base every server request uses. The person's own endpoint — set per
 * install in 设置 → 应用 → 我的服务器 and persisted with the session — wins over the
 * build default, so one machine can point at a colleague's server without a
 * rebuild. Undefined means this install has no server at all.
 */
export function currentServerBase(): string | undefined {
  const own = normalizeServerUrl(ownEndpoint?.());
  return own || buildServerBase;
}

export type ServerProbe = { ok: true; version: string } | { ok: false; reason: string };

/** `/health` needs no token, so a probe answers "is the address right" without one. */
export async function probeServer(base: string): Promise<ServerProbe> {
  let res: Response;
  try {
    res = await fetch(`${base}/health`, { signal: AbortSignal.timeout(6000) });
  } catch {
    return { ok: false, reason: "unreachable" };
  }
  if (!res.ok) return { ok: false, reason: `HTTP ${res.status}` };
  try {
    const body: unknown = await res.json();
    const version =
      typeof body === "object" && body !== null && typeof (body as { version?: unknown }).version === "string"
        ? (body as { version: string }).version
        : "";
    return { ok: true, version: version || "?" };
  } catch {
    return { ok: false, reason: "not a LWLabel server" };
  }
}
