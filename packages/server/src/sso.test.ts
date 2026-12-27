import { generateKeyPairSync, sign as cryptoSign } from "node:crypto";
import net from "node:net";
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createApiToken } from "./apiTokens.js";
import { createApp } from "./app.js";
import { openDb, type Db } from "./db.js";
import {
  OidcStateStore,
  SESSION_COOKIE,
  authenticateLdap,
  buildOidcAuthorizeUrl,
  completeOidcLogin,
  createSession,
  encodeLdapFilter,
  listSessions,
  mapGroupsToRole,
  parseSsoConfigFromEnv,
  revokeSession,
  revokeSessionByToken,
  verifySession,
  type LdapConfig,
  type OidcConfig,
} from "./sso.js";

// ── Minimal BER helpers for the fake LDAP server ────────────────────────────
function tlv(tag: number, content: Buffer): Buffer {
  let len: Buffer;
  if (content.length < 128) len = Buffer.from([content.length]);
  else {
    const bytes: number[] = [];
    let n = content.length;
    while (n > 0) {
      bytes.unshift(n & 0xff);
      n >>= 8;
    }
    len = Buffer.from([0x80 | bytes.length, ...bytes]);
  }
  return Buffer.concat([Buffer.from([tag]), len, content]);
}
const intBuf = (n: number): Buffer => {
  if (n === 0) return tlv(0x02, Buffer.from([0]));
  const bytes: number[] = [];
  let v = n;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  if ((bytes[0] ?? 0) & 0x80) bytes.unshift(0);
  return tlv(0x02, Buffer.from(bytes));
};
const enumBuf = (n: number) => tlv(0x0a, Buffer.from([n]));
const octet = (s: string) => tlv(0x04, Buffer.from(s, "utf8"));
function readNode(buf: Buffer, offset: number): { tag: number; start: number; end: number } | null {
  if (offset + 2 > buf.length) return null;
  const tag = buf[offset] ?? 0;
  const first = buf[offset + 1] ?? 0;
  if (first >= 0x80) {
    const count = first & 0x7f;
    let len = 0;
    for (let i = 0; i < count; i++) len = len * 256 + (buf[offset + 2 + i] ?? 0);
    const start = offset + 2 + count;
    if (start + len > buf.length) return null;
    return { tag, start, end: start + len };
  }
  const start = offset + 2;
  if (start + first > buf.length) return null;
  return { tag, start, end: start + first };
}
function children(buf: Buffer, start: number, end: number): { tag: number; start: number; end: number }[] {
  const out: { tag: number; start: number; end: number }[] = [];
  let pos = start;
  while (pos < end) {
    const node = readNode(buf, pos);
    if (!node) break;
    out.push(node);
    pos = node.end;
  }
  return out;
}
const val = (buf: Buffer, n: { start: number; end: number }) => buf.subarray(n.start, n.end);

const SERVICE_DN = "cn=svc,dc=example,dc=com";
const USER_DN = "uid=alice,ou=people,dc=example,dc=com";
const ADMIN_GROUP = "CN=Admins,OU=Groups,DC=example,DC=com";
const DESIGNER_GROUP = "CN=Designers,OU=Groups,DC=example,DC=com";

interface FakeLdap {
  url: string;
  binds: { dn: string; password: string }[];
  filters: string[];
  filterBuffers: Buffer[];
  close: () => Promise<void>;
}

