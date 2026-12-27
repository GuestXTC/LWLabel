import { describe, it, expect } from "vitest";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createApp } from "./app.js";
import {
  acquireLease,
  claimNextClusterJob,
  completeClusterJob,
  enqueueClusterJob,
  failoverNode,
  getOfflineCache,
  heartbeatNode,
  listClusterJobs,
  listNodes,
  listSyncSites,
  pullSiteSync,
  pushSiteSync,
  queueStats,
  reapExpired,
  type SiteSyncItem,
} from "./cluster.js";
import { createBackupBundle, listBackupFiles, readBackupFile, restoreBackupBundle, writeBackupFile } from "./backup.js";
import {
  acknowledgeAlertEvent,
  collectLogs,
  computeAlertMetric,
  createAlertRule,
  createMetricsRegistry,
  deleteAlertRule,
  evaluateAlertRules,
  jobDashboard,
  jsonMetrics,
  listAlertEvents,
  logsToCsv,
  recordHttp,
  renderPrometheus,
  updateAlertRule,
} from "./observability.js";
import { openDb } from "./db.js";

const iso = (ms: number) => new Date(ms).toISOString();

function templateItem(version: number, name: string, sha = `sha-${version}`): SiteSyncItem {
  return {
    resourceType: "template",
    resourceId: "tpl-1",
    version,
    sha256: sha,
    updatedAt: "2026-12-27T00:00:00.000Z",
    deleted: false,
    payload: {
      template: {
        id: "tpl-1",
        name,
        folder: "default",
        widthMm: 70,
        heightMm: 50,
        dpi: 203,
        status: "approved",
        currentVersion: version,
        variantGroup: null,
        variantLabel: null,
        createdAt: "2026-12-26T00:00:00.000Z",
        updatedAt: "2026-12-27T00:00:00.000Z",
      },
      version: {
        id: `tpl-1-v${version}`,
        version,
        note: "sync",
        author: "site-a",
        sha256: sha,
        designJson: { meta: { name } },
        createdAt: "2026-12-27T00:00:00.000Z",
      },
    },
  };
}

