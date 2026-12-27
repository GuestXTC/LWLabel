/**
 * Enterprise SSO (OIDC authorization-code+PKCE and LDAP/AD simple bind),
 * group-to-role mapping and database-backed login sessions.
 *
 * Sessions are opaque random tokens stored as SHA-256 hashes; the auth
 * middleware accepts them via `Authorization: Bearer` or the HttpOnly
 * `lwlabel_session` cookie. LDAP is implemented on raw node:net/node:tls with
 * a minimal BER codec so the server keeps zero runtime dependencies.
 */
import { createHash, createHmac, createPublicKey, randomBytes, randomUUID, verify as cryptoVerify } from "node:crypto";
import net from "node:net";
import tls from "node:tls";
import type { Db } from "./db.js";
import { isServerRole, type ServerRole } from "./permissions.js";

export const SESSION_COOKIE = "lwlabel_session";

export type GroupRoleMap = Record<string, string>;

export interface LdapConfig {
  url: string;
  baseDn: string;
  /** Service account used to search for the user entry. */
  bindDn?: string;
  bindPassword?: string;
  /** User search filter, e.g. `(&(objectClass=person)(sAMAccountName={{username}}))`. */
  userFilter: string;
  /** Direct-bind template when no service search is used, e.g. `uid={{username}},ou=people,dc=example,dc=com`. */
  userDnTemplate?: string;
  groupAttribute?: string;
  groupRoleMap?: GroupRoleMap;
  defaultRole?: ServerRole;
  timeoutMs?: number;
}

export interface OidcConfig {
  issuer: string;
  clientId: string;
  clientSecret?: string;
  redirectUri: string;
  scopes?: string;
  groupClaim?: string;
  groupRoleMap?: GroupRoleMap;
  defaultRole?: ServerRole;
  postLoginRedirect?: string;
  timeoutMs?: number;
  /** Test seam: replaces global fetch. */
  fetchImpl?: typeof fetch;
}

export interface SsoConfig {
  ldap?: LdapConfig;
  oidc?: OidcConfig;
  /** Session lifetime in minutes (default 480). */
  sessionTtlMinutes?: number;
  /** When true the static LWLABEL_TOKEN / role tokens stop authenticating. */
  disableLocalAuth?: boolean;
}

export interface SessionRecord {
  id: string;
  actor: string;
  role: ServerRole;
  provider: string;
  subject: string | null;
  groups: string[];
  createdAt: string;
  expiresAt: string;
  revokedAt: string | null;
  lastSeenAt: string | null;
}

export interface SessionCreated {
  token: string;
  session: SessionRecord;
}

interface SessionRow {
  id: string;
  actor: string;
  role: string;
  provider: string;
  subject: string | null;
  groups_json: string;
  created_at: string;
  expires_at: string;
  revoked_at: string | null;
  last_seen_at: string | null;
}

const SESSION_COLUMNS = "id, actor, role, provider, subject, groups_json, created_at, expires_at, revoked_at, last_seen_at";
const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");

function parseGroups(raw: string): string[] {
  try {
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed) ? parsed.filter((g): g is string => typeof g === "string") : [];
  } catch {
    return [];
  }
}

function asSession(row: SessionRow): SessionRecord {
  return {
    id: row.id,
    actor: row.actor,
    role: isServerRole(row.role) ? row.role : "viewer",
    provider: row.provider,
    subject: row.subject,
    groups: parseGroups(row.groups_json),
    createdAt: row.created_at,
    expiresAt: row.expires_at,
    revokedAt: row.revoked_at,
    lastSeenAt: row.last_seen_at,
  };
}

/** Create a session row and return the plaintext token once. */
export function createSession(
  db: Db,
  input: { actor: string; role: ServerRole; provider: string; subject?: string | null; groups?: readonly string[]; ttlMinutes?: number },
  now = Date.now(),
): SessionCreated {
  const id = randomUUID();
  const token = randomBytes(32).toString("base64url");
  const ttlMs = Math.max(1, input.ttlMinutes ?? 480) * 60_000;
  const createdAt = new Date(now).toISOString();
  const expiresAt = new Date(now + ttlMs).toISOString();
  db.prepare(
    `INSERT INTO auth_sessions (id, token_hash, actor, role, provider, subject, groups_json, created_at, expires_at, revoked_at, last_seen_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, NULL, NULL)`,
  ).run(id, hashToken(token), input.actor, input.role, input.provider, input.subject ?? null, JSON.stringify(input.groups ?? []), createdAt, expiresAt);
  const row = db.prepare(`SELECT ${SESSION_COLUMNS} FROM auth_sessions WHERE id = ?`).get(id) as unknown as SessionRow;
  return { token, session: asSession(row) };
}

