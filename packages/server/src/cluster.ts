import { createHash, randomUUID } from "node:crypto";
import type { Db } from "./db.js";

export type ClusterNodeRole = "primary" | "worker" | "standby";
export type ClusterJobStatus = "pending" | "claimed" | "sent" | "failed" | "dead";

export interface ClusterNode {
  id: string;
  name: string | null;
  baseUrl: string | null;
  role: ClusterNodeRole;
  status: string;
  version: string | null;
  lastHeartbeat: string;
  leaseUntil: string | null;
  alive: boolean;
  metadata: Record<string, unknown> | null;
}

export interface ClusterJob {
  id: string;
  tenantId: string;
  printerId: string;
  channel: string;
  payload: string;
  payloadHash: string;
  copies: number;
  templateId: string | null;
  templateVersion: number | null;
  operator: string | null;
  status: ClusterJobStatus;
  attempts: number;
  maxAttempts: number;
  owner: string | null;
  leaseUntil: string | null;
  availableAt: string;
  lastError: string | null;
  result: unknown | null;
  createdAt: string;
  updatedAt: string;
  finishedAt: string | null;
}

const nowIso = () => new Date().toISOString();
const addMs = (iso: string, ms: number) => new Date(Date.parse(iso) + ms).toISOString();

export function validTenant(value: string | undefined | null): string {
  const tenant = (value ?? "").trim();
  if (!tenant) return "default";
  if (!/^[A-Za-z0-9][A-Za-z0-9._-]{0,63}$/.test(tenant)) throw new Error("tenant must match [A-Za-z0-9][A-Za-z0-9._-]{0,63}");
  return tenant;
}

export function ensureTenant(db: Db, tenantId: string, name?: string): void {
  const tenant = validTenant(tenantId);
  db.prepare(
    "INSERT INTO tenant_settings (tenant_id, name, enabled, created_at) VALUES (?, ?, 1, ?) ON CONFLICT(tenant_id) DO NOTHING",
  ).run(tenant, name ?? tenant, nowIso());
}

export function listTenants(db: Db): { tenantId: string; name: string | null; enabled: boolean; createdAt: string }[] {
  const rows = db.prepare("SELECT tenant_id, name, enabled, created_at FROM tenant_settings ORDER BY tenant_id").all() as {
    tenant_id: string;
    name: string | null;
    enabled: number;
    created_at: string;
  }[];
  return rows.map((r) => ({ tenantId: r.tenant_id, name: r.name, enabled: r.enabled === 1, createdAt: r.created_at }));
}

interface NodeRow {
  id: string;
  name: string | null;
  base_url: string | null;
  role: string;
  status: string;
  version: string | null;
  last_heartbeat: string;
  lease_until: string | null;
  metadata: string | null;
}

const asNode = (row: NodeRow, now = nowIso()): ClusterNode => ({
  id: row.id,
  name: row.name,
  baseUrl: row.base_url,
  role: row.role as ClusterNodeRole,
  status: row.status,
  version: row.version,
  lastHeartbeat: row.last_heartbeat,
  leaseUntil: row.lease_until,
  alive: row.status === "online" && row.lease_until !== null && row.lease_until > now,
  metadata: row.metadata ? (JSON.parse(row.metadata) as Record<string, unknown>) : null,
});

export interface NodeHeartbeatInput {
  id: string;
  name?: string;
  baseUrl?: string;
  role?: ClusterNodeRole;
  version?: string;
  metadata?: Record<string, unknown>;
  ttlMs?: number;
  now?: string;
}

