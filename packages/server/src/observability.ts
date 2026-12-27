import { randomUUID } from "node:crypto";
import type { Db } from "./db.js";
import { listNodes, queueStats, validTenant } from "./cluster.js";

// ── Process metrics (counters live in memory, gauges come from SQLite) ───────

export interface MetricsRegistry {
  startedAt: string;
  httpTotal: number;
  httpErrors: number;
  httpByStatus: Record<string, number>;
  httpDurationMsSum: number;
  httpByRoute: Record<string, { count: number; errors: number; durationMs: number }>;
  alertEvaluations: number;
  webhooksSent: number;
  webhooksFailed: number;
}

export function createMetricsRegistry(): MetricsRegistry {
  return {
    startedAt: new Date().toISOString(),
    httpTotal: 0,
    httpErrors: 0,
    httpByStatus: {},
    httpDurationMsSum: 0,
    httpByRoute: {},
    alertEvaluations: 0,
    webhooksSent: 0,
    webhooksFailed: 0,
  };
}

export function recordHttp(reg: MetricsRegistry, status: number, durationMs: number, route: string): void {
  reg.httpTotal++;
  if (status >= 500) reg.httpErrors++;
  const key = String(status);
  reg.httpByStatus[key] = (reg.httpByStatus[key] ?? 0) + 1;
  reg.httpDurationMsSum += durationMs;
  const bucket = (reg.httpByRoute[route] ??= { count: 0, errors: 0, durationMs: 0 });
  bucket.count++;
  bucket.durationMs += durationMs;
  if (status >= 500) bucket.errors++;
}

export function jsonMetrics(reg: MetricsRegistry, db: Db, version: string) {
  const print = printJobStats(db);
  const queue = queueStats(db);
  const nodes = listNodes(db);
  const openAlerts = (db.prepare("SELECT COUNT(*) AS n FROM alert_events WHERE acknowledged = 0").get() as { n: number }).n;
  return {
    version,
    uptimeSec: Math.round((Date.now() - Date.parse(reg.startedAt)) / 1000),
    startedAt: reg.startedAt,
    http: {
      total: reg.httpTotal,
      errors5xx: reg.httpErrors,
      byStatus: reg.httpByStatus,
      durationMsSum: reg.httpDurationMsSum,
      byRoute: reg.httpByRoute,
    },
    printJobs: print,
    clusterQueue: queue,
    nodes: { total: nodes.length, online: nodes.filter((n) => n.alive).length },
    alertsOpen: openAlerts,
    alertEvaluations: reg.alertEvaluations,
    webhooks: { sent: reg.webhooksSent, failed: reg.webhooksFailed },
  };
}

export function printJobStats(db: Db, windowSec = 3600) {
  const since = new Date(Date.now() - windowSec * 1000).toISOString();
  const all = db.prepare("SELECT status, COUNT(*) AS n FROM print_jobs GROUP BY status").all() as { status: string; n: number }[];
  const window = db
    .prepare("SELECT status, COUNT(*) AS n FROM print_jobs WHERE created_at >= ? GROUP BY status")
    .all(since) as { status: string; n: number }[];
  const total = all.reduce((s, r) => s + r.n, 0);
  const failed = all.find((r) => r.status === "failed")?.n ?? 0;
  const windowTotal = window.reduce((s, r) => s + r.n, 0);
  const windowFailed = window.find((r) => r.status === "failed")?.n ?? 0;
  return {
    total,
    sent: all.find((r) => r.status === "sent")?.n ?? 0,
    failed,
    queued: all.find((r) => r.status === "queued")?.n ?? 0,
    failedRatePct: total > 0 ? Math.round((failed / total) * 10000) / 100 : 0,
    windowSec,
    windowTotal,
    windowFailed,
    windowFailedRatePct: windowTotal > 0 ? Math.round((windowFailed / windowTotal) * 10000) / 100 : 0,
  };
}

