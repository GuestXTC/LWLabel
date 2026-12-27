//! Excel worksheets as a plain file data source (calamine); same row/cap
//! contract as the db connector, no driver manager. Cells carry their STORED
//! value, not the number-format-rendered text (leading zeros / fixed decimals
//! are lost); full number-format rendering is a deferred follow-up.

use std::time::Duration;

use calamine::{open_workbook_auto, Data, Range, Reader};
use serde::Serialize;

use crate::dataset::{Rows, ROW_CAP};

/// Same budget as the db queries. Cannot cancel the blocking parse (calamine
/// materializes the whole sheet), but bounds what the user waits on.
const READ_TIMEOUT: Duration = Duration::from_secs(30);

/// Compressed on-disk cap (accidental huge files). A label dataset is never
/// this large. NOT a RAM guard on its own: xlsx is a ZIP, so this bounds
/// compressed bytes, not the decompressed size calamine materializes.
const MAX_FILE_BYTES: u64 = 100 * 1024 * 1024;

/// Decompressed cap. calamine materializes the whole sheet before ROW_CAP and
/// the timeout can't abort it, so a decompression bomb would exhaust RAM; bound
/// the declared uncompressed size up front. Generous vs any real workbook.
const MAX_UNCOMPRESSED_BYTES: u64 = 256 * 1024 * 1024;