export function heartbeatNode(db: Db, input: NodeHeartbeatInput): ClusterNode {
  const id = input.id.trim();
  if (!id) throw new Error("node id is required");
  const now = input.now ?? nowIso();
  const ttl = Math.max(1000, input.ttlMs ?? 30_000);
  const lease = addMs(now, ttl);
  db.prepare(
    `INSERT INTO cluster_nodes (id, name, base_url, role, status, version, last_heartbeat, lease_until, metadata)
     VALUES (?, ?, ?, ?, 'online', ?, ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name, base_url = excluded.base_url, role = excluded.role,
       status = 'online', version = excluded.version, last_heartbeat = excluded.last_heartbeat,
       lease_until = excluded.lease_until, metadata = excluded.metadata`,
  ).run(
    id,
    input.name ?? id,
    input.baseUrl ?? null,
    input.role ?? "worker",
    input.version ?? null,
    now,
    lease,
    input.metadata ? JSON.stringify(input.metadata) : null,
  );
  const saved = getNode(db, id, now);
  if (!saved) throw new Error("failed to load node after heartbeat");
  return saved;
}

export function getNode(db: Db, id: string, now = nowIso()): ClusterNode | null {
  const row = db.prepare("SELECT * FROM cluster_nodes WHERE id = ?").get(id) as NodeRow | undefined;
  return row ? asNode(row, now) : null;
}

export function listNodes(db: Db, now = nowIso()): ClusterNode[] {
  const rows = db.prepare("SELECT * FROM cluster_nodes ORDER BY last_heartbeat DESC").all() as unknown as NodeRow[];
  return rows.map((row) => asNode(row, now));
}

interface JobRow {
  id: string;
  tenant_id: string;
  printer_id: string;
  channel: string;
  payload: string;
  payload_hash: string;
  copies: number;
  template_id: string | null;
  template_ver: number | null;
  operator: string | null;
  status: string;
  attempts: number;
  max_attempts: number;
  owner: string | null;
  lease_until: string | null;
  available_at: string;
  last_error: string | null;
  result: string | null;
  created_at: string;
  updated_at: string;
  finished_at: string | null;
}

const asJob = (row: JobRow): ClusterJob => ({
  id: row.id,
  tenantId: row.tenant_id,
  printerId: row.printer_id,
  channel: row.channel,
  payload: row.payload,
  payloadHash: row.payload_hash,
  copies: row.copies,
  templateId: row.template_id,
  templateVersion: row.template_ver,
  operator: row.operator,
  status: row.status as ClusterJobStatus,
  attempts: row.attempts,
  maxAttempts: row.max_attempts,
  owner: row.owner,
  leaseUntil: row.lease_until,
  availableAt: row.available_at,
  lastError: row.last_error,
  result: row.result ? (JSON.parse(row.result) as unknown) : null,
  createdAt: row.created_at,
  updatedAt: row.updated_at,
  finishedAt: row.finished_at,
});

export interface EnqueueClusterJobInput {
  tenantId?: string;
  printerId: string;
  payload: string;
  channel?: string;
  copies?: number;
  templateId?: string | null;
  templateVersion?: number | null;
  operator?: string | null;
  maxAttempts?: number;
  availableAt?: string;
}

export function enqueueClusterJob(db: Db, input: EnqueueClusterJobInput): ClusterJob {
  if (!input.printerId.trim()) throw new Error("printerId is required");
  if (!input.payload) throw new Error("payload is required");
  const tenant = validTenant(input.tenantId);
  ensureTenant(db, tenant);
  const id = randomUUID();
  const now = input.availableAt ?? nowIso();
  const payloadHash = createHash("sha256").update(input.payload).digest("hex");
  db.prepare(
    `INSERT INTO cluster_queue (id, tenant_id, printer_id, channel, payload, payload_hash, copies, template_id, template_ver, operator, status, attempts, max_attempts, available_at, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending', 0, ?, ?, ?, ?)`,
  ).run(
    id,
    tenant,
    input.printerId.trim(),
    input.channel ?? "raw",
    input.payload,
    payloadHash,
    Math.max(1, Math.trunc(input.copies ?? 1)),
    input.templateId ?? null,
    input.templateVersion ?? null,
    input.operator ?? null,
    Math.max(1, Math.trunc(input.maxAttempts ?? 3)),
    now,
    now,
    now,
  );
  const saved = getClusterJob(db, id);
  if (!saved) throw new Error("failed to load cluster job after enqueue");
  return saved;
}

