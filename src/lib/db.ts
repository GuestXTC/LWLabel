import type { DatasetInput } from '@lwlabel/core/types/DataSource';

interface DbProfileBase {
  id: string;
  name: string;
}

export interface SqliteProfile extends DbProfileBase {
  driver: 'sqlite';
  path: string;
}

/** TLS negotiation level, normalised across drivers (maps to Pg/MySql
 *  SslMode in Rust). `prefer` = opportunistic with plaintext fallback. */
export type DbSslMode = 'disable' | 'prefer' | 'require' | 'verify-full';

/** Supported server dialects. Each maps to a Rust `DbSpec` variant. */
export type NetworkDbDriver = 'postgres' | 'mysql' | 'mssql';

/** Network profile. Deliberately WITHOUT a password field: that lives in the
 *  OS keychain under `db-profile-<id>` and is only ever read back in Rust. */
export interface NetworkDbProfile extends DbProfileBase {
  driver: NetworkDbDriver;
  host: string;
  /** Driver default (5432/3306/1433) when unset. */
  port?: number;
  database: string;
  user: string;
  /** Absent = `prefer` (back-compat with pre-TLS-selector profiles). */
  sslMode?: DbSslMode;
}

/** Saved database connection. Machine-level app state (persisted via the
 *  store, not in the design file); designs reference a profile by id via
 *  `dataSourceRef`. */
export type DbProfile = SqliteProfile | NetworkDbProfile;

/** `eq` = 等于, `ne` = 不等于, `contains` = 包含（LIKE，通配符自动转义）。 */
export type DbFilterOp = 'eq' | 'ne' | 'contains';

export interface DbFilter {
  column: string;
  op: DbFilterOp;
  value: string;
}

/** 表的读取条件；列名和排序列由 Rust 端按实际表头校验后才拼进 SQL。 */
export interface DbQuery {
  filters?: DbFilter[];
  orderBy?: string;
  descending?: boolean;
  limit?: number;
  /** Advanced mode: a single read-only SELECT/WITH statement. When set, the
   *  visual filters/orderBy are ignored (limit still caps the returned rows). */
  rawSql?: string;
}

/** Wire shape of the Rust `DbSpec` enum (serde `tag = "driver"`), built from
 *  a profile. */
type DbSpec =
  | { driver: 'sqlite'; path: string }
  | {
      driver: NetworkDbDriver;
      host: string;
      port?: number;
      database: string;
      user: string;
      profileId: string;
      sslMode: DbSslMode;
    };

/** Wire shape of the Rust `DbRows` struct (shared by the excel commands). */
export interface DbRows {
  headers: string[];
  rows: string[][];
  truncated: boolean;
}

const specOf = (profile: DbProfile): DbSpec =>
  profile.driver === 'sqlite'
    ? { driver: 'sqlite', path: profile.path }
    : {
        driver: profile.driver,
        host: profile.host,
        port: profile.port,
        database: profile.database,
        user: profile.user,
        profileId: profile.id,
        sslMode: profile.sslMode ?? 'prefer',
      };

/** Native pick the db_* commands require a path to come from, see scope::PathGrants.
 *  Returns the canonical path to store verbatim, null on cancel. `suggest` preseeds. */
export async function pickSqliteFile(suggest?: string): Promise<string | null> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string | null>('pick_sqlite_file', { suggest: suggest ?? null });
}

/** Drop a persisted sqlite path grant so the set doesn't ratchet up forever.
 *  `keep` = every path still referenced by a profile; Rust compares them
 *  canonically, so a sibling under another spelling keeps its grant. */
export async function revokeSqlitePath(path: string, keep: string[]): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('revoke_db_path', { path, keep });
}

/** Every sqlite path still referenced by a profile: the keep-set for
 *  {@link revokeSqlitePath}, so a file shared by another profile keeps its grant. */
export function grantedSqlitePaths(profiles: readonly DbProfile[]): string[] {
  return profiles.flatMap((p) => (p.driver === 'sqlite' && p.path ? [p.path] : []));
}

/** Keychain account for a profile's password (mirrors Rust `password_cred`). */
export const dbPasswordCred = (profileId: string): string => `db-profile-${profileId}`;

/** Store a network profile's password. Goes through the Rust connector (not the
 *  generic credential command) so it is bound to the profile's endpoint and a
 *  compromised webview can't replay it against another host. */
export async function dbSetPassword(profile: NetworkDbProfile, password: string): Promise<void> {
  const { invoke } = await import('@tauri-apps/api/core');
  await invoke('db_set_password', { spec: specOf(profile), password });
}

// Module-level serialization of every keychain password mutation so saves and
// deletes apply in call order, and any fetch path can await a pending write
// before connecting (settings tab and reconnect chip are separate components).
let credWriteChain: Promise<unknown> = Promise.resolve();

/** Run a keychain mutation after all previously-enqueued ones. */
export function enqueueCredWrite<T>(op: () => Promise<T>): Promise<T> {
  const run = credWriteChain.then(op, op);
  credWriteChain = run.catch(() => undefined);
  return run;
}

/** Resolves once every enqueued keychain write has settled. */
export function awaitCredWrites(): Promise<unknown> {
  return credWriteChain;
}

export async function dbListTables(profile: DbProfile): Promise<string[]> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string[]>('db_list_tables', { spec: specOf(profile) });
}

/** Validate/describe a read-only SQL statement without running it; returns the
 *  output column names. Syntax errors surface as the driver's message. */
export async function dbTestQuery(profile: DbProfile, sql: string): Promise<string[]> {
  const { invoke } = await import('@tauri-apps/api/core');
  return invoke<string[]>('db_test_query', { spec: specOf(profile), sql });
}

/** Fetch a table as the store's dataset shape, stamping the db source. */
export async function dbFetchDataset(profile: DbProfile, table: string, query?: DbQuery): Promise<DatasetInput> {
  const { invoke } = await import('@tauri-apps/api/core');
  const result = await invoke<DbRows>('db_fetch', { spec: specOf(profile), table, query: query ?? null });
  return {
    headers: result.headers,
    rows: result.rows,
    source: {
      kind: 'db',
      profileId: profile.id,
      profileName: profile.name,
      table,
      ...(query?.rawSql?.trim() ? { rawSql: query.rawSql } : {}),
      fetchedAt: new Date().toISOString(),
      rowCount: result.rows.length,
      truncated: result.truncated,
    },
  };
}
