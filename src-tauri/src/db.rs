//! Read-only database connector. The webview sends only a connection spec plus
//! a table name and gets stringified rows back: SQL is composed here against
//! validated identifiers and passwords resolve from the OS keychain, so neither
//! crosses the IPC boundary. TLS is per-profile (`prefer` default); discovery
//! binds the default schema, so schema-qualified links are a deferred follow-up.

use std::time::Duration;

use serde::Deserialize;
use sqlx::mysql::{MySqlConnectOptions, MySqlConnection, MySqlSslMode};
use sqlx::postgres::{PgConnectOptions, PgConnection, PgSslMode};
use sqlx::sqlite::{SqliteConnectOptions, SqliteConnection};
use sqlx::{ConnectOptions, Connection, Executor};
use tiberius::{AuthMethod, Client as TiberiusClient, Config as TiberiusConfig};
use tokio_util::compat::{Compat, TokioAsyncWriteCompatExt};

use crate::credentials;
use crate::dataset::{Rows, ROW_CAP};
use crate::transport::blocking;

/// Byte budget for a fetched result. ROW_CAP bounds the row count but not cell
/// size, and streaming rows one at a time still needs a ceiling or a table of
/// huge TEXT/BLOB cells could exhaust RAM. Generous vs any real label dataset.
const MAX_FETCH_BYTES: usize = 128 * 1024 * 1024;

