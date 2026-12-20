import { createHash, timingSafeEqual } from "node:crypto";
import type { MiddlewareHandler } from "hono";
import type { ToolError } from "@lwlabel/headless";

/** The admin token can write everything; an optional second token is read-only. */
export type ServerRole = "admin" | "viewer";

/** Hono env shared by the server app and its auth middleware. */
export interface ServerEnv {
  Variables: { role: ServerRole };
}

/** Every error on the wire, whichever layer raised it. */
export const toolError = (message: string): ToolError => ({ ok: false, errors: [message] });

const digest = (token: string) => createHash("sha256").update(token).digest();

const READ_METHODS = new Set(["GET", "HEAD", "OPTIONS"]);

/**
 * Bearer gate for every route registered after it. The primary token keeps its
 * old behaviour; an optional read-only token may call GET/HEAD/OPTIONS routes
 * only, so a shop-floor screen can browse templates and print history without
 * being able to change them.
 */
export function requireToken(expected: string, readonlyToken?: string): MiddlewareHandler<ServerEnv> {
  const wanted = digest(expected);
  const readonlyWanted = readonlyToken ? digest(readonlyToken) : undefined;
  return async (c, next) => {
    const match = /^Bearer\s+(.+)$/i.exec(c.req.header("authorization") ?? "");
    if (!match) {
      c.header("WWW-Authenticate", "Bearer");
      return c.json(toolError("missing or invalid bearer token"), 401);
    }
    const provided = digest((match[1] ?? "").trim());
    let role: ServerRole | null = null;
    if (timingSafeEqual(provided, wanted)) role = "admin";
    else if (readonlyWanted && timingSafeEqual(provided, readonlyWanted)) role = "viewer";
    if (!role) {
      c.header("WWW-Authenticate", "Bearer");
      return c.json(toolError("missing or invalid bearer token"), 401);
    }
    if (role === "viewer" && !READ_METHODS.has(c.req.method.toUpperCase())) {
      return c.json(toolError("read-only token cannot modify data"), 403);
    }
    c.set("role", role);
    await next();
  };
}