describe("cluster queue, leases and failover", () => {
  it("claims a job atomically, retries failures and moves exhausted jobs to dead", () => {
    const db = openDb(":memory:");
    const t0 = "2026-12-27T01:00:00.000Z";
    const job = enqueueClusterJob(db, { printerId: "p1", payload: "^XA^XZ", copies: 2, maxAttempts: 2, availableAt: t0 });
    expect(job.status).toBe("pending");
    expect(job.payloadHash).toHaveLength(64);
    expect(claimNextClusterJob(db, "node-a", { now: iso(Date.parse(t0) - 1000) })).toBeNull();

    const claimed = claimNextClusterJob(db, "node-a", { now: t0 });
    expect(claimed?.status).toBe("claimed");
    expect(claimed?.attempts).toBe(1);
    expect(claimNextClusterJob(db, "node-b", { now: t0 })).toBeNull();

    const retried = completeClusterJob(db, job.id, "node-a", { ok: false, error: "paper out", now: iso(Date.parse(t0) + 2000), retryBaseMs: 100 });
    expect(retried?.status).toBe("pending");
    expect(retried?.lastError).toBe("paper out");
    expect(retried?.availableAt).toBe(iso(Date.parse(t0) + 2100));

    const second = claimNextClusterJob(db, "node-b", { now: iso(Date.parse(t0) + 3000) });
    expect(second?.attempts).toBe(2);
    const dead = completeClusterJob(db, job.id, "node-b", { ok: false, error: "still jammed", now: iso(Date.parse(t0) + 4000) });
    expect(dead?.status).toBe("dead");
    expect(queueStats(db)).toMatchObject({ pending: 0, claimed: 0, dead: 1 });
  });

  it("requeues jobs from a node that stops heartbeating, then lets another node finish them", () => {
    const db = openDb(":memory:");
    const t0 = "2026-12-27T02:00:00.000Z";
    heartbeatNode(db, { id: "node-a", version: "0.0.93", ttlMs: 10_000, now: t0 });
    heartbeatNode(db, { id: "node-b", version: "0.0.93", ttlMs: 10_000, now: t0 });
    expect(listNodes(db, t0).filter((n) => n.alive)).toHaveLength(2);

    enqueueClusterJob(db, { printerId: "p1", payload: "job-1", availableAt: t0 });
    const claimed = claimNextClusterJob(db, "node-a", { leaseMs: 5000, now: t0 });
    expect(claimed?.owner).toBe("node-a");

    const expiredAt = iso(Date.parse(t0) + 11_000);
    const reaped = reapExpired(db, expiredAt);
    expect(reaped.nodesOffline).toBe(2);
    expect(reaped.requeued).toBe(1);
    expect(listNodes(db, expiredAt).every((n) => !n.alive)).toBe(true);

    const next = claimNextClusterJob(db, "node-b", { leaseMs: 5000, now: expiredAt });
    expect(next?.id).toBe(claimed?.id);
    expect(next?.owner).toBe("node-b");
    expect(next?.attempts).toBe(2);
    const done = completeClusterJob(db, next!.id, "node-b", { ok: true, result: { ok: true }, now: expiredAt });
    expect(done?.status).toBe("sent");
    expect(done?.result).toEqual({ ok: true });
  });

  it("performs an explicit two-node failover drill and preserves jobs for the surviving node", () => {
    const db = openDb(":memory:");
    const t0 = "2026-12-27T03:00:00.000Z";
    heartbeatNode(db, { id: "node-a", now: t0 });
    heartbeatNode(db, { id: "node-b", now: t0 });
    enqueueClusterJob(db, { printerId: "p1", payload: "a", availableAt: t0 });
    enqueueClusterJob(db, { printerId: "p1", payload: "b", availableAt: t0 });
    claimNextClusterJob(db, "node-a", { now: t0 });
    claimNextClusterJob(db, "node-a", { now: t0 });
    const drill = failoverNode(db, "node-a", t0);
    expect(drill).toEqual({ offline: true, requeued: 2, dead: 0 });
    expect(listNodes(db, t0).find((n) => n.id === "node-a")?.alive).toBe(false);
    const first = claimNextClusterJob(db, "node-b", { now: t0 });
    const second = claimNextClusterJob(db, "node-b", { now: t0 });
    expect([first?.owner, second?.owner]).toEqual(["node-b", "node-b"]);
    expect(first?.attempts).toBe(2);
  });

  it("grants a single-writer lease and lets it expire", () => {
    const db = openDb(":memory:");
    const t0 = "2026-12-27T04:00:00.000Z";
    expect(acquireLease(db, "scheduler", "node-a", 5000, t0).acquired).toBe(true);
    expect(acquireLease(db, "scheduler", "node-b", 5000, iso(Date.parse(t0) + 1000)).acquired).toBe(false);
    expect(acquireLease(db, "scheduler", "node-a", 5000, iso(Date.parse(t0) + 1000)).acquired).toBe(true);
    expect(acquireLease(db, "scheduler", "node-b", 5000, iso(Date.parse(t0) + 7000)).acquired).toBe(true);
  });

  it("rejects invalid enqueue input and records dead-lettered lease expiry", () => {
    const db = openDb(":memory:");
    expect(() => enqueueClusterJob(db, { printerId: "", payload: "x" })).toThrow(/printerId/);
    expect(() => enqueueClusterJob(db, { printerId: "p", payload: "" })).toThrow(/payload/);
    const t0 = "2026-12-27T05:00:00.000Z";
    const job = enqueueClusterJob(db, { printerId: "p", payload: "x", maxAttempts: 1, availableAt: t0 });
    claimNextClusterJob(db, "node-a", { leaseMs: 1000, now: t0 });
    const reaped = reapExpired(db, iso(Date.parse(t0) + 2000));
    expect(reaped.dead).toBe(1);
    expect(listClusterJobs(db, { status: "dead" }).map((j) => j.id)).toEqual([job.id]);
  });
});