export function renderPrometheus(reg: MetricsRegistry, db: Db, version: string): string {
  const j = jsonMetrics(reg, db, version);
  const lines: string[] = [];
  const metric = (name: string, help: string, type: string, samples: [string, number, Record<string, string>?][]) => {
    lines.push(`# HELP ${name} ${help}`, `# TYPE ${name} ${type}`);
    for (const [suffix, value, labels] of samples) {
      const labelText = labels
        ? `{${Object.entries(labels)
            .map(([k, v]) => `${k}="${String(v).replaceAll("\\", "\\\\").replaceAll('"', '\\"')}"`)
            .join(",")}}`
        : "";
      lines.push(`${name}${suffix}${labelText} ${value}`);
    }
  };
  metric("lwlabel_build_info", "Build information", "gauge", [["", 1, { version }]]);
  metric("lwlabel_uptime_seconds", "Process uptime in seconds", "gauge", [["", j.uptimeSec]]);
  metric("lwlabel_http_requests_total", "HTTP requests by status", "counter", [
    ...Object.entries(j.http.byStatus).map(([status, n]): [string, number, Record<string, string>] => ["", n, { status }]),
    ...(Object.keys(j.http.byStatus).length ? [] : ([["", 0]] as [string, number, Record<string, string>?][])),
  ]);
  metric("lwlabel_http_requests_5xx_total", "HTTP 5xx responses", "counter", [["", j.http.errors5xx]]);
  metric("lwlabel_print_jobs_total", "Print jobs by status", "gauge", [
    ["", j.printJobs.sent, { status: "sent" }],
    ["", j.printJobs.failed, { status: "failed" }],
    ["", j.printJobs.queued, { status: "queued" }],
  ]);
  metric("lwlabel_print_failed_rate_pct", "All-time print failure percentage", "gauge", [["", j.printJobs.failedRatePct]]);
  metric("lwlabel_cluster_queue_depth", "Cluster queue depth by status", "gauge", [
    ["", j.clusterQueue.pending, { status: "pending" }],
    ["", j.clusterQueue.claimed, { status: "claimed" }],
    ["", j.clusterQueue.sent, { status: "sent" }],
    ["", j.clusterQueue.failed, { status: "failed" }],
    ["", j.clusterQueue.dead, { status: "dead" }],
  ]);
  metric("lwlabel_cluster_nodes", "Cluster nodes by liveness", "gauge", [
    ["", j.nodes.online, { state: "online" }],
    ["", j.nodes.total - j.nodes.online, { state: "offline" }],
  ]);
  metric("lwlabel_alert_events_open", "Unacknowledged alert events", "gauge", [["", j.alertsOpen]]);
  metric("lwlabel_alert_evaluations_total", "Alert rule evaluations", "counter", [["", j.alertEvaluations]]);
  metric("lwlabel_alert_webhooks_total", "Alert webhook deliveries", "counter", [
    ["", j.webhooks.sent, { result: "sent" }],
    ["", j.webhooks.failed, { result: "failed" }],
  ]);
  return `${lines.join("\n")}\n`;
}

// ── Alerts ────────────────────────────────────────────────────────────────────

export type AlertOperator = "gt" | "gte" | "lt" | "lte";
export type AlertSeverity = "info" | "warning" | "critical";

export const ALERT_METRICS = [
  "queue_backlog",
  "queue_dead",
  "print_failed_rate",
  "print_failed_count",
  "node_offline",
  "alert_open",
] as const;
export type AlertMetric = (typeof ALERT_METRICS)[number];

export interface AlertRule {
  id: string;
  tenantId: string;
  name: string;
  metric: AlertMetric;
  operator: AlertOperator;
  threshold: number;
  windowSec: number;
  severity: AlertSeverity;
  enabled: boolean;
  webhookUrl: string | null;
  lastFiredAt: string | null;
  createdAt: string;
}

export interface AlertEvent {
  id: number;
  tenantId: string;
  ruleId: string;
  ts: string;
  severity: AlertSeverity;
  metric: string;
  value: number;
  threshold: number;
  message: string;
  acknowledged: boolean;
  ackBy: string | null;
  ackAt: string | null;
  webhookStatus: string | null;
}

interface RuleRow {
  id: string;
  tenant_id: string;
  name: string;
  metric: string;
  operator: string;
  threshold: number;
  window_sec: number;
  severity: string;
  enabled: number;
  webhook_url: string | null;
  last_fired_at: string | null;
  created_at: string;
}

interface EventRow {
  id: number;
  tenant_id: string;
  rule_id: string;
  ts: string;
  severity: string;
  metric: string;
  value: number;
  threshold: number;
  message: string;
  acknowledged: number;
  ack_by: string | null;
  ack_at: string | null;
  webhook_status: string | null;
}