export interface SessionInfo {
  session: SessionRecord;
  permissions: string[];
}

/** Validate a session token; expired or revoked sessions return null. */
export function verifySession(db: Db, token: string, now = Date.now()): SessionInfo | null {
  if (!token) return null;
  const row = db.prepare(`SELECT ${SESSION_COLUMNS} FROM auth_sessions WHERE token_hash = ?`).get(hashToken(token)) as
    | unknown as SessionRow
    | undefined;
  if (!row) return null;
  if (row.revoked_at) return null;
  if (Date.parse(row.expires_at) <= now) return null;
  const session = asSession(row);
  // Touch last_seen at most once per minute to avoid a write on every request.
  if (!row.last_seen_at || now - Date.parse(row.last_seen_at) > 60_000) {
    db.prepare("UPDATE auth_sessions SET last_seen_at = ? WHERE id = ?").run(new Date(now).toISOString(), row.id);
  }
  return { session, permissions: [] };
}

export function revokeSession(db: Db, sessionId: string): boolean {
  const result = db.prepare("UPDATE auth_sessions SET revoked_at = ? WHERE id = ? AND revoked_at IS NULL").run(new Date().toISOString(), sessionId);
  return Number(result.changes) > 0;
}

export function revokeSessionByToken(db: Db, token: string): boolean {
  const result = db.prepare("UPDATE auth_sessions SET revoked_at = ? WHERE token_hash = ? AND revoked_at IS NULL").run(new Date().toISOString(), hashToken(token));
  return Number(result.changes) > 0;
}

export function listSessions(db: Db, opts: { includeInactive?: boolean; limit?: number } = {}): SessionRecord[] {
  const limit = Math.min(Math.max(1, Math.trunc(opts.limit ?? 100)), 500);
  const rows = db.prepare(`SELECT ${SESSION_COLUMNS} FROM auth_sessions ORDER BY created_at DESC LIMIT ?`).all(limit) as unknown as SessionRow[];
  const now = Date.now();
  return rows
    .map(asSession)
    .filter((s) => opts.includeInactive || (!s.revokedAt && Date.parse(s.expiresAt) > now));
}

/** Map identity-provider groups to the highest-privilege matching role. */
export function mapGroupsToRole(
  groups: readonly string[],
  mapping: GroupRoleMap | undefined,
  defaultRole: ServerRole = "viewer",
): { role: ServerRole; matchedGroup: string | null } {
  if (!mapping) return { role: defaultRole, matchedGroup: null };
  const lowerGroups = groups.map((g) => g.trim().toLowerCase());
  const rank: Record<ServerRole, number> = { viewer: 0, designer: 1, auditor: 2, operator: 3, reviewer: 4, admin: 5 };
  let role: ServerRole = defaultRole;
  let matchedGroup: string | null = null;
  for (const [group, mapped] of Object.entries(mapping)) {
    if (!isServerRole(mapped)) continue;
    const key = group.trim().toLowerCase();
    const hit = lowerGroups.some((g) => g === key || (key.includes("=") && g.endsWith(key)) || g.endsWith(`,${key}`));
    if (hit && rank[mapped] > rank[role]) {
      role = mapped;
      matchedGroup = group;
    }
  }
  return { role, matchedGroup };
}

// ── Minimal BER/LDAP codec ──────────────────────────────────────────────────

function berLength(n: number): Buffer {
  if (n < 128) return Buffer.from([n]);
  const bytes: number[] = [];
  let v = n;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}

function tlv(tag: number, content: Buffer): Buffer {
  return Buffer.concat([Buffer.from([tag]), berLength(content.length), content]);
}

function berIntContent(n: number): Buffer {
  if (n === 0) return Buffer.from([0]);
  const bytes: number[] = [];
  let v = n;
  while (v > 0) {
    bytes.unshift(v & 0xff);
    v >>= 8;
  }
  if ((bytes[0] ?? 0) & 0x80) bytes.unshift(0);
  return Buffer.from(bytes);
}

const berInt = (n: number): Buffer => tlv(0x02, berIntContent(n));
const berEnum = (n: number): Buffer => tlv(0x0a, berIntContent(n));
const berBool = (b: boolean): Buffer => tlv(0x01, Buffer.from([b ? 0xff : 0x00]));
const berOctet = (value: string | Buffer): Buffer => tlv(0x04, typeof value === "string" ? Buffer.from(value, "utf8") : value);

interface ParsedTlv {
  tag: number;
  contentStart: number;
  end: number;
}

