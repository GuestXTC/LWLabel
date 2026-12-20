use crate::print_log;
use crate::transport::{
  blocking, check_payload, connect, stream_done, write_all_timeout, ChunkSink, ConnectError,
  QueryStops, StopFlag, StreamDone,
};
use serde::Serialize;
use std::time::{Duration, Instant};
use tauri::ipc::Channel;

/// Connect attempts beyond the first. Only the connect phase retries: a retried
/// write could duplicate a label the printer already took.
const CONNECT_RETRIES: u32 = 2;
/// Backoff between connect attempts, for the Wi-Fi bridge that drops a SYN.
const RETRY_BACKOFF: Duration = Duration::from_millis(300);

/// One audit row. `payload` is set only when the bytes were kept for reprint.
// Mirrors the log row one argument per column, which keeps the call sites flat.
#[allow(clippy::too_many_arguments)]
fn audit_tcp(
  host: &str,
  port: u16,
  zpl: &str,
  result: &str,
  attempts: u32,
  started: Instant,
  detail: Option<String>,
  payload: Option<String>,
  origin: &PrintOrigin,
) {
  print_log::append(&print_log::PrintLogEntry {
    ts: print_log::now_ms(),
    transport: "tcp".to_string(),
    target: format!("{host}:{port}"),
    bytes: zpl.len(),
    result: result.to_string(),
    attempts,
    duration_ms: started.elapsed().as_millis() as u64,
    channel: Some("native".to_string()),
    file_name: origin.file_name.clone(),
    file_path: origin.file_path.clone(),
    copies: origin.copies,
    detail,
    payload_path: payload,
  });
}

/// The design a send belongs to: what the print log shows next to the channel.
#[derive(Default, Clone, serde::Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct PrintOrigin {
  pub file_name: Option<String>,
  pub file_path: Option<String>,
  pub copies: Option<u32>,
}

impl PrintOrigin {
  /// Blank strings mean "nothing to point at", not a file literally named "".
  pub fn sanitized(self) -> Self {
    Self {
      file_name: self.file_name.filter(|s| !s.trim().is_empty()),
      file_path: self.file_path.filter(|s| !s.trim().is_empty()),
      copies: self.copies,
    }
  }
}

/// Kinds mirror the frontend NetworkPrintResult union. `unreachable` (not the
/// browser's ambiguous `no_response`) says the send did not complete, so the UI
/// maps each kind to a message without knowing which transport ran.
#[derive(serde::Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum TcpSendResult {
  Sent,
  Refused,
  Unreachable,
}

fn validate(host: &str, port: u16, zpl_len: usize) -> Result<(), String> {
  if host.is_empty() || host.contains('/') || host.contains(char::is_whitespace) {
    return Err("invalid host".to_string());
  }
  if port == 0 {
    return Err("invalid port".to_string());
  }
  check_payload(zpl_len)
}

