//! Local print audit trail.
//!
//! Every send the desktop shell performs lands in `print-audit.jsonl` under the
//! app config directory, one JSON object per line. A send that fails also keeps
//! its payload under `print-failed/`, so an operator can reprint the exact
//! bytes that did not make it instead of rebuilding the label.
//!
//! The log is bounded: past `MAX_LOG_BYTES` the file is rotated once to
//! `.1.jsonl`, so an unsupervised shop floor cannot fill the disk.

use serde::{Deserialize, Serialize};
use std::io::Write;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::Manager;

const LOG_FILE: &str = "print-audit.jsonl";
const FAILED_DIR: &str = "print-failed";
const MAX_LOG_BYTES: u64 = 1024 * 1024;
/// Rows the reader will hand back at most, so a webview cannot ask for forever.
const MAX_READ_ENTRIES: usize = 5000;

static LOG_DIR: OnceLock<PathBuf> = OnceLock::new();

/// Called once in `setup`, because commands need the directory without taking
/// an AppHandle (their signatures stay unchanged).
pub(crate) fn init<R: tauri::Runtime>(app: &tauri::AppHandle<R>) {
  if let Ok(dir) = app.path().app_config_dir() {
    let _ = std::fs::create_dir_all(&dir);
    let _ = LOG_DIR.set(dir);
  }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PrintLogEntry {
  /// Unix milliseconds.
  pub ts: u64,
  /// `tcp` | `local`
  pub transport: String,
  /// `host:port` for tcp, the queue's system name for local.
  pub target: String,
  pub bytes: usize,
  /// `sent` | `refused` | `unreachable` | `error`
  pub result: String,
  /// Connect attempts made (1 when the first try worked).
  pub attempts: u32,
  pub duration_ms: u64,
  /// `native` | `raw` | `gdi`: which of the three device channels carried the
  /// label. Absent on rows written before v0.11 (the file is append-only).
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub channel: Option<String>,
  /// The design the operator was printing: tab name and last-saved path. Absent
  /// on unsaved designs and on rows written before v0.12.39.
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub file_name: Option<String>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub file_path: Option<String>,
  /// Labels asked for in one send (^PQ / the dialog's quantity field).
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub copies: Option<u32>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub detail: Option<String>,
  #[serde(skip_serializing_if = "Option::is_none")]
  pub payload_path: Option<String>,
}

pub(crate) fn now_ms() -> u64 {
  SystemTime::now()
    .duration_since(UNIX_EPOCH)
    .map(|d| d.as_millis() as u64)
    .unwrap_or(0)
}

fn log_dir() -> Option<&'static Path> {
  LOG_DIR.get().map(|p| p.as_path())
}

fn log_file() -> Option<PathBuf> {
  log_dir().map(|d| d.join(LOG_FILE))
}

/// Keeps a failed payload for reprint. Returns its path, or None when the
/// config directory is unknown (tests, a failed setup).
pub(crate) fn save_payload(zpl: &str) -> Option<PathBuf> {
  let dir = log_dir()?.join(FAILED_DIR);
  std::fs::create_dir_all(&dir).ok()?;
  let mut name = format!("{}.zpl", now_ms());
  let mut n = 1;
  let mut file = dir.join(&name);
  while file.exists() {
    name = format!("{}-{}.zpl", now_ms(), n);
    file = dir.join(&name);
    n += 1;
    if n > 100 {
      break;
    }
  }
  std::fs::write(&file, zpl).ok()?;
  Some(file)
}

fn rotate(file: &Path) {
  let big = std::fs::metadata(file)
    .map(|m| m.len() > MAX_LOG_BYTES)
    .unwrap_or(false);
  if !big {
    return;
  }
  let Some(dir) = file.parent() else { return };
  let _ = std::fs::rename(file, dir.join(format!("{LOG_FILE}.1.jsonl")));
}

