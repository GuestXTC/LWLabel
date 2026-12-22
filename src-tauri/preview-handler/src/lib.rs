//! LWLabel Explorer preview handler.
//!
//! This crate builds `lwlabel-preview.dll` (COM in-proc server) and also
//! exposes a small Rust API used by the CLI renderer and unit tests.

pub mod design;
pub mod render;
#[cfg(windows)]
pub mod win;