describe("multi-site template sync and offline cache", () => {
  it("pushes, pulls and keeps an offline cache; conflicts are explicit", () => {
    const db = openDb(":memory:");
    const push = pushSiteSync(db, { tenantId: "site-a", siteId: "site-a", items: [templateItem(1, "Label v1")] });
    expect(push.applied).toEqual(["tpl-1"]);
    expect(push.conflicts).toEqual([]);

    const pulled = pullSiteSync(db, { tenantId: "site-b", siteId: "site-b" });
    expect(pulled.items).toHaveLength(1);
    expect(pulled.items[0]!.payload.template.name).toBe("Label v1");
    expect(pulled.items[0]!.version).toBe(1);

    // Same version, different payload -> conflict unless forced.
    const conflict = pushSiteSync(db, { tenantId: "site-b", siteId: "site-b", items: [templateItem(1, "Tampered", "other-sha")] });
    expect(conflict.conflicts[0]?.reason).toMatch(/different sha256/);
    const forced = pushSiteSync(db, { tenantId: "site-b", siteId: "site-b", items: [templateItem(1, "Forced", "other-sha")], force: true });
    expect(forced.applied).toEqual(["tpl-1"]);

    // Older version is skipped; newer version applies.
    pushSiteSync(db, { tenantId: "site-a", siteId: "site-a", items: [templateItem(2, "Label v2")] });
    const stale = pushSiteSync(db, { tenantId: "site-b", siteId: "site-b", items: [templateItem(1, "Old")] });
    expect(stale.skipped).toEqual(["tpl-1"]);
    pullSiteSync(db, { tenantId: "site-b", siteId: "site-b" });

    const cache = getOfflineCache(db, { tenantId: "site-b", siteId: "site-b" });
    expect(cache.items).toHaveLength(1);
    expect(cache.items[0]!.version).toBe(2);
    expect(listSyncSites(db, "site-b")).toEqual([{ siteId: "site-b", items: 1, updatedAt: "2026-12-27T00:00:00.000Z" }]);
  });

  it("pulls only templates updated after the cursor", () => {
    const db = openDb(":memory:");
    pushSiteSync(db, { tenantId: "default", siteId: "s1", items: [templateItem(1, "v1")] });
    const later = { ...templateItem(2, "v2"), updatedAt: "2026-12-28T00:00:00.000Z" };
    pushSiteSync(db, { tenantId: "default", siteId: "s2", items: [later] });
    const pull = pullSiteSync(db, { tenantId: "edge", siteId: "edge", since: "2026-12-27T12:00:00.000Z" });
    expect(pull.items.map((i) => i.version)).toEqual([2]);
    expect(pull.cursor).toBe("2026-12-28T00:00:00.000Z");
  });
});