function readTlv(buf: Buffer, offset: number): ParsedTlv | null {
  if (offset + 2 > buf.length) return null;
  const tag = buf[offset] ?? 0;
  const first = buf[offset + 1] ?? 0;
  let len = 0;
  let pos = offset + 2;
  if (first < 0x80) len = first;
  else {
    const count = first & 0x7f;
    if (count === 0 || count > 4 || pos + count > buf.length) return null;
    for (let i = 0; i < count; i++) len = len * 256 + (buf[pos + i] ?? 0);
    pos += count;
  }
  const end = pos + len;
  if (end > buf.length) return null;
  return { tag, contentStart: pos, end };
}

function parseChildren(buf: Buffer, start: number, end: number): ParsedTlv[] {
  const out: ParsedTlv[] = [];
  let pos = start;
  while (pos < end) {
    const child = readTlv(buf, pos);
    if (!child || child.end > end) break;
    out.push(child);
    pos = child.end;
  }
  return out;
}

const tlvValue = (buf: Buffer, node: ParsedTlv): Buffer => buf.subarray(node.contentStart, node.end);

function escapeLdapFilterValue(value: string): string {
  let out = "";
  for (const byte of Buffer.from(value, "utf8")) {
    if (byte === 0 || byte === 0x28 || byte === 0x29 || byte === 0x2a || byte === 0x5c) {
      out += `\\${byte.toString(16).padStart(2, "0")}`;
    } else out += String.fromCharCode(byte);
  }
  return out;
}

function unescapeLdapFilterValue(value: string): string {
  const bytes: number[] = [];
  for (let i = 0; i < value.length; i++) {
    const ch = value[i] ?? "";
    if (ch === "\\" && /^[0-9a-fA-F]{2}$/.test(value.slice(i + 1, i + 3))) {
      bytes.push(Number.parseInt(value.slice(i + 1, i + 3), 16));
      i += 2;
    } else {
      for (const b of Buffer.from(ch, "utf8")) bytes.push(b);
    }
  }
  return Buffer.from(bytes).toString("utf8");
}

/** Encode an RFC 4515 filter string (and/or/not/equality/present only). */
export function encodeLdapFilter(filter: string): Buffer {
  let pos = 0;
  const fail = (): never => {
    throw new Error("invalid LDAP filter");
  };
  const parse = (): Buffer => {
    if (filter[pos] !== "(") fail();
    pos++;
    const ch = filter[pos];
    if (ch === "&" || ch === "|") {
      pos++;
      const parts: Buffer[] = [];
      while (filter[pos] === "(") parts.push(parse());
      if (filter[pos] !== ")" || parts.length === 0) fail();
      pos++;
      return tlv(ch === "&" ? 0xa0 : 0xa1, Buffer.concat(parts));
    }
    if (ch === "!") {
      pos++;
      const inner = parse();
      if (filter[pos] !== ")") fail();
      pos++;
      return tlv(0xa2, inner);
    }
    const eq = filter.indexOf("=", pos);
    const close = filter.indexOf(")", pos);
    if (eq < 0 || close < 0 || eq > close) fail();
    const attr = filter.slice(pos, eq).trim();
    if (!/^[A-Za-z][A-Za-z0-9.-]*$/.test(attr)) fail();
    const raw = filter.slice(eq + 1, close);
    pos = close + 1;
    if (raw === "*") return tlv(0x87, Buffer.from(attr, "utf8"));
    return tlv(0xa3, Buffer.concat([berOctet(attr), berOctet(unescapeLdapFilterValue(raw))]));
  };
  const result = parse();
  if (pos !== filter.length) fail();
  return result;
}

class LdapClient {
  private socket: net.Socket;
  private buffer = Buffer.alloc(0);
  private nextId = 1;
  private pending = new Map<number, (op: { tag: number; body: Buffer }) => void>();
  private closed = false;

  private constructor(socket: net.Socket) {
    this.socket = socket;
    socket.on("data", (chunk: Buffer) => this.onData(chunk));
    socket.on("close", () => {
      this.closed = true;
      for (const [, resolve] of this.pending) resolve({ tag: 0, body: Buffer.alloc(0) });
      this.pending.clear();
    });
    socket.on("error", () => undefined);
  }