const asRule = (r: RuleRow): AlertRule => ({
  id: r.id,
  tenantId: r.tenant_id,
  name: r.name,
  metric: r.metric as AlertMetric,
  operator: r.operator as AlertOperator,
  threshold: r.threshold,
  windowSec: r.window_sec,
  severity: r.severity as AlertSeverity,
  enabled: r.enabled === 1,
  webhookUrl: r.webhook_url,
  lastFiredAt: r.last_fired_at,
  createdAt: r.created_at,
});

const asEvent = (r: EventRow): AlertEvent => ({
  id: r.id,
  tenantId: r.tenant_id,
  ruleId: r.rule_id,
  ts: r.ts,
  severity: r.severity as AlertSeverity,
  metric: r.metric,
  value: r.value,
  threshold: r.threshold,
  message: r.message,
  acknowledged: r.acknowledged === 1,
  ackBy: r.ack_by,
  ackAt: r.ack_at,
  webhookStatus: r.webhook_status,
});

export interface CreateAlertRuleInput {
  tenantId?: string;
  name: string;
  metric: string;
  operator: string;
  threshold: number;
  windowSec?: number;
  severity?: string;
  enabled?: boolean;
  webhookUrl?: string | null;
}

export function createAlertRule(db: Db, input: CreateAlertRuleInput): AlertRule {
  const tenant = validTenant(input.tenantId);
  if (!input.name.trim()) throw new Error("alert rule name is required");
  if (!(ALERT_METRICS as readonly string[]).includes(input.metric)) throw new Error(`unknown alert metric: ${input.metric}`);
  if (!["gt", "gte", "lt", "lte"].includes(input.operator)) throw new Error("operator must be gt|gte|lt|lte");
  if (!["info", "warning", "critical"].includes(input.severity ?? "warning")) throw new Error("severity must be info|warning|critical");
  if (!Number.isFinite(input.threshold)) throw new Error("threshold must be a finite number");
  if (input.webhookUrl && !/^https?:\/\//i.test(input.webhookUrl)) throw new Error("webhookUrl must start with http:// or https://");
  const id = randomUUID();
  db.prepare(
    `INSERT INTO alert_rules (id, tenant_id, name, metric, operator, threshold, window_sec, severity, enabled, webhook_url, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  ).run(
    id,
    tenant,
    input.name.trim(),
    input.metric,
    input.operator,
    input.threshold,
    Math.max(1, Math.trunc(input.windowSec ?? 300)),
    input.severity ?? "warning",
    input.enabled === false ? 0 : 1,
    input.webhookUrl?.trim() || null,
    new Date().toISOString(),
  );
  const saved = getAlertRule(db, id);
  if (!saved) throw new Error("failed to load alert rule after create");
  return saved;
}

export function getAlertRule(db: Db, id: string): AlertRule | null {
  const row = db.prepare("SELECT * FROM alert_rules WHERE id = ?").get(id) as RuleRow | undefined;
  return row ? asRule(row) : null;
}

export function listAlertRules(db: Db, tenantId?: string): AlertRule[] {
  const rows = (
    tenantId
      ? db.prepare("SELECT * FROM alert_rules WHERE tenant_id = ? ORDER BY created_at DESC").all(validTenant(tenantId))
      : db.prepare("SELECT * FROM alert_rules ORDER BY created_at DESC").all()
  ) as unknown as RuleRow[];
  return rows.map(asRule);
}

export function updateAlertRule(db: Db, id: string, patch: Partial<CreateAlertRuleInput>): AlertRule | null {
  const current = getAlertRule(db, id);
  if (!current) return null;
  if (patch.metric !== undefined && !(ALERT_METRICS as readonly string[]).includes(patch.metric)) throw new Error(`unknown alert metric: ${patch.metric}`);
  if (patch.operator !== undefined && !["gt", "gte", "lt", "lte"].includes(patch.operator)) throw new Error("operator must be gt|gte|lt|lte");
  if (patch.severity !== undefined && !["info", "warning", "critical"].includes(patch.severity)) throw new Error("severity must be info|warning|critical");
  if (patch.webhookUrl && !/^https?:\/\//i.test(patch.webhookUrl)) throw new Error("webhookUrl must start with http:// or https://");
  db.prepare(
    `UPDATE alert_rules SET name = ?, metric = ?, operator = ?, threshold = ?, window_sec = ?, severity = ?, enabled = ?, webhook_url = ? WHERE id = ?`,
  ).run(
    patch.name?.trim() || current.name,
    patch.metric ?? current.metric,
    patch.operator ?? current.operator,
    patch.threshold ?? current.threshold,
    Math.max(1, Math.trunc(patch.windowSec ?? current.windowSec)),
    patch.severity ?? current.severity,
    patch.enabled === undefined ? (current.enabled ? 1 : 0) : patch.enabled ? 1 : 0,
    patch.webhookUrl === undefined ? current.webhookUrl : patch.webhookUrl?.trim() || null,
    id,
  );
  return getAlertRule(db, id);
}

export function deleteAlertRule(db: Db, id: string): boolean {
  const res = db.prepare("DELETE FROM alert_rules WHERE id = ?").run(id);
  return Number(res.changes) > 0;
}

export function listAlertEvents(
  db: Db,
  options: { tenantId?: string; openOnly?: boolean; limit?: number } = {},
): AlertEvent[] {
  const clauses: string[] = [];
  const params: (string | number)[] = [];
  if (options.tenantId) {
    clauses.push("tenant_id = ?");
    params.push(validTenant(options.tenantId));
  }
  if (options.openOnly) clauses.push("acknowledged = 0");
  params.push(Math.max(1, Math.min(500, Math.trunc(options.limit ?? 100))));
  const rows = db
    .prepare(`SELECT * FROM alert_events ${clauses.length ? `WHERE ${clauses.join(" AND ")}` : ""} ORDER BY id DESC LIMIT ?`)
    .all(...params) as unknown as EventRow[];
  return rows.map(asEvent);
}

export function acknowledgeAlertEvent(db: Db, id: number, actor: string, now = new Date().toISOString()): AlertEvent | null {
  const row = db.prepare("SELECT * FROM alert_events WHERE id = ?").get(id) as EventRow | undefined;
  if (!row) return null;
  db.prepare("UPDATE alert_events SET acknowledged = 1, ack_by = ?, ack_at = ? WHERE id = ?").run(actor, now, id);
  return asEvent(db.prepare("SELECT * FROM alert_events WHERE id = ?").get(id) as unknown as EventRow);
}

/** Compute the current value of a named alert metric. */
export function computeAlertMetric(db: Db, metric: AlertMetric, windowSec: number, nowMs = Date.now()): number {
  const since = new Date(nowMs - Math.max(1, windowSec) * 1000).toISOString();
  switch (metric) {
    case "queue_backlog": {
      const s = queueStats(db);
      return s.pending + s.claimed;
    }
    case "queue_dead":
      return queueStats(db).dead;
    case "print_failed_rate": {
      const rows = (
        db.prepare("SELECT status, COUNT(*) AS n FROM print_jobs WHERE created_at >= ? GROUP BY status").all(since) as {
          status: string;
          n: number;
        }[]
      );
      const total = rows.reduce((s, r) => s + r.n, 0);
      if (total === 0) return 0;
      const failed = rows.find((r) => r.status === "failed")?.n ?? 0;
      return Math.round((failed / total) * 10000) / 100;
    }
    case "print_failed_count": {
      const row = db.prepare("SELECT COUNT(*) AS n FROM print_jobs WHERE status = 'failed' AND created_at >= ?").get(since) as {
        n: number;
      };
      return row.n;
    }
    case "node_offline": {
      const nowIso = new Date(nowMs).toISOString();
      const nodes = listNodes(db, nowIso);
      return nodes.filter((n) => !n.alive).length;
    }
    case "alert_open": {
      const row = db.prepare("SELECT COUNT(*) AS n FROM alert_events WHERE acknowledged = 0").get() as { n: number };
      return row.n;
    }
  }
}

function compare(value: number, op: AlertOperator, threshold: number): boolean {
  switch (op) {
    case "gt":
      return value > threshold;
    case "gte":
      return value >= threshold;
    case "lt":
      return value < threshold;
    case "lte":
      return value <= threshold;
  }
}

export interface WebhookResult {
  ok: boolean;
  status?: number;
  error?: string;
}
export type WebhookSender = (url: string, payload: unknown) => Promise<WebhookResult>;

export async function fetchWebhookSender(url: string, payload: unknown): Promise<WebhookResult> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 5000);
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", "user-agent": "lwlabel-alerts/1" },
      body: JSON.stringify(payload),
      signal: controller.signal,
    });
    return { ok: res.ok, status: res.status };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  } finally {
    clearTimeout(timer);
  }
}

export interface AlertEvaluationResult {
  evaluated: number;
  fired: AlertEvent[];
  webhooks: { eventId: number; url: string; ok: boolean; status?: number; error?: string }[];
}

export async function evaluateAlertRules(
  db: Db,
  options: { tenantId?: string; now?: string; sender?: WebhookSender; reg?: MetricsRegistry } = {},
): Promise<AlertEvaluationResult> {
  const now = options.now ?? new Date().toISOString();
  const nowMs = Date.parse(now);
  const rules = listAlertRules(db, options.tenantId).filter((r) => r.enabled);
  const sender = options.sender ?? fetchWebhookSender;
  const result: AlertEvaluationResult = { evaluated: rules.length, fired: [], webhooks: [] };
  if (options.reg) options.reg.alertEvaluations++;
  for (const rule of rules) {
    const value = computeAlertMetric(db, rule.metric, rule.windowSec, nowMs);
    if (!compare(value, rule.operator, rule.threshold)) continue;
    if (rule.lastFiredAt && nowMs - Date.parse(rule.lastFiredAt) < rule.windowSec * 1000) continue;
    const message = `${rule.name}: ${rule.metric}=${value} ${rule.operator} ${rule.threshold}`;
    const inserted = db
      .prepare(
        `INSERT INTO alert_events (tenant_id, rule_id, ts, severity, metric, value, threshold, message) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      )
      .run(rule.tenantId, rule.id, now, rule.severity, rule.metric, value, rule.threshold, message);
    const eventId = Number(inserted.lastInsertRowid);
    db.prepare("UPDATE alert_rules SET last_fired_at = ? WHERE id = ?").run(now, rule.id);
    let webhookStatus: string | null = null;
    if (rule.webhookUrl) {
      const payload = {
        source: "lwlabel",
        eventId,
        tenant: rule.tenantId,
        rule: { id: rule.id, name: rule.name, metric: rule.metric, operator: rule.operator, threshold: rule.threshold },
        severity: rule.severity,
        value,
        message,
        ts: now,
      };
      let res: WebhookResult;
      try {
        res = await sender(rule.webhookUrl, payload);
      } catch (error) {
        res = { ok: false, error: error instanceof Error ? error.message : String(error) };
      }
      webhookStatus = res.ok ? `sent:${res.status ?? 200}` : `failed:${res.error ?? res.status ?? "unknown"}`;
      if (options.reg) {
        if (res.ok) options.reg.webhooksSent++;
        else options.reg.webhooksFailed++;
      }
      result.webhooks.push({ eventId, url: rule.webhookUrl, ...res });
      db.prepare("UPDATE alert_events SET webhook_status = ? WHERE id = ?").run(webhookStatus, eventId);
    }
    const event = db.prepare("SELECT * FROM alert_events WHERE id = ?").get(eventId) as unknown as EventRow;
    result.fired.push(asEvent({ ...event, webhook_status: webhookStatus }));
  }
  return result;
}

