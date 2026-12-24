//! 文件关联入口：装包时把 .lw / 旧 .prn / .xtc 关联到本程序，Windows 双击文件后会把路径作为
//! 命令行参数传进来。这里负责从参数里找出那个设计文件，并提供读取命令——走
//! Rust 读盘是为了绕开 fs 插件的作用域（该路径不是用户从对话框选的，不在授权范围内）。

use std::path::Path;
use std::sync::atomic::{AtomicBool, Ordering};
use std::sync::Mutex;

/// 可被命令行/双击带入的文件扩展名：本程序的 .lw 设计文件、旧 .prn / .zpl / .json，
/// 以及 `.ddl` / `.xtc` 标签文件（内容由前端按内容分流导入）。
const DESIGN_EXTS: [&str; 6] = ["lw", "prn", "zpl", "json", "ddl", "xtc"];

/// 前端监听器是否已就绪；未就绪时单实例转发的路径先暂存，避免启动瞬间
/// 双击第二个文件时事件被丢掉。前端注册监听后调用 `open_design_ready` 取走。
static FRONTEND_READY: AtomicBool = AtomicBool::new(false);
static PENDING_OPEN: Mutex<Option<String>> = Mutex::new(None);

/// 单实例回调调用：前端已就绪则返回路径供 emit，否则暂存等待前端取走。
pub fn deliver_or_queue(path: String) -> Option<String> {
  if FRONTEND_READY.load(Ordering::Acquire) {
    return Some(path);
  }
  if let Ok(mut pending) = PENDING_OPEN.lock() {
    *pending = Some(path);
  }
  None
}

/// 前端已注册 open-design-file 监听；返回启动期间暂存的路径（若有）。
#[tauri::command]
pub fn open_design_ready() -> Option<String> {
  FRONTEND_READY.store(true, Ordering::Release);
  PENDING_OPEN
    .lock()
    .ok()
    .and_then(|mut pending| pending.take())
}

/// 从命令行参数里挑出第一个存在且扩展名是设计文件的路径。
/// 跳过开关式参数（以 `-` 开头），exe 自身（.exe）自然不会被匹配。
pub fn design_path_from_args<S: AsRef<str>>(args: &[S]) -> Option<String> {
  args
    .iter()
    .map(|a| a.as_ref())
    .filter(|a| !a.starts_with('-'))
    .find(|a| {
      let path = Path::new(a);
      let ext = path
        .extension()
        .map(|e| e.to_string_lossy().to_lowercase())
        .unwrap_or_default();
      DESIGN_EXTS.contains(&ext.as_str()) && path.is_file()
    })
    .map(|a| a.to_string())
}

/// 启动时（双击 / 命令行带文件）要打开的设计文件；没有则返回 null。
#[tauri::command]
pub fn open_design_arg() -> Option<String> {
  let args: Vec<String> = std::env::args().collect();
  design_path_from_args(&args)
}

/// 读取设计文件原文。前端拿到路径后用这个命令读，无需 fs 作用域授权。
#[tauri::command]
pub fn read_design_file(path: String) -> Result<String, String> {
  std::fs::read_to_string(&path).map_err(|e| e.to_string())
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn picks_a_design_extension_and_ignores_the_exe_and_flags() {
    let dir = std::env::temp_dir();
    let file = dir.join("lwlabel_os_open_probe.zpl");
    std::fs::write(&file, "{}").unwrap();
    let path = file.to_string_lossy().to_string();
    let args = vec![
      "C:\\Program Files\\LWLabel\\LWLabel.exe".to_string(),
      "--flag".to_string(),
      path.clone(),
    ];
    assert_eq!(design_path_from_args(&args), Some(path));
    std::fs::remove_file(&file).ok();
  }

  #[test]
  fn returns_none_without_a_design_file() {
    let args = vec!["LWLabel.exe".to_string(), "--silent".to_string()];
    assert_eq!(design_path_from_args(&args), None);
  }

  #[test]
  fn queues_second_instance_path_until_frontend_is_ready() {
    assert_eq!(deliver_or_queue("C:\\a\\first.xtc".into()), None);
    assert_eq!(open_design_ready().as_deref(), Some("C:\\a\\first.xtc"));
    assert_eq!(
      deliver_or_queue("C:\\a\\second.xtc".into()).as_deref(),
      Some("C:\\a\\second.xtc")
    );
    assert_eq!(open_design_ready(), None);
  }

  #[test]
  fn picks_ddl_files_too() {
    let dir = std::env::temp_dir();
    let file = dir.join("lwlabel_os_open_probe.xtc");
    std::fs::write(&file, "<ddl/>").unwrap();
    let path = file.to_string_lossy().to_string();
    let args = vec!["LWLabel.exe".to_string(), path.clone()];
    assert_eq!(design_path_from_args(&args), Some(path));
    std::fs::remove_file(&file).ok();
  }
}
