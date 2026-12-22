//! C ABI exposed to the macOS Quick Look extension. The extension calls
//! `lwlabel_render_png`, turns the returned bytes into an `NSImage`, and frees
//! the buffer with `lwlabel_free_buffer`.

use crate::render::{encode_png, render_lw_to_rgba};
use std::ffi::{c_char, CStr};
use std::path::PathBuf;
use std::ptr;

/// Render `input_path` into a PNG buffer. Returns 0 on success and stores the
/// allocated buffer in `out_ptr`/`out_len`; the caller must release it with
/// [`lwlabel_free_buffer`]. Negative values indicate invalid arguments, an
/// unreadable file, a rendering error, an encoding error, or an oversized
/// output respectively.
///
/// # Safety
/// `input_path` must be a valid NUL-terminated string; `fonts_dir` may be null
/// or a valid NUL-terminated string; `out_ptr` and `out_len` must be valid
/// writable pointers.
#[no_mangle]
pub unsafe extern "C" fn lwlabel_render_png(
  input_path: *const c_char,
  fonts_dir: *const c_char,
  max_edge: u32,
  out_ptr: *mut *mut u8,
  out_len: *mut usize,
) -> i32 {
  if input_path.is_null() || out_ptr.is_null() || out_len.is_null() {
    return -1;
  }
  // SAFETY: the caller guarantees the output pointers are writable.
  unsafe {
    *out_ptr = ptr::null_mut();
    *out_len = 0;
  }
  // SAFETY: input_path is documented as a valid NUL-terminated string.
  let Ok(input) = unsafe { CStr::from_ptr(input_path) }.to_str() else {
    return -1;
  };
  let fonts: Option<PathBuf> = if fonts_dir.is_null() {
    None
  } else {
    // SAFETY: fonts_dir is either null (handled above) or NUL-terminated.
    let raw = unsafe { CStr::from_ptr(fonts_dir) };
    match raw.to_str() {
      Ok("") => None,
      Ok(s) => Some(PathBuf::from(s)),
      Err(_) => return -1,
    }
  };
  let text = match std::fs::read_to_string(input) {
    Ok(text) => text,
    Err(_) => return -2,
  };
  let image = match render_lw_to_rgba(&text, fonts.as_deref(), max_edge.clamp(64, 4096)) {
    Ok(image) => image,
    Err(_) => return -3,
  };
  let bytes = match encode_png(&image, &[]) {
    Ok(bytes) => bytes,
    Err(_) => return -4,
  };
  if bytes.len() > isize::MAX as usize {
    return -5;
  }
  let boxed = bytes.into_boxed_slice();
  let len = boxed.len();
  let raw = Box::into_raw(boxed).cast::<u8>();
  // SAFETY: caller validated out_ptr/out_len above.
  unsafe {
    *out_ptr = raw;
    *out_len = len;
  }
  0
}

/// Release a buffer returned by [`lwlabel_render_png`].
///
/// # Safety
/// `ptr` must have been returned by `lwlabel_render_png` with the same `len`,
/// and must not be freed twice.
#[no_mangle]
pub unsafe extern "C" fn lwlabel_free_buffer(ptr: *mut u8, len: usize) {
  if ptr.is_null() || len == 0 {
    return;
  }
  // SAFETY: ptr/len came from Box<[u8]>::into_raw in lwlabel_render_png.
  let slice = ptr::slice_from_raw_parts_mut(ptr, len);
  drop(unsafe { Box::from_raw(slice) });
}
