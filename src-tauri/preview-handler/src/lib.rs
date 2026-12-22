//! LWLabel preview components.
//!
//! This crate builds `lwlabel-preview.dll` (Windows Explorer COM server), a
//! static library consumed by the macOS Quick Look extension, and the
//! `lwlabel-thumbnailer` command used by freedesktop thumbnail factories. All
//! three share the same `.lw` → SVG → PNG renderer.

pub mod design;
#[cfg(feature = "cli")]
pub mod ffi;
pub mod render;
#[cfg(windows)]
pub mod win;