// ── Dashboard, logs export ────────────────────────────────────────────────────

export function jobDashboard(db: Db, tenantId?: string) {
  const stats = printJobStats(db);
  const queue = queueStats(db, tenantId);
  const nodes = listNodes(db);
  const recentJobs = db
    .prepare("SELECT id, template_id, template_ver, printer_id, channel, copies, status, error, operator, created_at, finished_at FROM print_jobs ORDER BY created_at DESC LIMIT 20")
    .all()
    .map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: r.id as string,
        templateId: (r.template_id as string) ?? null,
        templateVersion: (r.template_ver as number) ?? null,
        printerId: r.printer_id as string,
        channel: r.channel as string,
        copies: r.copies as number,
        status: r.status as string,
        error: (r.error as string) ?? null,
        operator: (r.operator as string) ?? null,
        createdAt: r.created_at as string,
        finishedAt: (r.finished_at as string) ?? null,
      };
    });
  const recentClusterJobs = db
    .prepare("SELECT id, printer_id, status, attempts, max_attempts, owner, last_error, created_at, updated_at FROM cluster_queue ORDER BY created_at DESC LIMIT 20")
    .all()
    .map((row) => {
      const r = row as Record<string, unknown>;
      return {
        id: r.id as string,
        printerId: r.printer_id as string,
        status: r.status as string,
        attempts: r.attempts as number,
        maxAttempts: r.max_attempts as number,
        owner: (r.owner as string) ?? null,
        lastError: (r.last_error as string) ?? null,
        createdAt: r.created_at as string,
        updatedAt: r.updated_at as string,
      };
    });
  return {
    generatedAt: new Date().toISOString(),
    printJobs: stats,
    clusterQueue: queue,
    nodes: { total: nodes.length, online: nodes.filter((n) => n.alive).length, list: nodes },
    alerts: {
      open: listAlertEvents(db, { tenantId, openOnly: true, limit: 10 }),
    },
    recentJobs,
    recentClusterJobs,
  };
}