  static connect(url: string, timeoutMs: number): Promise<LdapClient> {
    const parsed = new URL(url);
    const secure = parsed.protocol === "ldaps:";
    const host = parsed.hostname;
    const port = Number(parsed.port || (secure ? 636 : 389));
    return new Promise((resolve, reject) => {
      const socket = secure ? tls.connect({ host, port, servername: host }) : net.connect({ host, port });
      const timer = setTimeout(() => {
        socket.destroy();
        reject(new Error("LDAP connection timeout"));
      }, timeoutMs);
      const onReady = () => {
        clearTimeout(timer);
        socket.removeListener("error", onError);
        resolve(new LdapClient(socket));
      };
      const onError = (error: Error) => {
        clearTimeout(timer);
        reject(error);
      };
      socket.once(secure ? "secureConnect" : "connect", onReady);
      socket.once("error", onError);
    });
  }

  private onData(chunk: Buffer): void {
    this.buffer = Buffer.concat([this.buffer, chunk]);
    while (this.buffer.length >= 2) {
      const node = readTlv(this.buffer, 0);
      if (!node) break;
      const message = this.buffer.subarray(0, node.end);
      this.buffer = this.buffer.subarray(node.end);
      if (node.tag !== 0x30) continue;
      const kids = parseChildren(message, node.contentStart, node.end);
      if (kids.length < 2) continue;
      const id = kids[0] ? BigInt(`0x${tlvValue(message, kids[0]).toString("hex") || "0"}`) : 0n;
      const op = kids[1];
      if (!op) continue;
      const resolve = this.pending.get(Number(id));
      if (resolve) {
        this.pending.delete(Number(id));
        resolve({ tag: op.tag, body: message.subarray(op.contentStart, op.end) });
      }
    }
  }

  private request(op: Buffer, expectedTag: number, timeoutMs: number): Promise<Buffer> {
    const id = this.nextId++;
    const message = tlv(0x30, Buffer.concat([berInt(id), op]));
    return new Promise((resolve, reject) => {
      if (this.closed) {
        reject(new Error("LDAP connection closed"));
        return;
      }
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("LDAP operation timeout"));
      }, timeoutMs);
      this.pending.set(id, ({ tag, body }) => {
        clearTimeout(timer);
        if (tag !== expectedTag) reject(new Error("unexpected LDAP response"));
        else resolve(body);
      });
      this.socket.write(message);
    });
  }

  async bind(dn: string, password: string, timeoutMs: number): Promise<{ resultCode: number; diagnostic: string }> {
    const op = tlv(0x60, Buffer.concat([berInt(3), berOctet(dn), tlv(0x80, Buffer.from(password, "utf8"))]));
    const body = await this.request(op, 0x61, timeoutMs);
    const kids = parseChildren(body, 0, body.length);
    const codeNode = kids[0];
    const resultCode = codeNode ? Number(BigInt(`0x${tlvValue(body, codeNode).toString("hex") || "0"}`)) : 1;
    const diagnostic = kids[2] ? tlvValue(body, kids[2]).toString("utf8") : "";
    return { resultCode, diagnostic };
  }

  async search(baseDn: string, filter: string, attributes: string[], timeoutMs: number): Promise<LdapEntry[]> {
    const op = tlv(
      0x63,
      Buffer.concat([
        berOctet(baseDn),
        berEnum(2),
        berEnum(0),
        berInt(20),
        berInt(Math.max(1, Math.ceil(timeoutMs / 1000))),
        berBool(false),
        encodeLdapFilter(filter),
        tlv(0x30, Buffer.concat(attributes.map((a) => berOctet(a)))),
      ]),
    );
    const id = this.nextId++;
    const message = tlv(0x30, Buffer.concat([berInt(id), op]));
    const entries: LdapEntry[] = [];
    return new Promise((resolve, reject) => {
      if (this.closed) {
        reject(new Error("LDAP connection closed"));
        return;
      }
      const timer = setTimeout(() => {
        this.pending.delete(id);
        reject(new Error("LDAP search timeout"));
      }, timeoutMs);
      this.pending.set(id, ({ tag, body }) => {
        if (tag === 0x64) {
          const entry = parseSearchEntry(body);
          if (entry) entries.push(entry);
          this.pending.set(id, (again) => {
            // Re-register closure by re-dispatching through onData handler.
            this.handleFollowup(id, again, entries, timer, resolve, reject);
          });
          return;
        }
        clearTimeout(timer);
        if (tag === 0x65) resolve(entries);
        else reject(new Error("unexpected LDAP search response"));
      });
      this.socket.write(message);
    });
  }

  private followups = new Map<number, (op: { tag: number; body: Buffer }) => void>();

  private handleFollowup(
    id: number,
    op: { tag: number; body: Buffer },
    entries: LdapEntry[],
    timer: NodeJS.Timeout,
    resolve: (entries: LdapEntry[]) => void,
    reject: (error: Error) => void,
  ): void {
    if (op.tag === 0x64) {
      const entry = parseSearchEntry(op.body);
      if (entry) entries.push(entry);
      this.pending.set(id, (next) => this.handleFollowup(id, next, entries, timer, resolve, reject));
      return;
    }
    clearTimeout(timer);
    this.followups.delete(id);
    if (op.tag === 0x65) resolve(entries);
    else reject(new Error("unexpected LDAP search response"));
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;
    try {
      this.socket.write(tlv(0x30, Buffer.concat([berInt(this.nextId++), tlv(0x42, Buffer.alloc(0))])));
    } catch {
      // best-effort unbind
    }
    this.socket.end();
    this.socket.destroy();
  }
}