async function startFakeLdap(opts: { rejectUser?: boolean; extraUsers?: Record<string, string> } = {}): Promise<FakeLdap> {
  const binds: { dn: string; password: string }[] = [];
  const filters: string[] = [];
  const filterBuffers: Buffer[] = [];
  const server = net.createServer((socket) => {
    let buf = Buffer.alloc(0);
    socket.on("data", (chunk: Buffer) => {
      buf = Buffer.concat([buf, chunk]);
      for (;;) {
        const outer = readNode(buf, 0);
        if (!outer) break;
        const message = buf.subarray(0, outer.end);
        buf = buf.subarray(outer.end);
        const parts = children(message, outer.start, outer.end);
        const idNode = parts[0];
        const opNode = parts[1];
        if (!idNode || !opNode) continue;
        const idVal = val(message, idNode);
        const id = idVal.length === 0 ? 0 : Number.parseInt(idVal.toString("hex"), 16);
        const reply = (op: Buffer) => socket.write(tlv(0x30, Buffer.concat([intBuf(id), op])));
        if (opNode.tag === 0x60) {
          const bc = children(message, opNode.start, opNode.end);
          const dn = bc[1] ? val(message, bc[1]).toString("utf8") : "";
          const password = bc[2] ? val(message, bc[2]).toString("utf8") : "";
          binds.push({ dn, password });
          let ok = false;
          if (dn === SERVICE_DN && password === "svc-pass") ok = true;
          if (dn === USER_DN && password === "secret" && !opts.rejectUser) ok = true;
          for (const [dnKey, pw] of Object.entries(opts.extraUsers ?? {})) if (dn === dnKey && password === pw) ok = true;
          reply(tlv(0x61, Buffer.concat([enumBuf(ok ? 0 : 49), octet(""), octet(ok ? "" : "invalid credentials")])));
        } else if (opNode.tag === 0x63) {
          const sc = children(message, opNode.start, opNode.end);
          const filterNode = sc.find((n) => n.tag === 0xa0 || n.tag === 0xa1 || n.tag === 0xa2 || n.tag === 0xa3 || n.tag === 0x87);
          const filterText = filterNode ? val(message, filterNode).toString("latin1") : "";
          filters.push(filterText);
          if (filterNode) filterBuffers.push(Buffer.from(val(message, filterNode)));
          if (filterText.includes("alice")) {
            const attrs = [
              tlv(0x30, Buffer.concat([octet("memberOf"), tlv(0x31, Buffer.concat([octet(ADMIN_GROUP), octet(DESIGNER_GROUP)]))])),
              tlv(0x30, Buffer.concat([octet("displayName"), tlv(0x31, octet("Alice Smith"))])),
            ];
            reply(tlv(0x64, Buffer.concat([octet(USER_DN), tlv(0x30, Buffer.concat(attrs))])));
          }
          reply(tlv(0x65, Buffer.concat([enumBuf(0), octet(""), octet("")])));
        } else if (opNode.tag === 0x42) {
          socket.end();
        }
      }
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const address = server.address();
  const port = typeof address === "object" && address ? address.port : 0;
  return {
    url: `ldap://127.0.0.1:${port}`,
    binds,
    filters,
    filterBuffers,
    close: () => new Promise<void>((resolve) => server.close(() => resolve())),
  };
}

function ldapConfig(url: string): LdapConfig {
  return {
    url,
    baseDn: "dc=example,dc=com",
    bindDn: SERVICE_DN,
    bindPassword: "svc-pass",
    userFilter: "(&(objectClass=person)(sAMAccountName={{username}}))",
    groupAttribute: "memberOf",
    groupRoleMap: { [ADMIN_GROUP]: "admin", [DESIGNER_GROUP]: "designer" },
    defaultRole: "viewer",
    timeoutMs: 3000,
  };
}

describe("group to role mapping", () => {
  it("maps exact and DN memberOf groups to the highest-ranked role", () => {
    expect(mapGroupsToRole([DESIGNER_GROUP], { [DESIGNER_GROUP]: "designer", [ADMIN_GROUP]: "admin" }, "viewer")).toEqual({
      role: "designer",
      matchedGroup: DESIGNER_GROUP,
    });
    expect(mapGroupsToRole([DESIGNER_GROUP, ADMIN_GROUP], { [DESIGNER_GROUP]: "designer", [ADMIN_GROUP]: "admin" })).toEqual({
      role: "admin",
      matchedGroup: ADMIN_GROUP,
    });
    expect(mapGroupsToRole(["engineers"], { [DESIGNER_GROUP]: "designer" }, "operator")).toEqual({ role: "operator", matchedGroup: null });
    expect(mapGroupsToRole(["eng"], { eng: "not-a-role" }, "viewer").role).toBe("viewer");
  });
});

describe("LDAP filter encoder", () => {
  it("encodes nested and/or/not, equality and presence filters", () => {
    const encoded = encodeLdapFilter("(&(objectClass=person)(|(uid=alice)(sAMAccountName=\\2a))(member=*))");
    const node = readNode(encoded, 0);
    expect(node?.tag).toBe(0xa0);
    const kids = children(encoded, node!.start, node!.end);
    expect(kids.map((k) => k.tag)).toEqual([0xa3, 0xa1, 0x87]);
  });

  it("rejects malformed filters", () => {
    expect(() => encodeLdapFilter("uid=alice")).toThrow();
    expect(() => encodeLdapFilter("(uid=alice")).toThrow();
  });
});

describe("LDAP authentication", () => {
  let fake: FakeLdap;
  afterEach(async () => {
    await fake.close();
  });

  it("binds as the service account, searches, then binds as the user and maps groups", async () => {
    fake = await startFakeLdap();
    const result = await authenticateLdap(ldapConfig(fake.url), "alice", "secret");
    expect(result).toMatchObject({ ok: true, actor: "Alice Smith", dn: USER_DN, role: "admin" });
    expect(result.groups).toEqual([ADMIN_GROUP, DESIGNER_GROUP]);
    expect(fake.binds.map((b) => b.dn)).toEqual([SERVICE_DN, USER_DN]);
  });

  it("rejects wrong passwords and empty passwords (no anonymous bind)", async () => {
    fake = await startFakeLdap();
    expect((await authenticateLdap(ldapConfig(fake.url), "alice", "wrong")).ok).toBe(false);
    const before = fake.binds.length;
    expect((await authenticateLdap(ldapConfig(fake.url), "alice", "")).ok).toBe(false);
    expect(fake.binds.length).toBe(before);
  });

  it("escapes filter metacharacters in usernames", async () => {
    fake = await startFakeLdap();
    const result = await authenticateLdap(ldapConfig(fake.url), "al*)(uid=*", "secret");
    expect(result.ok).toBe(false);
    const raw = fake.filterBuffers[0]!;
    const root = children(raw, 0, raw.length);
    expect(root.length).toBe(2);
    const eq = children(raw, root[1]!.start, root[1]!.end);
    expect(eq.map((n) => n.tag)).toEqual([0x04, 0x04]);
    expect(val(raw, eq[1]!).toString("utf8")).toBe("al*)(uid=*");
  });

  it("supports direct user-DN template binds", async () => {
    fake = await startFakeLdap();
    const result = await authenticateLdap(
      { url: fake.url, baseDn: "dc=example,dc=com", userFilter: "(uid={{username}})", userDnTemplate: "uid={{username}},ou=people,dc=example,dc=com" },
      "alice",
      "secret",
    );
    expect(result).toMatchObject({ ok: true, actor: "alice", role: "viewer" });
    expect(fake.binds).toEqual([{ dn: USER_DN, password: "secret" }]);
  });
});

describe("sessions", () => {
  let db: Db;
  beforeEach(() => {
    db = openDb(":memory:");
  });

  it("creates, verifies, expires and revokes opaque sessions", () => {
    const created = createSession(db, { actor: "alice", role: "operator", provider: "ldap", groups: ["g1"], ttlMinutes: 60 }, 1_000_000);
    expect(created.session.expiresAt).toBe(new Date(1_000_000 + 3_600_000).toISOString());
    expect(verifySession(db, created.token, 1_000_001)?.session).toMatchObject({ actor: "alice", role: "operator", groups: ["g1"] });
    expect(verifySession(db, "not-a-session", 1_000_001)).toBeNull();
    expect(verifySession(db, created.token, 1_000_000 + 3_600_001)).toBeNull();
    const fresh = createSession(db, { actor: "bob", role: "viewer", provider: "oidc", ttlMinutes: 10 }, 2_000_000);
    expect(revokeSession(db, fresh.session.id)).toBe(true);
    expect(revokeSession(db, fresh.session.id)).toBe(false);
    expect(verifySession(db, fresh.token, 2_000_001)).toBeNull();
    expect(listSessions(db, {}, ).length).toBe(0);
    expect(listSessions(db, { includeInactive: true }).length).toBe(2);
  });

  it("revokes by raw token and touches last_seen_at", () => {
    const created = createSession(db, { actor: "carol", role: "viewer", provider: "ldap" }, Date.now());
    expect(verifySession(db, created.token)).not.toBeNull();
    const row = db.prepare("SELECT last_seen_at FROM auth_sessions WHERE id = ?").get(created.session.id) as { last_seen_at: string | null };
    expect(row.last_seen_at).not.toBeNull();
    expect(revokeSessionByToken(db, created.token)).toBe(true);
    expect(verifySession(db, created.token)).toBeNull();
  });
});

describe("OIDC authorization code + PKCE + RS256 id_token", () => {
  const ISSUER = "https://idp.example";
  const CLIENT_ID = "lwlabel-web";
  const REDIRECT = "https://lwlabel.example/api/v1/auth/oidc/callback";
  const { privateKey, publicKey } = generateKeyPairSync("rsa", { modulusLength: 2048 });
  const jwk = { ...(publicKey.export({ format: "jwk" }) as Record<string, unknown>), kid: "k1", use: "sig", alg: "RS256" };

  function fakeIdp(options: { tamperNonce?: boolean } = {}) {
    let nonce = "";
    let challenge = "";
    let tokenRequests = 0;
    const fetchImpl = (async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
      if (url === `${ISSUER}/.well-known/openid-configuration`) {
        return new Response(
          JSON.stringify({
            issuer: ISSUER,
            authorization_endpoint: `${ISSUER}/authorize`,
            token_endpoint: `${ISSUER}/token`,
            jwks_uri: `${ISSUER}/jwks`,
          }),
          { status: 200, headers: { "content-type": "application/json" } },
        );
      }
      if (url === `${ISSUER}/jwks`) return new Response(JSON.stringify({ keys: [jwk] }), { status: 200 });
      if (url === `${ISSUER}/token`) {
        tokenRequests++;
        const form = new URLSearchParams(String(init?.body ?? ""));
        const verifier = form.get("code_verifier") ?? "";
        const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier));
        const computed = Buffer.from(digest).toString("base64url");
        if (computed !== challenge || form.get("code") !== "auth-code-1" || form.get("client_secret") !== "top-secret") {
          return new Response(JSON.stringify({ error: "invalid_grant" }), { status: 400 });
        }
        const now = Math.floor(Date.now() / 1000);
        const header = Buffer.from(JSON.stringify({ alg: "RS256", kid: "k1", typ: "JWT" })).toString("base64url");
        const payload = Buffer.from(
          JSON.stringify({
            iss: ISSUER,
            sub: "sub-123",
            aud: CLIENT_ID,
            exp: now + 300,
            iat: now,
            nonce: options.tamperNonce ? "wrong-nonce" : nonce,
            email: "alice@corp.example",
            preferred_username: "alice",
            groups: ["engineers", "designers"],
          }),
        ).toString("base64url");
        const signature = cryptoSign("RSA-SHA256", Buffer.from(`${header}.${payload}`), privateKey).toString("base64url");
        return new Response(JSON.stringify({ id_token: `${header}.${payload}.${signature}`, token_type: "Bearer" }), { status: 200 });
      }
      return new Response("not found", { status: 404 });
    }) as typeof fetch;
    return {
      fetchImpl,
      capture: (authUrl: string) => {
        const u = new URL(authUrl);
        nonce = u.searchParams.get("nonce") ?? "";
        challenge = u.searchParams.get("code_challenge") ?? "";
        return u;
      },
      tokenRequests: () => tokenRequests,
    };
  }

  it("builds an authorize URL, exchanges the code with PKCE and derives the role from groups", async () => {
    const idp = fakeIdp();
    const config: OidcConfig = {
      issuer: ISSUER,
      clientId: CLIENT_ID,
      clientSecret: "top-secret",
      redirectUri: REDIRECT,
      groupClaim: "groups",
      groupRoleMap: { designers: "designer", admins: "admin", engineers: "viewer" },
      defaultRole: "viewer",
      fetchImpl: idp.fetchImpl,
    };
    const states = new OidcStateStore();
    const { authorizeUrl, state } = await buildOidcAuthorizeUrl(config, states, { format: "json", returnTo: "/templates" });
    const u = idp.capture(authorizeUrl);
    expect(u.origin + u.pathname).toBe(`${ISSUER}/authorize`);
    expect(u.searchParams.get("response_type")).toBe("code");
    expect(u.searchParams.get("client_id")).toBe(CLIENT_ID);
    expect(u.searchParams.get("code_challenge_method")).toBe("S256");
    expect(u.searchParams.get("scope")).toContain("openid");

    const result = await completeOidcLogin(config, states, { code: "auth-code-1", state });
    expect(result).toMatchObject({ ok: true, actor: "alice", subject: "sub-123", role: "designer", returnTo: "/templates", format: "json" });
    expect(result.groups).toEqual(["engineers", "designers"]);
    expect(idp.tokenRequests()).toBe(1);

    // State is one-time; replaying the callback fails.
    const replay = await completeOidcLogin(config, states, { code: "auth-code-1", state });
    expect(replay.ok).toBe(false);
    expect(replay.error).toContain("state");
  });

  it("rejects an id_token whose nonce does not match", async () => {
    const idp = fakeIdp({ tamperNonce: true });
    const config: OidcConfig = {
      issuer: ISSUER,
      clientId: CLIENT_ID,
      clientSecret: "top-secret",
      redirectUri: REDIRECT,
      fetchImpl: idp.fetchImpl,
    };
    const states = new OidcStateStore();
    const { authorizeUrl, state } = await buildOidcAuthorizeUrl(config, states, { format: "json" });
    idp.capture(authorizeUrl);
    const result = await completeOidcLogin(config, states, { code: "auth-code-1", state });
    expect(result.ok).toBe(false);
    expect(result.error).toContain("nonce");
  });
});

describe("parseSsoConfigFromEnv", () => {
  it("parses LDAP, OIDC and local-auth shutoff variables", () => {
    const config = parseSsoConfigFromEnv({
      LWLABEL_AUTH_DISABLE_LOCAL: "true",
      LWLABEL_SESSION_TTL_MINUTES: "120",
      LWLABEL_LDAP_URL: "ldaps://dc.corp.example:636",
      LWLABEL_LDAP_BASE_DN: "dc=corp,dc=example",
      LWLABEL_LDAP_BIND_DN: "cn=svc,dc=corp,dc=example",
      LWLABEL_LDAP_BIND_PASSWORD: "pw",
      LWLABEL_LDAP_GROUP_ROLE_MAP: '{"CN=Admins":"admin","junk":"nope"}',
      LWLABEL_OIDC_ISSUER: "https://idp.example/",
      LWLABEL_OIDC_CLIENT_ID: "web",
      LWLABEL_OIDC_REDIRECT_URI: "https://lwlabel.example/api/v1/auth/oidc/callback",
      LWLABEL_OIDC_GROUP_CLAIM: "roles",
    });
    expect(config).toBeDefined();
    expect(config?.disableLocalAuth).toBe(true);
    expect(config?.sessionTtlMinutes).toBe(120);
    expect(config?.ldap).toMatchObject({ url: "ldaps://dc.corp.example:636", userFilter: "(sAMAccountName={{username}})", groupAttribute: "memberOf", groupRoleMap: { "CN=Admins": "admin" } });
    expect(config?.oidc).toMatchObject({ issuer: "https://idp.example/", clientId: "web", groupClaim: "roles" });
    expect(config?.oidc?.defaultRole).toBeUndefined();
    expect(parseSsoConfigFromEnv({})).toBeUndefined();
  });
});

describe("SSO HTTP routes", () => {
  const ADMIN = "admin-static-token";
  let db: Db;
  let fake: FakeLdap;
  let app: ReturnType<typeof createApp>;

  beforeEach(async () => {
    db = openDb(":memory:");
    fake = await startFakeLdap();
    app = createApp({
      token: ADMIN,
      version: "test",
      printers: new Map(),
      db,
      sso: { disableLocalAuth: true, ldap: ldapConfig(fake.url), sessionTtlMinutes: 30 },
    });
  });
  afterEach(async () => {
    await fake.close();
  });

  async function call(method: string, path: string, opts: { token?: string; cookie?: string; body?: unknown } = {}) {
    const headers: Record<string, string> = {};
    if (opts.token) headers.authorization = `Bearer ${opts.token}`;
    if (opts.cookie) headers.cookie = opts.cookie;
    if (opts.body !== undefined) headers["content-type"] = "application/json";
    const res = await app.request(`/api/v1${path}`, { method, headers, ...(opts.body === undefined ? {} : { body: JSON.stringify(opts.body) }) });
    const text = await res.text();
    let json: Record<string, unknown> = {};
    try {
      json = JSON.parse(text) as Record<string, unknown>;
    } catch {
      // non-JSON body
    }
    return { status: res.status, json, headers: res.headers };
  }

  it("exposes providers publicly and shuts off static local tokens when configured", async () => {
    const providers = await call("GET", "/auth/providers");
    expect(providers.status).toBe(200);
    expect(providers.json).toMatchObject({ providers: { ldap: true, oidc: false, localTokens: false, sessions: true }, sessionTtlMinutes: 30 });
    expect((await call("GET", "/auth/me", { token: ADMIN })).status).toBe(401);
    // Scoped API tokens keep working while local static tokens are disabled.
    const api = createApiToken(db, { name: "erp", role: "operator", createdBy: "admin" });
    const me = await call("GET", "/auth/me", { token: api.token });
    expect(me.status).toBe(200);
    expect(me.json).toMatchObject({ actor: "erp", role: "operator", provider: "api-token" });
  });

  it("logs in over LDAP, authenticates with bearer or cookie, audits and logs out", async () => {
    const res = await app.request("/api/v1/auth/login/ldap", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.5" },
      body: JSON.stringify({ username: "alice", password: "secret" }),
    });
    expect(res.status).toBe(200);
    const body = (await res.json()) as { token: string; role: string; actor: string; sessionId: string; expiresAt: string };
    expect(body).toMatchObject({ role: "admin", actor: "Alice Smith" });
    expect(res.headers.get("set-cookie")).toContain(`${SESSION_COOKIE}=${body.token}`);
    expect(res.headers.get("set-cookie")).toContain("HttpOnly");

    const me = await call("GET", "/auth/me", { token: body.token });
    expect(me.status).toBe(200);
    expect(me.json).toMatchObject({ actor: "Alice Smith", role: "admin", provider: "ldap", sessionId: body.sessionId });
    expect(Array.isArray(me.json.permissions)).toBe(true);
    const cookieMe = await call("GET", "/auth/me", { cookie: `${SESSION_COOKIE}=${body.token}` });
    expect(cookieMe.status).toBe(200);

    const sessions = await call("GET", "/auth/sessions", { token: body.token });
    expect(sessions.status).toBe(200);
    expect((sessions.json.sessions as unknown[]).length).toBe(1);

    const logout = await call("POST", "/auth/logout", { token: body.token });
    expect(logout.status).toBe(200);
    expect(logout.json).toMatchObject({ ok: true, revoked: true });
    expect((await call("GET", "/auth/me", { token: body.token })).status).toBe(401);

    const actions = (db.prepare("SELECT action, actor, detail FROM audit_log ORDER BY id").all() as { action: string; actor: string | null; detail: string | null }[]).map((r) => r.action);
    expect(actions).toContain("auth.login.success");
    expect(actions).toContain("auth.logout");
  });

  it("rejects bad credentials, audits the failure, and rate limits repeated failures", async () => {
    const fail = await app.request("/api/v1/auth/login/ldap", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.9" },
      body: JSON.stringify({ username: "alice", password: "nope" }),
    });
    expect(fail.status).toBe(401);
    const failedActions = db.prepare("SELECT COUNT(*) AS n FROM audit_log WHERE action = 'auth.login.failure'").get() as { n: number };
    expect(failedActions.n).toBe(1);
    const bad = await app.request("/api/v1/auth/login/ldap", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ username: "", password: "" }) });
    expect(bad.status).toBe(400);
    for (let i = 0; i < 10; i++) {
      const r = await app.request("/api/v1/auth/login/ldap", {
        method: "POST",
        headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.10" },
        body: JSON.stringify({ username: "alice", password: "nope" }),
      });
      expect(r.status).toBe(401);
    }
    const limited = await app.request("/api/v1/auth/login/ldap", {
      method: "POST",
      headers: { "content-type": "application/json", "x-forwarded-for": "10.0.0.10" },
      body: JSON.stringify({ username: "alice", password: "secret" }),
    });
    expect(limited.status).toBe(429);
    expect(limited.headers.get("retry-after")).toBeTruthy();
  });

  it("returns 404 for unconfigured providers and keeps local tokens on by default", async () => {
    const plain = createApp({ token: ADMIN, version: "test", printers: new Map(), db: openDb(":memory:") });
    const plainRes = await plain.request("/api/v1/auth/providers");
    const providers = await plainRes.json();
    expect(providers).toMatchObject({ providers: { ldap: false, oidc: false, localTokens: true, sessions: true } });
    const ldap = await plain.request("/api/v1/auth/login/ldap", { method: "POST", headers: { "content-type": "application/json" }, body: "{}" });
    expect(ldap.status).toBe(404);
    const meRes = await plain.request("/api/v1/auth/me", { headers: { authorization: `Bearer ${ADMIN}` } });
    const me = await meRes.json();
    expect(me).toMatchObject({ actor: "admin", role: "admin", provider: "local" });
  });

  it("revokes sessions through the admin endpoint", async () => {
    const created = createSession(db, { actor: "bob", role: "viewer", provider: "ldap" });
    const list = await call("GET", "/auth/sessions", { token: created.token });
    expect(list.status).toBe(403); // viewer cannot manage sessions
    const createdAdmin = createSession(db, { actor: "root", role: "admin", provider: "ldap" });
    const revoke = await call("DELETE", `/auth/sessions/${created.session.id}`, { token: createdAdmin.token });
    expect(revoke.status).toBe(200);
    expect((await call("GET", "/auth/me", { token: created.token })).status).toBe(401);
    expect((await call("DELETE", `/auth/sessions/${created.session.id}`, { token: createdAdmin.token })).status).toBe(404);
  });
});