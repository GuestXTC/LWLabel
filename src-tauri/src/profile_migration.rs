//! One-time migration from the upstream ZPLab application identifier to
//! LWLabel's own identifier.
//!
//! Tauri derives the WebView profile directory, app config directory and audit
//! files from the bundle identifier. Changing the identifier would otherwise
//! make existing installs start with empty settings, templates and grants, so
//! we copy the legacy profile trees into place before the webview is created.
//! The old tree is left intact so a retained older build keeps working too.

use std::fs;
use std::io;
use std::path::{Path, PathBuf};

const OLD_ID: &str = "de.u8array.zplab";
const NEW_ID: &str = "cn.lwlabel.desktop";

/// Copy legacy profile directories to the new identifier. Best effort: a
/// failure leaves the old directory untouched and the app simply starts fresh.
pub(crate) fn migrate_legacy_profile() {
  for (old, new) in platform_pairs() {
    migrate_dir(&old, &new);
  }
}

fn migrate_dir(old: &Path, new: &Path) {
  if !old.is_dir() || new.exists() {
    return;
  }
  if let Some(parent) = new.parent() {
    if fs::create_dir_all(parent).is_err() {
      return;
    }
  }
  // Copy rather than rename: the user may still launch the retained 0.0.44
  // build, which reads the legacy directory. A partial copy is discarded so
  // the next launch retries cleanly.
  if copy_dir_all(old, new).is_err() {
    let _ = fs::remove_dir_all(new);
  }
}

fn copy_dir_all(src: &Path, dst: &Path) -> io::Result<()> {
  fs::create_dir_all(dst)?;
  for entry in fs::read_dir(src)? {
    let entry = entry?;
    let kind = entry.file_type()?;
    if kind.is_dir() {
      copy_dir_all(&entry.path(), &dst.join(entry.file_name()))?;
    } else if kind.is_file() {
      fs::copy(entry.path(), dst.join(entry.file_name()))?;
    }
  }
  Ok(())
}

#[cfg(target_os = "windows")]
fn platform_pairs() -> Vec<(PathBuf, PathBuf)> {
  let mut pairs = Vec::new();
  for key in ["LOCALAPPDATA", "APPDATA"] {
    if let Some(base) = std::env::var_os(key).map(PathBuf::from) {
      pairs.push((base.join(OLD_ID), base.join(NEW_ID)));
      pairs.push((
        base.join(format!("{OLD_ID}.msix")),
        base.join(format!("{NEW_ID}.msix")),
      ));
    }
  }
  pairs
}

#[cfg(target_os = "macos")]
fn platform_pairs() -> Vec<(PathBuf, PathBuf)> {
  let Some(home) = std::env::var_os("HOME").map(PathBuf::from) else {
    return Vec::new();
  };
  [
    "Library/Application Support",
    "Library/Caches",
    "Library/WebKit",
    "Library/HTTPStorages",
  ]
  .into_iter()
  .map(|sub| {
    let base = home.join(sub);
    (base.join(OLD_ID), base.join(NEW_ID))
  })
  .collect()
}

#[cfg(all(unix, not(target_os = "macos")))]
fn platform_pairs() -> Vec<(PathBuf, PathBuf)> {
  let home = std::env::var_os("HOME").map(PathBuf::from);
  let lookup = |var: &str, fallback: &str| {
    std::env::var_os(var)
      .map(PathBuf::from)
      .or_else(|| home.as_ref().map(|h| h.join(fallback)))
  };
  [
    ("XDG_CONFIG_HOME", ".config"),
    ("XDG_DATA_HOME", ".local/share"),
    ("XDG_CACHE_HOME", ".cache"),
  ]
  .into_iter()
  .filter_map(|(var, fallback)| lookup(var, fallback))
  .map(|base| (base.join(OLD_ID), base.join(NEW_ID)))
  .collect()
}

#[cfg(not(any(unix, target_os = "windows")))]
fn platform_pairs() -> Vec<(PathBuf, PathBuf)> {
  Vec::new()
}

#[cfg(test)]
mod tests {
  use super::*;

  fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir().join(format!("lwlabel-profile-migration-{name}"));
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dir
  }

  #[test]
  fn copies_legacy_tree_into_new_identifier_without_removing_old() {
    let root = scratch("copy");
    let old = root.join(OLD_ID);
    let new = root.join(NEW_ID);
    fs::create_dir_all(old.join("EBWebView/Default")).unwrap();
    fs::write(old.join("print-audit.jsonl"), "line\n").unwrap();
    fs::write(old.join("EBWebView/Default/Local Storage"), "data").unwrap();

    migrate_dir(&old, &new);

    assert!(old.exists());
    assert_eq!(
      fs::read_to_string(old.join("print-audit.jsonl")).unwrap(),
      "line\n"
    );
    assert_eq!(
      fs::read_to_string(new.join("print-audit.jsonl")).unwrap(),
      "line\n"
    );
    assert_eq!(
      fs::read_to_string(new.join("EBWebView/Default/Local Storage")).unwrap(),
      "data"
    );
    let _ = fs::remove_dir_all(root);
  }

  #[test]
  fn existing_new_profile_is_never_overwritten() {
    let root = scratch("existing");
    let old = root.join(OLD_ID);
    let new = root.join(NEW_ID);
    fs::create_dir_all(&old).unwrap();
    fs::create_dir_all(&new).unwrap();
    fs::write(old.join("old.txt"), "old").unwrap();
    fs::write(new.join("new.txt"), "new").unwrap();

    migrate_dir(&old, &new);

    assert!(old.join("old.txt").exists());
    assert!(!new.join("old.txt").exists());
    assert_eq!(fs::read_to_string(new.join("new.txt")).unwrap(), "new");
    let _ = fs::remove_dir_all(root);
  }
}
