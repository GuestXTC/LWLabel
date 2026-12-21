//! Local HTTP bridge for the WPS add-in.
//!
//! The WPS task pane (a Chromium page hosted by WPS) talks to this desktop app
//! over a loopback-only JSON API on `127.0.0.1:17878`. The bridge itself only
//! parses HTTP, answers CORS preflights and `/v1/health`; every other route is
//! handed to the webview — which owns the template library, the printer
//! channels and the print queue — and answered through `wps_reply`, the same
//! event + oneshot pattern the MCP sidecar uses.

use std::collections::HashMap;
use std::sync::atomic::{AtomicBool, AtomicU64, Ordering};
use std::sync::Mutex;
use std::time::Duration;

use serde_json::{json, Value};
use tauri::{AppHandle, Emitter, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::{TcpListener, TcpStream};
use tokio::sync::oneshot;

/// Fixed loopback port the add-in connects to. `LWLABEL_WPS_PORT` overrides it;
/// `0` turns the bridge off.
pub const DEFAULT_PORT: u16 = 17878;
const MAX_HEADER_BYTES: usize = 32 * 1024;
const MAX_BODY_BYTES: usize = 8 * 1024 * 1024;
const READ_TIMEOUT: Duration = Duration::from_secs(15);
const REPLY_TIMEOUT: Duration = Duration::from_secs(180);
const LISTENER_WAIT: Duration = Duration::from_secs(20);
/// Tauri event carrying one pending request to the webview.
const REQUEST_EVENT: &str = "wps://request";
/// Header the add-in sends with every POST. A custom header forces a CORS
/// preflight, so a random web page cannot fire a print with a form post.
pub const BRIDGE_HEADER: &str = "x-lwlabel-bridge";

struct Reply {
  status: u16,
  body: String,
}

#[derive(Default)]
pub struct WpsState {
  next_id: AtomicU64,
  pending: Mutex<HashMap<u64, oneshot::Sender<Reply>>>,
  listeners_ready: AtomicBool,
}

/// Port from `LWLABEL_WPS_PORT`, falling back to [`DEFAULT_PORT`]. Unparsable
/// values keep the default rather than silently disabling the bridge.
pub fn port_from_env() -> u16 {
  std::env::var("LWLABEL_WPS_PORT")
    .ok()
    .and_then(|v| v.trim().parse::<u16>().ok())
    .unwrap_or(DEFAULT_PORT)
}

/// Starts the loopback bridge. A port that is already taken leaves the app
/// running without the bridge — WPS then reports LWLabel as not connected.
pub fn start(app: AppHandle) {
  let port = port_from_env();
  if port == 0 {
    return;
  }
  tauri::async_runtime::spawn(async move {
    let listener = match TcpListener::bind(("127.0.0.1", port)).await {
      Ok(listener) => listener,
      Err(_) => return,
    };
    loop {
      match listener.accept().await {
        Ok((stream, _)) => {
          let app = app.clone();
          tauri::async_runtime::spawn(async move {
            let _ = serve(stream, app).await;
          });
        }
        Err(_) => tokio::time::sleep(Duration::from_millis(200)).await,
      }
    }
  });
}

/// The webview has registered its `wps://request` listener; forwards may run.
#[tauri::command]
pub fn wps_listeners_ready(state: State<'_, WpsState>) {
  state.listeners_ready.store(true, Ordering::Release);
}

/// The webview's answer to a forwarded request. Unknown ids (already timed
/// out) are ignored.
#[tauri::command]
pub fn wps_reply(state: State<'_, WpsState>, id: u64, status: u16, body: String) -> bool {
  let sender = {
    let Ok(mut pending) = state.pending.lock() else {
      return false;
    };
    pending.remove(&id)
  };
  let Some(sender) = sender else {
    return false;
  };
  let status = if (200..=599).contains(&status) {
    status
  } else {
    500
  };
  sender.send(Reply { status, body }).is_ok()
}

struct HttpRequest {
  method: String,
  path: String,
  headers: Vec<(String, String)>,
  body: String,
}

impl HttpRequest {
  fn header(&self, name: &str) -> Option<&str> {
    self
      .headers
      .iter()
      .find(|(key, _)| key.eq_ignore_ascii_case(name))
      .map(|(_, value)| value.as_str())
  }
}

type ParsedHead = (String, String, Vec<(String, String)>);

/// Parses the request head: request line + header fields. Returns the status
/// to answer with on a malformed or oversized head.
fn parse_head(head: &str) -> Result<ParsedHead, u16> {
  let mut lines = head.split("\r\n");
  let request_line = lines.next().unwrap_or("");
  let mut parts = request_line.split_whitespace();
  let method = parts.next().unwrap_or("");
  let target = parts.next().unwrap_or("");
  let version = parts.next().unwrap_or("");
  if method.is_empty() || !target.starts_with('/') || !version.starts_with("HTTP/") {
    return Err(400);
  }
  // Drop any query string: routes do not take one, and the path key stays clean.
  let path = target.split(['?', '#']).next().unwrap_or("/").to_string();
  let mut headers = Vec::new();
  for line in lines {
    if line.is_empty() {
      continue;
    }
    let Some((name, value)) = line.split_once(':') else {
      return Err(400);
    };
    headers.push((name.trim().to_string(), value.trim().to_string()));
  }
  Ok((method.to_ascii_uppercase(), path, headers))
}

/// Whether a browser `Origin` may call the bridge. WPS add-in pages run from a
/// loopback dev server, `file://` or WPS-hosted wps.cn / kingsoft.com origins;
/// every other site is refused so it can neither read nor print.
pub fn origin_allowed(origin: &str) -> bool {
  let origin = origin.trim();
  if origin.eq_ignore_ascii_case("null") || origin.starts_with("file://") {
    return true;
  }
  let Some((scheme, rest)) = origin.split_once("://") else {
    return false;
  };
  if !scheme.eq_ignore_ascii_case("http") && !scheme.eq_ignore_ascii_case("https") {
    return false;
  }
  let authority = rest.split('/').next().unwrap_or("");
  let host_port = authority.rsplit('@').next().unwrap_or(authority);
  // Strip the port; bracketed IPv6 literals are not a host we accept anyway.
  let host = host_port
    .rsplit_once(':')
    .map(|(h, _)| h)
    .unwrap_or(host_port)
    .to_ascii_lowercase();
  if host == "127.0.0.1" || host == "localhost" {
    return true;
  }
  const WPS_HOSTS: [&str; 4] = ["wps.cn", "wps.com", "kingsoft.com", "wpscdn.cn"];
  WPS_HOSTS
    .iter()
    .any(|suffix| host == *suffix || host.ends_with(&format!(".{suffix}")))
}

fn reason_phrase(status: u16) -> &'static str {
  match status {
    200 => "OK",
    204 => "No Content",
    400 => "Bad Request",
    403 => "Forbidden",
    404 => "Not Found",
    405 => "Method Not Allowed",
    411 => "Length Required",
    413 => "Payload Too Large",
    431 => "Request Header Fields Too Large",
    500 => "Internal Server Error",
    504 => "Gateway Timeout",
    _ => "OK",
  }
}

