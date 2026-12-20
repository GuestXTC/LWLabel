//! Local template library: a user-picked directory whose `.lw` / `.json`
//! design files are listed as templates and written back when saving.
//!
//! The directory only becomes readable/writable through the native pick
//! command below; every later operation receives the granted root plus a
//! relative path, so arbitrary filesystem access stays out of the webview.

use std::ffi::OsStr;
use std::fs;
use std::path::{Path, PathBuf};
use std::time::UNIX_EPOCH;

use serde::Serialize;
use tauri::Manager;
use tauri_plugin_dialog::DialogExt;

use crate::scope::PathGrants;

const MAX_DEPTH: usize = 4;
const MAX_FILES: usize = 1000;
const MAX_FILE_BYTES: u64 = 20 * 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LocalTemplateFile {
  /// Path relative to the granted root, always using `/` separators.
  pub path: String,
  pub text: String,
  pub modified_ms: Option<u64>,
}

fn canon(path: impl AsRef<Path>) -> Result<PathBuf, String> {
  dunce::canonicalize(path).map_err(|e| e.to_string())
}

fn validate_granted_dir(state: &PathGrants, dir: &str) -> Result<PathBuf, String> {
  let root = canon(dir)?;
  if !root.is_dir() {
    return Err("Template directory does not exist.".into());
  }
  if !state.is_granted(&root.to_string_lossy()) {
    return Err("Template directory is not authorized. Pick it again.".into());
  }
  Ok(root)
}

fn is_template_file(path: &Path) -> bool {
  path
    .extension()
    .and_then(OsStr::to_str)
    .map(|ext| ext.eq_ignore_ascii_case("lw") || ext.eq_ignore_ascii_case("json"))
    .unwrap_or(false)
}

fn validate_relative(relative: &str) -> Result<Vec<&str>, String> {
  if relative.is_empty()
    || relative.starts_with('/')
    || relative.contains('\\')
    || relative.contains('\0')
  {
    return Err("Invalid template path.".into());
  }
  let parts: Vec<&str> = relative.split('/').collect();
  if parts.is_empty()
    || parts
      .iter()
      .any(|part| part.is_empty() || *part == "." || *part == "..")
  {
    return Err("Invalid template path.".into());
  }
  if parts.iter().any(|part| {
    part
      .chars()
      .any(|ch| ch.is_control() || matches!(ch, '<' | '>' | ':' | '"' | '|' | '?' | '*' | '\\'))
  }) {
    return Err("Invalid template path.".into());
  }
  if !is_template_file(Path::new(relative)) {
    return Err("Only .lw and .json template files are supported.".into());
  }
  Ok(parts)
}

fn modified_ms(meta: &fs::Metadata) -> Option<u64> {
  meta
    .modified()
    .ok()
    .and_then(|at| at.duration_since(UNIX_EPOCH).ok())
    .map(|d| d.as_millis() as u64)
}

fn walk(root: &Path, dir: &Path, depth: usize, out: &mut Vec<PathBuf>) -> Result<(), String> {
  let entries = fs::read_dir(dir).map_err(|e| e.to_string())?;
  for entry in entries {
    let entry = entry.map_err(|e| e.to_string())?;
    let file_type = entry.file_type().map_err(|e| e.to_string())?;
    // Symlinks are skipped so a link inside the folder can never pull in or
    // overwrite something outside the granted root.
    if file_type.is_symlink() {
      continue;
    }
    let path = entry.path();
    if file_type.is_dir() {
      if depth >= MAX_DEPTH {
        continue;
      }
      let name = entry.file_name();
      if name.to_string_lossy().starts_with('.') {
        continue;
      }
      walk(root, &path, depth + 1, out)?;
    } else if file_type.is_file() && is_template_file(&path) {
      out.push(path);
      if out.len() >= MAX_FILES {
        return Ok(());
      }
    }
  }
  let _ = root;
  Ok(())
}

fn relative_string(root: &Path, path: &Path) -> Option<String> {
  let rel = path.strip_prefix(root).ok()?;
  Some(
    rel
      .components()
      .map(|part| part.as_os_str().to_string_lossy().into_owned())
      .collect::<Vec<_>>()
      .join("/"),
  )
}

fn list_in_root(root: &Path) -> Result<Vec<LocalTemplateFile>, String> {
  let mut paths = Vec::new();
  walk(root, root, 0, &mut paths)?;
  paths.sort();
  let mut files = Vec::new();
  for path in paths {
    let Ok(meta) = fs::metadata(&path) else {
      continue;
    };
    if !meta.is_file() || meta.len() > MAX_FILE_BYTES {
      continue;
    }
    let Ok(text) = fs::read_to_string(&path) else {
      continue;
    };
    let Some(relative) = relative_string(root, &path) else {
      continue;
    };
    files.push(LocalTemplateFile {
      path: relative,
      text,
      modified_ms: modified_ms(&meta),
    });
  }
  Ok(files)
}

fn read_in_root(root: &Path, relative: &str) -> Result<String, String> {
  let parts = validate_relative(relative)?;
  let (file_name, parents) = parts.split_last().expect("validated non-empty");
  let mut dir = root.to_path_buf();
  // Check every intermediate component explicitly: symlink_metadata on the
  // final path alone would follow a symlinked parent directory outside root.
  for part in parents {
    dir.push(part);
    let meta = fs::symlink_metadata(&dir).map_err(|e| e.to_string())?;
    if meta.file_type().is_symlink() || !meta.is_dir() {
      return Err("Template path is not a regular folder.".into());
    }
  }
  let path = dir.join(file_name);
  let meta = fs::symlink_metadata(&path).map_err(|e| e.to_string())?;
  if meta.file_type().is_symlink() || !meta.is_file() {
    return Err("Template file is not readable.".into());
  }
  if meta.len() > MAX_FILE_BYTES {
    return Err("Template file is too large.".into());
  }
  fs::read_to_string(path).map_err(|e| e.to_string())
}