export interface LdapEntry {
  dn: string;
  attributes: Record<string, string[]>;
}

function parseSearchEntry(body: Buffer): LdapEntry | null {
  const kids = parseChildren(body, 0, body.length);
  const dnNode = kids[0];
  const attrsNode = kids[1];
  if (!dnNode || !attrsNode) return null;
  const dn = tlvValue(body, dnNode).toString("utf8");
  const attributes: Record<string, string[]> = {};
  for (const attrNode of parseChildren(body, attrsNode.contentStart, attrsNode.end)) {
    const parts = parseChildren(body, attrNode.contentStart, attrNode.end);
    const nameNode = parts[0];
    const valuesNode = parts[1];
    if (!nameNode || !valuesNode) continue;
    const name = tlvValue(body, nameNode).toString("utf8");
    const values = parseChildren(body, valuesNode.contentStart, valuesNode.end).map((v) => tlvValue(body, v).toString("utf8"));
    attributes[name.toLowerCase()] = values;
  }
  return { dn, attributes };
}

function ldapResultCode(body: Buffer): number {
  const first = parseChildren(body, 0, body.length)[0];
  if (!first) return 1;
  return Number(BigInt(`0x${tlvValue(body, first).toString("hex") || "0"}`));
}

export interface LdapAuthResult {
  ok: boolean;
  actor?: string;
  dn?: string;
  groups?: string[];
  role?: ServerRole;
  error?: string;
}

/** Authenticate a username/password against LDAP/AD and map groups to a role. */
export async function authenticateLdap(config: LdapConfig, username: string, password: string): Promise<LdapAuthResult> {
  const user = username.trim();
  if (user === "" || password === "") return { ok: false, error: "username and password are required" };
  const timeoutMs = config.timeoutMs ?? 8000;
  const groupAttr = (config.groupAttribute ?? "memberOf").toLowerCase();
  const defaultRole: ServerRole = config.defaultRole && isServerRole(config.defaultRole) ? config.defaultRole : "viewer";
  const mapRole = (groups: string[]) => mapGroupsToRole(groups, config.groupRoleMap, defaultRole).role;
  let entries: LdapEntry[] = [];
  let userDn: string;
  try {
    if (config.bindDn) {
      const service = await LdapClient.connect(config.url, timeoutMs);
      try {
        const bind = await service.bind(config.bindDn, config.bindPassword ?? "", timeoutMs);
        if (bind.resultCode !== 0) return { ok: false, error: "LDAP service bind failed" };
        const filter = config.userFilter.replaceAll("{{username}}", escapeLdapFilterValue(user));
        entries = await service.search(config.baseDn, filter, [groupAttr, "displayName", "mail", "cn", "uid"], timeoutMs);
      } finally {
        service.close();
      }
      const first = entries[0];
      if (!first) return { ok: false, error: "invalid credentials" };
      userDn = first.dn;
    } else if (config.userDnTemplate) {
      userDn = config.userDnTemplate.replaceAll("{{username}}", user);
    } else {
      return { ok: false, error: "LDAP is missing bindDn or userDnTemplate" };
    }
    const userClient = await LdapClient.connect(config.url, timeoutMs);
    try {
      const bind = await userClient.bind(userDn, password, timeoutMs);
      if (bind.resultCode !== 0) return { ok: false, error: "invalid credentials" };
    } finally {
      userClient.close();
    }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "LDAP error" };
  }
  const entry = entries[0];
  const groups = entry ? (entry.attributes[groupAttr] ?? []) : [];
  const actor = entry?.attributes.displayname?.[0] ?? entry?.attributes.cn?.[0] ?? user;
  return { ok: true, actor, dn: userDn, groups, role: mapRole(groups) };
}

// ── OIDC authorization code + PKCE ──────────────────────────────────────────

interface OidcDiscovery {
  authorization_endpoint: string;
  token_endpoint: string;
  jwks_uri?: string;
  issuer?: string;
}