/// Typed connector error. Internals propagate this via `?`; only the
/// `#[tauri::command]` entry points stringify it at the IPC edge.
#[derive(Debug, thiserror::Error)]
enum DbError {
  #[error(transparent)]
  Sqlx(#[from] sqlx::Error),
  #[error(transparent)]
  Tiberius(#[from] tiberius::error::Error),
  #[error(transparent)]
  Io(#[from] std::io::Error),
  #[error(transparent)]
  Cred(#[from] credentials::CredError),
  #[error("connection timed out")]
  ConnectTimeout,
  #[error("query timed out")]
  QueryTimeout,
  #[error(
    "result too large (over {} bytes); narrow the selection",
    MAX_FETCH_BYTES
  )]
  OverBudget,
  #[error("unknown table: {0}")]
  UnknownTable(String),
  #[error("unknown column: {0}")]
  UnknownColumn(String),
  #[error("unknown filter operator: {0}")]
  BadOperator(String),
  #[error("invalid SQL: {0}")]
  BadSql(String),
  #[error("stored password no longer matches the connection settings; re-enter it")]
  PasswordMismatch,
  #[error("stored credential is malformed; re-enter the password")]
  PasswordMalformed,
  #[error("sqlite has no password")]
  SqliteNoPassword,
  #[error("file access not granted; re-select the database file in the profile")]
  PathNotAllowed,
  #[error(transparent)]
  Join(#[from] tauri::Error),
}

/// Single source of the over-budget check, so the streaming query and its test
/// agree on the threshold.
fn check_fetch_budget(bytes: usize) -> Result<(), DbError> {
  if bytes > MAX_FETCH_BYTES {
    return Err(DbError::OverBudget);
  }
  Ok(())
}

const CONNECT_TIMEOUT: Duration = Duration::from_secs(10);
/// Generous: a capped 10k-row fetch over a slow link is legitimate, an
/// indefinitely hung SELECT is not.
const QUERY_TIMEOUT: Duration = Duration::from_secs(30);

/// Bound a fallible future by `dur`, yielding `on_timeout` if it elapses.
async fn with_timeout<T>(
  dur: Duration,
  on_timeout: DbError,
  work: impl std::future::Future<Output = Result<T, DbError>>,
) -> Result<T, DbError> {
  tokio::time::timeout(dur, work)
    .await
    .map_err(|_| on_timeout)?
}

/// TLS level, normalised across drivers. Field defaults to Prefer so a client
/// (or an older wire payload) that omits it keeps the opportunistic behaviour.
#[derive(Deserialize, Clone, Copy, Default)]
#[serde(rename_all = "kebab-case")]
pub enum SslMode {
  Disable,
  #[default]
  Prefer,
  Require,
  VerifyFull,
}

impl SslMode {
  fn tag(self) -> &'static str {
    match self {
      SslMode::Disable => "disable",
      SslMode::Prefer => "prefer",
      SslMode::Require => "require",
      SslMode::VerifyFull => "verify-full",
    }
  }
}

// Driver-enum mappings colocated with SslMode so a new variant is a compile
// error in all three spots (here, the tag above, connect) at once.
impl From<SslMode> for PgSslMode {
  fn from(m: SslMode) -> Self {
    match m {
      SslMode::Disable => PgSslMode::Disable,
      SslMode::Prefer => PgSslMode::Prefer,
      SslMode::Require => PgSslMode::Require,
      SslMode::VerifyFull => PgSslMode::VerifyFull,
    }
  }
}

impl From<SslMode> for MySqlSslMode {
  fn from(m: SslMode) -> Self {
    match m {
      SslMode::Disable => MySqlSslMode::Disabled,
      SslMode::Prefer => MySqlSslMode::Preferred,
      SslMode::Require => MySqlSslMode::Required,
      SslMode::VerifyFull => MySqlSslMode::VerifyIdentity,
    }
  }
}

const PG_DEFAULT_PORT: u16 = 5432;
const MYSQL_DEFAULT_PORT: u16 = 3306;
const MSSQL_DEFAULT_PORT: u16 = 1433;

type MssqlClient = TiberiusClient<Compat<tokio::net::TcpStream>>;

/// Map the shared TLS selector onto TDS encryption. SQL Server always performs
/// a login TLS handshake when a TLS backend is present, so self-signed server
/// certificates are accepted for every mode except `verify-full` (which keeps
/// full chain + hostname validation).
fn apply_mssql_ssl(config: &mut TiberiusConfig, mode: SslMode) {
  use tiberius::EncryptionLevel;
  match mode {
    SslMode::Disable => {
      config.encryption(EncryptionLevel::NotSupported);
      config.trust_cert();
    }
    SslMode::Prefer => {
      config.encryption(EncryptionLevel::On);
      config.trust_cert();
    }
    SslMode::Require => {
      config.encryption(EncryptionLevel::Required);
      config.trust_cert();
    }
    SslMode::VerifyFull => config.encryption(EncryptionLevel::Required),
  }
}

/// Every environment variable sqlx-postgres reads at the version the test below pins.
const INHERITED_PG_ENV: [&str; 13] = [
  "PGAPPNAME",
  "PGDATABASE",
  "PGHOST",
  "PGHOSTADDR",
  "PGOPTIONS",
  "PGPASSFILE",
  "PGPASSWORD",
  "PGPORT",
  "PGSSLCERT",
  "PGSSLKEY",
  "PGSSLMODE",
  "PGSSLROOTCERT",
  "PGUSER",
];

/// Only `clear_inherited_pg_env` creates it, so `run` cannot start without that call.
pub struct PgEnvCleared(());

/// The profile alone determines the connection target and its parameters.
///
/// # Safety
/// Call before the program starts a thread: removing a variable races with readers.
pub unsafe fn clear_inherited_pg_env() -> PgEnvCleared {
  for name in INHERITED_PG_ENV {
    std::env::remove_var(name);
  }
  PgEnvCleared(())
}

#[derive(Deserialize, Clone)]
#[serde(tag = "driver", rename_all = "lowercase")]
pub enum DbSpec {
  Sqlite {
    path: String,
  },
  #[serde(rename_all = "camelCase")]
  Postgres {
    host: String,
    port: Option<u16>,
    database: String,
    user: String,
    profile_id: String,
    #[serde(default)]
    ssl_mode: SslMode,
  },
  #[serde(rename_all = "camelCase")]
  Mysql {
    host: String,
    port: Option<u16>,
    database: String,
    user: String,
    profile_id: String,
    #[serde(default)]
    ssl_mode: SslMode,
  },
  #[serde(rename_all = "camelCase")]
  Mssql {
    host: String,
    port: Option<u16>,
    database: String,
    user: String,
    profile_id: String,
    #[serde(default)]
    ssl_mode: SslMode,
  },
}

enum DbConn {
  Sqlite(SqliteConnection),
  Postgres(PgConnection),
  Mysql(MySqlConnection),
  Mssql(Box<MssqlClient>),
}

/// Identifier-quoting and text-cast flavour.
#[derive(Clone, Copy)]
enum Dialect {
  Ansi,
  MySql,
  Sqlite,
  Mssql,
}

impl DbConn {
  fn dialect(&self) -> Dialect {
    match self {
      DbConn::Mysql(_) => Dialect::MySql,
      DbConn::Sqlite(_) => Dialect::Sqlite,
      DbConn::Postgres(_) => Dialect::Ansi,
      DbConn::Mssql(_) => Dialect::Mssql,
    }
  }
}

/// Keychain account holding a profile's password. The stored value is
/// `endpoint\npassword` (see `db_set_password`); the webview may set/delete it
/// but never read it (IPC guard in credentials.rs).
fn password_cred(profile_id: &str) -> String {
  format!("{}{profile_id}", credentials::RUST_ONLY_PREFIX)
}

/// Full connection identity the stored password is bound to (host, resolved
/// port, ssl_mode, user, database); a fetch differing on any of these can't
/// reuse the secret, so a compromised webview can't replay or downgrade it.
fn endpoint_id(host: &str, port: u16, ssl: SslMode, user: &str, database: &str) -> String {
  format!("{host}|{port}|{}|{user}|{database}", ssl.tag())
}

/// The (profile_id, endpoint_id) a network spec's password is keyed by, or None
/// for sqlite. Single definition, so the store path (db_set_password) and the
/// resolve path (connect) can't drift and silently break the binding.
fn password_binding(spec: &DbSpec) -> Option<(&str, String)> {
  match spec {
    DbSpec::Sqlite { .. } => None,
    DbSpec::Postgres {
      profile_id,
      host,
      port,
      ssl_mode,
      user,
      database,
    } => Some((
      profile_id,
      endpoint_id(
        host,
        port.unwrap_or(PG_DEFAULT_PORT),
        *ssl_mode,
        user,
        database,
      ),
    )),
    DbSpec::Mysql {
      profile_id,
      host,
      port,
      ssl_mode,
      user,
      database,
    } => Some((
      profile_id,
      endpoint_id(
        host,
        port.unwrap_or(MYSQL_DEFAULT_PORT),
        *ssl_mode,
        user,
        database,
      ),
    )),
    DbSpec::Mssql {
      profile_id,
      host,
      port,
      ssl_mode,
      user,
      database,
    } => Some((
      profile_id,
      endpoint_id(
        host,
        port.unwrap_or(MSSQL_DEFAULT_PORT),
        *ssl_mode,
        user,
        database,
      ),
    )),
  }
}

/// Extract the password from a stored `endpoint\npassword` blob only when the
/// endpoint matches; a mismatch or malformed blob refuses rather than leak.
fn password_for_endpoint(blob: Option<&str>, endpoint: &str) -> Result<Option<String>, DbError> {
  match blob {
    None => Ok(None),
    Some(b) => match b.split_once('\n') {
      Some((stored, pw)) if stored == endpoint => Ok(Some(pw.to_string())),
      // host/port/ssl/user/database changed since the password was saved (the
      // password is endpoint-bound), so it can't be released; re-enter it.
      Some(_) => Err(DbError::PasswordMismatch),
      None => Err(DbError::PasswordMalformed),
    },
  }
}

async fn keychain_password(profile_id: &str, endpoint: &str) -> Result<Option<String>, DbError> {
  let name = password_cred(profile_id);
  let blob =
    tauri::async_runtime::spawn_blocking(move || credentials::read_password(&name)).await??;
  password_for_endpoint(blob.as_deref(), endpoint)
}

/// Callers reached from a `#[tauri::command]` must run `check_path_scope`
/// first: a sqlite path is only trustworthy after the path-grant gate.
async fn connect(spec: &DbSpec) -> Result<DbConn, DbError> {
  // Resolved BEFORE the network timeout: a keychain read can block on an OS
  // permission prompt, which must not eat the connect budget.
  let password = match password_binding(spec) {
    None => None,
    Some((profile_id, endpoint)) => keychain_password(profile_id, &endpoint).await?,
  };
  let connect = async {
    match spec {
      DbSpec::Sqlite { path } => Ok(DbConn::Sqlite(
        SqliteConnectOptions::new()
          .filename(path)
          .read_only(true)
          .connect()
          .await?,
      )),
      DbSpec::Postgres {
        host,
        port,
        database,
        user,
        ssl_mode,
        ..
      } => {
        let mut opts = PgConnectOptions::new_without_pgpass()
          .host(host)
          .port(port.unwrap_or(PG_DEFAULT_PORT))
          .database(database)
          .username(user)
          .ssl_mode((*ssl_mode).into())
          // Server-side session default: even a hand-crafted statement
          // reaching this connection cannot write.
          .options([("default_transaction_read_only", "on")]);
        if let Some(pw) = &password {
          opts = opts.password(pw);
        }
        Ok(DbConn::Postgres(opts.connect().await?))
      }
      DbSpec::Mysql {
        host,
        port,
        database,
        user,
        ssl_mode,
        ..
      } => {
        let mut opts = MySqlConnectOptions::new()
          .host(host)
          .port(port.unwrap_or(MYSQL_DEFAULT_PORT))
          .database(database)
          .username(user)
          .ssl_mode((*ssl_mode).into());
        if let Some(pw) = &password {
          opts = opts.password(pw);
        }
        let mut conn = opts.connect().await?;
        // No connect-option equivalent of postgres' default_transaction_
        // read_only here; the standard SET syntax covers MySQL and MariaDB.
        conn.execute("SET SESSION TRANSACTION READ ONLY").await?;
        Ok(DbConn::Mysql(conn))
      }
      DbSpec::Mssql {
        host,
        port,
        database,
        user,
        ssl_mode,
        ..
      } => {
        let port = port.unwrap_or(MSSQL_DEFAULT_PORT);
        let mut cfg = TiberiusConfig::new();
        cfg.host(host);
        cfg.port(port);
        cfg.database(database);
        cfg.application_name("LWLabel");
        cfg.authentication(AuthMethod::sql_server(
          user,
          password.clone().unwrap_or_default(),
        ));
        // SQL Server's ApplicationIntent=ReadOnly hint; the server rejects
        // writes for routes that honour it, while the API itself only issues
        // composed SELECTs.
        cfg.readonly(true);
        apply_mssql_ssl(&mut cfg, *ssl_mode);
        let tcp = tokio::net::TcpStream::connect((host.as_str(), port)).await?;
        tcp.set_nodelay(true)?;
        let client = TiberiusClient::connect(cfg, tcp.compat_write()).await?;
        Ok(DbConn::Mssql(Box::new(client)))
      }
    }
  };
  with_timeout(CONNECT_TIMEOUT, DbError::ConnectTimeout, connect).await
}

async fn close(conn: DbConn) {
  match conn {
    DbConn::Sqlite(c) => {
      let _ = c.close().await;
    }
    DbConn::Postgres(c) => {
      let _ = c.close().await;
    }
    DbConn::Mysql(c) => {
      let _ = c.close().await;
    }
    DbConn::Mssql(c) => {
      let _ = c.close().await;
    }
  }
}

fn quote_ident(dialect: Dialect, name: &str) -> String {
  match dialect {
    Dialect::MySql => format!("`{}`", name.replace('`', "``")),
    Dialect::Mssql => format!("[{}]", name.replace(']', "]]")),
    Dialect::Ansi | Dialect::Sqlite => format!("\"{}\"", name.replace('"', "\"\"")),
  }
}

/// CAST in SQL gives uniform text across value types and drivers; COALESCE
/// turns NULL into the empty string the dataset model expects.
fn text_cell(dialect: Dialect, quoted_ident: &str) -> String {
  match dialect {
    Dialect::MySql => format!("COALESCE(CAST({quoted_ident} AS CHAR), '')"),
    Dialect::Mssql => format!("COALESCE(CAST({quoted_ident} AS NVARCHAR(MAX)), N'')"),
    Dialect::Ansi => format!("COALESCE(CAST({quoted_ident} AS TEXT), '')"),
    // SQLite casts a REAL with 17 digits, so 0.1 + 0.2 prints as 0.30000000000000004.
    Dialect::Sqlite => format!(
      "COALESCE(CASE typeof({quoted_ident}) WHEN 'real' THEN printf('%!.15g', {quoted_ident}) ELSE CAST({quoted_ident} AS TEXT) END, '')"
    ),
  }
}

/// Turn a raw BLOB cell into something the image bindings can render: image
/// binaries become `data:image/...;base64,...`, other bytes keep the legacy
/// lossy UTF-8 decoding so text-in-BLOB columns still work (#205).
fn blob_cell_to_string(bytes: &[u8]) -> String {
  use base64::Engine;
  let mime = if bytes.starts_with(&[0x89, b'P', b'N', b'G', 0x0d, 0x0a, 0x1a, 0x0a]) {
    Some("image/png")
  } else if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
    Some("image/jpeg")
  } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
    Some("image/gif")
  } else if bytes.starts_with(b"BM") {
    Some("image/bmp")
  } else if bytes.starts_with(b"II*\0") || bytes.starts_with(b"MM\0*") {
    Some("image/tiff")
  } else if bytes.len() >= 12 && bytes.starts_with(b"RIFF") && &bytes[8..12] == b"WEBP" {
    Some("image/webp")
  } else {
    None
  };
  match mime {
    Some(mime) => format!(
      "data:{mime};base64,{}",
      base64::engine::general_purpose::STANDARD.encode(bytes)
    ),
    None => String::from_utf8_lossy(bytes).into_owned(),
  }
}