fn write_in_root(root: &Path, relative: &str, text: &str) -> Result<(), String> {
  let parts = validate_relative(relative)?;
  let (file_name, parents) = parts.split_last().expect("validated non-empty");
  let mut dir = root.to_path_buf();
  for part in parents {
    dir.push(part);
    match fs::symlink_metadata(&dir) {
      Ok(meta) => {
        if meta.file_type().is_symlink() || !meta.is_dir() {
          return Err("Template path is not a regular folder.".into());
        }
      }
      Err(err) if err.kind() == std::io::ErrorKind::NotFound => {
        fs::create_dir(&dir).map_err(|e| e.to_string())?;
      }
      Err(err) => return Err(err.to_string()),
    }
  }
  let target = dir.join(file_name);
  if let Ok(meta) = fs::symlink_metadata(&target) {
    if meta.file_type().is_symlink() || meta.is_dir() {
      return Err("Template path is not a regular file.".into());
    }
  }
  fs::write(target, text.as_bytes()).map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn pick_template_dir(
  app: tauri::AppHandle,
  suggest: Option<String>,
) -> Result<Option<String>, String> {
  let dialog_app = app.clone();
  let picked = tauri::async_runtime::spawn_blocking(move || {
    let mut dialog = dialog_app.dialog().file();
    if let Some(prev) = suggest.as_deref().map(Path::new) {
      if prev.is_dir() {
        dialog = dialog.set_directory(prev);
      } else if let Some(parent) = prev.parent().filter(|p| p.is_dir()) {
        dialog = dialog.set_directory(parent);
      }
    }
    dialog.blocking_pick_folder()
  })
  .await
  .map_err(|e| e.to_string())?;
  let Some(picked) = picked else {
    return Ok(None);
  };
  let path = picked.into_path().map_err(|e| e.to_string())?;
  let root = canon(&path)?;
  app.state::<PathGrants>().grant_persistent(root.clone());
  Ok(Some(root.to_string_lossy().into_owned()))
}

#[tauri::command]
pub fn list_local_templates(
  state: tauri::State<'_, PathGrants>,
  dir: String,
) -> Result<Vec<LocalTemplateFile>, String> {
  let root = validate_granted_dir(&state, &dir)?;
  list_in_root(&root)
}

#[tauri::command]
pub fn read_local_template(
  state: tauri::State<'_, PathGrants>,
  dir: String,
  path: String,
) -> Result<String, String> {
  let root = validate_granted_dir(&state, &dir)?;
  read_in_root(&root, &path)
}

#[tauri::command]
pub fn write_local_template(
  state: tauri::State<'_, PathGrants>,
  dir: String,
  path: String,
  text: String,
) -> Result<(), String> {
  let root = validate_granted_dir(&state, &dir)?;
  write_in_root(&root, &path, &text)
}

#[cfg(test)]
mod tests {
  use super::*;

  fn scratch(name: &str) -> PathBuf {
    let dir = std::env::temp_dir()
      .join("lwlabel-local-templates")
      .join(name);
    let _ = fs::remove_dir_all(&dir);
    fs::create_dir_all(&dir).unwrap();
    dunce::canonicalize(dir).unwrap()
  }

  #[test]
  fn relative_paths_reject_escape_and_foreign_types() {
    assert!(validate_relative("label.lw").is_ok());
    assert!(validate_relative("box/label.json").is_ok());
    assert!(validate_relative("../label.lw").is_err());
    assert!(validate_relative("box/../label.lw").is_err());
    assert!(validate_relative("/label.lw").is_err());
    assert!(validate_relative("box\\label.lw").is_err());
    assert!(validate_relative("C:label.lw").is_err());
    assert!(validate_relative("notes.txt").is_err());
    assert!(validate_relative("").is_err());
  }

  #[test]
  fn writes_reads_and_lists_templates_recursively() {
    let root = scratch("roundtrip");
    write_in_root(&root, "one.lw", "{\"a\":1}").unwrap();
    write_in_root(&root, "box/two.lw", "{\"b\":2}").unwrap();
    fs::write(root.join("skip.txt"), "not a template").unwrap();
    let files = list_in_root(&root).unwrap();
    let paths: Vec<&str> = files.iter().map(|f| f.path.as_str()).collect();
    assert_eq!(paths, vec!["box/two.lw", "one.lw"]);
    assert_eq!(read_in_root(&root, "box/two.lw").unwrap(), "{\"b\":2}");
  }

  #[test]
  fn overwrites_existing_template_in_place() {
    let root = scratch("overwrite");
    write_in_root(&root, "box/one.lw", "old").unwrap();
    write_in_root(&root, "box/one.lw", "new").unwrap();
    assert_eq!(read_in_root(&root, "box/one.lw").unwrap(), "new");
  }

  #[cfg(unix)]
  #[test]
  fn refuses_symlinks_inside_the_root() {
    use std::os::unix::fs::symlink;
    let root = scratch("symlinks");
    let outside = scratch("outside");
    fs::write(outside.join("secret.lw"), "secret").unwrap();
    symlink(&outside, root.join("link")).unwrap();
    symlink(outside.join("secret.lw"), root.join("alias.lw")).unwrap();
    assert!(write_in_root(&root, "link/x.lw", "x").is_err());
    assert!(read_in_root(&root, "link/secret.lw").is_err());
    assert!(read_in_root(&root, "alias.lw").is_err());
    let files = list_in_root(&root).unwrap();
    assert!(files.is_empty());
  }
}