export function getClusterJob(db: Db, id: string): ClusterJob | null {
  const row = db.prepare("SELECT * FROM cluster_queue WHERE id = ?").get(id) as JobRow | undefined;
  return row ? asJob(row) : null;
}

export function listClusterJobs(
  db: Db,
  options: { tenantId?: string; status?: ClusterJobStatus; limit?: number } = {},
): ClusterJob[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (options.tenantId) {
    clauses.push("tenant_id = ?");
    params.push(validTenant(options.tenantId));
  }
  if (options.status) {
    clauses.push("status = ?");
    params.push(options.status);
  }
  const limit = Math.max(1, Math.min(500, Math.trunc(options.limit ?? 100)));
  const sql = `SELECT * FROM cluster_queue ${clauses.length ? `WHERE ${clauses.join(" AND ")}` : ""} ORDER BY created_at DESC LIMIT ?`;
  params.push(limit);
  return (db.prepare(sql).all(...params) as unknown as JobRow[]).map(asJob);
}

export interface ClusterQueueStats {
  pending: number;
  claimed: number;
  sent: number;
  failed: number;
  dead: number;
}

export function queueStats(db: Db, tenantId?: string): ClusterQueueStats {
  const rows = (
    tenantId
      ? db.prepare("SELECT status, COUNT(*) AS n FROM cluster_queue WHERE tenant_id = ? GROUP BY status").all(validTenant(tenantId))
      : db.prepare("SELECT status, COUNT(*) AS n FROM cluster_queue GROUP BY status").all()
  ) as { status: string; n: number }[];
  const out: ClusterQueueStats = { pending: 0, claimed: 0, sent: 0, failed: 0, dead: 0 };
  for (const row of rows) if (row.status in out) out[row.status as keyof ClusterQueueStats] = row.n;
  return out;
}

/**
 * Mark nodes past their lease offline and requeue jobs whose worker lease
 * expired. Jobs that already exhausted max_attempts move to `dead` instead of
 * spinning forever. Returns the number of jobs re-queued and dead-lettered.
 */
export function reapExpired(db: Db, now = nowIso()): { nodesOffline: number; requeued: number; dead: number } {
  let nodesOffline = 0;
  const staleNodes = db.prepare("SELECT id FROM cluster_nodes WHERE status = 'online' AND lease_until IS NOT NULL AND lease_until < ?").all(now) as { id: string }[];
  for (const node of staleNodes) {
    db.prepare("UPDATE cluster_nodes SET status = 'offline' WHERE id = ?").run(node.id);
    nodesOffline++;
  }
  let requeued = 0;
  let dead = 0;
  const expired = db.prepare("SELECT * FROM cluster_queue WHERE status = 'claimed' AND lease_until IS NOT NULL AND lease_until < ?").all(now) as unknown as JobRow[];
  for (const job of expired) {
    if (job.attempts >= job.max_attempts) {
      db.prepare("UPDATE cluster_queue SET status = 'dead', owner = NULL, lease_until = NULL, last_error = ?, updated_at = ?, finished_at = ? WHERE id = ?").run(
        "lease expired and max attempts reached",
        now,
        now,
        job.id,
      );
      dead++;
    } else {
      db.prepare("UPDATE cluster_queue SET status = 'pending', owner = NULL, lease_until = NULL, available_at = ?, last_error = ?, updated_at = ? WHERE id = ?").run(
        now,
        "lease expired; requeued for failover",
        now,
        job.id,
      );
      requeued++;
    }
  }
  return { nodesOffline, requeued, dead };
}

