//! OS-native credential storage (Windows Credential Manager, macOS Keychain,
//! Linux Secret Service). Keeps API keys out of localStorage/app-data JSON,
//! which live as plaintext on disk.

use std::sync::OnceLock;

use keyring::Entry;

use crate::transport::blocking;

/// LWLabel's own keyring service. Legacy ZPLab entries are still read and
/// deleted as a compatibility fallback so existing installs keep their keys.
const APP_SERVICE: &str = "LWLabel";
const BASE_IDENTIFIER: &str = "cn.lwlabel.desktop";
const LEGACY_SERVICE: &str = "ZPLab";
const LEGACY_IDENTIFIER: &str = "de.u8array.zplab";

static SERVICE: OnceLock<String> = OnceLock::new();
static LEGACY_SERVICES: OnceLock<Vec<String>> = OnceLock::new();

/// Keyed by app identifier, since Credential Manager is per user and the variants would collide.
pub(crate) fn init_service(identifier: &str) {
  let _ = SERVICE.set(service_for(identifier));
  let _ = LEGACY_SERVICES.set(legacy_services_for(identifier));
}

fn service_for(identifier: &str) -> String {
  if identifier == BASE_IDENTIFIER {
    APP_SERVICE.to_string()
  } else {
    format!("{APP_SERVICE} {identifier}")
  }
}

fn legacy_services_for(identifier: &str) -> Vec<String> {
  if identifier == BASE_IDENTIFIER {
    vec![LEGACY_SERVICE.to_string()]
  } else if identifier == format!("{BASE_IDENTIFIER}.msix") {
    vec![format!("{LEGACY_SERVICE} {LEGACY_IDENTIFIER}.msix")]
  } else if identifier == LEGACY_IDENTIFIER {
    vec![LEGACY_SERVICE.to_string()]
  } else {
    Vec::new()
  }
}

fn service() -> &'static str {
  SERVICE.get().map_or(APP_SERVICE, String::as_str)
}

fn legacy_entries(name: &str) -> Vec<Entry> {
  LEGACY_SERVICES
    .get()
    .map(Vec::as_slice)
    .unwrap_or(&[])
    .iter()
    .filter_map(|service| Entry::new(service, name).ok())
    .collect()
}