fn response_bytes(status: u16, origin: Option<&str>, body: &str) -> Vec<u8> {
  let mut head = format!(
    "HTTP/1.1 {status} {}\r\nContent-Type: application/json; charset=utf-8\r\nContent-Length: {}\r\nConnection: close\r\nCache-Control: no-store\r\n",
    reason_phrase(status),
    body.len()
  );
  if let Some(origin) = origin {
    head.push_str(&format!(
      "Access-Control-Allow-Origin: {origin}\r\nVary: Origin\r\nAccess-Control-Allow-Methods: GET, POST, OPTIONS\r\nAccess-Control-Allow-Headers: Content-Type, X-LWLabel-Bridge\r\nAccess-Control-Max-Age: 600\r\n"
    ));
  }
  head.push_str("\r\n");
  let mut out = head.into_bytes();
  out.extend_from_slice(body.as_bytes());
  out
}

async fn serve(mut stream: TcpStream, app: AppHandle) -> std::io::Result<()> {
  let request = match tokio::time::timeout(READ_TIMEOUT, read_request(&mut stream)).await {
    Ok(Ok(request)) => request,
    Ok(Err(status)) => {
      let body =
        json!({ "ok": false, "code": "bad_request", "error": reason_phrase(status) }).to_string();
      let _ = stream.write_all(&response_bytes(status, None, &body)).await;
      let _ = stream.shutdown().await;
      return Ok(());
    }
    Err(_) => return Ok(()),
  };
  let (status, body, origin) = route(&app, &request).await;
  let origin = origin.filter(|o| origin_allowed(o));
  let _ = stream
    .write_all(&response_bytes(status, origin.as_deref(), &body))
    .await;
  let _ = stream.shutdown().await;
  Ok(())
}