/** Atomically lease the oldest ready job to `nodeId`. */
export function claimNextClusterJob(
  db: Db,
  nodeId: string,
  options: { tenantId?: string; leaseMs?: number; now?: string } = {},
): ClusterJob | null {
  const now = options.now ?? nowIso();
  reapExpired(db, now);
  const tenant = validTenant(options.tenantId);
  const row = db
    .prepare(
      "SELECT * FROM cluster_queue WHERE tenant_id = ? AND status = 'pending' AND available_at <= ? ORDER BY created_at ASC, id ASC LIMIT 1",
    )
    .get(tenant, now) as JobRow | undefined;
  if (!row) return null;
  const leaseUntil = addMs(now, Math.max(1000, options.leaseMs ?? 30_000));
  const changed = db
    .prepare(
      "UPDATE cluster_queue SET status = 'claimed', owner = ?, lease_until = ?, attempts = attempts + 1, updated_at = ? WHERE id = ? AND status = 'pending'",
    )
    .run(nodeId, leaseUntil, now, row.id);
  if (Number(changed.changes) === 0) return null;
  return getClusterJob(db, row.id);
}

export interface CompleteClusterJobInput {
  ok: boolean;
  error?: string | null;
  result?: unknown;
  retryBaseMs?: number;
  now?: string;
}

export function completeClusterJob(
  db: Db,
  jobId: string,
  nodeId: string,
  input: CompleteClusterJobInput,
): ClusterJob | null {
  const job = getClusterJob(db, jobId);
  if (!job) return null;
  if (job.status !== "claimed") throw new Error(`job ${jobId} is not claimed (status ${job.status})`);
  if (job.owner !== nodeId) throw new Error(`job ${jobId} is owned by ${job.owner ?? "nobody"}, not ${nodeId}`);
  const now = input.now ?? nowIso();
  if (input.ok) {
    db.prepare(
      "UPDATE cluster_queue SET status = 'sent', owner = NULL, lease_until = NULL, result = ?, last_error = NULL, updated_at = ?, finished_at = ? WHERE id = ?",
    ).run(input.result === undefined ? null : JSON.stringify(input.result), now, now, jobId);
    return getClusterJob(db, jobId);
  }
  const error = input.error ?? "print failed";
  if (job.attempts < job.maxAttempts) {
    const delay = Math.max(0, input.retryBaseMs ?? 500) * job.attempts;
    db.prepare(
      "UPDATE cluster_queue SET status = 'pending', owner = NULL, lease_until = NULL, available_at = ?, last_error = ?, updated_at = ? WHERE id = ?",
    ).run(addMs(now, delay), error, now, jobId);
  } else {
    db.prepare(
      "UPDATE cluster_queue SET status = 'dead', owner = NULL, lease_until = NULL, last_error = ?, updated_at = ?, finished_at = ? WHERE id = ?",
    ).run(error, now, now, jobId);
  }
  return getClusterJob(db, jobId);
}

/** Explicit failover drill: take a node down and requeue its in-flight jobs immediately. */
export function failoverNode(db: Db, nodeId: string, now = nowIso()): { offline: boolean; requeued: number; dead: number } {
  const node = getNode(db, nodeId, now);
  if (!node) return { offline: false, requeued: 0, dead: 0 };
  db.prepare("UPDATE cluster_nodes SET status = 'offline', lease_until = ? WHERE id = ?").run(now, nodeId);
  const claimed = db.prepare("SELECT * FROM cluster_queue WHERE status = 'claimed' AND owner = ?").all(nodeId) as unknown as JobRow[];
  let requeued = 0;
  let dead = 0;
  for (const job of claimed) {
    if (job.attempts >= job.max_attempts) {
      db.prepare("UPDATE cluster_queue SET status = 'dead', owner = NULL, lease_until = NULL, last_error = ?, updated_at = ?, finished_at = ? WHERE id = ?").run(
        "node failed over and max attempts reached",
        now,
        now,
        job.id,
      );
      dead++;
    } else {
      db.prepare("UPDATE cluster_queue SET status = 'pending', owner = NULL, lease_until = NULL, available_at = ?, last_error = ?, updated_at = ? WHERE id = ?").run(
        now,
        `node ${nodeId} failed over`,
        now,
        job.id,
      );
      requeued++;
    }
  }
  return { offline: true, requeued, dead };
}