async fn send_bytes_tcp_inner(
  host: &str,
  port: u16,
  bytes: &[u8],
  preview: &str,
  origin: &PrintOrigin,
) -> Result<TcpSendResult, String> {
  let started = Instant::now();
  // Retry the connect only. Dropping the stream closes it (FIN), which the
  // printer reads as job end; no explicit shutdown, so a printer that RSTs
  // after reading can't fail the send. Once bytes went out, a write failure is
  // reported instead of retried, because a second copy may print twice.
  let mut attempts = 0u32;
  let mut last: Option<ConnectError> = None;
  for attempt in 0..=CONNECT_RETRIES {
    attempts = attempt + 1;
    match connect(host, port).await {
      Ok(mut stream) => {
        match write_all_timeout(&mut stream, bytes).await {
          Ok(()) => {
            audit_tcp(
              host, port, preview, "sent", attempts, started, None, None, origin,
            );
            return Ok(TcpSendResult::Sent);
          }
          Err(e) => {
            // Keep the payload: the operator can reprint it without rebuilding.
            // Binary payloads (TSPL BITMAP) are not stored as UTF-8 text.
            let payload = std::str::from_utf8(bytes).ok().and_then(|text| {
              print_log::save_payload(text).map(|p| p.to_string_lossy().into_owned())
            });
            audit_tcp(
              host,
              port,
              preview,
              "error",
              attempts,
              started,
              Some(e.clone()),
              payload,
              origin,
            );
            return Err(e);
          }
        }
      }
      Err(err) => {
        last = Some(err);
        if attempt < CONNECT_RETRIES {
          tokio::time::sleep(RETRY_BACKOFF).await;
        }
      }
    }
  }

  let (result, kind) = match last {
    Some(ConnectError::Refused) => (TcpSendResult::Refused, "refused"),
    _ => (TcpSendResult::Unreachable, "unreachable"),
  };
  audit_tcp(
    host,
    port,
    preview,
    kind,
    attempts,
    started,
    Some(format!("connect failed after {attempts} attempts")),
    None,
    origin,
  );
  Ok(result)
}

#[tauri::command]
pub async fn send_zpl_tcp(
  host: String,
  port: u16,
  zpl: String,
  origin: Option<PrintOrigin>,
) -> Result<TcpSendResult, String> {
  let host = host.trim().to_string();
  validate(&host, port, zpl.len())?;
  let origin = origin.unwrap_or_default().sanitized();
  send_bytes_tcp_inner(&host, port, zpl.as_bytes(), &zpl, &origin).await
}

/// Sends arbitrary bytes (e.g. TSPL text + BITMAP binary block) to a raw TCP printer.
#[tauri::command]
pub async fn send_raw_tcp(
  host: String,
  port: u16,
  data: Vec<u8>,
  origin: Option<PrintOrigin>,
) -> Result<TcpSendResult, String> {
  let host = host.trim().to_string();
  validate(&host, port, data.len())?;
  let origin = origin.unwrap_or_default().sanitized();
  let preview = String::from_utf8_lossy(&data);
  send_bytes_tcp_inner(&host, port, &data, &preview, &origin).await
}

/// Connect failures mirror TcpSendResult, so the UI reuses its wording.
#[derive(Debug, PartialEq, Eq, serde::Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum TcpQueryResult {
  Done(StreamDone),
  Refused,
  Unreachable,
}

/// Not for plain print jobs: those use send_zpl_tcp, which never waits.
#[tauri::command]
pub async fn query_zpl_tcp(
  host: String,
  port: u16,
  zpl: String,
  deadline_ms: u64,
  on_chunk: Channel<String>,
  stops: tauri::State<'_, QueryStops>,
) -> Result<TcpQueryResult, String> {
  let stop = stops.begin(on_chunk.id());
  let mut sink = ChunkSink::new(&on_chunk);
  query_tcp(
    host.trim(),
    port,
    &zpl,
    Duration::from_millis(deadline_ms),
    &stop.flag,
    &mut sink,
  )
  .await
}

async fn query_tcp(
  host: &str,
  port: u16,
  zpl: &str,
  deadline: Duration,
  stop: &StopFlag,
  sink: &mut ChunkSink<'_>,
) -> Result<TcpQueryResult, String> {
  validate(host, port, zpl.len())?;

  let mut stream = match connect(host, port).await {
    Ok(s) => s,
    Err(ConnectError::Refused) => return Ok(TcpQueryResult::Refused),
    Err(ConnectError::Unreachable) => return Ok(TcpQueryResult::Unreachable),
  };

  write_all_timeout(&mut stream, zpl.as_bytes()).await?;
  Ok(TcpQueryResult::Done(
    stream_done(&mut stream, deadline, stop, sink).await?,
  ))
}