async fn read_request(stream: &mut TcpStream) -> Result<HttpRequest, u16> {
  let mut buf: Vec<u8> = Vec::with_capacity(4096);
  let mut chunk = [0u8; 4096];
  let head_end = loop {
    if let Some(pos) = find_head_end(&buf) {
      break pos;
    }
    if buf.len() > MAX_HEADER_BYTES {
      return Err(431);
    }
    let read = stream.read(&mut chunk).await.map_err(|_| 400u16)?;
    if read == 0 {
      return Err(400);
    }
    buf.extend_from_slice(&chunk[..read]);
  };
  let head = std::str::from_utf8(&buf[..head_end]).map_err(|_| 400u16)?;
  let (method, path, headers) = parse_head(head)?;
  let mut request = HttpRequest {
    method,
    path,
    headers,
    body: String::new(),
  };
  if request.method == "POST" {
    if let Some(encoding) = request.header("transfer-encoding") {
      if !encoding.eq_ignore_ascii_case("identity") {
        return Err(411);
      }
    }
    let length: usize = request
      .header("content-length")
      .and_then(|v| v.trim().parse().ok())
      .ok_or(400u16)?;
    if length > MAX_BODY_BYTES {
      return Err(413);
    }
    let body_start = head_end + 4;
    let mut body: Vec<u8> = buf[body_start..].to_vec();
    while body.len() < length {
      let read = stream.read(&mut chunk).await.map_err(|_| 400u16)?;
      if read == 0 {
        return Err(400);
      }
      body.extend_from_slice(&chunk[..read]);
    }
    body.truncate(length);
    request.body = String::from_utf8(body).map_err(|_| 400u16)?;
  }
  Ok(request)
}

fn find_head_end(buf: &[u8]) -> Option<usize> {
  buf.windows(4).position(|window| window == b"\r\n\r\n")
}

fn json_error(code: &str, error: &str) -> String {
  json!({ "ok": false, "code": code, "error": error }).to_string()
}

/// Routes one request. The third value is the `Origin` to allow in CORS
/// headers, present only for callers that passed the allowlist.
async fn route(app: &AppHandle, request: &HttpRequest) -> (u16, String, Option<String>) {
  let origin = request.header("origin").map(str::to_string);
  if let Some(ref origin) = origin {
    if !origin_allowed(origin) {
      return (
        403,
        json_error("forbidden_origin", "Origin not allowed"),
        None,
      );
    }
  }
  if request.method == "OPTIONS" {
    return (204, String::new(), origin);
  }
  if request.method == "GET" && request.path == "/v1/health" {
    let body = json!({
      "ok": true,
      "app": "LWLabel",
      "version": env!("CARGO_PKG_VERSION"),
      "bridge": 1,
    })
    .to_string();
    return (200, body, origin);
  }
  if request.method == "POST" && request.header(BRIDGE_HEADER) != Some("1") {
    return (
      403,
      json_error("missing_bridge_header", "Missing X-LWLabel-Bridge header"),
      origin,
    );
  }
  let allowed = matches!(
    (request.method.as_str(), request.path.as_str()),
    ("GET", "/v1/printers") | ("GET", "/v1/templates") | ("POST", "/v1/print")
  );
  if !allowed {
    return (404, json_error("not_found", "Unknown route"), origin);
  }
  let state = {
    use tauri::Manager;
    app.state::<WpsState>()
  };
  let (status, body) = forward(app, &state, &request.method, &request.path, &request.body).await;
  (status, body, origin)
}