/// Typed credential error; the db connector consumes it via `#[from]`, the IPC
/// commands stringify it at the edge.
#[derive(Debug, thiserror::Error)]
pub(crate) enum CredError {
  #[error(transparent)]
  Keyring(#[from] keyring::Error),
  #[error("credential is not readable over IPC: {0}")]
  NotReadable(String),
  #[error("credential is not writable over IPC: {0}")]
  NotWritable(String),
}

fn entry(name: &str) -> Result<Entry, CredError> {
  Ok(Entry::new(service(), name)?)
}

/// Rust-internal read (db connector), unlike the IPC `credential_get`
/// command. Blocking; call via `transport::blocking`.
pub(crate) fn read_password(name: &str) -> Result<Option<String>, CredError> {
  let current = entry(name)?;
  match current.get_password() {
    Ok(v) => Ok(Some(v)),
    Err(keyring::Error::NoEntry) => {
      for legacy in legacy_entries(name) {
        match legacy.get_password() {
          Ok(v) => {
            // Best-effort copy to the new service; keep the legacy entry so an
            // interrupted upgrade can be retried on the next read.
            let _ = current.set_password(&v);
            return Ok(Some(v));
          }
          Err(keyring::Error::NoEntry) => continue,
          Err(e) => return Err(e.into()),
        }
      }
      Ok(None)
    }
    Err(e) => Err(e.into()),
  }
}

/// Rust-internal write (db connector stores the endpoint-bound blob). Blocking.
pub(crate) fn write_password(name: &str, value: &str) -> Result<(), CredError> {
  entry(name)?.set_password(value)?;
  Ok(())
}

/// Rust-internal delete; a missing entry is the desired end state. Blocking.
pub(crate) fn delete_password(name: &str) -> Result<(), CredError> {
  let mut outcome = match entry(name)?.delete_credential() {
    Ok(()) | Err(keyring::Error::NoEntry) => Ok(()),
    Err(e) => Err(CredError::from(e)),
  };
  for legacy in legacy_entries(name) {
    match legacy.delete_credential() {
      Ok(()) | Err(keyring::Error::NoEntry) => {}
      Err(e) => {
        if outcome.is_ok() {
          outcome = Err(e.into());
        }
      }
    }
  }
  outcome
}

/// db-profile passwords flow keychain -> Rust connector only (db.rs
/// `password_cred`): the webview may delete them but never read or write them
/// over the generic IPC (writes go through the endpoint-binding `db_set_password`).
pub(crate) const RUST_ONLY_PREFIX: &str = "db-profile-";

/// Credential-name prefixes the generic IPC may never read or write: the
/// db-profile passwords, the host-bound Labelary key (`preview.rs`), and AI
/// provider API keys (managed only through `ai_key_set` / `ai_key_delete`).
const RUST_ONLY_PREFIXES: [&str; 3] = [RUST_ONLY_PREFIX, "preview-", "ai-provider-key-"];

/// Windows Credential Manager matches target names case-insensitively, so the
/// guard must too or `DB-PROFILE-x` slips past yet resolves the same secret.
/// Allocation-free ASCII prefix compare.
pub(crate) fn is_rust_only(name: &str) -> bool {
  RUST_ONLY_PREFIXES.iter().any(|prefix| {
    name
      .as_bytes()
      .get(..prefix.len())
      .is_some_and(|p| p.eq_ignore_ascii_case(prefix.as_bytes()))
  })
}

#[tauri::command]
pub async fn credential_get(name: String) -> Result<Option<String>, String> {
  if is_rust_only(&name) {
    return Err(CredError::NotReadable(name).to_string());
  }
  // keyring is blocking (DBus/OS calls); keep it off the async runtime.
  blocking(move || read_password(&name))
    .await?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn credential_set(name: String, value: String) -> Result<(), String> {
  if is_rust_only(&name) {
    return Err(CredError::NotWritable(name).to_string());
  }
  blocking(move || write_password(&name, &value))
    .await?
    .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn credential_delete(name: String) -> Result<(), String> {
  blocking(move || delete_password(&name))
    .await?
    .map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn app_identifier_uses_lwlabel_service_and_keeps_legacy_lookup() {
    let base: serde_json::Value = serde_json::from_str(include_str!("../tauri.conf.json")).unwrap();
    let msix: serde_json::Value =
      serde_json::from_str(include_str!("../tauri.msix.conf.json")).unwrap();
    assert_eq!(base["identifier"], BASE_IDENTIFIER);
    assert_eq!(service_for(BASE_IDENTIFIER), "LWLabel");
    assert_eq!(legacy_services_for(BASE_IDENTIFIER), vec!["ZPLab"]);
    let msix_identifier = msix["identifier"].as_str().unwrap();
    assert_eq!(msix_identifier, "cn.lwlabel.desktop.msix");
    assert_eq!(
      service_for(msix_identifier),
      "LWLabel cn.lwlabel.desktop.msix"
    );
    assert_eq!(
      legacy_services_for(msix_identifier),
      vec!["ZPLab de.u8array.zplab.msix"]
    );
  }

  #[test]
  fn db_profile_credentials_are_not_readable_over_ipc() {
    let rt = tokio::runtime::Builder::new_current_thread()
      .enable_all()
      .build()
      .unwrap();
    let err = rt
      .block_on(credential_get("db-profile-p1".into()))
      .unwrap_err();
    assert!(err.contains("not readable"));
    // Case-variant must not slip past the guard (Windows CredMan is case-insensitive).
    let err = rt
      .block_on(credential_get("DB-PROFILE-p1".into()))
      .unwrap_err();
    assert!(err.contains("not readable"));
  }

  #[test]
  fn db_profile_credentials_are_not_writable_over_ipc() {
    let rt = tokio::runtime::Builder::new_current_thread()
      .enable_all()
      .build()
      .unwrap();
    let err = rt
      .block_on(credential_set("db-profile-p1".into(), "x".into()))
      .unwrap_err();
    assert!(err.contains("not writable"));
  }

  #[test]
  fn ai_provider_keys_are_not_readable_or_writable_over_ipc() {
    let rt = tokio::runtime::Builder::new_current_thread()
      .enable_all()
      .build()
      .unwrap();
    for name in ["ai-provider-key-deepseek-1", "AI-PROVIDER-KEY-deepseek-1"] {
      let err = rt.block_on(credential_get(name.into())).unwrap_err();
      assert!(err.contains("not readable"), "{err}");
      let err = rt
        .block_on(credential_set(name.into(), "sk-test".into()))
        .unwrap_err();
      assert!(err.contains("not writable"), "{err}");
    }
  }
}