export interface OidcStateEntry {
  nonce: string;
  codeVerifier: string;
  returnTo: string;
  format: "json" | "redirect";
  redirectUri?: string;
  expiresAt: number;
}

export class OidcStateStore {
  private states = new Map<string, OidcStateEntry>();

  issue(entry: Omit<OidcStateEntry, "expiresAt">, ttlMs = 10 * 60_000): string {
    const state = randomBytes(24).toString("base64url");
    const now = Date.now();
    for (const [key, value] of this.states) if (value.expiresAt <= now) this.states.delete(key);
    this.states.set(state, { ...entry, expiresAt: now + ttlMs });
    return state;
  }

  consume(state: string): OidcStateEntry | null {
    const entry = this.states.get(state);
    if (!entry) return null;
    this.states.delete(state);
    if (entry.expiresAt <= Date.now()) return null;
    return entry;
  }
}

const discoveryCache = new Map<string, OidcDiscovery>();

async function oidcDiscovery(config: OidcConfig): Promise<OidcDiscovery> {
  const issuer = config.issuer.replace(/\/+$/, "");
  const cached = discoveryCache.get(issuer);
  if (cached) return cached;
  const fetchImpl = config.fetchImpl ?? fetch;
  const res = await fetchImpl(`${issuer}/.well-known/openid-configuration`, { headers: { Accept: "application/json" } });
  if (!res.ok) throw new Error(`OIDC discovery failed (${res.status})`);
  const doc = (await res.json()) as Partial<OidcDiscovery>;
  if (typeof doc.authorization_endpoint !== "string" || typeof doc.token_endpoint !== "string") {
    throw new Error("OIDC discovery document is missing endpoints");
  }
  const discovery: OidcDiscovery = {
    authorization_endpoint: doc.authorization_endpoint,
    token_endpoint: doc.token_endpoint,
    ...(typeof doc.jwks_uri === "string" ? { jwks_uri: doc.jwks_uri } : {}),
    ...(typeof doc.issuer === "string" ? { issuer: doc.issuer } : {}),
  };
  discoveryCache.set(issuer, discovery);
  return discovery;
}