/** Single-writer lease (primary scheduler, backup rotation, alert evaluator). */
export function acquireLease(
  db: Db,
  name: string,
  owner: string,
  ttlMs: number,
  now = nowIso(),
): { acquired: boolean; expiresAt: string | null; owner: string | null } {
  const current = db.prepare("SELECT * FROM cluster_leases WHERE name = ?").get(name) as
    | { owner: string; expires_at: string }
    | undefined;
  if (current && current.owner !== owner && current.expires_at > now) {
    return { acquired: false, expiresAt: current.expires_at, owner: current.owner };
  }
  const expiresAt = addMs(now, Math.max(1000, ttlMs));
  db.prepare(
    `INSERT INTO cluster_leases (name, owner, expires_at, updated_at) VALUES (?, ?, ?, ?)
     ON CONFLICT(name) DO UPDATE SET owner = excluded.owner, expires_at = excluded.expires_at, updated_at = excluded.updated_at`,
  ).run(name, owner, expiresAt, now);
  return { acquired: true, expiresAt, owner };
}

export function clusterSnapshot(db: Db, tenantId?: string, now = nowIso()) {
  const nodes = listNodes(db, now);
  return {
    nodes,
    nodesOnline: nodes.filter((n) => n.alive).length,
    queue: queueStats(db, tenantId),
    leases: db.prepare("SELECT name, owner, expires_at, updated_at FROM cluster_leases ORDER BY name").all().map((r) => ({
      name: (r as { name: string }).name,
      owner: (r as { owner: string }).owner,
      expiresAt: (r as { expires_at: string }).expires_at,
      active: (r as { expires_at: string }).expires_at > now,
      updatedAt: (r as { updated_at: string }).updated_at,
    })),
    serverTime: now,
  };
}

// ── Multi-site template sync + offline cache ─────────────────────────────────

export interface SiteSyncItem {
  resourceType: "template";
  resourceId: string;
  version: number;
  sha256: string;
  updatedAt: string;
  deleted?: boolean;
  payload: {
    template: {
      id: string;
      name: string;
      folder: string;
      widthMm: number;
      heightMm: number;
      dpi: number;
      status: string;
      currentVersion: number;
      variantGroup: string | null;
      variantLabel: string | null;
      createdAt: string;
      updatedAt: string;
    };
    version: {
      id: string;
      version: number;
      note: string | null;
      author: string | null;
      sha256: string;
      designJson: unknown;
      createdAt: string;
    };
  };
}

interface TemplateSyncRow {
  id: string;
  name: string;
  folder: string;
  width_mm: number;
  height_mm: number;
  dpi: number;
  status: string;
  current_ver: number;
  variant_group: string | null;
  variant_label: string | null;
  created_at: string;
  updated_at: string;
  v_id: string | null;
  v_version: number | null;
  v_note: string | null;
  v_author: string | null;
  v_sha256: string | null;
  v_design: string | null;
  v_created_at: string | null;
}