/// One local OS print queue for the picker. driver_name/port_name let the UI
/// hint which queues are likely Zebra/raw-capable (never for filtering).
#[derive(serde::Serialize)]
pub struct LocalPrinter {
  system_name: String,
  name: String,
  driver_name: String,
  port_name: String,
}

// Windows winspool defaults pDatatype to RAW; passing a CUPS MIME there would
// set an invalid datatype. CUPS needs the explicit raw format to bypass filters.
#[cfg(windows)]
const RAW_PROPS: &[(&str, &str)] = &[];
#[cfg(not(windows))]
const RAW_PROPS: &[(&str, &str)] = &[("document-format", "application/vnd.cups-raw")];

#[tauri::command]
pub async fn list_printers() -> Result<Vec<LocalPrinter>, String> {
  blocking(|| {
    // No default-printer lookup: printers::get_default_printer() has a Windows
    // dangling-deref when no default is set, and the UI sorts Zebra-first anyway.
    printers::get_printers()
      .into_iter()
      .map(|p| LocalPrinter {
        system_name: p.system_name,
        name: p.name,
        driver_name: p.driver_name,
        port_name: p.port_name,
      })
      .collect::<Vec<_>>()
  })
  .await
}

/// What the spooler knows about one queue, which is all the channel decision
/// can honestly use: port kind says how the device is attached, the driver
/// name feeds the profile table.
#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalProbe {
  pub exists: bool,
  pub queue: String,
  pub driver: String,
  pub port: String,
  /// `usb` | `network` | `wsd` | `legacy` | `local` | `none`
  pub port_kind: String,
}

fn port_kind(port: &str) -> &'static str {
  let upper = port.trim().to_ascii_uppercase();
  if upper.is_empty() {
    "none"
  } else if upper.starts_with("USB") {
    "usb"
  } else if upper.starts_with("WSD") {
    "wsd"
  } else if upper.starts_with("IP_") || upper.contains('.') {
    "network"
  } else if upper.starts_with("COM") || upper.starts_with("LPT") {
    "legacy"
  } else {
    "local"
  }
}

#[derive(serde::Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum NetworkProbe {
  Connected,
  Refused,
  Unreachable,
  Invalid { message: String },
}

/// Diagnostic-only TCP reachability check (no bytes sent). Keeps the 1.5 s
/// budget shorter than a print job; a stopped printer should not stall the wizard.
#[tauri::command]
pub async fn probe_network_printer(host: String, port: u16) -> NetworkProbe {
  let host = host.trim().to_string();
  if host.is_empty() || host.contains('/') || host.contains(char::is_whitespace) || port == 0 {
    return NetworkProbe::Invalid {
      message: if port == 0 {
        "invalid port".to_string()
      } else {
        "invalid host".to_string()
      },
    };
  }
  match tokio::time::timeout(
    Duration::from_millis(1500),
    tokio::net::TcpStream::connect((host.as_str(), port)),
  )
  .await
  {
    Ok(Ok(_stream)) => NetworkProbe::Connected,
    Ok(Err(e)) if e.kind() == std::io::ErrorKind::ConnectionRefused => NetworkProbe::Refused,
    Ok(Err(_)) | Err(_) => NetworkProbe::Unreachable,
  }
}

#[tauri::command]
pub async fn probe_local_printer(printer: String) -> Result<LocalProbe, String> {
  let queue = printer.clone();
  let found = tauri::async_runtime::spawn_blocking(move || {
    printers::get_printers()
      .into_iter()
      .find(|p| p.system_name == queue)
  })
  .await
  .map_err(|e| e.to_string())?;
  Ok(match found {
    Some(printer) => LocalProbe {
      exists: true,
      port_kind: port_kind(&printer.port_name).to_string(),
      queue: printer.system_name,
      driver: printer.driver_name,
      port: printer.port_name,
    },
    None => LocalProbe {
      exists: false,
      port_kind: "none".to_string(),
      queue: printer,
      driver: String::new(),
      port: String::new(),
    },
  })
}