export async function buildOidcAuthorizeUrl(
  config: OidcConfig,
  stateStore: OidcStateStore,
  opts: { format?: "json" | "redirect"; returnTo?: string; redirectUri?: string } = {},
): Promise<{ authorizeUrl: string; state: string }> {
  const discovery = await oidcDiscovery(config);
  const nonce = randomBytes(16).toString("base64url");
  const codeVerifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(codeVerifier).digest("base64url");
  const state = stateStore.issue({
    nonce,
    codeVerifier,
    returnTo: opts.returnTo ?? config.postLoginRedirect ?? "/",
    format: opts.format ?? "redirect",
    redirectUri: opts.redirectUri ?? config.redirectUri,
  } as Omit<OidcStateEntry, "expiresAt">);
  const url = new URL(discovery.authorization_endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("redirect_uri", opts.redirectUri ?? config.redirectUri);
  url.searchParams.set("scope", config.scopes ?? "openid profile email");
  url.searchParams.set("state", state);
  url.searchParams.set("nonce", nonce);
  url.searchParams.set("code_challenge", challenge);
  url.searchParams.set("code_challenge_method", "S256");
  return { authorizeUrl: url.toString(), state };
}

interface IdTokenClaims {
  iss?: string;
  sub?: string;
  aud?: string | string[];
  exp?: number;
  iat?: number;
  nonce?: string;
  [key: string]: unknown;
}

async function verifyIdToken(config: OidcConfig, idToken: string, discovery: OidcDiscovery, nonce: string): Promise<IdTokenClaims> {
  const parts = idToken.split(".");
  if (parts.length !== 3) throw new Error("malformed id_token");
  const [headerB64, payloadB64, sigB64] = parts as [string, string, string];
  const header = JSON.parse(Buffer.from(headerB64, "base64url").toString("utf8")) as { alg?: string; kid?: string };
  const signingInput = Buffer.from(`${headerB64}.${payloadB64}`);
  const signature = Buffer.from(sigB64, "base64url");
  const alg = header.alg ?? "";
  if (alg === "RS256") {
    const fetchImpl = config.fetchImpl ?? fetch;
    if (!discovery.jwks_uri) throw new Error("OIDC provider has no jwks_uri");
    const res = await fetchImpl(discovery.jwks_uri);
    if (!res.ok) throw new Error(`OIDC JWKS fetch failed (${res.status})`);
    const jwks = (await res.json()) as { keys?: { kid?: string; kty?: string; [key: string]: unknown }[] };
    const jwk = jwks.keys?.find((k) => k.kty === "RSA" && (!header.kid || k.kid === header.kid));
    if (!jwk) throw new Error("no matching OIDC signing key");
    const key = createPublicKey({ key: jwk as never, format: "jwk" });
    if (!cryptoVerify("RSA-SHA256", signingInput, key, signature)) throw new Error("id_token signature is invalid");
  } else if (alg === "HS256") {
    if (!config.clientSecret) throw new Error("HS256 id_token requires clientSecret");
    const expected = createHmac("sha256", config.clientSecret).update(signingInput).digest();
    if (expected.length !== signature.length || !createHash("sha256").update(expected).digest().equals(createHash("sha256").update(signature).digest())) {
      throw new Error("id_token signature is invalid");
    }
  } else {
    throw new Error(`unsupported id_token algorithm: ${alg || "none"}`);
  }
  const claims = JSON.parse(Buffer.from(payloadB64, "base64url").toString("utf8")) as IdTokenClaims;
  const now = Math.floor(Date.now() / 1000);
  const issuer = (discovery.issuer ?? config.issuer).replace(/\/+$/, "");
  if ((claims.iss ?? "").replace(/\/+$/, "") !== issuer) throw new Error("id_token issuer mismatch");
  const aud = Array.isArray(claims.aud) ? claims.aud : [claims.aud];
  if (!aud.includes(config.clientId)) throw new Error("id_token audience mismatch");
  if (typeof claims.exp !== "number" || claims.exp <= now) throw new Error("id_token is expired");
  if (claims.nonce !== nonce) throw new Error("id_token nonce mismatch");
  return claims;
}

export interface OidcLoginResult {
  ok: boolean;
  actor?: string;
  subject?: string;
  role?: ServerRole;
  groups?: string[];
  returnTo?: string;
  format?: "json" | "redirect";
  error?: string;
}

function extractGroups(claims: IdTokenClaims, claim: string, accessTokenClaims?: Record<string, unknown>): string[] {
  const raw = claims[claim] ?? accessTokenClaims?.[claim];
  if (Array.isArray(raw)) return raw.filter((g): g is string => typeof g === "string");
  if (typeof raw === "string") return raw.split(/[\s,]+/).filter((g) => g !== "");
  return [];
}

function decodeJwtPayload(token: string | undefined): Record<string, unknown> | undefined {
  if (!token) return undefined;
  const parts = token.split(".");
  if (parts.length < 2 || !parts[1]) return undefined;
  try {
    return JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8")) as Record<string, unknown>;
  } catch {
    return undefined;
  }
}

/** Exchange the authorization code, validate the id_token and derive the role. */
export async function completeOidcLogin(
  config: OidcConfig,
  stateStore: OidcStateStore,
  params: { code: string; state: string; redirectUri?: string },
): Promise<OidcLoginResult> {
  const entry = stateStore.consume(params.state);
  if (!entry) return { ok: false, error: "invalid or expired OIDC state" };
  const redirectUri = entry.redirectUri ?? config.redirectUri;
  try {
    const discovery = await oidcDiscovery(config);
    const fetchImpl = config.fetchImpl ?? fetch;
    const form = new URLSearchParams({
      grant_type: "authorization_code",
      code: params.code,
      redirect_uri: params.redirectUri ?? redirectUri,
      client_id: config.clientId,
      code_verifier: entry.codeVerifier,
    });
    const headers: Record<string, string> = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
    if (config.clientSecret) {
      if (config.scopes?.includes("client_secret_basic")) {
        headers.Authorization = `Basic ${Buffer.from(`${config.clientId}:${config.clientSecret}`).toString("base64")}`;
        form.delete("client_id");
      } else form.set("client_secret", config.clientSecret);
    }
    const res = await fetchImpl(discovery.token_endpoint, { method: "POST", headers, body: form.toString() });
    if (!res.ok) return { ok: false, error: `OIDC token exchange failed (${res.status})` };
    const tokens = (await res.json()) as { id_token?: string; access_token?: string };
    if (!tokens.id_token) return { ok: false, error: "OIDC token response has no id_token" };
    const claims = await verifyIdToken(config, tokens.id_token, discovery, entry.nonce);
    const groupClaim = config.groupClaim ?? "groups";
    const groups = extractGroups(claims, groupClaim, decodeJwtPayload(tokens.access_token));
    const defaultRole: ServerRole = config.defaultRole && isServerRole(config.defaultRole) ? config.defaultRole : "viewer";
    const role = mapGroupsToRole(groups, config.groupRoleMap, defaultRole).role;
    const actor = String(claims.preferred_username ?? claims.name ?? claims.email ?? claims.sub ?? "oidc-user");
    const subject = typeof claims.sub === "string" ? claims.sub : "";
    return { ok: true, actor, subject, role, groups, returnTo: entry.returnTo, format: entry.format };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : "OIDC login failed" };
  }
}