/// Typed reader error; stringified only at the `#[tauri::command]` edge.
#[derive(Debug, thiserror::Error)]
enum ExcelError {
  #[error(transparent)]
  Io(#[from] std::io::Error),
  #[error(transparent)]
  Calamine(#[from] calamine::Error),
  #[error(transparent)]
  Zip(#[from] zip::result::ZipError),
  #[error("excel read timed out")]
  Timeout,
  #[error("file too large: {0} bytes (max {max})", max = MAX_FILE_BYTES)]
  TooLarge(u64),
  #[error("workbook expands to more than {max} bytes uncompressed", max = MAX_UNCOMPRESSED_BYTES)]
  TooLargeUncompressed,
  #[error("empty sheet: {0}")]
  EmptySheet(String),
  #[error("empty range: {0}")]
  EmptyRange(String),
  #[error("invalid named range: {0}")]
  BadRange(String),
  #[error("file access not granted; re-select the file")]
  PathNotAllowed,
  #[error(transparent)]
  Join(#[from] tauri::Error),
}

fn check_size(path: &str) -> Result<(), ExcelError> {
  let len = std::fs::metadata(path)?.len();
  if len > MAX_FILE_BYTES {
    return Err(ExcelError::TooLarge(len));
  }
  // xls (CFB) and other non-zip formats aren't compressed, so MAX_FILE_BYTES
  // already bounds them; a non-zip open here just skips the expansion check.
  let file = std::fs::File::open(path)?;
  let Ok(mut zip) = zip::ZipArchive::new(std::io::BufReader::new(file)) else {
    return Ok(());
  };
  let mut total: u64 = 0;
  for i in 0..zip.len() {
    total = total.saturating_add(zip.by_index(i)?.size());
    if total > MAX_UNCOMPRESSED_BYTES {
      return Err(ExcelError::TooLargeUncompressed);
    }
  }
  Ok(())
}

async fn timed_read<T>(
  work: impl std::future::Future<Output = Result<Result<T, ExcelError>, tauri::Error>>,
) -> Result<T, ExcelError> {
  let parsed = tokio::time::timeout(READ_TIMEOUT, work)
    .await
    .map_err(|_| ExcelError::Timeout)?;
  parsed?
}

/// Refuse a path scope::PathGrants never granted.
fn check_path_scope(app: &tauri::AppHandle, path: &str) -> Result<(), ExcelError> {
  use tauri::Manager;
  if !app.state::<crate::scope::PathGrants>().is_granted(path) {
    return Err(ExcelError::PathNotAllowed);
  }
  Ok(())
}

// calamine parses under the release panic="abort" profile, so a panic on a
// crafted/corrupt workbook aborts the app instead of returning Err. Accepted;
// check_size + the dialog-only pick keep realistic inputs benign.
#[tauri::command]
pub async fn excel_list_sheets(app: tauri::AppHandle, path: String) -> Result<Vec<String>, String> {
  check_path_scope(&app, &path).map_err(|e| e.to_string())?;
  timed_read(tauri::async_runtime::spawn_blocking(
    move || -> Result<Vec<String>, ExcelError> {
      check_size(&path)?;
      let workbook = open_workbook_auto(&path)?;
      Ok(workbook.sheet_names().to_vec())
    },
  ))
  .await
  .map_err(|e| e.to_string())
}

#[derive(Serialize, Debug, Clone, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ExcelRegion {
  pub name: String,
  /// "sheet" for a worksheet tab, "named" for an Excel defined name.
  pub kind: String,
  pub sheet: Option<String>,
  /// Normalised A1 range such as "A1:D20" (absolute `$` removed).
  pub range: Option<String>,
}

fn column_number(letters: &str) -> Option<u32> {
  if letters.is_empty() || letters.len() > 3 {
    return None;
  }
  let mut n: u32 = 0;
  for ch in letters.bytes() {
    if !ch.is_ascii_alphabetic() {
      return None;
    }
    n = n
      .checked_mul(26)?
      .checked_add((ch.to_ascii_uppercase() - b'A' + 1) as u32)?;
  }
  // Excel's maximum column is XFD (16384).
  if n == 0 || n > 16_384 {
    return None;
  }
  Some(n - 1)
}

fn parse_cell_ref(cell: &str) -> Option<(u32, u32)> {
  let cell = cell.trim();
  let split = cell.find(|c: char| c.is_ascii_digit())?;
  let col = column_number(&cell[..split])?;
  let row_text = &cell[split..];
  if !row_text.bytes().all(|b| b.is_ascii_digit()) {
    return None;
  }
  let row: u32 = row_text.parse().ok()?;
  if row == 0 || row > 1_048_576 {
    return None;
  }
  Some((row - 1, col))
}

fn column_name(mut col: u32) -> String {
  let mut out = Vec::new();
  loop {
    out.push((b'A' + (col % 26) as u8) as char);
    if col < 26 {
      break;
    }
    col = col / 26 - 1;
  }
  out.iter().rev().collect()
}

fn cell_name((row, col): (u32, u32)) -> String {
  format!("{}{}", column_name(col), row + 1)
}

/// Parse an A1 range (`$A$1:$D$10` or a single cell) into zero-based inclusive
/// bounds. Returns None for anything that is not a plain rectangular range.
fn parse_a1_bounds(raw: &str) -> Option<((u32, u32), (u32, u32))> {
  let cleaned = raw.trim().replace('$', "");
  let (a, b) = cleaned
    .split_once(':')
    .unwrap_or((cleaned.as_str(), cleaned.as_str()));
  let start = parse_cell_ref(a)?;
  let end = parse_cell_ref(b)?;
  if end.0 < start.0 || end.1 < start.1 {
    return None;
  }
  Some((start, end))
}

fn normalize_range(raw: &str) -> Option<String> {
  let (start, end) = parse_a1_bounds(raw)?;
  Some(format!("{}:{}", cell_name(start), cell_name(end)))
}

/// Resolve an Excel defined-name formula (`'Sales 2026'!$A$2:$D$20`) into a
/// sheet and a normalised range. Formulas, unions and constants are rejected.
fn parse_named_definition(formula: &str) -> Option<(String, String)> {
  let mut text = formula.trim();
  if let Some(rest) = text.strip_prefix('=') {
    text = rest.trim();
  }
  let (sheet, rest) = if let Some(after_quote) = text.strip_prefix('\'') {
    let mut sheet = String::new();
    let mut chars = after_quote.char_indices().peekable();
    let mut parsed = None;
    while let Some((i, ch)) = chars.next() {
      if ch == '\'' {
        if let Some(&(_, '\'')) = chars.peek() {
          chars.next();
          sheet.push('\'');
        } else {
          parsed = after_quote[i + 1..]
            .strip_prefix('!')
            .map(|rest| (sheet.clone(), rest));
          break;
        }
      } else {
        sheet.push(ch);
      }
    }
    parsed?
  } else {
    let (sheet, rest) = text.split_once('!')?;
    (sheet.to_string(), rest)
  };
  if sheet.is_empty() {
    return None;
  }
  let range = normalize_range(rest)?;
  Some((sheet, range))
}

fn rows_from_grid(
  grid: &[Vec<String>],
  col_offset: u32,
  label: &str,
  bounded: bool,
) -> Result<Rows, ExcelError> {
  let mut heights = grid.len();
  let mut widths = grid.first().map_or(0, Vec::len);
  // Named ranges are often larger than their populated cells; trim trailing
  // blank rows/columns so an oversized range does not print blank labels.
  if bounded {
    while heights > 0 && grid[heights - 1].iter().all(|cell| cell.is_empty()) {
      heights -= 1;
    }
    while widths > 0
      && (0..heights).all(|r| grid[r].get(widths - 1).map_or(true, |cell| cell.is_empty()))
    {
      widths -= 1;
    }
  }
  if heights == 0 || widths == 0 {
    return Err(ExcelError::EmptyRange(label.to_string()));
  }
  let headers: Vec<String> = (0..widths)
    .map(|i| {
      let name = grid[0].get(i).cloned().unwrap_or_default();
      if name.is_empty() {
        format!("Column {}", col_offset + i as u32 + 1)
      } else {
        name
      }
    })
    .collect();
  let mut truncated = false;
  let mut rows: Vec<Vec<String>> = Vec::new();
  for row in grid.iter().skip(1).take(heights.saturating_sub(1)) {
    if rows.len() >= ROW_CAP {
      truncated = true;
      break;
    }
    rows.push(
      (0..widths)
        .map(|i| row.get(i).cloned().unwrap_or_default())
        .collect(),
    );
  }
  Ok(Rows {
    headers,
    rows,
    truncated,
  })
}

fn fetch_from_range(
  range: &Range<Data>,
  bounds: Option<((u32, u32), (u32, u32))>,
  label: &str,
) -> Result<Rows, ExcelError> {
  let ((start_row, start_col), (end_row, end_col)) = match bounds {
    Some(b) => b,
    None => match (range.start(), range.end()) {
      (Some(first), Some(last)) => (first, last),
      _ => return Err(ExcelError::EmptySheet(label.to_string())),
    },
  };
  let mut grid: Vec<Vec<String>> = Vec::new();
  for r in start_row..=end_row {
    let mut row = Vec::new();
    for c in start_col..=end_col {
      let value = range.get_value((r, c)).map_or(String::new(), cell_text);
      row.push(value);
    }
    grid.push(row);
  }
  rows_from_grid(&grid, start_col, label, bounds.is_some())
}

/// Resolves the workbook's tab names and user defined names so the picker can
/// offer worksheets and named ranges side by side.
#[tauri::command]
pub async fn excel_list_regions(
  app: tauri::AppHandle,
  path: String,
) -> Result<Vec<ExcelRegion>, String> {
  check_path_scope(&app, &path).map_err(|e| e.to_string())?;
  timed_read(tauri::async_runtime::spawn_blocking(
    move || -> Result<Vec<ExcelRegion>, ExcelError> {
      check_size(&path)?;
      let workbook = open_workbook_auto(&path)?;
      let sheets = workbook.sheet_names().to_vec();
      let mut out: Vec<ExcelRegion> = sheets
        .iter()
        .map(|sheet| ExcelRegion {
          name: sheet.clone(),
          kind: "sheet".to_string(),
          sheet: None,
          range: None,
        })
        .collect();
      for (name, formula) in workbook.defined_names() {
        // Built-in print areas are not portable datasets; user names are.
        if name.starts_with("_xlnm.") {
          continue;
        }
        let Some((sheet, range)) = parse_named_definition(formula) else {
          continue;
        };
        if !sheets.iter().any(|s| s == &sheet) {
          continue;
        }
        out.push(ExcelRegion {
          name: name.clone(),
          kind: "named".to_string(),
          sheet: Some(sheet),
          range: Some(range),
        });
      }
      Ok(out)
    },
  ))
  .await
  .map_err(|e| e.to_string())
}

#[tauri::command]
pub async fn excel_fetch(
  app: tauri::AppHandle,
  path: String,
  sheet: String,
  range: Option<String>,
) -> Result<Rows, String> {
  check_path_scope(&app, &path).map_err(|e| e.to_string())?;
  timed_read(tauri::async_runtime::spawn_blocking(
    move || -> Result<Rows, ExcelError> {
      check_size(&path)?;
      let mut workbook = open_workbook_auto(&path)?;
      let worksheet = workbook.worksheet_range(&sheet)?;
      let bounds = match range {
        Some(raw) if !raw.trim().is_empty() => {
          Some(parse_a1_bounds(&raw).ok_or_else(|| ExcelError::BadRange(raw))?)
        }
        _ => None,
      };
      fetch_from_range(&worksheet, bounds, &sheet)
    },
  ))
  .await
  .map_err(|e| e.to_string())
}

/// Excel's day-zero (the 1900 leap-year bug puts it at 1899-12-30/31); a
/// serial below 1 lands here and means "time, no date".
const EXCEL_EPOCH: (u16, u8, u8) = (1899, 12, 31);

fn cell_text(cell: &Data) -> String {
  match cell {
    Data::Empty => String::new(),
    Data::String(s) => s.clone(),
    // Excel stores integers as floats; render them without the ".0".
    Data::Float(f) if f.fract() == 0.0 && f.abs() < 1e15 => (*f as i64).to_string(),
    Data::Float(f) => f.to_string(),
    Data::Int(i) => i.to_string(),
    Data::Bool(b) => (if *b { "TRUE" } else { "FALSE" }).to_string(),
    Data::Error(e) => e.to_string(),
    // Excel shows no date outside this range. calamine clamps the serial to a border date.
    Data::DateTime(dt) if !(0.0..2_958_466.0).contains(&dt.as_f64()) => dt.as_f64().to_string(),
    Data::DateTime(dt) => match dt.to_ymd_hms_milli() {
      // Date-only cells sit at midnight; keep them free of a phantom time.
      (y, mo, d, 0, 0, 0, 0) => format!("{y:04}-{mo:02}-{d:02}"),
      // A pure time is a sub-1 serial, so calamine dates it at the Excel
      // epoch (1899-12-30/31); drop that phantom date and emit time only.
      (y, mo, d, h, mi, s, _) if (y, mo, d) <= EXCEL_EPOCH => format!("{h:02}:{mi:02}:{s:02}"),
      (y, mo, d, h, mi, s, _) => format!("{y:04}-{mo:02}-{d:02} {h:02}:{mi:02}:{s:02}"),
    },
    Data::DateTimeIso(s) | Data::DurationIso(s) => s.clone(),
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn oversize_files_are_rejected_before_parsing() {
    let dir = std::env::temp_dir().join("lwlabel-excel-size");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let small = dir.join("small.bin");
    std::fs::write(&small, b"hi").unwrap();
    // Non-zip small file: passes both caps (zip open is skipped).
    assert!(check_size(&small.to_string_lossy()).is_ok());
    assert!(check_size(&dir.join("missing.bin").to_string_lossy()).is_err());
  }

  #[test]
  fn a_normal_zip_workbook_passes_the_expansion_guard() {
    use std::io::Write;
    let dir = std::env::temp_dir().join("lwlabel-excel-zip");
    let _ = std::fs::remove_dir_all(&dir);
    std::fs::create_dir_all(&dir).unwrap();
    let p = dir.join("small.xlsx");
    let mut zw = zip::ZipWriter::new(std::fs::File::create(&p).unwrap());
    zw.start_file(
      "xl/worksheets/sheet1.xml",
      zip::write::SimpleFileOptions::default(),
    )
    .unwrap();
    zw.write_all(b"<sheetData/>").unwrap();
    zw.finish().unwrap();
    assert!(check_size(&p.to_string_lossy()).is_ok());
  }

  #[test]
  fn cell_text_covers_the_data_variants() {
    assert_eq!(cell_text(&Data::Empty), "");
    assert_eq!(cell_text(&Data::String("x".into())), "x");
    assert_eq!(cell_text(&Data::Float(3.0)), "3");
    assert_eq!(cell_text(&Data::Float(3.25)), "3.25");
    assert_eq!(cell_text(&Data::Int(7)), "7");
    assert_eq!(cell_text(&Data::Bool(true)), "TRUE");
    assert_eq!(
      cell_text(&Data::DateTimeIso("2026-07-20T10:00".into())),
      "2026-07-20T10:00"
    );
  }

  fn date_cell(serial: f64) -> String {
    cell_text(&Data::DateTime(calamine::ExcelDateTime::new(
      serial,
      calamine::ExcelDateTimeType::DateTime,
      false,
    )))
  }

  #[test]
  fn time_only_cell_drops_the_phantom_epoch_date() {
    // Serial 0.395833… = 09:30, no date component.
    assert_eq!(date_cell(0.395_833_333_333_333_3), "09:30:00");
  }

  #[test]
  fn date_cells_print_the_date_and_only_a_set_time() {
    assert_eq!(date_cell(46000.0), "2025-12-09");
    assert_eq!(date_cell(45943.541), "2025-10-13 12:59:02");
  }

  #[test]
  fn day_60_prints_the_1900_leap_day() {
    assert_eq!(date_cell(60.0), "1900-02-29");
  }

  #[test]
  fn serials_outside_the_excel_range_stay_numbers() {
    assert_eq!(date_cell(-0.5), "-0.5");
    assert_eq!(date_cell(-1.1e11), "-110000000000");
    assert_eq!(date_cell(2_958_466.0), "2958466");
    assert_eq!(date_cell(f64::NAN), "NaN");
  }

  #[test]
  fn a1_ranges_normalise_and_reject_bad_shapes() {
    assert_eq!(normalize_range("$a$1:$d$20").as_deref(), Some("A1:D20"));
    assert_eq!(normalize_range("B3").as_deref(), Some("B3:B3"));
    assert_eq!(parse_a1_bounds("C2:F4"), Some(((1, 2), (3, 5))));
    assert_eq!(normalize_range("D3:A1"), None);
    assert_eq!(normalize_range("A0:B2"), None);
    assert_eq!(normalize_range("A1:B2,C3:D4"), None);
    assert_eq!(normalize_range("A1:B1555555"), None);
  }

  #[test]
  fn named_definitions_resolve_quoted_sheets_and_reject_formulas() {
    assert_eq!(
      parse_named_definition("'Sales 2026'!$A$2:$D$20"),
      Some(("Sales 2026".to_string(), "A2:D20".to_string()))
    );
    assert_eq!(
      parse_named_definition("Sheet1!C3"),
      Some(("Sheet1".to_string(), "C3:C3".to_string()))
    );
    assert_eq!(
      parse_named_definition("'O''Brien'!$B$2:$C$9"),
      Some(("O'Brien".to_string(), "B2:C9".to_string()))
    );
    assert_eq!(parse_named_definition("Sheet1!$A$1,Sheet1!$B$2"), None);
    assert_eq!(parse_named_definition("42"), None);
    assert_eq!(parse_named_definition("Sheet1!$A:$B"), None);
  }

  #[test]
  fn bounded_grid_trims_blank_edges_and_names_columns() {
    let grid = vec![
      vec!["SKU".into(), "".into(), "Price".into(), "".into()],
      vec!["A1".into(), "x".into(), "9.9".into(), "".into()],
      vec!["B2".into(), "y".into(), "8.5".into(), "".into()],
      vec!["".into(), "".into(), "".into(), "".into()],
    ];
    let rows = rows_from_grid(&grid, 1, "Range", true).unwrap();
    assert_eq!(rows.headers, vec!["SKU", "Column 3", "Price"]);
    assert_eq!(rows.rows.len(), 2);
    assert_eq!(rows.rows[0], vec!["A1", "x", "9.9"]);
    assert!(rows_from_grid(&[vec!["".into()]], 0, "Empty", true).is_err());
  }
}
