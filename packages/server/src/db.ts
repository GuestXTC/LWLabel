import { mkdirSync } from "node:fs";
import { dirname } from "node:path";
import { DatabaseSync } from "node:sqlite";

/** One applied-once schema step, run in order inside a transaction. */
interface Migration {
  readonly version: number;
  readonly sql: string;
}

/**
 * The library and print-log schema. Inline rather than a .sql sibling because the
 * SEA build ships one file and cannot read next to it.
 */
const migrations: readonly Migration[] = [
  {
    version: 1,
    sql: `
CREATE TABLE templates (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  folder        TEXT NOT NULL DEFAULT '/',
  width_mm      REAL NOT NULL,
  height_mm     REAL NOT NULL,
  dpi           INTEGER NOT NULL DEFAULT 203,
  status        TEXT NOT NULL DEFAULT 'draft',
  current_ver   INTEGER NOT NULL DEFAULT 1,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL
);
CREATE INDEX templates_folder ON templates (folder);

CREATE TABLE template_versions (
  id            TEXT PRIMARY KEY,
  template_id   TEXT NOT NULL REFERENCES templates (id) ON DELETE CASCADE,
  version       INTEGER NOT NULL,
  design_json   TEXT NOT NULL,
  note          TEXT,
  author        TEXT,
  sha256        TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  UNIQUE (template_id, version)
);
CREATE INDEX template_versions_template ON template_versions (template_id, version);

CREATE TABLE print_jobs (
  id            TEXT PRIMARY KEY,
  template_id   TEXT,
  template_ver  INTEGER,
  printer_id    TEXT NOT NULL,
  channel       TEXT NOT NULL,
  payload       TEXT NOT NULL,
  data_snapshot TEXT,
  copies        INTEGER NOT NULL DEFAULT 1,
  status        TEXT NOT NULL,
  error         TEXT,
  operator      TEXT,
  reprint_of    TEXT,
  created_at    TEXT NOT NULL,
  finished_at   TEXT
);
CREATE INDEX print_jobs_created ON print_jobs (created_at);
CREATE INDEX print_jobs_printer ON print_jobs (printer_id, status);

CREATE TABLE printers_cfg (
  id            TEXT PRIMARY KEY,
  name          TEXT NOT NULL,
  profile_id    TEXT,
  channel       TEXT NOT NULL DEFAULT 'auto',
  host          TEXT,
  port          INTEGER DEFAULT 9100,
  driver_name   TEXT,
  created_at    TEXT NOT NULL
);
`,
  },
  {
    version: 2,
    sql: `
ALTER TABLE templates ADD COLUMN variant_group TEXT;
ALTER TABLE templates ADD COLUMN variant_label TEXT;
CREATE INDEX templates_variant_group ON templates (variant_group);
`,
  },
  {
    version: 3,
    sql: `
CREATE TABLE audit_log (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          TEXT NOT NULL,
  role        TEXT NOT NULL,
  actor       TEXT NOT NULL,
  action      TEXT NOT NULL,
  target_type TEXT NOT NULL,
  target_id   TEXT,
  detail      TEXT
);
CREATE INDEX audit_log_ts ON audit_log (ts);
CREATE INDEX audit_log_action ON audit_log (action);
`,
  },
  {
    version: 4,
    sql: `
CREATE TABLE template_comments (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  template_id TEXT NOT NULL REFERENCES templates (id) ON DELETE CASCADE,
  version     INTEGER,
  author      TEXT NOT NULL,
  body        TEXT NOT NULL,
  resolved    INTEGER NOT NULL DEFAULT 0,
  created_at  TEXT NOT NULL
);
CREATE INDEX template_comments_template ON template_comments (template_id, id);
`,
  },
  {
    version: 5,
    sql: `
CREATE TABLE api_tokens (
  id           TEXT PRIMARY KEY,
  name         TEXT NOT NULL,
  role         TEXT NOT NULL,
  scopes       TEXT NOT NULL,
  token_hash   TEXT NOT NULL UNIQUE,
  prefix       TEXT NOT NULL,
  expires_at   TEXT,
  revoked_at   TEXT,
  last_used_at TEXT,
  created_at   TEXT NOT NULL,
  created_by   TEXT NOT NULL
);
CREATE INDEX api_tokens_hash ON api_tokens (token_hash);

CREATE TABLE template_locks (
  template_id TEXT PRIMARY KEY REFERENCES templates (id) ON DELETE CASCADE,
  holder      TEXT NOT NULL,
  note        TEXT,
  created_at  TEXT NOT NULL
);

CREATE TABLE template_reviews (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  template_id TEXT NOT NULL REFERENCES templates (id) ON DELETE CASCADE,
  version     INTEGER NOT NULL,
  action      TEXT NOT NULL,
  actor       TEXT NOT NULL,
  role        TEXT NOT NULL,
  note        TEXT,
  created_at  TEXT NOT NULL
);
CREATE INDEX template_reviews_template ON template_reviews (template_id, id);

CREATE TABLE template_environments (
  template_id TEXT NOT NULL REFERENCES templates (id) ON DELETE CASCADE,
  env         TEXT NOT NULL,
  version     INTEGER NOT NULL,
  promoted_by TEXT NOT NULL,
  promoted_at TEXT NOT NULL,
  PRIMARY KEY (template_id, env)
);

CREATE TABLE acl_rules (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  resource_type TEXT NOT NULL,
  resource_id   TEXT NOT NULL,
  principal     TEXT NOT NULL,
  permission    TEXT NOT NULL,
  created_at    TEXT NOT NULL,
  UNIQUE (resource_type, resource_id, principal, permission)
);
CREATE INDEX acl_rules_resource ON acl_rules (resource_type, resource_id);

CREATE TABLE governance_notifications (
  id          INTEGER PRIMARY KEY AUTOINCREMENT,
  ts          TEXT NOT NULL,
  actor       TEXT NOT NULL,
  role        TEXT NOT NULL,
  event       TEXT NOT NULL,
  template_id TEXT,
  version     INTEGER,
  detail      TEXT NOT NULL
);
CREATE INDEX governance_notifications_template ON governance_notifications (template_id, id);
`,
  },
  {
    version: 6,
    sql: `
ALTER TABLE audit_log ADD COLUMN prev_hash TEXT;
ALTER TABLE audit_log ADD COLUMN hash TEXT;

CREATE TRIGGER audit_log_no_update
BEFORE UPDATE ON audit_log
BEGIN
  SELECT RAISE(ABORT, 'audit_log is append-only');
END;

CREATE TABLE electronic_signatures (
  id             INTEGER PRIMARY KEY AUTOINCREMENT,
  ts             TEXT NOT NULL,
  actor          TEXT NOT NULL,
  role           TEXT NOT NULL,
  meaning        TEXT NOT NULL,
  reason         TEXT NOT NULL,
  target_type    TEXT NOT NULL,
  target_id      TEXT NOT NULL,
  target_hash    TEXT NOT NULL,
  signature_hash TEXT NOT NULL,
  token_id       TEXT
);
CREATE INDEX electronic_signatures_target ON electronic_signatures (target_type, target_id, id);
CREATE INDEX electronic_signatures_ts ON electronic_signatures (ts);

CREATE TABLE retention_settings (
  id             INTEGER PRIMARY KEY CHECK (id = 1),
  audit_days     INTEGER NOT NULL,
  print_days     INTEGER NOT NULL,
  signature_days INTEGER NOT NULL,
  updated_at     TEXT NOT NULL,
  updated_by     TEXT NOT NULL
);

CREATE TABLE retention_state (
  id                 INTEGER PRIMARY KEY CHECK (id = 1),
  audit_anchor_hash  TEXT,
  last_applied_at    TEXT
);

ALTER TABLE print_jobs ADD COLUMN payload_hash TEXT;
CREATE INDEX print_jobs_template ON print_jobs (template_id, created_at);
`,
  },
  {
    version: 7,
    sql: `
CREATE TABLE packaging_links (
  id           INTEGER PRIMARY KEY AUTOINCREMENT,
  parent_code  TEXT NOT NULL,
  child_code   TEXT NOT NULL UNIQUE,
  parent_level TEXT,
  child_level  TEXT,
  gtin         TEXT,
  lot          TEXT,
  expiry       TEXT,
  created_at   TEXT NOT NULL,
  created_by   TEXT NOT NULL,
  updated_at   TEXT NOT NULL
);
CREATE INDEX packaging_links_parent ON packaging_links (parent_code, id);
CREATE INDEX packaging_links_created ON packaging_links (created_at);
`,
  },
  {
    version: 8,
    sql: `
CREATE TABLE auth_sessions (
  id           TEXT PRIMARY KEY,
  token_hash   TEXT NOT NULL UNIQUE,
  actor        TEXT NOT NULL,
  role         TEXT NOT NULL,
  provider     TEXT NOT NULL,
  subject      TEXT,
  groups_json  TEXT NOT NULL DEFAULT '[]',
  created_at   TEXT NOT NULL,
  expires_at   TEXT NOT NULL,
  revoked_at   TEXT,
  last_seen_at TEXT
);
CREATE INDEX auth_sessions_expires ON auth_sessions (expires_at);
CREATE INDEX auth_sessions_actor ON auth_sessions (actor);
`,
  },
  {
    version: 9,
    sql: `
CREATE TABLE cluster_nodes (
  id             TEXT PRIMARY KEY,
  name           TEXT,
  base_url       TEXT,
  role           TEXT NOT NULL DEFAULT 'worker',
  status         TEXT NOT NULL DEFAULT 'online',
  version        TEXT,
  last_heartbeat TEXT NOT NULL,
  lease_until    TEXT,
  metadata       TEXT
);
CREATE INDEX cluster_nodes_lease ON cluster_nodes (lease_until);

CREATE TABLE cluster_queue (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL DEFAULT 'default',
  printer_id    TEXT NOT NULL,
  channel       TEXT NOT NULL DEFAULT 'raw',
  payload       TEXT NOT NULL,
  payload_hash  TEXT NOT NULL,
  copies        INTEGER NOT NULL DEFAULT 1,
  template_id   TEXT,
  template_ver  INTEGER,
  operator      TEXT,
  status        TEXT NOT NULL DEFAULT 'pending',
  attempts      INTEGER NOT NULL DEFAULT 0,
  max_attempts  INTEGER NOT NULL DEFAULT 3,
  owner         TEXT,
  lease_until   TEXT,
  available_at  TEXT NOT NULL,
  last_error    TEXT,
  result        TEXT,
  created_at    TEXT NOT NULL,
  updated_at    TEXT NOT NULL,
  finished_at   TEXT
);
CREATE INDEX cluster_queue_ready ON cluster_queue (status, available_at, created_at);
CREATE INDEX cluster_queue_tenant ON cluster_queue (tenant_id, status, created_at);

CREATE TABLE cluster_leases (
  name       TEXT PRIMARY KEY,
  owner      TEXT NOT NULL,
  expires_at TEXT NOT NULL,
  updated_at TEXT NOT NULL
);

CREATE TABLE site_sync_state (
  tenant_id     TEXT NOT NULL DEFAULT 'default',
  site_id       TEXT NOT NULL,
  resource_type TEXT NOT NULL,
  resource_id   TEXT NOT NULL,
  version       INTEGER NOT NULL DEFAULT 0,
  sha256        TEXT NOT NULL,
  payload       TEXT NOT NULL,
  deleted       INTEGER NOT NULL DEFAULT 0,
  updated_at    TEXT NOT NULL,
  PRIMARY KEY (tenant_id, site_id, resource_type, resource_id)
);
CREATE INDEX site_sync_site ON site_sync_state (tenant_id, site_id, updated_at);

CREATE TABLE alert_rules (
  id            TEXT PRIMARY KEY,
  tenant_id     TEXT NOT NULL DEFAULT 'default',
  name          TEXT NOT NULL,
  metric        TEXT NOT NULL,
  operator      TEXT NOT NULL,
  threshold     REAL NOT NULL,
  window_sec    INTEGER NOT NULL DEFAULT 300,
  severity      TEXT NOT NULL DEFAULT 'warning',
  enabled       INTEGER NOT NULL DEFAULT 1,
  webhook_url   TEXT,
  last_fired_at TEXT,
  created_at    TEXT NOT NULL
);
CREATE INDEX alert_rules_tenant ON alert_rules (tenant_id, enabled);

CREATE TABLE alert_events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id     TEXT NOT NULL DEFAULT 'default',
  rule_id       TEXT NOT NULL,
  ts            TEXT NOT NULL,
  severity      TEXT NOT NULL,
  metric        TEXT NOT NULL,
  value         REAL NOT NULL,
  threshold     REAL NOT NULL,
  message       TEXT NOT NULL,
  acknowledged  INTEGER NOT NULL DEFAULT 0,
  ack_by        TEXT,
  ack_at        TEXT,
  webhook_status TEXT
);
CREATE INDEX alert_events_tenant ON alert_events (tenant_id, id);
CREATE INDEX alert_events_open ON alert_events (tenant_id, acknowledged, id);

CREATE TABLE tenant_settings (
  tenant_id  TEXT PRIMARY KEY,
  name       TEXT,
  enabled    INTEGER NOT NULL DEFAULT 1,
  created_at TEXT NOT NULL
);
`,
  },
  {
    version: 10,
    sql: `
CREATE TABLE device_rules (
  id             TEXT PRIMARY KEY,
  tenant_id      TEXT NOT NULL DEFAULT 'default',
  name           TEXT NOT NULL,
  device_id      TEXT NOT NULL DEFAULT '*',
  protocol       TEXT NOT NULL DEFAULT '*',
  condition_json TEXT NOT NULL,
  template_id    TEXT NOT NULL,
  printer_id     TEXT NOT NULL,
  copies         INTEGER NOT NULL DEFAULT 1,
  mapping_json   TEXT,
  enabled        INTEGER NOT NULL DEFAULT 1,
  created_at     TEXT NOT NULL,
  updated_at     TEXT NOT NULL
);
CREATE INDEX device_rules_match ON device_rules (tenant_id, enabled, device_id, protocol);

CREATE TABLE device_events (
  id            INTEGER PRIMARY KEY AUTOINCREMENT,
  tenant_id     TEXT NOT NULL DEFAULT 'default',
  device_id     TEXT NOT NULL,
  protocol      TEXT NOT NULL,
  payload       TEXT,
  value         REAL,
  decision      TEXT NOT NULL,
  matched_rules INTEGER NOT NULL DEFAULT 0,
  job_ids       TEXT,
  error         TEXT,
  ts            TEXT NOT NULL
);
CREATE INDEX device_events_tenant ON device_events (tenant_id, id);
`,
  },
];