/// Decode one already-text-cast column. A BLOB survives CAST with its raw
/// bytes, so a non-UTF-8 cell would fail String decode and sink the whole
/// fetch; fall back to a lossy byte decode so one bad cell can't.
fn text_cell_at<'r, R>(row: &'r R, i: usize) -> Result<String, DbError>
where
  R: sqlx::Row,
  String: sqlx::Decode<'r, R::Database> + sqlx::Type<R::Database>,
  Vec<u8>: sqlx::Decode<'r, R::Database> + sqlx::Type<R::Database>,
  usize: sqlx::ColumnIndex<R>,
{
  match row.try_get::<String, _>(i) {
    Ok(s) => Ok(s),
    Err(e) => match row.try_get::<Vec<u8>, _>(i) {
      Ok(bytes) => Ok(blob_cell_to_string(&bytes)),
      Err(_) => Err(e.into()),
    },
  }
}

macro_rules! impl_text_query {
  ($name:ident, $conn:ty) => {
    async fn $name(
      conn: &mut $conn,
      sql: &str,
      binds: &[&str],
      width: usize,
    ) -> Result<Vec<Vec<String>>, DbError> {
      use tokio_stream::StreamExt;
      // sqlx 0.9 gates `query` on SqlSafeStr; the SQL is composed here against
      // validated identifiers and all data goes through `bind`, never string
      // interpolation, so asserting it safe is sound.
      let mut q = sqlx::query(sqlx::AssertSqlSafe(sql));
      for b in binds {
        q = q.bind(*b);
      }
      // Stream row-by-row (not fetch_all) with a running byte budget, so a
      // pathologically large result errors instead of buffering to OOM.
      let mut stream = q.fetch(conn);
      let mut out: Vec<Vec<String>> = Vec::new();
      let mut bytes: usize = 0;
      while let Some(row) = stream.next().await {
        let row = row?;
        let cells: Vec<String> = (0..width)
          .map(|i| text_cell_at(&row, i))
          .collect::<Result<_, _>>()?;
        bytes = bytes.saturating_add(cells.iter().map(|c| c.len()).sum());
        check_fetch_budget(bytes)?;
        out.push(cells);
      }
      Ok(out)
    }
  };
}
impl_text_query!(text_query_sqlite, SqliteConnection);
impl_text_query!(text_query_pg, PgConnection);
impl_text_query!(text_query_mysql, MySqlConnection);

/// SQL Server counterpart to `text_query_*`: stream rows from tiberius with
/// the same byte budget. Every selected column is cast to NVARCHAR(MAX), so a
/// `&str` decode is lossless.
async fn text_query_mssql(
  conn: &mut MssqlClient,
  sql: &str,
  binds: &[&str],
  width: usize,
) -> Result<Vec<Vec<String>>, DbError> {
  use futures_util::TryStreamExt;
  let params: Vec<&dyn tiberius::ToSql> = binds.iter().map(|b| b as &dyn tiberius::ToSql).collect();
  let stream = conn.query(sql, &params).await?;
  let mut rows = stream.into_row_stream();
  let mut out: Vec<Vec<String>> = Vec::new();
  let mut bytes: usize = 0;
  while let Some(row) = rows.try_next().await? {
    let mut cells = Vec::with_capacity(width);
    for i in 0..width {
      let value: Option<&str> = row.try_get(i)?;
      cells.push(value.unwrap_or("").to_string());
    }
    bytes = bytes.saturating_add(cells.iter().map(|c| c.len()).sum());
    check_fetch_budget(bytes)?;
    out.push(cells);
  }
  Ok(out)
}

/// Run a SELECT whose every column is already cast to text.
async fn text_query(
  conn: &mut DbConn,
  sql: &str,
  binds: &[&str],
  width: usize,
) -> Result<Vec<Vec<String>>, DbError> {
  match conn {
    DbConn::Sqlite(c) => text_query_sqlite(c, sql, binds, width).await,
    DbConn::Postgres(c) => text_query_pg(c, sql, binds, width).await,
    DbConn::Mysql(c) => text_query_mysql(c, sql, binds, width).await,
    DbConn::Mssql(c) => text_query_mssql(c, sql, binds, width).await,
  }
}

async fn list_tables(conn: &mut DbConn) -> Result<Vec<String>, DbError> {
  let sql = match conn {
    DbConn::Sqlite(_) => {
      "SELECT name FROM sqlite_master WHERE type IN ('table','view') \
       AND name NOT LIKE 'sqlite_%' ORDER BY name"
    }
    // information_schema identifier columns are domain types (sql_identifier);
    // cast so the uniform String decode holds.
    DbConn::Postgres(_) => {
      "SELECT CAST(table_name AS TEXT) FROM information_schema.tables \
       WHERE table_schema = current_schema() ORDER BY 1"
    }
    DbConn::Mysql(_) => {
      "SELECT CAST(table_name AS CHAR) FROM information_schema.tables \
       WHERE table_schema = DATABASE() ORDER BY 1"
    }
    DbConn::Mssql(_) => {
      "SELECT name FROM sys.objects \
       WHERE type IN ('U','V') AND is_ms_shipped = 0 AND schema_id = SCHEMA_ID() ORDER BY name"
    }
  };
  Ok(
    text_query(conn, sql, &[], 1)
      .await?
      .into_iter()
      .flatten()
      .collect(),
  )
}

async fn list_columns(conn: &mut DbConn, table: &str) -> Result<Vec<String>, DbError> {
  let sql = match conn {
    // pragma_table_info takes the name as a bound value: no identifier splice.
    DbConn::Sqlite(_) => "SELECT name FROM pragma_table_info(?1)",
    DbConn::Postgres(_) => {
      "SELECT CAST(column_name AS TEXT) FROM information_schema.columns \
       WHERE table_schema = current_schema() AND table_name = $1 \
       ORDER BY ordinal_position"
    }
    DbConn::Mysql(_) => {
      "SELECT CAST(column_name AS CHAR) FROM information_schema.columns \
       WHERE table_schema = DATABASE() AND table_name = ? \
       ORDER BY ordinal_position"
    }
    DbConn::Mssql(_) => {
      "SELECT CAST(c.name AS NVARCHAR(MAX)) FROM sys.columns c \
       JOIN sys.objects o ON o.object_id = c.object_id \
       WHERE o.name = @P1 AND o.type IN ('U','V') AND o.schema_id = SCHEMA_ID() \
       ORDER BY c.column_id"
    }
  };
  Ok(
    text_query(conn, sql, &[table], 1)
      .await?
      .into_iter()
      .flatten()
      .collect(),
  )
}

