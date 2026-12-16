//! GDI channel: hand a pre-packed 1-bit bitmap to the Windows print driver.
//!
//! The front end renders the label at the target device's dpi (an integer
//! multiple of the template's) and packs it as a 1-bit DIB body, so this side
//! only opens the queue, starts a document and blits the bitmap at 1:1 pixels
//! (`MM_TEXT`). Non-Windows builds keep the command (the front end probes it)
//! and answer with an error instead of a missing command.

use base64::Engine;
use serde::Serialize;

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GdiPrintResult {
  pub bytes: usize,
  pub width: u32,
  pub height: u32,
  pub dpi: u32,
}

/// A 1-bit DIB row pads to a 4-byte boundary; both sides must agree on this.
pub fn row_bytes(width: u32) -> usize {
  ((width as usize).div_ceil(32)) * 4
}

pub fn bitmap_len(width: u32, height: u32) -> usize {
  row_bytes(width) * height as usize
}

#[tauri::command]
pub async fn print_gdi_bitmap(
  printer: String,
  bits_b64: String,
  width: u32,
  height: u32,
  dpi: u32,
  origin: Option<crate::print::PrintOrigin>,
) -> Result<GdiPrintResult, String> {
  if width == 0 || height == 0 {
    return Err("bitmap is empty".to_string());
  }
  if printer.trim().is_empty() {
    return Err("no printer".to_string());
  }
  let origin = origin.unwrap_or_default().sanitized();
  // 份数走这个通道时由这里展开成多页：驱动层按页收位图，一页就是一张标签。
  let copies = origin.copies.unwrap_or(1).clamp(1, 9999) as usize;
  let bits = base64::engine::general_purpose::STANDARD
    .decode(bits_b64.as_bytes())
    .map_err(|e| format!("bad payload: {e}"))?;
  let expected = bitmap_len(width, height);
  if bits.len() != expected {
    return Err(format!(
      "bitmap is {} bytes, expected {expected}",
      bits.len()
    ));
  }

  #[cfg(windows)]
  {
    let bytes = bits.len();
    let target = printer.clone();
    let started = std::time::Instant::now();
    let outcome = tauri::async_runtime::spawn_blocking(move || {
      imp::draw(&target, &bits, width, height, copies)
    })
    .await
    .map_err(|e| e.to_string())
    .and_then(|r| r);
    crate::print_log::append(&crate::print_log::PrintLogEntry {
      ts: now_ms(),
      transport: "local-gdi".to_string(),
      target: printer,
      bytes,
      result: if outcome.is_ok() { "sent" } else { "error" }.to_string(),
      attempts: 1,
      duration_ms: started.elapsed().as_millis() as u64,
      channel: Some("gdi".to_string()),
      file_name: origin.file_name.clone(),
      file_path: origin.file_path.clone(),
      copies: origin.copies,
      detail: outcome.as_ref().err().cloned(),
      payload_path: None,
    });
    outcome?;
    Ok(GdiPrintResult {
      bytes,
      width,
      height,
      dpi,
    })
  }
  #[cfg(not(windows))]
  {
    let _ = (bits, dpi, origin, copies);
    Err("the GDI channel is Windows-only; use native or RAW".to_string())
  }
}

#[cfg(windows)]
fn now_ms() -> u64 {
  std::time::SystemTime::now()
    .duration_since(std::time::UNIX_EPOCH)
    .map(|elapsed| elapsed.as_millis() as u64)
    .unwrap_or(0)
}

#[cfg(windows)]
mod imp {
  use super::bitmap_len;
  use std::ffi::{c_void, OsStr};
  use std::os::windows::ffi::OsStrExt;

  type Hdc = *mut c_void;

  const DIB_RGB_COLORS: u32 = 0;
  const SRCCOPY: u32 = 0x00CC_0020;
  const MM_TEXT: i32 = 1;

  #[repr(C)]
  struct DocInfoW {
    cb_size: i32,
    doc_name: *const u16,
    output: *const u16,
    datatype: *const u16,
    fw_type: u32,
  }

  #[repr(C)]
  struct BitmapInfoHeader {
    bi_size: u32,
    bi_width: i32,
    bi_height: i32,
    bi_planes: u16,
    bi_bit_count: u16,
    bi_compression: u32,
    bi_size_image: u32,
    bi_x_pels: i32,
    bi_y_pels: i32,
    bi_clr_used: u32,
    bi_clr_important: u32,
  }

  #[repr(C)]
  struct RgbQuad {
    blue: u8,
    green: u8,
    red: u8,
    reserved: u8,
  }

  #[repr(C)]
  struct BitmapInfo {
    header: BitmapInfoHeader,
    colors: [RgbQuad; 2],
  }

  #[link(name = "gdi32")]
  extern "system" {
    fn CreateDCW(
      driver: *const u16,
      device: *const u16,
      port: *const u16,
      devmode: *const c_void,
    ) -> Hdc;
    fn DeleteDC(hdc: Hdc) -> i32;
    fn SetMapMode(hdc: Hdc, mode: i32) -> i32;
    fn StartDocW(hdc: Hdc, di: *const DocInfoW) -> i32;
    fn EndDoc(hdc: Hdc) -> i32;
    fn StartPage(hdc: Hdc) -> i32;
    fn EndPage(hdc: Hdc) -> i32;
    fn StretchDIBits(
      hdc: Hdc,
      x_dest: i32,
      y_dest: i32,
      w_dest: i32,
      h_dest: i32,
      x_src: i32,
      y_src: i32,
      w_src: i32,
      h_src: i32,
      bits: *const c_void,
      bmi: *const BitmapInfo,
      usage: u32,
      rop: u32,
    ) -> i32;
  }