describe("backup and restore", () => {
  it("creates a checksummed backup, verifies it, restores data and rejects tampering", () => {
    const dir = mkdtempSync(join(tmpdir(), "lwlabel-backup-"));
    try {
      const db = openDb(":memory:");
      enqueueClusterJob(db, { printerId: "p1", payload: "before-backup" });
      const bundle = createBackupBundle(db, "2026-12-27T06:00:00.000Z");
      const file = writeBackupFile(bundle, dir);
      expect(file.size).toBeGreaterThan(100);
      expect(listBackupFiles(dir).map((f) => f.filename)).toContain(file.filename);
      expect(readBackupFile(file.path).checksum).toBe(bundle.checksum);

      enqueueClusterJob(db, { printerId: "p1", payload: "after-backup" });
      expect(listClusterJobs(db)).toHaveLength(2);
      const restored = restoreBackupBundle(db, bundle);
      expect(restored.restored.cluster_queue).toBe(1);
      expect(listClusterJobs(db).map((j) => j.payload)).toEqual(["before-backup"]);
      // schema_migrations survives the restore.
      expect((db.prepare("SELECT MAX(version) AS v FROM schema_migrations").get() as { v: number }).v).toBeGreaterThanOrEqual(9);

      const tampered = JSON.parse(JSON.stringify(bundle)) as typeof bundle;
      tampered.tables.cluster_queue![0]!.payload = "evil";
      expect(() => restoreBackupBundle(db, tampered)).toThrow(/checksum mismatch/);
      expect(() => restoreBackupBundle(db, { ...bundle, schemaVersion: 999 })).toThrow(/newer than this server/);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("observability, alerts and logs", () => {
  it("computes metrics, renders Prometheus text and tracks HTTP counters", () => {
    const db = openDb(":memory:");
    const reg = createMetricsRegistry();
    enqueueClusterJob(db, { printerId: "p1", payload: "x" });
    recordHttp(reg, 200, 12, "/api/v1/health");
    recordHttp(reg, 500, 30, "/api/v1/export");
    const json = jsonMetrics(reg, db, "0.0.93");
    expect(json.http.total).toBe(2);
    expect(json.http.errors5xx).toBe(1);
    expect(json.clusterQueue.pending).toBe(1);
    const text = renderPrometheus(reg, db, "0.0.93");
    expect(text).toContain('lwlabel_build_info{version="0.0.93"} 1');
    expect(text).toContain("lwlabel_http_requests_5xx_total 1");
    expect(text).toContain('lwlabel_cluster_queue_depth{status="pending"} 1');
    expect(text).toContain("lwlabel_print_jobs_total");
  });

  it("fires alert rules, sends webhooks, throttles and acknowledges events", async () => {
    const db = openDb(":memory:");
    const reg = createMetricsRegistry();
    const rule = createAlertRule(db, {
      name: "Backlog high",
      metric: "queue_backlog",
      operator: "gt",
      threshold: 0,
      windowSec: 60,
      severity: "critical",
      webhookUrl: "https://hooks.example.test/lwlabel",
    });
    enqueueClusterJob(db, { printerId: "p1", payload: "queued" });
    const sent: { url: string; payload: unknown }[] = [];
    const sender = async (url: string, payload: unknown) => {
      sent.push({ url, payload });
      return { ok: true, status: 200 };
    };
    const first = await evaluateAlertRules(db, { tenantId: "default", now: "2026-12-27T07:00:00.000Z", sender, reg });
    expect(first.fired).toHaveLength(1);
    expect(first.fired[0]!.message).toContain("queue_backlog=1");
    expect(first.fired[0]!.webhookStatus).toBe("sent:200");
    expect(sent).toHaveLength(1);
    expect(reg.webhooksSent).toBe(1);

    // Same window -> throttled.
    const throttled = await evaluateAlertRules(db, { tenantId: "default", now: "2026-12-27T07:00:30.000Z", sender, reg });
    expect(throttled.fired).toHaveLength(0);
    // After the window -> fires again.
    const second = await evaluateAlertRules(db, { tenantId: "default", now: "2026-12-27T07:02:00.000Z", sender, reg });
    expect(second.fired).toHaveLength(1);
    expect(listAlertEvents(db, { openOnly: true })).toHaveLength(2);

    const acked = acknowledgeAlertEvent(db, second.fired[0]!.id, "admin", "2026-12-27T07:03:00.000Z");
    expect(acked?.acknowledged).toBe(true);
    expect(acked?.ackBy).toBe("admin");
    expect(collectLogs(db, { limit: 10 }).some((e) => e.source === "alert")).toBe(true);
    expect(logsToCsv(collectLogs(db, { limit: 10 }))).toContain("ts,source,level");

    const updated = updateAlertRule(db, rule.id, { threshold: 99, enabled: false, severity: "info" });
    expect(updated).toMatchObject({ threshold: 99, enabled: false, severity: "info" });
    expect(deleteAlertRule(db, rule.id)).toBe(true);
    expect(listAlertEvents(db)).toHaveLength(2);
  });

  it("records failed webhook delivery without dropping the alert", async () => {
    const db = openDb(":memory:");
    createAlertRule(db, {
      name: "Dead letters",
      metric: "queue_dead",
      operator: "gte",
      threshold: 1,
      windowSec: 1,
      webhookUrl: "https://hooks.example.test/down",
    });
    const t0 = "2026-12-27T08:00:00.000Z";
    enqueueClusterJob(db, { printerId: "p", payload: "x", maxAttempts: 1, availableAt: t0 });
    claimNextClusterJob(db, "n1", { leaseMs: 1000, now: t0 });
    reapExpired(db, iso(Date.parse(t0) + 2000));
    expect(computeAlertMetric(db, "queue_dead", 300, Date.parse(t0) + 2000)).toBe(1);
    const reg = createMetricsRegistry();
    const result = await evaluateAlertRules(db, {
      now: iso(Date.parse(t0) + 2000),
      sender: async () => {
        throw new Error("connection refused");
      },
      reg,
    });
    expect(result.fired[0]!.webhookStatus).toBe("failed:connection refused");
    expect(reg.webhooksFailed).toBe(1);
    expect(listAlertEvents(db)[0]!.acknowledged).toBe(false);
  });

  it("validates alert rule input and builds the job dashboard", () => {
    const db = openDb(":memory:");
    expect(() => createAlertRule(db, { name: "bad", metric: "nope", operator: "gt", threshold: 1 })).toThrow(/unknown alert metric/);
    expect(() => createAlertRule(db, { name: "bad", metric: "queue_dead", operator: "eq", threshold: 1 })).toThrow(/operator/);
    expect(() => createAlertRule(db, { name: "bad", metric: "queue_dead", operator: "gt", threshold: 1, webhookUrl: "ftp://x" })).toThrow(/http/);
    heartbeatNode(db, { id: "node-a", version: "0.0.93" });
    const dash = jobDashboard(db, "default");
    expect(dash.nodes.online).toBe(1);
    expect(dash.clusterQueue.pending).toBe(0);
    expect(dash.recentJobs).toEqual([]);
  });
});

describe("P4-2 HTTP routes", () => {
  const TOKEN = "test-token";
  const make = (extra: Record<string, unknown> = {}) =>
    createApp({ token: TOKEN, version: "test", printers: new Map(), db: openDb(":memory:"), ...extra });

  const call = async (app: ReturnType<typeof createApp>, method: string, path: string, body?: unknown, headers: Record<string, string> = {}) => {
    const res = await app.request(`/api/v1${path}`, {
      method,
      headers: { authorization: `Bearer ${TOKEN}`, ...(body === undefined ? {} : { "content-type": "application/json" }), ...headers },
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    return { status: res.status, body: (await res.json()) as Record<string, unknown>, headers: res.headers };
  };

  it("runs a clustered print job end to end through HTTP APIs", async () => {
    const app = make();
    const hb = await call(app, "POST", "/cluster/nodes/heartbeat", { id: "node-a", version: "0.0.93", role: "worker" });
    expect(hb.status).toBe(200);
    const enq = await call(app, "POST", "/cluster/queue", { printerId: "p1", payload: "^XA^XZ" });
    expect(enq.status).toBe(200);
    const jobId = (enq.body.job as { id: string }).id;
    const claim = await call(app, "POST", "/cluster/queue/claim", { nodeId: "node-a" });
    expect((claim.body.job as { id: string }).id).toBe(jobId);
    const done = await call(app, "POST", `/cluster/queue/${jobId}/complete`, { nodeId: "node-a", ok: true, result: { bytes: 7 } });
    expect((done.body.job as { status: string }).status).toBe("sent");
    const status = await call(app, "GET", "/cluster/status");
    expect((status.body as { nodesOnline: number }).nodesOnline).toBe(1);
    expect((status.body.queue as { sent: number }).sent).toBe(1);
  });

  it("exposes metrics, prometheus text, dashboard, logs export and alert lifecycle", async () => {
    const app = make();
    const metrics = await call(app, "GET", "/cluster/metrics");
    expect(metrics.status).toBe(200);
    expect((metrics.body as { version: string }).version).toBe("test");
    const prom = await app.request("/api/v1/cluster/metrics/prometheus", { headers: { authorization: `Bearer ${TOKEN}` } });
    expect(prom.status).toBe(200);
    expect(await prom.text()).toContain("lwlabel_http_requests_total");
    const dash = await call(app, "GET", "/cluster/dashboard");
    expect(dash.status).toBe(200);

    const rule = await call(app, "POST", "/cluster/alerts/rules", { name: "Dead", metric: "queue_dead", operator: "gt", threshold: 5, windowSec: 60 });
    expect(rule.status).toBe(200);
    const ruleId = (rule.body.rule as { id: string }).id;
    const patched = await call(app, "PATCH", `/cluster/alerts/rules/${ruleId}`, { threshold: 2 });
    expect((patched.body.rule as { threshold: number }).threshold).toBe(2);
    const evaluated = await call(app, "POST", "/cluster/alerts/evaluate", {});
    expect((evaluated.body as { fired: unknown[] }).fired).toHaveLength(0);
    const logs = await app.request("/api/v1/cluster/logs/export?format=csv", { headers: { authorization: `Bearer ${TOKEN}` } });
    expect(logs.status).toBe(200);
    expect(await logs.text()).toContain("action");
    const del = await call(app, "DELETE", `/cluster/alerts/rules/${ruleId}`);
    expect(del.status).toBe(200);
  });

  it("creates, lists and restores backups through the API and keeps a safety copy", async () => {
    const dir = mkdtempSync(join(tmpdir(), "lwlabel-route-backup-"));
    try {
      const app = make({ backupDir: dir });
      await call(app, "POST", "/cluster/queue", { printerId: "p1", payload: "v1" });
      const created = await call(app, "POST", "/backup");
      expect(created.status).toBe(200);
      const filename = (created.body.file as { filename: string }).filename;
      const files = await call(app, "GET", "/backup/files");
      expect((files.body.files as unknown[]).length).toBe(1);
      await call(app, "POST", "/cluster/queue", { printerId: "p1", payload: "v2" });
      const restored = await call(app, "POST", "/backup/restore", { filename });
      expect(restored.status).toBe(200);
      expect((restored.body.safetyBackup as string)).toMatch(/^lwlabel-backup-/);
      const jobs = await call(app, "GET", "/cluster/queue");
      expect((jobs.body.jobs as { payload: string }[]).map((j) => j.payload)).toEqual(["v1"]);
      const exported = await app.request("/api/v1/backup/export", { headers: { authorization: `Bearer ${TOKEN}` } });
      expect(exported.status).toBe(200);
      expect((await exported.json() as { format: string }).format).toBe("lwlabel-backup");
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("partitions cluster state by tenant header and can require the header", async () => {
    const app = make({ requireTenant: true });
    const missing = await call(app, "GET", "/cluster/status");
    expect(missing.status).toBe(400);
    const invalid = await call(app, "GET", "/cluster/status", undefined, { "x-lwlabel-tenant": "bad tenant!" });
    expect(invalid.status).toBe(400);
    const ok = await call(app, "GET", "/cluster/status", undefined, { "x-lwlabel-tenant": "site-a" });
    expect(ok.status).toBe(200);
    await call(app, "POST", "/cluster/queue", { printerId: "p1", payload: "a" }, { "x-lwlabel-tenant": "site-a" });
    const other = await call(app, "GET", "/cluster/queue", undefined, { "x-lwlabel-tenant": "site-b" });
    expect((other.body.jobs as unknown[]).length).toBe(0);
    const same = await call(app, "GET", "/cluster/queue", undefined, { "x-lwlabel-tenant": "site-a" });
    expect((same.body.jobs as unknown[]).length).toBe(1);
    const tenant = await call(app, "POST", "/cluster/tenants", { tenantId: "site-b", name: "Site B" }, { "x-lwlabel-tenant": "site-b" });
    expect(tenant.status).toBe(200);
  });

  it("syncs templates to an edge site, caches them offline and reports conflicts", async () => {
    const app = make();
    const pull0 = await call(app, "GET", "/cluster/sync/pull?siteId=edge-1");
    expect(pull0.status).toBe(200);
    expect((pull0.body.items as unknown[]).length).toBe(0);
    const push = await call(app, "POST", "/cluster/sync/push", {
      siteId: "edge-1",
      items: [templateItem(1, "Synced label")],
    });
    expect((push.body.applied as string[])).toEqual(["tpl-1"]);
    const pull = await call(app, "GET", "/cluster/sync/pull?siteId=edge-1");
    expect((pull.body.items as { payload: { template: { name: string } } }[])[0]!.payload.template.name).toBe("Synced label");
    const cache = await call(app, "GET", "/cluster/sync/offline-cache?siteId=edge-1");
    expect((cache.body.items as unknown[]).length).toBe(1);
    const sites = await call(app, "GET", "/cluster/sync/status");
    expect((sites.body.sites as { siteId: string }[])[0]!.siteId).toBe("edge-1");
  });

  it("enforces permissions (read-only token cannot mutate cluster queue)", async () => {
    const app = make({ readonlyToken: "ro-token" });
    const res = await app.request("/api/v1/cluster/queue", {
      method: "POST",
      headers: { authorization: "Bearer ro-token", "content-type": "application/json" },
      body: JSON.stringify({ printerId: "p1", payload: "x" }),
    });
    expect(res.status).toBe(403);
    const read = await app.request("/api/v1/cluster/status", { headers: { authorization: "Bearer ro-token" } });
    expect(read.status).toBe(200);
  });
});