/// Optional row filter/ordering from the connect wizard. Column names and the
/// order-by are matched against the live header list before any splice; values
/// only ever travel as binds.
#[derive(Debug, Clone, Deserialize, Default)]
#[serde(rename_all = "camelCase", default)]
pub struct DbQuery {
  pub filters: Vec<DbFilter>,
  pub order_by: Option<String>,
  pub descending: bool,
  pub limit: Option<u32>,
  /// Advanced mode: a single read-only SELECT/WITH statement. When present,
  /// filters/orderBy/limit are ignored and the row cap still applies.
  pub raw_sql: Option<String>,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct DbFilter {
  pub column: String,
  /// `eq` | `ne` | `contains`.
  pub op: String,
  pub value: String,
}

/// Case-insensitive match against the fetched headers: the returned spelling is
/// the one the database reported, so quoting stays exact.
fn column_of<'a>(headers: &'a [String], asked: &str) -> Result<&'a str, DbError> {
  headers
    .iter()
    .find(|h| h.eq_ignore_ascii_case(asked))
    .map(String::as_str)
    .ok_or_else(|| DbError::UnknownColumn(asked.to_string()))
}

fn like_escape(value: &str) -> String {
  value
    .replace('\\', "\\\\")
    .replace('%', "\\%")
    .replace('_', "\\_")
}

/// WHERE parts plus their binds, in placeholder order. Placeholders follow each
/// driver (`?1` sqlite, `$1` postgres, `?` mysql), mirroring `list_columns`.
fn where_clause(
  dialect: Dialect,
  headers: &[String],
  filters: &[DbFilter],
) -> Result<(String, Vec<String>), DbError> {
  let mut parts: Vec<String> = Vec::new();
  let mut binds: Vec<String> = Vec::new();
  for filter in filters {
    let column = column_of(headers, &filter.column)?;
    let cell = text_cell(dialect, &quote_ident(dialect, column));
    let n = binds.len() + 1;
    let placeholder = match dialect {
      Dialect::Sqlite => format!("?{n}"),
      Dialect::Ansi => format!("${n}"),
      Dialect::MySql => "?".to_string(),
      Dialect::Mssql => format!("@P{n}"),
    };
    let (expr, bind) = match filter.op.as_str() {
      "eq" => (format!("{cell} = {placeholder}"), filter.value.clone()),
      "ne" => (format!("{cell} <> {placeholder}"), filter.value.clone()),
      "contains" => {
        let escape = match dialect {
          Dialect::MySql => "ESCAPE '\\\\'",
          _ => "ESCAPE '\\'",
        };
        (
          format!("{cell} LIKE {placeholder} {escape}"),
          format!("%{}%", like_escape(&filter.value)),
        )
      }
      other => return Err(DbError::BadOperator(other.to_string())),
    };
    binds.push(bind);
    parts.push(expr);
  }
  Ok((parts.join(" AND "), binds))
}

async fn fetch_table(
  conn: &mut DbConn,
  table: &str,
  query: Option<&DbQuery>,
) -> Result<Rows, DbError> {
  if let Some(raw) = query.and_then(|q| q.raw_sql.as_deref()) {
    let limit = query
      .and_then(|q| q.limit)
      .map_or(ROW_CAP, |n| (n.max(1) as usize).min(ROW_CAP));
    return fetch_raw(conn, raw, limit).await;
  }
  // Membership check against the live table list is what makes the
  // identifier splice below safe.
  if !list_tables(conn).await?.iter().any(|t| t == table) {
    return Err(DbError::UnknownTable(table.to_string()));
  }
  let headers = list_columns(conn, table).await?;
  if headers.is_empty() {
    return Err(DbError::UnknownTable(table.to_string()));
  }
  let dialect = conn.dialect();
  let select_list = headers
    .iter()
    .map(|c| text_cell(dialect, &quote_ident(dialect, c)))
    .collect::<Vec<_>>()
    .join(", ");
  // SQL row order is undefined without ORDER BY, so preview/reload/batch could
  // see rows flip between fetches. Order by every output column (all text-cast,
  // hence always orderable) for a fully deterministic order and truncation.
  let tiebreak = (1..=headers.len())
    .map(|n| n.to_string())
    .collect::<Vec<_>>()
    .join(", ");
  let order_by = match query.and_then(|q| q.order_by.as_deref()) {
    Some(asked) => {
      let column = column_of(&headers, asked)?;
      let direction = if query.is_some_and(|q| q.descending) {
        "DESC"
      } else {
        "ASC"
      };
      format!(
        "{} {direction}, {tiebreak}",
        text_cell(dialect, &quote_ident(dialect, column))
      )
    }
    None => tiebreak,
  };
  let (where_sql, binds) = match query {
    Some(q) if !q.filters.is_empty() => where_clause(dialect, &headers, &q.filters)?,
    _ => (String::new(), Vec::new()),
  };
  let clause = if where_sql.is_empty() {
    String::new()
  } else {
    format!(" WHERE {where_sql}")
  };
  let limit = query
    .and_then(|q| q.limit)
    .map_or(ROW_CAP, |n| (n.max(1) as usize).min(ROW_CAP));
  let sql = match dialect {
    Dialect::Mssql => format!(
      "SELECT TOP ({}) {select_list} FROM {}{clause} ORDER BY {order_by}",
      limit + 1,
      quote_ident(dialect, table),
    ),
    _ => format!(
      "SELECT {select_list} FROM {}{clause} ORDER BY {order_by} LIMIT {}",
      quote_ident(dialect, table),
      limit + 1,
    ),
  };
  let bind_refs = binds.iter().map(String::as_str).collect::<Vec<_>>();
  let mut rows = text_query(conn, &sql, &bind_refs, headers.len()).await?;
  let truncated = rows.len() > ROW_CAP;
  rows.truncate(ROW_CAP);
  Ok(Rows {
    headers,
    rows,
    truncated,
  })
}