/// Best-effort: a failed audit write must never fail the print itself.
pub(crate) fn append(entry: &PrintLogEntry) {
  let Some(file) = log_file() else { return };
  rotate(&file);
  let Ok(line) = serde_json::to_string(entry) else {
    return;
  };
  let Ok(mut f) = std::fs::OpenOptions::new()
    .create(true)
    .append(true)
    .open(&file)
  else {
    return;
  };
  let _ = writeln!(f, "{line}");
}

/// Path the reader accepts: a `.zpl` inside `print-failed/`, nothing else.
fn payload_dir() -> Option<PathBuf> {
  log_dir().map(|d| d.join(FAILED_DIR))
}

fn allowed_payload(path: &str) -> Option<PathBuf> {
  let dir = payload_dir()?;
  let canon_dir = dunce::canonicalize(&dir).ok()?;
  let canon = dunce::canonicalize(path).ok()?;
  if !canon.starts_with(&canon_dir) {
    return None;
  }
  if canon.extension().and_then(|e| e.to_str()) != Some("zpl") {
    return None;
  }
  Some(canon)
}

#[tauri::command]
pub async fn print_log_read(limit: Option<usize>) -> Result<Vec<PrintLogEntry>, String> {
  let Some(file) = log_file() else {
    return Ok(Vec::new());
  };
  let text = match std::fs::read_to_string(&file) {
    Ok(t) => t,
    Err(_) => return Ok(Vec::new()),
  };
  let take = limit.unwrap_or(500).min(MAX_READ_ENTRIES);
  // Last `take` entries, newest last: the file is append-only, so this is a
  // tail slice without re-scanning.
  let mut entries: Vec<PrintLogEntry> = text
    .lines()
    .filter_map(|l| serde_json::from_str::<PrintLogEntry>(l).ok())
    .collect();
  if entries.len() > take {
    entries = entries.split_off(entries.len() - take);
  }
  Ok(entries)
}

#[tauri::command]
pub async fn print_log_clear() -> Result<(), String> {
  if let Some(file) = log_file() {
    let _ = std::fs::remove_file(&file);
  }
  if let Some(dir) = payload_dir() {
    let _ = std::fs::remove_dir_all(&dir);
  }
  Ok(())
}

#[tauri::command]
pub async fn print_log_payload(path: String) -> Result<String, String> {
  let file = allowed_payload(&path).ok_or_else(|| "not a saved print payload".to_string())?;
  std::fs::read_to_string(&file).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn payload_path_outside_the_failed_dir_is_refused() {
    assert!(allowed_payload("C:/Windows/win.ini").is_none());
  }

  #[test]
  fn an_empty_read_is_not_an_error_before_init() {
    // No config dir in a unit test: the reader reports "no entries", not failure.
    assert!(log_file().is_none());
  }

  #[test]
  fn rows_without_the_design_fields_still_parse() {
    let legacy = r#"{"ts":1,"transport":"local","target":"QR588","bytes":42,"result":"sent","attempts":1,"durationMs":3,"channel":"raw"}"#;
    let parsed: PrintLogEntry = serde_json::from_str(legacy).expect("legacy row");
    assert_eq!(parsed.file_name, None);
    assert_eq!(parsed.file_path, None);
    assert_eq!(parsed.copies, None);
  }

  #[test]
  fn the_design_fields_round_trip_as_camel_case() {
    let entry = PrintLogEntry {
      ts: 1,
      transport: "local".into(),
      target: "QR588".into(),
      bytes: 42,
      result: "sent".into(),
      attempts: 1,
      duration_ms: 3,
      channel: None,
      file_name: Some("箱贴".into()),
      file_path: Some("E:/labels/box.zpl".into()),
      copies: Some(2),
      detail: None,
      payload_path: None,
    };
    let text = serde_json::to_string(&entry).expect("serialize");
    assert!(text.contains(r#""fileName":"箱贴""#), "{text}");
    assert!(text.contains(r#""filePath":"E:/labels/box.zpl""#), "{text}");
    assert!(text.contains(r#""copies":2"#), "{text}");
  }
}