#[tauri::command]
pub async fn send_zpl_local(
  printer: String,
  zpl: String,
  origin: Option<PrintOrigin>,
) -> Result<(), String> {
  check_payload(zpl.len())?;
  let started = Instant::now();
  let bytes = zpl.len();
  let payload = zpl.clone();
  let target_name = printer.clone();
  let origin = origin.unwrap_or_default().sanitized();
  let res = blocking(move || -> Result<(), String> {
    // Allowlist the caller's string against enumerated queues; never hand an
    // arbitrary name to the spooler.
    let target = printers::get_printers()
      .into_iter()
      .find(|p| p.system_name == printer)
      .ok_or_else(|| "unknown printer".to_string())?;
    let opts = printers::common::base::job::PrinterJobOptions {
      name: Some("zpl-designer"),
      raw_properties: RAW_PROPS,
      ..printers::common::base::job::PrinterJobOptions::none()
    };
    target
      .print(zpl.as_bytes(), opts)
      .map(|_| ())
      .map_err(|e| e.message)
  })
  .await?;
  let kept = res
    .as_ref()
    .err()
    .and_then(|_| print_log::save_payload(&payload))
    .map(|p| p.to_string_lossy().into_owned());
  print_log::append(&print_log::PrintLogEntry {
    ts: print_log::now_ms(),
    transport: "local".to_string(),
    target: target_name,
    bytes,
    result: if res.is_ok() { "sent" } else { "error" }.to_string(),
    attempts: 1,
    duration_ms: started.elapsed().as_millis() as u64,
    channel: Some("native".to_string()),
    file_name: origin.file_name.clone(),
    file_path: origin.file_path.clone(),
    copies: origin.copies,
    detail: res.as_ref().err().cloned(),
    payload_path: kept,
  });
  res
}

/// 二进制原始流（TSPL 的 BITMAP 数据段必须是二进制，不能是 ASCII 十六进制串）。
/// 前端把字节流做 base64 传进来，这里解码后按 RAW 类型直发队列。
fn dump_last_raw(raw: &[u8]) -> std::io::Result<()> {
  let path = std::env::temp_dir().join("lwlabel-last-raw.bin");
  std::fs::write(path, raw)
}

#[tauri::command]
pub async fn send_raw_local(
  printer: String,
  data_b64: String,
  origin: Option<PrintOrigin>,
) -> Result<(), String> {
  use base64::Engine;
  let raw = base64::engine::general_purpose::STANDARD
    .decode(data_b64.as_bytes())
    .map_err(|e| format!("bad payload: {e}"))?;
  check_payload(raw.len())?;
  // 留下最后一包原始字节，出偏差时可以直接解回来逐点比对（形如 %TEMP%\lwlabel-last-raw.bin）。
  let _ = dump_last_raw(&raw);
  let started = Instant::now();
  let bytes = raw.len();
  let payload = String::from_utf8_lossy(&raw).into_owned();
  let target_name = printer.clone();
  let origin = origin.unwrap_or_default().sanitized();
  let res = blocking(move || -> Result<(), String> {
    let target = printers::get_printers()
      .into_iter()
      .find(|p| p.system_name == printer)
      .ok_or_else(|| "unknown printer".to_string())?;
    let opts = printers::common::base::job::PrinterJobOptions {
      name: Some("zpl-designer"),
      raw_properties: RAW_PROPS,
      ..printers::common::base::job::PrinterJobOptions::none()
    };
    target.print(&raw, opts).map(|_| ()).map_err(|e| e.message)
  })
  .await?;
  let kept = res
    .as_ref()
    .err()
    .and_then(|_| print_log::save_payload(&payload))
    .map(|p| p.to_string_lossy().into_owned());
  print_log::append(&print_log::PrintLogEntry {
    ts: print_log::now_ms(),
    transport: "local-raw".to_string(),
    target: target_name,
    bytes,
    result: if res.is_ok() { "sent" } else { "error" }.to_string(),
    attempts: 1,
    duration_ms: started.elapsed().as_millis() as u64,
    channel: Some("raw".to_string()),
    file_name: origin.file_name.clone(),
    file_path: origin.file_path.clone(),
    copies: origin.copies,
    detail: res.as_ref().err().cloned(),
    payload_path: kept,
  });
  res
}