/// Reject anything that is not one read-only SELECT/WITH statement. Connection
/// setup enforces read-only transactions too, but validating up front gives a
/// clear message and blocks multi-statement payloads and SELECT ... INTO.
fn validate_readonly_sql(sql: &str) -> Result<String, DbError> {
  let trimmed = sql.trim();
  if trimmed.is_empty() {
    return Err(DbError::BadSql("query is empty".into()));
  }
  // Drop a single trailing semicolon (and trailing whitespace) before scanning;
  // any remaining top-level semicolon means a second statement.
  let mut body = trimmed.trim_end();
  if let Some(without) = body.strip_suffix(';') {
    body = without.trim_end();
  }
  if body.is_empty() {
    return Err(DbError::BadSql("query is empty".into()));
  }
  let chars: Vec<char> = body.chars().collect();
  let mut cleaned = String::new();
  let mut i = 0usize;
  while i < chars.len() {
    let c = chars[i];
    if c == '\'' || c == '"' || c == '`' {
      let quote = c;
      cleaned.push(' ');
      i += 1;
      while i < chars.len() {
        if chars[i] == quote {
          if i + 1 < chars.len() && chars[i + 1] == quote {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
    } else if c == '[' {
      cleaned.push(' ');
      i += 1;
      while i < chars.len() {
        if chars[i] == ']' {
          if i + 1 < chars.len() && chars[i + 1] == ']' {
            i += 2;
            continue;
          }
          i += 1;
          break;
        }
        i += 1;
      }
    } else if c == '-' && i + 1 < chars.len() && chars[i + 1] == '-' {
      cleaned.push(' ');
      i += 2;
      while i < chars.len() && chars[i] != '\n' {
        i += 1;
      }
    } else if c == '/' && i + 1 < chars.len() && chars[i + 1] == '*' {
      cleaned.push(' ');
      i += 2;
      let mut closed = false;
      while i + 1 < chars.len() {
        if chars[i] == '*' && chars[i + 1] == '/' {
          i += 2;
          closed = true;
          break;
        }
        i += 1;
      }
      if !closed {
        return Err(DbError::BadSql("unterminated block comment".into()));
      }
      cleaned.push(' ');
    } else if c == ';' {
      return Err(DbError::BadSql(
        "only one SELECT statement is allowed".into(),
      ));
    } else {
      cleaned.push(c);
      i += 1;
    }
  }
  let words: Vec<String> = cleaned
    .split(|c: char| !(c.is_ascii_alphanumeric() || c == '_'))
    .filter(|w| !w.is_empty())
    .map(str::to_ascii_lowercase)
    .collect();
  let Some(first) = words.first() else {
    return Err(DbError::BadSql("query is empty".into()));
  };
  if first != "select" && first != "with" {
    return Err(DbError::BadSql(
      "only SELECT or WITH queries are allowed".into(),
    ));
  }
  const FORBIDDEN: &[&str] = &[
    "insert",
    "update",
    "delete",
    "drop",
    "alter",
    "create",
    "truncate",
    "merge",
    "grant",
    "revoke",
    "exec",
    "execute",
    "attach",
    "detach",
    "pragma",
    "vacuum",
    "reindex",
    "into",
    "call",
    "declare",
    "openrowset",
    "openquery",
    "opendatasource",
    "bulk",
    "backup",
    "restore",
    "dbcc",
    "shutdown",
    "kill",
    "waitfor",
    "while",
    "begin",
    "commit",
    "rollback",
    "savepoint",
    "release",
    "copy",
  ];
  if let Some(word) = words.iter().find(|w| FORBIDDEN.contains(&w.as_str())) {
    return Err(DbError::BadSql(format!(
      "`{word}` is not allowed in read-only SQL"
    )));
  }
  Ok(body.to_string())
}

macro_rules! impl_describe_sqlx {
  ($name:ident, $conn:ty) => {
    async fn $name(conn: &mut $conn, sql: &str) -> Result<Vec<String>, DbError> {
      use sqlx::{Column, SqlSafeStr, Statement};
      let stmt = conn
        .prepare(sqlx::AssertSqlSafe(sql).into_sql_str())
        .await?;
      Ok(
        stmt
          .columns()
          .iter()
          .map(|c| c.name().to_string())
          .collect(),
      )
    }
  };
}
impl_describe_sqlx!(describe_raw_sqlite, SqliteConnection);
impl_describe_sqlx!(describe_raw_pg, PgConnection);
impl_describe_sqlx!(describe_raw_mysql, MySqlConnection);

async fn describe_raw(conn: &mut DbConn, sql: &str) -> Result<Vec<String>, DbError> {
  let headers = match conn {
    DbConn::Sqlite(c) => describe_raw_sqlite(c, sql).await?,
    DbConn::Postgres(c) => describe_raw_pg(c, sql).await?,
    DbConn::Mysql(c) => describe_raw_mysql(c, sql).await?,
    DbConn::Mssql(c) => {
      // Validates/describes without executing the user's query; the DMV takes
      // the statement as a bound NVARCHAR(MAX) parameter.
      text_query_mssql(
        c,
        "SELECT name FROM sys.dm_exec_describe_first_result_set(@P1, NULL, 0) \
         WHERE error_number IS NULL ORDER BY column_ordinal",
        &[sql],
        1,
      )
      .await?
      .into_iter()
      .flatten()
      .collect()
    }
  };
  if headers.is_empty() {
    return Err(DbError::BadSql(
      "query returned no columns (or could not be described)".into(),
    ));
  }
  let mut seen = std::collections::HashSet::new();
  for h in &headers {
    let key = h.to_ascii_lowercase();
    if !seen.insert(key) {
      return Err(DbError::BadSql(format!(
        "duplicate column name `{h}`; add unique AS aliases"
      )));
    }
  }
  Ok(headers)
}

async fn fetch_raw(conn: &mut DbConn, raw: &str, limit: usize) -> Result<Rows, DbError> {
  let sql = validate_readonly_sql(raw)?;
  let headers = describe_raw(conn, &sql).await?;
  let cap = use_limit(limit);
  match conn {
    DbConn::Mssql(c) => {
      use futures_util::TryStreamExt;
      let params: Vec<&dyn tiberius::ToSql> = Vec::new();
      let stream = c.query(sql.as_str(), &params).await?;
      let mut stream = stream.into_row_stream();
      let mut rows: Vec<Vec<String>> = Vec::new();
      let mut bytes: usize = 0;
      while let Some(row) = stream.try_next().await? {
        if rows.len() > cap {
          break;
        }
        let cells: Vec<String> = row
          .cells()
          .map(|(_, cell)| mssql_cell_to_string(cell))
          .collect();
        bytes = bytes.saturating_add(cells.iter().map(|c| c.len()).sum());
        check_fetch_budget(bytes)?;
        rows.push(cells);
      }
      let truncated = rows.len() > cap;
      rows.truncate(cap);
      Ok(Rows {
        headers,
        rows,
        truncated,
      })
    }
    _ => {
      let dialect = conn.dialect();
      let casts = headers
        .iter()
        .map(|h| text_cell(dialect, &quote_ident(dialect, h)))
        .collect::<Vec<_>>()
        .join(", ");
      // Wrapping gives uniform text output and a hard outer LIMIT. Duplicate
      // headers were rejected by describe_raw, so each quoted name is unique.
      let outer = format!("SELECT {casts} FROM ({sql}) AS lw_raw LIMIT {}", cap + 1);
      let mut rows = text_query(conn, &outer, &[], headers.len()).await?;
      let truncated = rows.len() > cap;
      rows.truncate(cap);
      Ok(Rows {
        headers,
        rows,
        truncated,
      })
    }
  }
}

fn use_limit(limit: usize) -> usize {
  limit.clamp(1, ROW_CAP)
}

fn civil_from_days(days: i64) -> (i64, u32, u32) {
  let z = days + 719_468;
  let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
  let doe = (z - era * 146_097) as u64;
  let yoe = (doe - doe / 1460 + doe / 36524 - doe / 146_096) / 365;
  let y = yoe as i64 + era * 400;
  let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
  let mp = (5 * doy + 2) / 153;
  let d = doy - (153 * mp + 2) / 5 + 1;
  let m = if mp < 10 { mp + 3 } else { mp - 9 };
  (if m <= 2 { y + 1 } else { y }, m as u32, d as u32)
}

fn format_ymd(days_since_unix_epoch: i64) -> String {
  let (y, m, d) = civil_from_days(days_since_unix_epoch);
  format!("{y:04}-{m:02}-{d:02}")
}

fn format_fraction(fraction: u64, scale: u8) -> String {
  if scale == 0 || fraction == 0 {
    return String::new();
  }
  let digits = format!("{:0width$}", fraction, width = scale as usize);
  format!(".{}", digits.trim_end_matches('0'))
}

fn format_time_increments(increments: u64, scale: u8) -> String {
  let per_second = 10u64.saturating_pow(scale as u32);
  let secs = if per_second > 0 {
    increments / per_second
  } else {
    0
  };
  let frac = if per_second > 0 {
    increments % per_second
  } else {
    0
  };
  let h = (secs / 3600) % 24;
  let m = (secs / 60) % 60;
  let s = secs % 60;
  format!("{h:02}:{m:02}:{s:02}{}", format_fraction(frac, scale))
}

fn format_mssql_datetime(days_since_1900: i64, seconds_fragments: u32) -> String {
  // SQL Server datetime is days since 1900-01-01; 1970-01-01 is 25567 days later.
  let date = format_ymd(days_since_1900 - 25_567);
  let total_secs = seconds_fragments / 300;
  let h = total_secs / 3600;
  let m = (total_secs / 60) % 60;
  let s = total_secs % 60;
  let frac = (seconds_fragments % 300) as u64;
  let frac = if frac == 0 {
    String::new()
  } else {
    let ms = frac * 1000 / 300;
    format!(".{:03}", ms).trim_end_matches('0').to_string()
  };
  format!("{date} {h:02}:{m:02}:{s:02}{frac}")
}

fn mssql_cell_to_string(cell: &tiberius::ColumnData<'_>) -> String {
  use tiberius::ColumnData;
  match cell {
    ColumnData::U8(Some(v)) => v.to_string(),
    ColumnData::I16(Some(v)) => v.to_string(),
    ColumnData::I32(Some(v)) => v.to_string(),
    ColumnData::I64(Some(v)) => v.to_string(),
    ColumnData::F32(Some(v)) => v.to_string(),
    ColumnData::F64(Some(v)) => v.to_string(),
    ColumnData::Bit(Some(v)) => if *v { "1" } else { "0" }.to_string(),
    ColumnData::String(Some(v)) => v.to_string(),
    ColumnData::Guid(Some(v)) => v.to_string(),
    ColumnData::Binary(Some(v)) => blob_cell_to_string(v),
    ColumnData::Numeric(Some(v)) => v.to_string(),
    ColumnData::DateTime(Some(v)) => format_mssql_datetime(v.days() as i64, v.seconds_fragments()),
    ColumnData::SmallDateTime(Some(v)) => {
      format_mssql_datetime(v.days() as i64, v.seconds_fragments() as u32 * 60)
    }
    ColumnData::Date(Some(v)) => format_ymd(v.days() as i64 - 719_162),
    ColumnData::Time(Some(v)) => format_time_increments(v.increments(), v.scale()),
    ColumnData::DateTime2(Some(v)) => {
      format!(
        "{} {}",
        format_ymd(v.date().days() as i64 - 719_162),
        format_time_increments(v.time().increments(), v.time().scale())
      )
    }
    ColumnData::DateTimeOffset(Some(v)) => {
      let dt = v.datetime2();
      let offset = v.offset();
      let sign = if offset < 0 { '-' } else { '+' };
      let mins = offset.unsigned_abs();
      format!(
        "{} {}{sign}{:02}:{:02}",
        format_ymd(dt.date().days() as i64 - 719_162),
        format_time_increments(dt.time().increments(), dt.time().scale()),
        mins / 60,
        mins % 60
      )
    }
    _ => String::new(),
  }
}

async fn run_test_query(spec: &DbSpec, sql: &str) -> Result<Vec<String>, DbError> {
  let sql = validate_readonly_sql(sql)?;
  let mut conn = connect(spec).await?;
  let out = with_timeout(
    QUERY_TIMEOUT,
    DbError::QueryTimeout,
    describe_raw(&mut conn, &sql),
  )
  .await;
  close(conn).await;
  out
}

#[tauri::command]
pub async fn db_test_query(
  app: tauri::AppHandle,
  spec: DbSpec,
  sql: String,
) -> Result<Vec<String>, String> {
  check_path_scope(&app, &spec).map_err(|e| e.to_string())?;
  run_test_query(&spec, &sql).await.map_err(|e| e.to_string())
}

async fn run_list_tables(spec: &DbSpec) -> Result<Vec<String>, DbError> {
  let mut conn = connect(spec).await?;
  let out = with_timeout(QUERY_TIMEOUT, DbError::QueryTimeout, list_tables(&mut conn)).await;
  close(conn).await;
  out
}

/// Refuse a sqlite path scope::PathGrants never granted, network specs carry no path.
fn check_path_scope(app: &tauri::AppHandle, spec: &DbSpec) -> Result<(), DbError> {
  use tauri::Manager;
  match spec {
    DbSpec::Sqlite { path } if !app.state::<crate::scope::PathGrants>().is_granted(path) => {
      Err(DbError::PathNotAllowed)
    }
    _ => Ok(()),
  }
}

#[tauri::command]
pub async fn db_list_tables(app: tauri::AppHandle, spec: DbSpec) -> Result<Vec<String>, String> {
  check_path_scope(&app, &spec).map_err(|e| e.to_string())?;
  run_list_tables(&spec).await.map_err(|e| e.to_string())
}

async fn run_fetch(spec: &DbSpec, table: &str, query: Option<DbQuery>) -> Result<Rows, DbError> {
  let mut conn = connect(spec).await?;
  let out = with_timeout(
    QUERY_TIMEOUT,
    DbError::QueryTimeout,
    fetch_table(&mut conn, table, query.as_ref()),
  )
  .await;
  close(conn).await;
  out
}

#[tauri::command]
pub async fn db_fetch(
  app: tauri::AppHandle,
  spec: DbSpec,
  table: String,
  query: Option<DbQuery>,
) -> Result<Rows, String> {
  check_path_scope(&app, &spec).map_err(|e| e.to_string())?;
  run_fetch(&spec, &table, query)
    .await
    .map_err(|e| e.to_string())
}

/// Store a network profile's password bound to its endpoint. The webview never
/// sees the value back (IPC read guard), and the binding stops it from being
/// replayed against a different host.
#[tauri::command]
pub async fn db_set_password(spec: DbSpec, password: String) -> Result<(), String> {
  let Some((profile_id, endpoint)) = password_binding(&spec) else {
    return Err(DbError::SqliteNoPassword.to_string());
  };
  let blob = format!("{endpoint}\n{password}");
  let name = password_cred(profile_id);
  blocking(move || credentials::write_password(&name, &blob))
    .await?
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
  use super::*;

  fn rt() -> tokio::runtime::Runtime {
    tokio::runtime::Builder::new_current_thread()
      .enable_all()
      .build()
      .unwrap()
  }

  #[test]
  fn inherited_pg_env_was_audited_for_this_sqlx_postgres() {
    let lock = include_str!("../Cargo.lock");
    let locked: Vec<&str> = lock
      .lines()
      .zip(lock.lines().skip(1))
      .filter(|(name, _)| *name == r#"name = "sqlx-postgres""#)
      .map(|(_, version)| version)
      .collect();
    assert_eq!(
      locked,
      [r#"version = "0.9.1""#],
      "compare INHERITED_PG_ENV with every environment read in the new sqlx-postgres, then update this version"
    );
  }

  async fn seeded_db(dir: &std::path::Path) -> String {
    let path = dir.join("test.sqlite").to_string_lossy().into_owned();
    let mut conn = SqliteConnectOptions::new()
      .filename(&path)
      .create_if_missing(true)
      .connect()
      .await
      .unwrap();
    sqlx::query(
      "CREATE TABLE items (sku TEXT, qty INTEGER, price REAL, note TEXT); \
       CREATE TABLE \"odd \"\"name\"\"\" (c TEXT); \
       CREATE VIEW cheap AS SELECT sku FROM items WHERE price < 2;",
    )
    .execute(&mut conn)
    .await
    .unwrap();
    sqlx::query("INSERT INTO items VALUES ('A-1', 3, 1.5, NULL), ('B-2', 0, 2.25, 'x')")
      .execute(&mut conn)
      .await
      .unwrap();
    conn.close().await.unwrap();
    path
  }

  async fn open_seeded(tag: &str) -> DbConn {
    let dir = std::env::temp_dir().join(format!("lwlabel-db-test-{tag}"));
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let path = seeded_db(&dir).await;
    connect(&DbSpec::Sqlite { path }).await.unwrap()
  }

  #[test]
  fn real_cells_print_fifteen_significant_digits() {
    rt().block_on(async {
      let dir = std::env::temp_dir().join("lwlabel-db-test-real");
      let _ = std::fs::remove_dir_all(&dir);
      std::fs::create_dir_all(&dir).unwrap();
      let path = dir.join("r.sqlite").to_string_lossy().into_owned();
      let mut c = SqliteConnectOptions::new()
        .filename(&path)
        .create_if_missing(true)
        .connect()
        .await
        .unwrap();
      sqlx::query("CREATE TABLE r (v REAL)")
        .execute(&mut c)
        .await
        .unwrap();
      sqlx::query("INSERT INTO r VALUES (0.1 + 0.2), (4.35 * 100), (1e16), (NULL)")
        .execute(&mut c)
        .await
        .unwrap();
      c.close().await.unwrap();
      let mut conn = connect(&DbSpec::Sqlite { path }).await.unwrap();
      let got = fetch_table(&mut conn, "r", None).await.unwrap();
      let cells: Vec<&str> = got.rows.iter().map(|r| r[0].as_str()).collect();
      assert_eq!(cells, ["", "0.3", "1.0e+16", "435.0"]);
    });
  }

  #[test]
  fn non_utf8_blob_decodes_lossy_without_sinking_the_fetch() {
    rt().block_on(async {
      let dir = std::env::temp_dir().join("lwlabel-db-test-blob");
      let _ = std::fs::remove_dir_all(&dir);
      std::fs::create_dir_all(&dir).unwrap();
      let path = dir.join("b.sqlite").to_string_lossy().into_owned();
      let mut c = SqliteConnectOptions::new()
        .filename(&path)
        .create_if_missing(true)
        .connect()
        .await
        .unwrap();
      sqlx::query("CREATE TABLE b (v BLOB)")
        .execute(&mut c)
        .await
        .unwrap();
      sqlx::query("INSERT INTO b VALUES (x'fffe0001'), (x'48656c6c6f')")
        .execute(&mut c)
        .await
        .unwrap();
      c.close().await.unwrap();
      let mut conn = connect(&DbSpec::Sqlite { path }).await.unwrap();
      let got = fetch_table(&mut conn, "b", None).await.unwrap();
      // Both rows survive (the bad cell doesn't sink the fetch); order is by
      // text value, so assert membership rather than position.
      assert_eq!(got.rows.len(), 2);
      assert!(got.rows.iter().any(|r| r == &vec!["Hello".to_string()]));
    });
  }

  #[test]
  fn lists_tables_and_views() {
    rt().block_on(async {
      let mut conn = open_seeded("list").await;
      let tables = list_tables(&mut conn).await.unwrap();
      assert_eq!(tables, vec!["cheap", "items", "odd \"name\""]);
    });
  }

  #[test]
  fn fetches_rows_stringified_with_null_as_empty() {
    rt().block_on(async {
      let mut conn = open_seeded("fetch").await;
      let got = fetch_table(&mut conn, "items", None).await.unwrap();
      assert_eq!(got.headers, vec!["sku", "qty", "price", "note"]);
      assert_eq!(got.rows[0], vec!["A-1", "3", "1.5", ""]);
      assert_eq!(got.rows[1], vec!["B-2", "0", "2.25", "x"]);
      assert!(!got.truncated);
    });
  }

  #[test]
  fn fetches_through_a_view_and_quoted_identifiers() {
    rt().block_on(async {
      let mut conn = open_seeded("view").await;
      let view = fetch_table(&mut conn, "cheap", None).await.unwrap();
      assert_eq!(view.rows, vec![vec!["A-1"]]);
      let odd = fetch_table(&mut conn, "odd \"name\"", None).await.unwrap();
      assert_eq!(odd.headers, vec!["c"]);
    });
  }

  #[test]
  fn rejects_unknown_table_names() {
    rt().block_on(async {
      let mut conn = open_seeded("unknown").await;
      let err = fetch_table(&mut conn, "items; DROP TABLE items", None)
        .await
        .unwrap_err();
      assert!(err.to_string().contains("unknown table"));
    });
  }

  #[test]
  fn connection_is_read_only() {
    rt().block_on(async {
      let conn = open_seeded("ro").await;
      let DbConn::Sqlite(mut c) = conn else {
        panic!("sqlite expected")
      };
      let err = sqlx::query("INSERT INTO items VALUES ('C-3', 1, 1.0, NULL)")
        .execute(&mut c)
        .await;
      assert!(err.is_err());
    });
  }

  #[test]
  fn quoting_and_cast_follow_the_dialect() {
    assert_eq!(quote_ident(Dialect::Ansi, "a\"b"), "\"a\"\"b\"");
    assert_eq!(quote_ident(Dialect::MySql, "a`b"), "`a``b`");
    assert_eq!(quote_ident(Dialect::Mssql, "a]b"), "[a]]b]");
    assert_eq!(
      text_cell(Dialect::Ansi, "\"c\""),
      "COALESCE(CAST(\"c\" AS TEXT), '')"
    );
    assert_eq!(
      text_cell(Dialect::MySql, "`c`"),
      "COALESCE(CAST(`c` AS CHAR), '')"
    );
    assert_eq!(
      text_cell(Dialect::Mssql, "[c]"),
      "COALESCE(CAST([c] AS NVARCHAR(MAX)), N'')"
    );
  }

  #[test]
  fn mssql_filters_bind_at_placeholders_and_escape_like() {
    let headers = vec!["sku".to_string(), "qty".to_string()];
    let filters = vec![
      DbFilter {
        column: "sku".into(),
        op: "contains".into(),
        value: "50%".into(),
      },
      DbFilter {
        column: "qty".into(),
        op: "eq".into(),
        value: "2".into(),
      },
    ];
    let (sql, binds) = where_clause(Dialect::Mssql, &headers, &filters).unwrap();
    assert_eq!(
      sql,
      "COALESCE(CAST([sku] AS NVARCHAR(MAX)), N'') LIKE @P1 ESCAPE '\\' AND COALESCE(CAST([qty] AS NVARCHAR(MAX)), N'') = @P2"
    );
    assert_eq!(binds, vec!["%50\\%%", "2"]);
  }

  #[test]
  fn mssql_spec_binds_password_to_endpoint() {
    let spec: DbSpec = serde_json::from_str(
      r#"{"driver":"mssql","host":"h","database":"d","user":"u","profileId":"p3","sslMode":"verify-full"}"#,
    )
    .unwrap();
    assert!(matches!(
      spec,
      DbSpec::Mssql {
        port: None,
        ssl_mode: SslMode::VerifyFull,
        ..
      }
    ));
    let (profile_id, endpoint) = password_binding(&spec).unwrap();
    assert_eq!(profile_id, "p3");
    assert_eq!(endpoint, "h|1433|verify-full|u|d");
  }

  #[test]
  fn specs_deserialize_from_the_webview_shape() {
    let pg: DbSpec = serde_json::from_str(
      r#"{"driver":"postgres","host":"h","port":5433,"database":"d","user":"u","profileId":"p1"}"#,
    )
    .unwrap();
    match pg {
      DbSpec::Postgres {
        port,
        profile_id,
        ssl_mode,
        ..
      } => {
        assert_eq!(port, Some(5433));
        assert_eq!(password_cred(&profile_id), "db-profile-p1");
        // Omitted in this payload -> the Prefer default.
        assert!(matches!(ssl_mode, SslMode::Prefer));
      }
      _ => panic!("postgres expected"),
    }
    let my: DbSpec = serde_json::from_str(
      r#"{"driver":"mysql","host":"h","database":"d","user":"u","profileId":"p2","sslMode":"verify-full"}"#,
    )
    .unwrap();
    assert!(matches!(
      my,
      DbSpec::Mysql {
        port: None,
        ssl_mode: SslMode::VerifyFull,
        ..
      }
    ));
  }

  #[test]
  fn password_is_released_only_for_the_bound_endpoint() {
    let ep = endpoint_id("db.local", 5432, SslMode::Require, "reader", "sales");
    let blob = format!("{ep}\nsecret");
    // Same endpoint -> released.
    assert_eq!(
      password_for_endpoint(Some(blob.as_str()), &ep).unwrap(),
      Some("secret".into())
    );
    // Redirected host -> refused, secret not leaked.
    let other = endpoint_id(
      "attacker.example",
      5432,
      SslMode::Require,
      "reader",
      "sales",
    );
    assert!(password_for_endpoint(Some(blob.as_str()), &other).is_err());
    // Different port on the same host is also a different endpoint.
    assert!(password_for_endpoint(
      Some(blob.as_str()),
      &endpoint_id("db.local", 5433, SslMode::Require, "reader", "sales")
    )
    .is_err());
    // A downgraded ssl_mode is a different endpoint: the secret is withheld so
    // it can't be forced onto a plaintext connection to the real host.
    assert!(password_for_endpoint(
      Some(blob.as_str()),
      &endpoint_id("db.local", 5432, SslMode::Disable, "reader", "sales")
    )
    .is_err());
    // A different user or database on the same host cannot reuse the secret.
    assert!(password_for_endpoint(
      Some(blob.as_str()),
      &endpoint_id("db.local", 5432, SslMode::Require, "postgres", "sales")
    )
    .is_err());
    assert!(password_for_endpoint(
      Some(blob.as_str()),
      &endpoint_id("db.local", 5432, SslMode::Require, "reader", "payroll")
    )
    .is_err());
    // No stored credential -> no password (passwordless connect), not an error.
    assert_eq!(password_for_endpoint(None, &ep).unwrap(), None);
    // A legacy plain value (no endpoint prefix) refuses rather than leaking.
    assert!(password_for_endpoint(Some("bare"), &ep).is_err());
  }

  #[test]
  fn password_cred_names_are_caught_by_the_ipc_read_guard() {
    // The db password account name and the credentials.rs guard must share the
    // prefix, else a compromised webview could read the secret over IPC.
    assert!(credentials::is_rust_only(&password_cred("p1")));
    assert!(credentials::is_rust_only(&password_cred("P1")));
  }

  #[test]
  fn fetch_budget_rejects_oversize_results() {
    assert!(check_fetch_budget(MAX_FETCH_BYTES).is_ok());
    assert!(check_fetch_budget(MAX_FETCH_BYTES + 1).is_err());
  }

  // Live network-driver tests (`--ignored`) against throwaway containers
  // (postgres:16 on 5432, mariadb:11 on 3307, db `zpltest`); password from env
  // LWLABEL_LIVE_DB_PW, through the real keychain path via a test entry.
  fn live_pw() -> String {
    std::env::var("LWLABEL_LIVE_DB_PW")
      .expect("set LWLABEL_LIVE_DB_PW to the throwaway container password")
  }
  fn live_spec(driver: &str, port: u16, user: &str, profile_id: &str) -> DbSpec {
    serde_json::from_str(&format!(
      r#"{{"driver":"{driver}","host":"127.0.0.1","port":{port},"database":"zpltest","user":"{user}","profileId":"{profile_id}"}}"#,
    ))
    .unwrap()
  }

  fn keychain_set(profile_id: &str, port: u16, user: &str, value: &str) {
    // Mirror db_set_password: endpoint-bound blob for host 127.0.0.1, db zpltest,
    // default ssl_mode (the live specs omit sslMode, so serde yields Prefer).
    let blob = format!(
      "{}\n{value}",
      endpoint_id("127.0.0.1", port, SslMode::Prefer, user, "zpltest")
    );
    crate::credentials::write_password(&password_cred(profile_id), &blob).unwrap();
  }

  fn keychain_drop(profile_id: &str) {
    let _ = crate::credentials::delete_password(&password_cred(profile_id));
  }

  fn assert_live_rows(spec: &DbSpec) {
    rt().block_on(async {
      let mut conn = connect(spec).await.unwrap();
      let tables = list_tables(&mut conn).await.unwrap();
      assert!(tables.contains(&"items".to_string()), "items in {tables:?}");
      assert!(
        tables.contains(&"cheap".to_string()),
        "cheap view in {tables:?}"
      );
      let got = fetch_table(&mut conn, "items", None).await.unwrap();
      assert_eq!(got.headers, vec!["sku", "qty", "price", "note", "made"]);
      assert_eq!(got.rows[0], vec!["A-1", "3", "1.50", "", "2026-01-15"]);
      assert_eq!(got.rows[1], vec!["B-2", "0", "2.25", "x", ""]);
      let view = fetch_table(&mut conn, "cheap", None).await.unwrap();
      assert_eq!(view.rows, vec![vec!["A-1"]]);
      // Read-only proof: the session must reject writes server-side.
      let write = match &mut conn {
        DbConn::Postgres(c) => sqlx::query("INSERT INTO items (sku) VALUES ('X')")
          .execute(c)
          .await
          .err(),
        DbConn::Mysql(c) => sqlx::query("INSERT INTO items (sku) VALUES ('X')")
          .execute(c)
          .await
          .err(),
        DbConn::Sqlite(_) | DbConn::Mssql(_) => unreachable!(),
      };
      assert!(write.is_some(), "write must fail on a read-only session");
      close(conn).await;
    });
  }

  #[test]
  #[ignore = "needs the live postgres container"]
  fn live_postgres_end_to_end() {
    keychain_set("live-pg", 5432, "postgres", &live_pw());
    assert_live_rows(&live_spec("postgres", 5432, "postgres", "live-pg"));
    keychain_drop("live-pg");
  }

  #[test]
  #[ignore = "needs the live mariadb container"]
  fn live_mariadb_end_to_end() {
    keychain_set("live-maria", 3307, "zpl", &live_pw());
    assert_live_rows(&live_spec("mysql", 3307, "zpl", "live-maria"));
    keychain_drop("live-maria");
  }

  #[test]
  #[ignore = "needs the live postgres container"]
  fn live_wrong_password_fails_cleanly() {
    keychain_set("live-bad", 5432, "postgres", "wrong");
    let err = rt()
      .block_on(connect(&live_spec(
        "postgres", 5432, "postgres", "live-bad",
      )))
      .err();
    keychain_drop("live-bad");
    let err = err
      .expect("connect must fail with a wrong password")
      .to_string();
    assert!(
      !err.contains("wrong"),
      "error must not echo the password: {err}"
    );
  }

  #[test]
  fn filters_order_and_limits_by_validated_names() {
    rt().block_on(async {
      let dir = std::env::temp_dir().join("lwlabel-db-test-query");
      let _ = std::fs::remove_dir_all(&dir);
      std::fs::create_dir_all(&dir).unwrap();
      let path = seeded_db(&dir).await;
      let mut conn = connect(&DbSpec::Sqlite { path }).await.unwrap();

      let eq = DbQuery {
        filters: vec![DbFilter {
          column: "QTY".into(),
          op: "eq".into(),
          value: "0".into(),
        }],
        ..DbQuery::default()
      };
      let got = fetch_table(&mut conn, "items", Some(&eq)).await.unwrap();
      assert_eq!(got.rows.len(), 1);
      assert_eq!(got.rows[0][0], "B-2");

      let contains = DbQuery {
        filters: vec![DbFilter {
          column: "sku".into(),
          op: "contains".into(),
          value: "A-".into(),
        }],
        order_by: Some("sku".into()),
        descending: true,
        limit: Some(1),
        ..DbQuery::default()
      };
      let got = fetch_table(&mut conn, "items", Some(&contains))
        .await
        .unwrap();
      assert_eq!(got.rows.len(), 1);
      assert_eq!(got.rows[0][0], "A-1");
      assert!(!got.truncated);

      let bad = DbQuery {
        filters: vec![DbFilter {
          column: "nope".into(),
          op: "eq".into(),
          value: "1".into(),
        }],
        ..DbQuery::default()
      };
      assert!(matches!(
        fetch_table(&mut conn, "items", Some(&bad)).await,
        Err(DbError::UnknownColumn(_))
      ));
    });
  }

  #[test]
  fn validate_readonly_sql_rules() {
    assert!(validate_readonly_sql("SELECT 1").is_ok());
    assert!(validate_readonly_sql("  select * from t;  ").is_ok());
    assert!(validate_readonly_sql("WITH x AS (SELECT 1 AS a) SELECT a FROM x").is_ok());
    assert!(validate_readonly_sql("SELECT 'delete; drop' AS \"update\"").is_ok());
    assert!(validate_readonly_sql("SELECT 1; DELETE FROM t").is_err());
    assert!(validate_readonly_sql("UPDATE t SET a = 1").is_err());
    assert!(validate_readonly_sql("SELECT * INTO copy FROM t").is_err());
    assert!(validate_readonly_sql("SELECT 1 /* unclosed").is_err());
    assert!(validate_readonly_sql("   ").is_err());
  }

  #[test]
  fn raw_sql_extracts_fields_and_fetches_rows() {
    rt().block_on(async {
      let mut conn = open_seeded("raw-sql").await;
      let fields = describe_raw(
        &mut conn,
        "SELECT sku AS code, qty * 2 AS doubled FROM items",
      )
      .await
      .unwrap();
      assert_eq!(fields, vec!["code", "doubled"]);
      // Field extraction must not execute the statement (read-only anyway).
      let query = DbQuery {
        raw_sql: Some("SELECT sku AS code, qty * 2 AS doubled FROM items ORDER BY sku".into()),
        ..DbQuery::default()
      };
      let got = fetch_table(&mut conn, "items", Some(&query)).await.unwrap();
      assert_eq!(got.headers, vec!["code", "doubled"]);
      assert_eq!(got.rows[0], vec!["A-1", "6"]);
      assert_eq!(got.rows[1], vec!["B-2", "0"]);
      // Duplicate output names are rejected with a clear error.
      assert!(describe_raw(&mut conn, "SELECT 1 AS a, 2 AS a")
        .await
        .is_err());
      // Non-SELECT and multi-statement payloads are rejected.
      let bad = DbQuery {
        raw_sql: Some("SELECT 1; DROP TABLE items".into()),
        ..DbQuery::default()
      };
      assert!(matches!(
        fetch_table(&mut conn, "items", Some(&bad)).await,
        Err(DbError::BadSql(_))
      ));
    });
  }
}