export interface LogExportEntry {
  ts: string;
  source: "audit" | "print" | "alert";
  level: "info" | "warn" | "error";
  actor: string | null;
  action: string;
  targetType: string | null;
  targetId: string | null;
  detail: string | null;
}

export function collectLogs(
  db: Db,
  options: { since?: string; limit?: number; tenantId?: string } = {},
): LogExportEntry[] {
  const limit = Math.max(1, Math.min(5000, Math.trunc(options.limit ?? 1000)));
  const since = options.since ?? "1970-01-01T00:00:00.000Z";
  const out: LogExportEntry[] = [];
  const auditRows = db
    .prepare("SELECT ts, actor, action, target_type, target_id, detail FROM audit_log WHERE ts >= ? ORDER BY ts DESC LIMIT ?")
    .all(since, limit) as { ts: string; actor: string; action: string; target_type: string; target_id: string | null; detail: string | null }[];
  for (const r of auditRows) {
    out.push({
      ts: r.ts,
      source: "audit",
      level: /(fail|error|denied|refus|reject|revoke|delete)/i.test(r.action) ? "warn" : "info",
      actor: r.actor,
      action: r.action,
      targetType: r.target_type,
      targetId: r.target_id,
      detail: r.detail,
    });
  }
  const jobRows = db
    .prepare("SELECT id, created_at, finished_at, printer_id, status, error, operator, template_id FROM print_jobs WHERE created_at >= ? ORDER BY created_at DESC LIMIT ?")
    .all(since, limit) as { id: string; created_at: string; finished_at: string | null; printer_id: string; status: string; error: string | null; operator: string | null; template_id: string | null }[];
  for (const r of jobRows) {
    out.push({
      ts: r.finished_at ?? r.created_at,
      source: "print",
      level: r.status === "failed" ? "error" : "info",
      actor: r.operator,
      action: `print.${r.status}`,
      targetType: "printer",
      targetId: r.printer_id,
      detail: `job=${r.id} template=${r.template_id ?? "-"}${r.error ? ` error=${r.error}` : ""}`,
    });
  }
  const alertRows = listAlertEvents(db, { tenantId: options.tenantId, limit });
  for (const e of alertRows) {
    if (e.ts < since) continue;
    out.push({
      ts: e.ts,
      source: "alert",
      level: e.severity === "critical" ? "error" : e.severity === "warning" ? "warn" : "info",
      actor: "system",
      action: "alert.fired",
      targetType: "alert_rule",
      targetId: e.ruleId,
      detail: e.message,
    });
  }
  return out.sort((a, b) => b.ts.localeCompare(a.ts)).slice(0, limit);
}

const csvCell = (value: unknown): string => {
  const s = value === null || value === undefined ? "" : String(value);
  return /[",\n\r]/.test(s) ? `"${s.replaceAll('"', '""')}"` : s;
};

export function logsToCsv(entries: LogExportEntry[]): string {
  const header = ["ts", "source", "level", "actor", "action", "targetType", "targetId", "detail"];
  const lines = [header.join(",")];
  for (const e of entries) lines.push(header.map((k) => csvCell(e[k as keyof LogExportEntry])).join(","));
  return `${lines.join("\n")}\n`;
}