#[cfg(test)]
mod tests {
  use super::*;
  use crate::transport::ReplyEnd;
  use std::time::Duration;
  use tokio::io::{AsyncReadExt, AsyncWriteExt};

  #[test]
  fn rejects_empty_and_malformed_hosts() {
    assert!(validate("", 9100, 10).is_err());
    assert!(validate("http://x", 9100, 10).is_err());
    assert!(validate("a b", 9100, 10).is_err());
    assert!(validate("192.168.1.20", 9100, 10).is_ok());
    assert!(validate("printer.local", 9100, 10).is_ok());
  }

  #[test]
  fn rejects_port_zero_and_oversized_payload() {
    assert!(validate("h", 0, 10).is_err());
    assert!(validate("h", 9100, crate::transport::MAX_ZPL_BYTES + 1).is_err());
    assert!(validate("h", 9100, crate::transport::MAX_ZPL_BYTES).is_ok());
  }

  #[test]
  fn the_origin_payload_from_the_ui_deserializes() {
    // The exact shape `originArgs()` sends over IPC, camelCase included.
    let raw = r#"{"fileName":"箱贴-越阳","filePath":"E:/标签/箱贴-越阳.zpl","copies":2}"#;
    let origin: PrintOrigin = serde_json::from_str(raw).expect("origin");
    let origin = origin.sanitized();
    assert_eq!(origin.file_name.as_deref(), Some("箱贴-越阳"));
    assert_eq!(origin.file_path.as_deref(), Some("E:/标签/箱贴-越阳.zpl"));
    assert_eq!(origin.copies, Some(2));
  }