  fn wide(text: &str) -> Vec<u16> {
    OsStr::new(text)
      .encode_wide()
      .chain(std::iter::once(0))
      .collect()
  }

  pub fn draw(
    printer: &str,
    bits: &[u8],
    width: u32,
    height: u32,
    copies: usize,
  ) -> Result<(), String> {
    debug_assert_eq!(bits.len(), bitmap_len(width, height));
    let driver = wide("WINSPOOL");
    let device = wide(printer);
    let doc = wide("LWLabel");
    let hdc = unsafe {
      CreateDCW(
        driver.as_ptr(),
        device.as_ptr(),
        std::ptr::null(),
        std::ptr::null(),
      )
    };
    if hdc.is_null() {
      return Err(format!(
        "cannot open the queue {printer} (win32 error {})",
        std::io::Error::last_os_error()
      ));
    }
    // One device pixel per bitmap pixel; the front end already rendered at the head's dpi.
    unsafe { SetMapMode(hdc, MM_TEXT) };

    let info = DocInfoW {
      cb_size: std::mem::size_of::<DocInfoW>() as i32,
      doc_name: doc.as_ptr(),
      output: std::ptr::null(),
      datatype: std::ptr::null(),
      fw_type: 0,
    };
    let bmi = BitmapInfo {
      header: BitmapInfoHeader {
        bi_size: std::mem::size_of::<BitmapInfoHeader>() as u32,
        bi_width: width as i32,
        // Negative height = top-down rows, the order the front end packs in.
        bi_height: -(height as i32),
        bi_planes: 1,
        bi_bit_count: 1,
        bi_compression: 0,
        bi_size_image: bits.len() as u32,
        bi_x_pels: 0,
        bi_y_pels: 0,
        bi_clr_used: 2,
        bi_clr_important: 0,
      },
      // 1bpp palette: index 0 = white, 1 = black, the same bit sense as the
      // front end's raster (1 = ink), so the bytes need no inversion.
      colors: [
        RgbQuad {
          blue: 255,
          green: 255,
          red: 255,
          reserved: 0,
        },
        RgbQuad {
          blue: 0,
          green: 0,
          red: 0,
          reserved: 0,
        },
      ],
    };

    let finish =
      |hdc: Hdc, started: bool, page: bool, ok: Result<(), String>| -> Result<(), String> {
        unsafe {
          if page {
            let _ = EndPage(hdc);
          }
          if started {
            let _ = EndDoc(hdc);
          }
          let _ = DeleteDC(hdc);
        }
        ok
      };

    let started = unsafe { StartDocW(hdc, &info) };
    if started <= 0 {
      return finish(
        hdc,
        false,
        false,
        Err(format!("StartDoc failed for {printer}")),
      );
    }
    // 份数 = 同一张位图重复 StartPage/EndPage，驱动据此出多张标签。
    for _ in 0..copies.max(1) {
      let page = unsafe { StartPage(hdc) };
      if page <= 0 {
        return finish(
          hdc,
          true,
          false,
          Err(format!("StartPage failed for {printer}")),
        );
      }
      let blit = unsafe {
        StretchDIBits(
          hdc,
          0,
          0,
          width as i32,
          height as i32,
          0,
          0,
          width as i32,
          height as i32,
          bits.as_ptr() as *const c_void,
          &bmi,
          DIB_RGB_COLORS,
          SRCCOPY,
        )
      };
      if blit <= 0 {
        return finish(
          hdc,
          true,
          true,
          Err(format!("StretchDIBits failed for {printer}")),
        );
      }
      if unsafe { EndPage(hdc) } <= 0 {
        return finish(
          hdc,
          true,
          false,
          Err(format!("EndPage failed for {printer}")),
        );
      }
    }
    if unsafe { EndDoc(hdc) } <= 0 {
      return finish(
        hdc,
        false,
        false,
        Err(format!("EndDoc failed for {printer}")),
      );
    }
    unsafe {
      let _ = DeleteDC(hdc);
    }
    Ok(())
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn rows_pad_to_four_bytes() {
    assert_eq!(row_bytes(1), 4);
    assert_eq!(row_bytes(32), 4);
    assert_eq!(row_bytes(33), 8);
    // 100 mm at 203 dpi = 799 dots -> 100 bytes per row.
    assert_eq!(row_bytes(799), 100);
  }

  #[test]
  fn the_bitmap_length_is_rows_times_height() {
    assert_eq!(bitmap_len(799, 480), 100 * 480);
    assert_eq!(bitmap_len(0, 10), 0);
  }

  #[test]
  fn the_packed_length_is_what_the_front_end_must_produce() {
    // 800 dots still fit one 100-byte row; 833 dots need 104.
    assert_eq!(bitmap_len(799, 480), 100 * 480);
    assert_eq!(bitmap_len(800, 480), 100 * 480);
    assert_eq!(bitmap_len(833, 480), 108 * 480);
  }
}