/** Parse LWLABEL_* SSO environment variables into an SsoConfig. */
export function parseSsoConfigFromEnv(env: Record<string, string | undefined>): SsoConfig | undefined {
  const flag = (name: string) => /^(1|true|yes|on)$/i.test((env[name] ?? "").trim());
  const parseMap = (name: string): GroupRoleMap | undefined => {
    const raw = env[name]?.trim();
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Record<string, unknown>;
    const out: GroupRoleMap = {};
    for (const [group, role] of Object.entries(parsed)) if (typeof role === "string" && isServerRole(role)) out[group] = role;
    return out;
  };
  const ttlRaw = env.LWLABEL_SESSION_TTL_MINUTES?.trim();
  const ttl = ttlRaw && /^\d+$/.test(ttlRaw) ? Number.parseInt(ttlRaw, 10) : undefined;
  const sso: SsoConfig = {};
  if (flag("LWLABEL_AUTH_DISABLE_LOCAL")) sso.disableLocalAuth = true;
  if (ttl && ttl > 0) sso.sessionTtlMinutes = ttl;
  const ldapUrl = env.LWLABEL_LDAP_URL?.trim();
  if (ldapUrl) {
    sso.ldap = {
      url: ldapUrl,
      baseDn: env.LWLABEL_LDAP_BASE_DN?.trim() ?? "",
      ...(env.LWLABEL_LDAP_BIND_DN?.trim() ? { bindDn: env.LWLABEL_LDAP_BIND_DN.trim() } : {}),
      ...(env.LWLABEL_LDAP_BIND_PASSWORD ? { bindPassword: env.LWLABEL_LDAP_BIND_PASSWORD } : {}),
      userFilter: env.LWLABEL_LDAP_USER_FILTER?.trim() || "(sAMAccountName={{username}})",
      ...(env.LWLABEL_LDAP_USER_DN_TEMPLATE?.trim() ? { userDnTemplate: env.LWLABEL_LDAP_USER_DN_TEMPLATE.trim() } : {}),
      groupAttribute: env.LWLABEL_LDAP_GROUP_ATTRIBUTE?.trim() || "memberOf",
      ...(parseMap("LWLABEL_LDAP_GROUP_ROLE_MAP") ? { groupRoleMap: parseMap("LWLABEL_LDAP_GROUP_ROLE_MAP") } : {}),
      ...(env.LWLABEL_LDAP_DEFAULT_ROLE && isServerRole(env.LWLABEL_LDAP_DEFAULT_ROLE) ? { defaultRole: env.LWLABEL_LDAP_DEFAULT_ROLE } : {}),
    };
  }
  const issuer = env.LWLABEL_OIDC_ISSUER?.trim();
  const clientId = env.LWLABEL_OIDC_CLIENT_ID?.trim();
  const redirectUri = env.LWLABEL_OIDC_REDIRECT_URI?.trim();
  if (issuer && clientId && redirectUri) {
    sso.oidc = {
      issuer,
      clientId,
      redirectUri,
      ...(env.LWLABEL_OIDC_CLIENT_SECRET ? { clientSecret: env.LWLABEL_OIDC_CLIENT_SECRET } : {}),
      ...(env.LWLABEL_OIDC_SCOPES?.trim() ? { scopes: env.LWLABEL_OIDC_SCOPES.trim() } : {}),
      groupClaim: env.LWLABEL_OIDC_GROUP_CLAIM?.trim() || "groups",
      ...(parseMap("LWLABEL_OIDC_GROUP_ROLE_MAP") ? { groupRoleMap: parseMap("LWLABEL_OIDC_GROUP_ROLE_MAP") } : {}),
      ...(env.LWLABEL_OIDC_DEFAULT_ROLE && isServerRole(env.LWLABEL_OIDC_DEFAULT_ROLE) ? { defaultRole: env.LWLABEL_OIDC_DEFAULT_ROLE } : {}),
      ...(env.LWLABEL_OIDC_POST_LOGIN_REDIRECT?.trim() ? { postLoginRedirect: env.LWLABEL_OIDC_POST_LOGIN_REDIRECT.trim() } : {}),
    };
  }
  return sso.ldap || sso.oidc || sso.disableLocalAuth || sso.sessionTtlMinutes ? sso : undefined;
}

export { ldapResultCode };