function rowsToSyncItems(db: Db, since?: string): SiteSyncItem[] {
  const rows = db
    .prepare(
      `SELECT t.id, t.name, t.folder, t.width_mm, t.height_mm, t.dpi, t.status, t.current_ver, t.variant_group, t.variant_label,
              t.created_at, t.updated_at, v.id AS v_id, v.version AS v_version, v.note AS v_note, v.author AS v_author,
              v.sha256 AS v_sha256, v.design_json AS v_design, v.created_at AS v_created_at
       FROM templates t
       LEFT JOIN template_versions v ON v.template_id = t.id AND v.version = t.current_ver
       ${since ? "WHERE t.updated_at > ?" : ""}
       ORDER BY t.updated_at ASC, t.id ASC`,
    )
    .all(...(since ? [since] : [])) as unknown as TemplateSyncRow[];
  const items: SiteSyncItem[] = [];
  for (const r of rows) {
    if (!r.v_id || r.v_version === null || r.v_sha256 === null || r.v_design === null || r.v_created_at === null) continue;
    items.push({
      resourceType: "template",
      resourceId: r.id,
      version: r.current_ver,
      sha256: r.v_sha256,
      updatedAt: r.updated_at,
      deleted: false,
      payload: {
        template: {
          id: r.id,
          name: r.name,
          folder: r.folder,
          widthMm: r.width_mm,
          heightMm: r.height_mm,
          dpi: r.dpi,
          status: r.status,
          currentVersion: r.current_ver,
          variantGroup: r.variant_group,
          variantLabel: r.variant_label,
          createdAt: r.created_at,
          updatedAt: r.updated_at,
        },
        version: {
          id: r.v_id,
          version: r.v_version,
          note: r.v_note,
          author: r.v_author,
          sha256: r.v_sha256,
          designJson: JSON.parse(r.v_design) as unknown,
          createdAt: r.v_created_at,
        },
      },
    });
  }
  return items;
}

function cacheItems(db: Db, tenantId: string, siteId: string, items: SiteSyncItem[]): void {
  ensureTenant(db, tenantId);
  const stmt = db.prepare(
    `INSERT INTO site_sync_state (tenant_id, site_id, resource_type, resource_id, version, sha256, payload, deleted, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
     ON CONFLICT(tenant_id, site_id, resource_type, resource_id) DO UPDATE SET
       version = excluded.version, sha256 = excluded.sha256, payload = excluded.payload,
       deleted = excluded.deleted, updated_at = excluded.updated_at`,
  );
  for (const item of items) {
    stmt.run(
      tenantId,
      siteId,
      item.resourceType,
      item.resourceId,
      item.version,
      item.sha256,
      JSON.stringify(item),
      item.deleted ? 1 : 0,
      item.updatedAt,
    );
  }
}

export function pullSiteSync(
  db: Db,
  options: { tenantId?: string; siteId: string; since?: string },
): { siteId: string; cursor: string | null; items: SiteSyncItem[] } {
  const tenant = validTenant(options.tenantId);
  const siteId = options.siteId.trim();
  if (!siteId) throw new Error("siteId is required");
  const items = rowsToSyncItems(db, options.since);
  cacheItems(db, tenant, siteId, items);
  const cursor = items.at(-1)?.updatedAt ?? options.since ?? null;
  return { siteId, cursor, items };
}

