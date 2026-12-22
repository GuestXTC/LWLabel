//! Freedesktop thumbnailer for `.lw` files.
//!
//! Invoked by GNOME Files (Nautilus), Dolphin, Thunar and other file managers
//! through `/usr/share/thumbnailers/lwlabel.thumbnailer`:
//!   lwlabel-thumbnailer <input.lw> <output.png> [size] [uri] [fonts-dir]

use lwlabel_preview::render::{encode_png, render_lw_to_rgba};
use std::env;
use std::fs;
use std::path::{Path, PathBuf};
use std::process::ExitCode;
use std::time::UNIX_EPOCH;

const USAGE: &str = "usage: lwlabel-thumbnailer <input.lw> <output.png> [size] [uri] [fonts-dir]";

fn find_fonts_dir(explicit: Option<PathBuf>) -> Option<PathBuf> {
  if let Some(dir) = explicit {
    return Some(dir);
  }
  if let Some(dir) = env::var_os("LWLABEL_FONTS_DIR").map(PathBuf::from) {
    if dir.is_dir() {
      return Some(dir);
    }
  }
  let mut candidates: Vec<PathBuf> = Vec::new();
  if let Ok(exe) = env::current_exe() {
    if let Some(bin_dir) = exe.parent() {
      candidates.push(bin_dir.join("../lib/LWLabel/resources/fonts"));
      candidates.push(bin_dir.join("../lib64/LWLabel/resources/fonts"));
      candidates.push(bin_dir.join("../resources/fonts"));
      candidates.push(bin_dir.join("resources/fonts"));
    }
  }
  candidates.push(PathBuf::from("/usr/lib/LWLabel/resources/fonts"));
  candidates.push(PathBuf::from("/usr/lib64/LWLabel/resources/fonts"));
  candidates.push(PathBuf::from("/usr/local/lib/LWLabel/resources/fonts"));
  candidates.into_iter().find(|candidate| candidate.is_dir())
}

fn file_uri(input: &Path) -> String {
  let path = fs::canonicalize(input).unwrap_or_else(|_| input.to_path_buf());
  let encoded: String = path
    .to_string_lossy()
    .chars()
    .map(|c| match c {
      '%' => "%25".to_string(),
      ' ' => "%20".to_string(),
      '#' => "%23".to_string(),
      '?' => "%3F".to_string(),
      _ => c.to_string(),
    })
    .collect();
  format!("file://{encoded}")
}

fn main() -> ExitCode {
  let args: Vec<String> = env::args().skip(1).collect();
  if args.len() < 2 {
    eprintln!("{USAGE}");
    return ExitCode::from(2);
  }
  let input = PathBuf::from(&args[0]);
  let output = PathBuf::from(&args[1]);
  let size = args
    .get(2)
    .and_then(|v| v.parse::<u32>().ok())
    .unwrap_or(256)
    .clamp(16, 4096);
  let fonts = find_fonts_dir(args.get(4).map(PathBuf::from));

  let text = match fs::read_to_string(&input) {
    Ok(text) => text,
    Err(e) => {
      eprintln!("lwlabel-thumbnailer: cannot read {}: {e}", input.display());
      return ExitCode::from(1);
    }
  };
  let image = match render_lw_to_rgba(&text, fonts.as_deref(), size) {
    Ok(image) => image,
    Err(e) => {
      eprintln!("lwlabel-thumbnailer: {e}");
      return ExitCode::from(1);
    }
  };

  // The freedesktop thumbnail cache uses these fields to detect stale entries.
  let uri = args
    .get(3)
    .filter(|value| !value.is_empty() && !value.starts_with('%'))
    .cloned()
    .unwrap_or_else(|| file_uri(&input));
  let mut metadata: Vec<(&str, String)> = vec![("Thumb::URI", uri)];
  if let Ok(modified) = fs::metadata(&input).and_then(|meta| meta.modified()) {
    if let Ok(age) = modified.duration_since(UNIX_EPOCH) {
      metadata.push(("Thumb::MTime", age.as_secs().to_string()));
    }
  }
  if let Ok(software) = env::var("LWLABEL_VERSION") {
    metadata.push(("Software", format!("LWLabel {software}")));
  }

  let bytes = match encode_png(&image, &metadata) {
    Ok(bytes) => bytes,
    Err(e) => {
      eprintln!("lwlabel-thumbnailer: {e}");
      return ExitCode::from(1);
    }
  };
  if let Err(e) = fs::write(&output, bytes) {
    let _ = fs::remove_file(&output);
    eprintln!(
      "lwlabel-thumbnailer: cannot write {}: {e}",
      output.display()
    );
    return ExitCode::from(1);
  }
  ExitCode::SUCCESS
}