  #[test]
  fn a_missing_or_blank_origin_carries_nothing() {
    assert!(serde_json::from_str::<Option<PrintOrigin>>("null")
      .expect("null")
      .is_none());
    let blank: PrintOrigin =
      serde_json::from_str(r#"{"fileName":"  ","filePath":"","copies":null}"#).expect("blank");
    let blank = blank.sanitized();
    assert_eq!(blank.file_name, None);
    assert_eq!(blank.file_path, None);
    assert_eq!(blank.copies, None);
  }

  fn rt() -> tokio::runtime::Runtime {
    tokio::runtime::Builder::new_current_thread()
      .enable_all()
      .build()
      .unwrap()
  }

  #[test]
  fn sends_exact_bytes_to_a_listener() {
    rt().block_on(async {
      let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
      let port = listener.local_addr().unwrap().port();
      let server = tokio::spawn(async move {
        let (mut sock, _) = listener.accept().await.unwrap();
        let mut buf = Vec::new();
        tokio::io::AsyncReadExt::read_to_end(&mut sock, &mut buf)
          .await
          .unwrap();
        buf
      });
      let res = send_zpl_tcp("127.0.0.1".into(), port, "^XA^FDx^FS^XZ".into(), None)
        .await
        .unwrap();
      assert!(matches!(res, TcpSendResult::Sent));
      assert_eq!(server.await.unwrap(), b"^XA^FDx^FS^XZ");
    });
  }

  async fn query_collecting(port: u16, zpl: &str, deadline: Duration) -> (String, TcpQueryResult) {
    let (channel, texts) = crate::transport::collecting_channel();
    let mut sink = ChunkSink::new(&channel);
    let res = query_tcp(
      "127.0.0.1",
      port,
      zpl,
      deadline,
      &StopFlag::default(),
      &mut sink,
    )
    .await
    .unwrap();
    let body = texts.lock().unwrap().concat();
    (body, res)
  }

  async fn serve<F, Fut>(reply: F) -> u16
  where
    F: FnOnce(tokio::net::TcpStream) -> Fut + Send + 'static,
    Fut: std::future::Future<Output = ()> + Send,
  {
    let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
    let port = listener.local_addr().unwrap().port();
    tokio::spawn(async move {
      let (mut sock, _) = listener.accept().await.unwrap();
      let mut buf = [0u8; 1024];
      let _ = sock.read(&mut buf).await.unwrap();
      reply(sock).await;
    });
    port
  }

  #[test]
  fn query_streams_an_answer_that_comes_seconds_after_the_first() {
    rt().block_on(async {
      let port = serve(|mut sock| async move {
        sock.write_all(b"\x02030,0,0,0892\x03\r\n").await.unwrap();
        tokio::time::sleep(Duration::from_secs(2)).await;
        sock.write_all(b"HEADER 4711 END").await.unwrap();
      })
      .await;
      let (body, res) = query_collecting(
        port,
        "^XA~HS^FN1^FD4711^FS^HV1,20,HEADER ,END^XZ",
        Duration::from_secs(30),
      )
      .await;
      assert_eq!(body, "\u{2}030,0,0,0892\u{3}\r\nHEADER 4711 END");
      assert_eq!(
        res,
        TcpQueryResult::Done(StreamDone {
          end: ReplyEnd::Closed,
          chunks: 2
        })
      );
    });
  }

  #[test]
  fn query_ends_at_its_deadline_while_the_printer_keeps_the_socket_open() {
    rt().block_on(async {
      let port = serve(|mut sock| async move {
        sock
          .write_all(b"~DYPRE,A,G,4,2,:B64:gAE=:AAAA")
          .await
          .unwrap();
        tokio::time::sleep(Duration::from_secs(5)).await;
      })
      .await;
      let (body, res) =
        query_collecting(port, "^XA^HYR:PRE.GRF^XZ", Duration::from_millis(1500)).await;
      assert_eq!(body, "~DYPRE,A,G,4,2,:B64:gAE=:AAAA");
      assert!(matches!(
        res,
        TcpQueryResult::Done(StreamDone {
          end: ReplyEnd::Deadline,
          ..
        })
      ));
    });
  }

  #[test]
  fn query_ends_empty_when_the_printer_closes_without_a_reply() {
    rt().block_on(async {
      // Close without replying: print-only endpoints behave like this.
      let port = serve(|_sock| async {}).await;
      let (body, res) = query_collecting(port, "^XA^XZ", Duration::from_secs(30)).await;
      assert!(body.is_empty());
      assert_eq!(
        res,
        TcpQueryResult::Done(StreamDone {
          end: ReplyEnd::Closed,
          chunks: 0
        })
      );
    });
  }

  #[test]
  fn query_results_serialize_with_kind_end_and_chunks() {
    let json = serde_json::to_string(&TcpQueryResult::Done(StreamDone {
      end: ReplyEnd::Stopped,
      chunks: 2,
    }))
    .unwrap();
    assert_eq!(json, r#"{"kind":"done","end":"stopped","chunks":2}"#);
  }

  #[test]
  fn reports_refused_when_nothing_listens() {
    rt().block_on(async {
      // Bind then drop to get a loopback port that is momentarily free.
      let listener = tokio::net::TcpListener::bind("127.0.0.1:0").await.unwrap();
      let port = listener.local_addr().unwrap().port();
      drop(listener);
      let res = send_zpl_tcp("127.0.0.1".into(), port, "^XA^XZ".into(), None)
        .await
        .unwrap();
      assert!(matches!(res, TcpSendResult::Refused));
      let (_, res) = query_collecting(port, "^XA^XZ", Duration::from_secs(30)).await;
      assert_eq!(res, TcpQueryResult::Refused);
    });
  }
}