export function pushSiteSync(
  db: Db,
  options: { tenantId?: string; siteId: string; items: SiteSyncItem[]; force?: boolean; now?: string },
): { siteId: string; applied: string[]; skipped: string[]; conflicts: { resourceId: string; reason: string }[] } {
  const tenant = validTenant(options.tenantId);
  const siteId = options.siteId.trim();
  if (!siteId) throw new Error("siteId is required");
  ensureTenant(db, tenant);
  const now = options.now ?? nowIso();
  const applied: string[] = [];
  const skipped: string[] = [];
  const conflicts: { resourceId: string; reason: string }[] = [];
  const appliedItems: SiteSyncItem[] = [];
  for (const item of options.items ?? []) {
    if (item.resourceType !== "template") {
      conflicts.push({ resourceId: String(item.resourceId), reason: `unsupported resourceType ${String(item.resourceType)}` });
      continue;
    }
    const existing = db.prepare("SELECT current_ver FROM templates WHERE id = ?").get(item.resourceId) as
      | { current_ver: number }
      | undefined;
    if (existing) {
      const existingVersion = db.prepare("SELECT sha256 FROM template_versions WHERE template_id = ? AND version = ?").get(
        item.resourceId,
        item.version,
      ) as { sha256: string } | undefined;
      if (existing.current_ver > item.version) {
        skipped.push(item.resourceId);
        continue;
      }
      if (existing.current_ver === item.version && existingVersion?.sha256 === item.sha256) {
        skipped.push(item.resourceId);
        appliedItems.push(item);
        continue;
      }
      if (existing.current_ver === item.version && existingVersion?.sha256 !== item.sha256 && !options.force) {
        conflicts.push({ resourceId: item.resourceId, reason: "same version with different sha256 (use force to overwrite)" });
        continue;
      }
    }
    const p = item.payload;
    if (!p || !p.template || !p.version) {
      conflicts.push({ resourceId: item.resourceId, reason: "payload missing template/version" });
      continue;
    }
    const t = p.template;
    const v = p.version;
    db.exec("BEGIN");
    try {
      db.prepare(
        `INSERT INTO templates (id, name, folder, width_mm, height_mm, dpi, status, current_ver, variant_group, variant_label, created_at, updated_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(id) DO UPDATE SET
           name = excluded.name, folder = excluded.folder, width_mm = excluded.width_mm, height_mm = excluded.height_mm,
           dpi = excluded.dpi, status = excluded.status, current_ver = excluded.current_ver,
           variant_group = excluded.variant_group, variant_label = excluded.variant_label, updated_at = excluded.updated_at`,
      ).run(
        item.resourceId,
        t.name,
        t.folder,
        t.widthMm,
        t.heightMm,
        t.dpi,
        t.status,
        item.version,
        t.variantGroup,
        t.variantLabel,
        t.createdAt,
        item.updatedAt,
      );
      db.prepare(
        `INSERT INTO template_versions (id, template_id, version, design_json, note, author, sha256, created_at)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?)
         ON CONFLICT(template_id, version) DO UPDATE SET design_json = excluded.design_json, note = excluded.note,
           author = excluded.author, sha256 = excluded.sha256`,
      ).run(
        v.id,
        item.resourceId,
        item.version,
        JSON.stringify(v.designJson),
        v.note,
        v.author,
        item.sha256,
        v.createdAt,
      );
      db.exec("COMMIT");
    } catch (error) {
      db.exec("ROLLBACK");
      conflicts.push({ resourceId: item.resourceId, reason: error instanceof Error ? error.message : String(error) });
      continue;
    }
    applied.push(item.resourceId);
    appliedItems.push({ ...item, updatedAt: item.updatedAt || now });
  }
  cacheItems(db, tenant, siteId, appliedItems);
  return { siteId, applied, skipped, conflicts };
}

export function getOfflineCache(
  db: Db,
  options: { tenantId?: string; siteId: string },
): { siteId: string; cursor: string | null; items: SiteSyncItem[] } {
  const tenant = validTenant(options.tenantId);
  const rows = db
    .prepare("SELECT payload, updated_at FROM site_sync_state WHERE tenant_id = ? AND site_id = ? ORDER BY updated_at ASC, resource_id ASC")
    .all(tenant, options.siteId) as { payload: string; updated_at: string }[];
  const items = rows.map((r) => JSON.parse(r.payload) as SiteSyncItem);
  return { siteId: options.siteId, cursor: rows.at(-1)?.updated_at ?? null, items };
}

export function listSyncSites(db: Db, tenantId = "default") {
  const tenant = validTenant(tenantId);
  const rows = db
    .prepare("SELECT site_id, COUNT(*) AS items, MAX(updated_at) AS updated_at FROM site_sync_state WHERE tenant_id = ? GROUP BY site_id ORDER BY site_id")
    .all(tenant) as { site_id: string; items: number; updated_at: string | null }[];
  return rows.map((r) => ({ siteId: r.site_id, items: r.items, updatedAt: r.updated_at }));
}