/** The open handle; every store module takes one of these. */
export type Db = DatabaseSync;

const isMemory = (file: string) => file === ":memory:" || file.startsWith("file::memory:");

/** Opens (creating if needed) a database and brings its schema up to date. */
export function openDb(file: string): Db {
  if (!isMemory(file)) mkdirSync(dirname(file), { recursive: true });
  const db = new DatabaseSync(file);
  // Off by default in SQLite; template_versions needs the cascade.
  db.exec("PRAGMA foreign_keys = ON");
  // WAL is a no-op for an in-memory database, so skip the pointless pragma there.
  if (!isMemory(file)) db.exec("PRAGMA journal_mode = WAL");
  migrate(db);
  return db;
}

function migrate(db: Db): void {
  db.exec("CREATE TABLE IF NOT EXISTS schema_migrations (version INTEGER PRIMARY KEY, applied_at TEXT NOT NULL)");
  const applied = new Set(
    (db.prepare("SELECT version FROM schema_migrations").all() as { version: number }[]).map((row) => row.version),
  );
  for (const migration of migrations) {
    if (applied.has(migration.version)) continue;
    db.exec("BEGIN");
    try {
      db.exec(migration.sql);
      db.prepare("INSERT INTO schema_migrations (version, applied_at) VALUES (?, ?)").run(
        migration.version,
        new Date().toISOString(),
      );
      db.exec("COMMIT");
    } catch (err) {
      db.exec("ROLLBACK");
      throw err;
    }
  }
}