/// Hands one request to the webview and waits for its `wps_reply`.
async fn forward(
  app: &AppHandle,
  state: &WpsState,
  method: &str,
  path: &str,
  body: &str,
) -> (u16, String) {
  let mut waited = Duration::ZERO;
  while !state.listeners_ready.load(Ordering::Acquire) {
    if waited >= LISTENER_WAIT {
      return (
        504,
        json_error("not_ready", "LWLabel 桌面端尚未就绪，请稍后重试"),
      );
    }
    tokio::time::sleep(Duration::from_millis(50)).await;
    waited += Duration::from_millis(50);
  }
  let id = state.next_id.fetch_add(1, Ordering::Relaxed) + 1;
  let (sender, receiver) = oneshot::channel::<Reply>();
  {
    let Ok(mut pending) = state.pending.lock() else {
      return (500, json_error("busy", "Bridge state unavailable"));
    };
    pending.insert(id, sender);
  }
  let payload: Value = json!({ "id": id, "method": method, "path": path, "body": body });
  if app.emit(REQUEST_EVENT, payload.to_string()).is_err() {
    if let Ok(mut pending) = state.pending.lock() {
      pending.remove(&id);
    }
    return (
      500,
      json_error("emit_failed", "Could not reach the LWLabel window"),
    );
  }
  match tokio::time::timeout(REPLY_TIMEOUT, receiver).await {
    Ok(Ok(reply)) => (reply.status, reply.body),
    Ok(Err(_)) => (500, json_error("dropped", "Request was dropped")),
    Err(_) => {
      if let Ok(mut pending) = state.pending.lock() {
        pending.remove(&id);
      }
      (
        504,
        json_error(
          "timeout",
          "LWLabel 未在预期时间内完成处理（可能仍在打印或队列已暂停）",
        ),
      )
    }
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn parses_request_line_and_headers() {
    let head = "POST /v1/print?v=1 HTTP/1.1\r\nHost: 127.0.0.1:17878\r\nX-LWLabel-Bridge: 1\r\nContent-Length: 2";
    let (method, path, headers) = parse_head(head).unwrap();
    assert_eq!(method, "POST");
    assert_eq!(path, "/v1/print");
    let request = HttpRequest {
      method,
      path,
      headers,
      body: String::new(),
    };
    assert_eq!(request.header("x-lwlabel-bridge"), Some("1"));
    assert_eq!(request.header("X-LWLABEL-BRIDGE"), Some("1"));
    assert_eq!(request.header("content-length"), Some("2"));
  }

  #[test]
  fn rejects_malformed_request_lines_and_headers() {
    assert_eq!(parse_head("").unwrap_err(), 400);
    assert_eq!(parse_head("GET /v1/health").unwrap_err(), 400);
    assert_eq!(parse_head("GET v1/health HTTP/1.1").unwrap_err(), 400);
    assert_eq!(parse_head("GET / HTTP/1.1\r\nno-colon").unwrap_err(), 400);
  }

  #[test]
  fn allows_loopback_file_and_wps_origins_only() {
    assert!(origin_allowed("null"));
    assert!(origin_allowed("file://"));
    assert!(origin_allowed("http://127.0.0.1:3889"));
    assert!(origin_allowed("http://localhost:8080"));
    assert!(origin_allowed("https://127.0.0.1"));
    assert!(origin_allowed("https://wps.cn"));
    assert!(origin_allowed("https://addon.wps.cn"));
    assert!(origin_allowed("https://kingsoft.com"));
    assert!(origin_allowed("https://a.b.kingsoft.com"));
    assert!(!origin_allowed("https://evil.com"));
    assert!(!origin_allowed("https://wps.cn.evil.com"));
    assert!(!origin_allowed("https://evilwps.cn"));
    assert!(!origin_allowed("http://127.0.0.1.evil.com"));
    assert!(!origin_allowed("javascript:alert(1)"));
    assert!(!origin_allowed(""));
  }

  #[test]
  fn response_carries_cors_only_when_origin_allowed() {
    let with = String::from_utf8(response_bytes(200, Some("http://127.0.0.1:3889"), "{}")).unwrap();
    assert!(with.starts_with("HTTP/1.1 200 OK\r\n"));
    assert!(with.contains("Access-Control-Allow-Origin: http://127.0.0.1:3889\r\n"));
    assert!(with.ends_with("\r\n\r\n{}"));
    let without = String::from_utf8(response_bytes(403, None, "{}")).unwrap();
    assert!(!without.contains("Access-Control-Allow-Origin"));
  }

  #[test]
  fn pending_reply_reaches_the_waiter_once() {
    let state = WpsState::default();
    let (sender, mut receiver) = oneshot::channel::<Reply>();
    state.pending.lock().unwrap().insert(7, sender);
    let taken = state.pending.lock().unwrap().remove(&7).unwrap();
    assert!(taken
      .send(Reply {
        status: 200,
        body: "{}".into()
      })
      .is_ok());
    assert_eq!(receiver.try_recv().unwrap().status, 200);
    // A second reply for the same id finds nothing left to answer.
    assert!(state.pending.lock().unwrap().is_empty());
  }
}
