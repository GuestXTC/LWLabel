// Prevents an extra console window on Windows release builds.
#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

fn main() {
  // SAFETY: the program has started no thread yet.
  let cleared = unsafe { lwlabel_lib::clear_inherited_pg_env() };
  lwlabel_lib::run(cleared);
}
