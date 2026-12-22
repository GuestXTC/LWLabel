//! `.lw` design file → SVG renderer for the Windows Explorer preview pane.
//!
//! The designer itself paints with React/Konva, which is not available inside a
//! Shell preview handler. This module reads the persisted design JSON and draws
//! a faithful visual miniature of the first page (text, shapes, tables, linear
//! and 2D codes, vector icons). Images reference the app's runtime image cache,
//! which is not stored in the .lw file, so they appear as a light placeholder.

use serde_json::Value;
use std::collections::HashMap;
use std::fmt::Write as _;

const INK: &str = "#111827";
const FONT_STACK: &str =
  "Microsoft YaHei, Noto Sans SC, Noto Sans CJK SC, SimSun, Arial, sans-serif";

/// Render a `.lw` JSON document into an SVG string sized in label dots.
pub fn design_to_svg(text: &str) -> Result<String, String> {
  let root: Value = serde_json::from_str(text).map_err(|e| format!("invalid JSON: {e}"))?;
  let obj = root
    .as_object()
    .ok_or_else(|| "design file is not a JSON object".to_string())?;
  let label = obj
    .get("label")
    .and_then(Value::as_object)
    .ok_or_else(|| "missing label settings".to_string())?;
  let width_mm = f64_field(label, "widthMm", 100.0).clamp(1.0, 5000.0);
  let height_mm = f64_field(label, "heightMm", 50.0).clamp(1.0, 5000.0);
  let dpmm = f64_field(label, "dpmm", 8.0).clamp(1.0, 48.0);
  let pages = obj
    .get("pages")
    .and_then(Value::as_array)
    .ok_or_else(|| "design has no pages".to_string())?;
  let page = pages
    .iter()
    .find(|p| p.get("objects").and_then(Value::as_array).is_some())
    .or_else(|| pages.first())
    .ok_or_else(|| "design has no pages".to_string())?;
  let jm_b = page.get("jmDensity").and_then(Value::as_str) == Some("B")
    || (page.get("jmDensity").is_none()
      && label.get("jmDensity").and_then(Value::as_str) == Some("B"));
  let eff_dpmm = if jm_b { dpmm / 2.0 } else { dpmm };
  let width = (width_mm * eff_dpmm).max(1.0);
  let height = (height_mm * eff_dpmm).max(1.0);

  let vars = collect_variables(obj.get("variables"));
  let mut out = String::with_capacity(4096);
  let _ = write!(
    out,
    r#"<svg xmlns="http://www.w3.org/2000/svg" width="{w:.2}" height="{h:.2}" viewBox="0 0 {w:.2} {h:.2}">"#,
    w = width,
    h = height
  );
  let _ = write!(
    out,
    r##"<rect x="0" y="0" width="{w:.2}" height="{h:.2}" fill="#ffffff"/>"##,
    w = width,
    h = height
  );
  if let Some(objects) = page.get("objects").and_then(Value::as_array) {
    for obj in objects {
      render_object(obj, &vars, &mut out, 0);
    }
  }
  out.push_str("</svg>");
  Ok(out)
}

fn collect_variables(v: Option<&Value>) -> HashMap<String, String> {
  let mut map = HashMap::new();
  if let Some(list) = v.and_then(Value::as_array) {
    for item in list {
      let Some(name) = item.get("name").and_then(Value::as_str) else {
        continue;
      };
      let value = match item.get("defaultValue") {
        Some(Value::String(s)) => s.clone(),
        Some(Value::Number(n)) => n.to_string(),
        Some(Value::Bool(b)) => b.to_string(),
        _ => String::new(),
      };
      map.insert(name.to_string(), value);
    }
  }
  map
}

fn resolve_content(content: &str, vars: &HashMap<String, String>) -> String {
  if !content.contains('«') {
    return content.to_string();
  }
  let mut out = String::with_capacity(content.len());
  let mut rest = content;
  while let Some(start) = rest.find('«') {
    out.push_str(&rest[..start]);
    let after = &rest[start + '«'.len_utf8()..];
    if let Some(end) = after.find('»') {
      let name = &after[..end];
      if let Some(value) = vars.get(name) {
        out.push_str(value);
      } else {
        out.push('«');
        out.push_str(name);
        out.push('»');
      }
      rest = &after[end + '»'.len_utf8()..];
    } else {
      out.push_str(&rest[start..]);
      return out;
    }
  }
  out.push_str(rest);
  out
}

fn f64_field(v: &serde_json::Map<String, Value>, key: &str, default: f64) -> f64 {
  v.get(key)
    .and_then(Value::as_f64)
    .filter(|n| n.is_finite())
    .unwrap_or(default)
}

fn f64_val(v: &Value, key: &str, default: f64) -> f64 {
  v.get(key)
    .and_then(Value::as_f64)
    .filter(|n| n.is_finite())
    .unwrap_or(default)
}

fn str_val<'a>(v: &'a Value, key: &str, default: &'a str) -> &'a str {
  v.get(key).and_then(Value::as_str).unwrap_or(default)
}

fn bool_val(v: &Value, key: &str, default: bool) -> bool {
  v.get(key).and_then(Value::as_bool).unwrap_or(default)
}

fn xml_escape(s: &str) -> String {
  let mut out = String::with_capacity(s.len() + 8);
  for ch in s.chars() {
    match ch {
      '&' => out.push_str("&amp;"),
      '<' => out.push_str("&lt;"),
      '>' => out.push_str("&gt;"),
      '"' => out.push_str("&quot;"),
      '\'' => out.push_str("&apos;"),
      c if (c as u32) < 0x20 && c != '\n' && c != '\r' && c != '\t' => out.push(' '),
      c => out.push(c),
    }
  }
  out
}

fn rotation_degrees(rotation: &str) -> i32 {
  match rotation {
    "R" => 90,
    "I" => 180,
    "B" => 270,
    _ => 0,
  }
}

fn object_rotation(props: &Value) -> String {
  str_val(props, "rotation", "N").to_string()
}

fn ink_color(props: &Value, default: &str) -> String {
  // Reverse fields print white dots via ^FR; the canvas previews them with a
  // difference blend over white, which reads as black ink on an empty label
  // and knocks out any darker object underneath. Keep the same white ink and
  // apply `mix-blend-mode:difference` in the SVG.
  if bool_val(props, "reverse", false) {
    return "#ffffff".to_string();
  }
  if let Some(c) = props.get("strokeColor").and_then(Value::as_str) {
    if is_hex_color(c) {
      return c.to_string();
    }
  }
  if str_val(props, "color", "B") == "W" {
    return "#cccccc".to_string();
  }
  default.to_string()
}

fn reverse_group_start(props: &Value, out: &mut String) -> bool {
  let reverse = bool_val(props, "reverse", false);
  if reverse {
    out.push_str(r#"<g style="mix-blend-mode:difference">"#);
  }
  reverse
}

fn reverse_group_end(reverse: bool, out: &mut String) {
  if reverse {
    out.push_str("</g>");
  }
}

fn text_color(props: &Value, default: &str) -> String {
  if let Some(c) = props.get("color").and_then(Value::as_str) {
    if is_hex_color(c) {
      return c.to_string();
    }
  }
  default.to_string()
}

fn is_hex_color(s: &str) -> bool {
  let b = s.as_bytes();
  (b.len() == 4 || b.len() == 7 || b.len() == 9)
    && b[0] == b'#'
    && b[1..].iter().all(|c| c.is_ascii_hexdigit())
}

fn render_object(obj: &Value, vars: &HashMap<String, String>, out: &mut String, depth: usize) {
  if depth > 8 {
    return;
  }
  let Some(map) = obj.as_object() else {
    return;
  };
  if map.get("visible").and_then(Value::as_bool) == Some(false) {
    return;
  }
  let kind = map.get("type").and_then(Value::as_str).unwrap_or("");
  if kind == "group" {
    if let Some(children) = map.get("children").and_then(Value::as_array) {
      for child in children {
        render_object(child, vars, out, depth + 1);
      }
    }
    return;
  }
  let x = f64_field(map, "x", 0.0);
  let y = f64_field(map, "y", 0.0);
  let empty = Value::Object(Default::default());
  let props = map.get("props").unwrap_or(&empty);

  match kind {
    "text" => render_text(x, y, props, vars, out, false),
    "richText" => render_rich_text(x, y, props, vars, out),
    "pathText" => render_path_text(x, y, props, vars, out),
    "box" | "ellipse" => render_box_ellipse(kind, x, y, props, out),
    "shape" => render_shape(x, y, props, out),
    "vector" => render_vector(x, y, props, out),
    "line" => render_line(x, y, props, out),
    "table" => render_table(x, y, props, vars, out),
    "image" => render_image_placeholder(x, y, props, out),
    "qrcode" => render_qrcode(x, y, props, vars, out),
    "datamatrix" => render_datamatrix(x, y, props, vars, out),
    "pdf417" | "aztec" | "maxicode" | "micropdf417" | "codablock" => {
      render_2d_other(kind, x, y, props, vars, out)
    }
    _ => {
      // Remaining registered leaf types are linear barcodes (code128,
      // ean13, upca, code39, interleaved2of5, postnet, …).
      render_barcode_1d(kind, x, y, props, vars, out);
    }
  }
}

fn text_width_estimate(line: &str, font_height: f64) -> f64 {
  line
    .chars()
    .map(|ch| {
      let cp = ch as u32;
      if cp >= 0x2e80 {
        1.0
      } else if ch == ' ' {
        0.35
      } else {
        0.58
      }
    })
    .sum::<f64>()
    * font_height
}

fn render_text(
  x: f64,
  y: f64,
  props: &Value,
  vars: &HashMap<String, String>,
  out: &mut String,
  bold_override: bool,
) {
  let content = resolve_content(str_val(props, "content", ""), vars);
  if content.is_empty() {
    return;
  }
  let h = f64_val(props, "fontHeight", 30.0).clamp(2.0, 2000.0);
  let reverse = bool_val(props, "reverse", false);
  let bold = bold_override || bool_val(props, "bold", false);
  let color = if reverse {
    "#ffffff".to_string()
  } else {
    text_color(props, INK)
  };
  let rotation = rotation_degrees(&object_rotation(props));
  let block_width = f64_val(props, "blockWidth", 0.0);
  let justify = str_val(props, "blockJustify", "L");
  let mut lines: Vec<String> = Vec::new();
  for hard_line in content.split('\n') {
    if block_width > h * 0.5 && text_width_estimate(hard_line, h) > block_width {
      // Approximate ^FB word wrap for long remarks: keep as many
      // characters per line as fit the stored block width.
      let mut current = String::new();
      for ch in hard_line.chars() {
        let candidate = format!("{current}{ch}");
        if !current.is_empty() && text_width_estimate(&candidate, h) > block_width {
          lines.push(std::mem::take(&mut current));
        }
        current.push(ch);
      }
      lines.push(current);
    } else {
      lines.push(hard_line.to_string());
    }
  }
  let line_widths: Vec<f64> = lines.iter().map(|l| text_width_estimate(l, h)).collect();
  let line_x = |width: f64| -> f64 {
    if block_width > 0.0 {
      match justify {
        "C" => x + ((block_width - width) / 2.0).max(0.0),
        "R" => x + (block_width - width).max(0.0),
        _ => x,
      }
    } else {
      x
    }
  };
  let step = h * 1.12;
  let mut group = String::new();
  if rotation != 0 {
    let _ = write!(group, r#"<g transform="rotate({rotation} {x:.2} {y:.2})">"#);
  }
  if reverse {
    for (i, _line) in lines.iter().enumerate() {
      let w = line_widths.get(i).copied().unwrap_or(0.0) + h * 0.15;
      let top = y + i as f64 * step - h * 0.08;
      let _ = write!(
        group,
        r#"<rect x="{}.2" y="{top:.2}" width="{w:.2}" height="{rh:.2}" fill="{INK}"/>"#,
        line_x(line_widths[i]),
        rh = h * 1.14
      );
    }
  }
  let _ = write!(
    group,
    r#"<text x="{x:.2}" y="{base:.2}" fill="{color}" font-size="{h:.2}" font-family="{FONT_STACK}" font-weight="{weight}" xml:space="preserve">"#,
    base = y + h * 0.82,
    weight = if bold { 700 } else { 400 }
  );
  for (i, line) in lines.iter().enumerate() {
    let baseline = y + h * 0.82 + i as f64 * step;
    let _ = write!(
      group,
      r#"<tspan x="{:.2}" y="{baseline:.2}">{}</tspan>"#,
      line_x(line_widths[i]),
      xml_escape(line)
    );
  }
  group.push_str("</text>");
  if rotation != 0 {
    group.push_str("</g>");
  }
  out.push_str(&group);
}

fn render_rich_text(
  x: f64,
  y: f64,
  props: &Value,
  vars: &HashMap<String, String>,
  out: &mut String,
) {
  let mut text = String::new();
  let mut any_bold = false;
  if let Some(runs) = props.get("runs").and_then(Value::as_array) {
    for run in runs {
      if let Some(t) = run.get("text").and_then(Value::as_str) {
        text.push_str(t);
        if bool_val(run, "bold", false) {
          any_bold = true;
        }
      }
    }
  }
  if text.is_empty() {
    text = str_val(props, "content", "").to_string();
  }
  let synthetic = serde_json::json!({
      "content": text,
      "fontHeight": f64_val(props, "fontHeight", 30.0),
      "rotation": object_rotation(props),
      "reverse": bool_val(props, "reverse", false),
      "bold": any_bold,
  });
  render_text(x, y, &synthetic, vars, out, any_bold);
}

fn render_path_text(
  x: f64,
  y: f64,
  props: &Value,
  vars: &HashMap<String, String>,
  out: &mut String,
) {
  let content = resolve_content(str_val(props, "content", "PATH TEXT"), vars);
  let h = f64_val(props, "fontHeight", 24.0).clamp(2.0, 1000.0);
  let cx = x + f64_val(props, "centerX", 120.0) - f64_val(props, "radius", 120.0);
  let cy = y + f64_val(props, "centerY", 120.0) - f64_val(props, "radius", 120.0);
  let _ = write!(
    out,
    r#"<text x="{cx:.2}" y="{by:.2}" fill="{INK}" font-size="{h:.2}" font-family="{FONT_STACK}" text-anchor="middle" xml:space="preserve">{}</text>"#,
    xml_escape(&content),
    by = cy + h * 0.82
  );
}

fn render_box_ellipse(kind: &str, x: f64, y: f64, props: &Value, out: &mut String) {
  let w = f64_val(props, "width", 0.0).max(0.0);
  let h = f64_val(props, "height", 0.0).max(0.0);
  if w <= 0.0 || h <= 0.0 {
    return;
  }
  let thickness = f64_val(props, "thickness", 3.0).max(0.4);
  let filled = bool_val(props, "filled", false);
  let ink = ink_color(props, INK);
  let reverse = reverse_group_start(props, out);
  if kind == "ellipse" {
    let _ = write!(
      out,
      r#"<ellipse cx="{cx:.2}" cy="{cy:.2}" rx="{rx:.2}" ry="{ry:.2}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.2}"/>"#,
      cx = x + w / 2.0,
      cy = y + h / 2.0,
      rx = w / 2.0,
      ry = h / 2.0,
      fill = if filled { ink.as_str() } else { "none" },
      stroke = if filled { "none" } else { ink.as_str() },
      sw = if filled { 0.0 } else { thickness }
    );
  } else {
    let rounding = f64_val(props, "rounding", 0.0).max(0.0);
    let rx = if rounding > 0.0 {
      w.min(h) * (rounding * 0.055).min(0.5)
    } else {
      0.0
    };
    let _ = write!(
      out,
      r#"<rect x="{x:.2}" y="{y:.2}" width="{w:.2}" height="{h:.2}" rx="{rx:.2}" ry="{rx:.2}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.2}"/>"#,
      fill = if filled { ink.as_str() } else { "none" },
      stroke = if filled { "none" } else { ink.as_str() },
      sw = if filled { 0.0 } else { thickness }
    );
  }
  reverse_group_end(reverse, out);
}

fn shape_outline(kind: &str, w: f64, h: f64) -> String {
  let poly = |pts: &[(f64, f64)]| -> String {
    let mut s = String::new();
    for (i, (px, py)) in pts.iter().enumerate() {
      if i > 0 {
        s.push(' ');
      }
      let _ = write!(s, "{:.2},{:.2}", px, py);
    }
    s
  };
  match kind {
    "triangle" | "rightTriangle" => poly(&[
      (0.0, h),
      (w, h),
      if kind == "rightTriangle" {
        (0.0, 0.0)
      } else {
        (w / 2.0, 0.0)
      },
    ]),
    "downTriangle" => poly(&[(0.0, 0.0), (w, 0.0), (w / 2.0, h)]),
    "diamond" => poly(&[(w / 2.0, 0.0), (w, h / 2.0), (w / 2.0, h), (0.0, h / 2.0)]),
    "trapezoid" => poly(&[(w * 0.2, 0.0), (w * 0.8, 0.0), (w, h), (0.0, h)]),
    "parallelogram" => poly(&[(w * 0.25, 0.0), (w, 0.0), (w * 0.75, h), (0.0, h)]),
    "pentagon" | "hexagon" | "octagon" | "star5" | "star6" | "star8" | "burst12" => {
      let n = match kind {
        "pentagon" => 5,
        "hexagon" => 6,
        "octagon" => 8,
        "star5" => 10,
        "star6" => 12,
        "star8" => 16,
        _ => 24,
      };
      let star = kind.starts_with("star") || kind.starts_with("burst");
      let mut pts = Vec::with_capacity(n);
      let cx = w / 2.0;
      let cy = h / 2.0;
      let start = if kind == "pentagon" {
        -std::f64::consts::FRAC_PI_2
      } else {
        -std::f64::consts::FRAC_PI_2
      };
      for i in 0..n {
        let ang = start + i as f64 * std::f64::consts::TAU / n as f64;
        let (rx, ry) = if star && i % 2 == 1 {
          (0.42, 0.42)
        } else {
          (0.5, 0.5)
        };
        pts.push((cx + rx * w * ang.cos(), cy + ry * h * ang.sin()));
      }
      poly(&pts)
    }
    "arrowRight" | "arrowLeft" | "arrowUp" | "arrowDown" => {
      let shaft = 0.34;
      match kind {
        "arrowRight" => poly(&[
          (0.0, h * (0.5 - shaft / 2.0)),
          (w * 0.62, h * (0.5 - shaft / 2.0)),
          (w * 0.62, 0.0),
          (w, h * 0.5),
          (w * 0.62, h),
          (w * 0.62, h * (0.5 + shaft / 2.0)),
          (0.0, h * (0.5 + shaft / 2.0)),
        ]),
        "arrowLeft" => poly(&[
          (w, h * (0.5 - shaft / 2.0)),
          (w * 0.38, h * (0.5 - shaft / 2.0)),
          (w * 0.38, 0.0),
          (0.0, h * 0.5),
          (w * 0.38, h),
          (w * 0.38, h * (0.5 + shaft / 2.0)),
          (w, h * (0.5 + shaft / 2.0)),
        ]),
        "arrowUp" => poly(&[
          (w * (0.5 - shaft / 2.0), h),
          (w * (0.5 - shaft / 2.0), h * 0.38),
          (0.0, h * 0.38),
          (w * 0.5, 0.0),
          (w, h * 0.38),
          (w * (0.5 + shaft / 2.0), h * 0.38),
          (w * (0.5 + shaft / 2.0), h),
        ]),
        _ => poly(&[
          (w * (0.5 - shaft / 2.0), 0.0),
          (w * (0.5 - shaft / 2.0), h * 0.62),
          (0.0, h * 0.62),
          (w * 0.5, h),
          (w, h * 0.62),
          (w * (0.5 + shaft / 2.0), h * 0.62),
          (w * (0.5 + shaft / 2.0), 0.0),
        ]),
      }
    }
    "plus" => poly(&[
      (w * 0.35, 0.0),
      (w * 0.65, 0.0),
      (w * 0.65, h * 0.35),
      (w, h * 0.35),
      (w, h * 0.65),
      (w * 0.65, h * 0.65),
      (w * 0.65, h),
      (w * 0.35, h),
      (w * 0.35, h * 0.65),
      (0.0, h * 0.65),
      (0.0, h * 0.35),
      (w * 0.35, h * 0.35),
    ]),
    _ => String::new(),
  }
}

fn render_shape(x: f64, y: f64, props: &Value, out: &mut String) {
  let kind = str_val(props, "kind", "rect");
  let w = f64_val(props, "width", 0.0).max(0.0);
  let h = f64_val(props, "height", 0.0).max(0.0);
  if w <= 0.0 || h <= 0.0 {
    return;
  }
  let thickness = f64_val(props, "thickness", 3.0).max(0.4);
  let filled = bool_val(props, "filled", false);
  let ink = ink_color(props, INK);
  let rotation = rotation_degrees(&object_rotation(props));
  let reverse = reverse_group_start(props, out);
  if rotation != 0 {
    let _ = write!(out, r#"<g transform="rotate({rotation} {x:.2} {y:.2})">"#);
  }
  match kind {
    "ellipse" | "circle" => {
      let _ = write!(
        out,
        r#"<ellipse cx="{cx:.2}" cy="{cy:.2}" rx="{rx:.2}" ry="{ry:.2}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.2}"/>"#,
        cx = x + w / 2.0,
        cy = y + h / 2.0,
        rx = w / 2.0,
        ry = h / 2.0,
        fill = if filled { ink.as_str() } else { "none" },
        stroke = if filled { "none" } else { ink.as_str() },
        sw = if filled { 0.0 } else { thickness }
      );
    }
    "rect" | "roundRect" | "bevelRect" => {
      let rx = if kind == "roundRect" {
        w.min(h) * 0.12
      } else {
        0.0
      };
      let _ = write!(
        out,
        r#"<rect x="{x:.2}" y="{y:.2}" width="{w:.2}" height="{h:.2}" rx="{rx:.2}" ry="{rx:.2}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.2}"/>"#,
        fill = if filled { ink.as_str() } else { "none" },
        stroke = if filled { "none" } else { ink.as_str() },
        sw = if filled { 0.0 } else { thickness }
      );
    }
    _ => {
      let pts = shape_outline(kind, w, h);
      if pts.is_empty() {
        let _ = write!(
          out,
          r#"<rect x="{x:.2}" y="{y:.2}" width="{w:.2}" height="{h:.2}" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.2}"/>"#,
          fill = if filled { ink.as_str() } else { "none" },
          stroke = if filled { "none" } else { ink.as_str() },
          sw = if filled { 0.0 } else { thickness }
        );
      } else {
        let _ = write!(
          out,
          r#"<polygon points="{pts}" transform="translate({x:.2} {y:.2})" fill="{fill}" stroke="{stroke}" stroke-width="{sw:.2}"/>"#,
          fill = if filled { ink.as_str() } else { "none" },
          stroke = if filled { "none" } else { ink.as_str() },
          sw = if filled { 0.0 } else { thickness }
        );
      }
    }
  }
  if rotation != 0 {
    out.push_str("</g>");
  }
  reverse_group_end(reverse, out);
}

fn render_vector(x: f64, y: f64, props: &Value, out: &mut String) {
  let d = str_val(props, "d", "");
  if d.is_empty() {
    return;
  }
  let w = f64_val(props, "width", 80.0).max(1.0);
  let h = f64_val(props, "height", 80.0).max(1.0);
  let stroke = f64_val(props, "strokeWidth", 6.0).max(0.5) * 24.0 / w.min(h).max(1.0);
  let color = ink_color(props, INK);
  let rotation = rotation_degrees(&object_rotation(props));
  let reverse = reverse_group_start(props, out);
  let _ = write!(
    out,
    r#"<g transform="translate({x:.2} {y:.2}) rotate({rotation}) scale({sx:.5} {sy:.5})"><path d="{}" fill="none" stroke="{color}" stroke-width="{stroke:.2}" stroke-linecap="round" stroke-linejoin="round"/></g>"#,
    xml_escape(d),
    sx = w / 24.0,
    sy = h / 24.0
  );
  reverse_group_end(reverse, out);
}

fn render_line(x: f64, y: f64, props: &Value, out: &mut String) {
  let length = f64_val(props, "length", 0.0).max(0.0);
  if length <= 0.0 {
    return;
  }
  let thickness = f64_val(props, "thickness", 3.0).max(0.4);
  let angle = f64_val(props, "angle", 0.0).to_radians();
  let x2 = x + length * angle.cos();
  let y2 = y + length * angle.sin();
  let ink = ink_color(props, INK);
  let reverse = reverse_group_start(props, out);
  let _ = write!(
    out,
    r#"<line x1="{x:.2}" y1="{y:.2}" x2="{x2:.2}" y2="{y2:.2}" stroke="{ink}" stroke-width="{thickness:.2}" stroke-linecap="butt"/>"#
  );
  reverse_group_end(reverse, out);
}

fn render_table(x: f64, y: f64, props: &Value, vars: &HashMap<String, String>, out: &mut String) {
  let rows = f64_val(props, "rows", 3.0).round().clamp(1.0, 30.0) as usize;
  let cols = f64_val(props, "cols", 3.0).round().clamp(1.0, 30.0) as usize;
  let cell_w = f64_val(props, "cellW", 60.0).max(2.0);
  let cell_h = f64_val(props, "cellH", 30.0).max(2.0);
  let line_w = f64_val(props, "lineWidth", 2.0).max(0.5);
  let outer_w = f64_val(props, "outerLineWidth", 3.0).max(0.5);
  let font_size = f64_val(props, "cellFontSize", 12.0).clamp(2.0, 500.0);
  let align = str_val(props, "align", "C");
  let number_list = |key: &str, n: usize, fallback: f64| -> Vec<f64> {
    let parsed: Vec<f64> = props
      .get(key)
      .and_then(Value::as_array)
      .map(|a| {
        a.iter()
          .filter_map(Value::as_f64)
          .filter(|v| v.is_finite() && *v > 0.0)
          .collect()
      })
      .unwrap_or_default();
    if parsed.len() == n {
      parsed
    } else {
      vec![fallback; n]
    }
  };
  let col_widths = number_list("colWidths", cols, cell_w);
  let row_heights = number_list("rowHeights", rows, cell_h);
  let mut xs = vec![0.0f64];
  for w in &col_widths {
    xs.push(xs.last().copied().unwrap_or(0.0) + *w);
  }
  let mut ys = vec![0.0f64];
  for h in &row_heights {
    ys.push(ys.last().copied().unwrap_or(0.0) + *h);
  }
  let w = *xs.last().unwrap_or(&0.0);
  let h = *ys.last().unwrap_or(&0.0);

  // Merged regions: map each covered cell to a region key so shared edges
  // are not drawn through the middle of a merged cell.
  let merges: Vec<(usize, usize, usize, usize)> = props
    .get("merges")
    .and_then(Value::as_array)
    .map(|list| {
      list
        .iter()
        .filter_map(|m| {
          let r0 = f64_val(m, "r0", 0.0).max(0.0) as usize;
          let c0 = f64_val(m, "c0", 0.0).max(0.0) as usize;
          let r1 = (f64_val(m, "r1", r0 as f64).max(0.0) as usize).min(rows.saturating_sub(1));
          let c1 = (f64_val(m, "c1", c0 as f64).max(0.0) as usize).min(cols.saturating_sub(1));
          if r0 <= r1 && c0 <= c1 && r0 < rows && c0 < cols {
            Some((r0, c0, r1, c1))
          } else {
            None
          }
        })
        .collect()
    })
    .unwrap_or_default();
  let region_key = |r: isize, c: isize| -> String {
    if r < 0 || c < 0 || r as usize >= rows || c as usize >= cols {
      return format!("edge-{r}-{c}");
    }
    let rr = r as usize;
    let cc = c as usize;
    for (i, (r0, c0, r1, c1)) in merges.iter().enumerate() {
      if rr >= *r0 && rr <= *r1 && cc >= *c0 && cc <= *c1 {
        return format!("m{i}");
      }
    }
    format!("c{rr}-{cc}")
  };

  let _ = write!(
    out,
    r##"<rect x="{x:.2}" y="{y:.2}" width="{w:.2}" height="{h:.2}" fill="#ffffff"/>"##
  );
  // Horizontal grid segments.
  for r in 0..=rows {
    for c in 0..cols {
      if region_key(r as isize - 1, c as isize) == region_key(r as isize, c as isize) {
        continue;
      }
      let outer = r == 0 || r == rows;
      let sw = if outer { outer_w } else { line_w };
      let _ = write!(
        out,
        r#"<line x1="{x1:.2}" y1="{ly:.2}" x2="{x2:.2}" y2="{ly:.2}" stroke="{INK}" stroke-width="{sw:.2}"/>"#,
        x1 = x + xs[c],
        x2 = x + xs[c + 1],
        ly = y + ys[r]
      );
    }
  }
  // Vertical grid segments.
  for c in 0..=cols {
    for r in 0..rows {
      if region_key(r as isize, c as isize - 1) == region_key(r as isize, c as isize) {
        continue;
      }
      let outer = c == 0 || c == cols;
      let sw = if outer { outer_w } else { line_w };
      let _ = write!(
        out,
        r#"<line x1="{lx:.2}" y1="{y1:.2}" x2="{lx:.2}" y2="{y2:.2}" stroke="{INK}" stroke-width="{sw:.2}"/>"#,
        lx = x + xs[c],
        y1 = y + ys[r],
        y2 = y + ys[r + 1]
      );
    }
  }
  let cells = props.get("cells").and_then(Value::as_array);
  if let Some(cells) = cells {
    let mut covered = vec![vec![false; cols]; rows];
    for &(r0, c0, r1, c1) in &merges {
      for r in r0..=r1 {
        for c in c0..=c1 {
          if r != r0 || c != c0 {
            covered[r][c] = true;
          }
        }
      }
    }
    for r in 0..rows {
      for c in 0..cols {
        if covered[r][c] {
          continue;
        }
        let Some(cell) = cells
          .get(r)
          .and_then(Value::as_array)
          .and_then(|row| row.get(c))
        else {
          continue;
        };
        let text = resolve_content(cell.as_str().unwrap_or(""), vars);
        if text.is_empty() {
          continue;
        }
        // Find the merged span, defaulting to the single cell.
        let mut r1 = r;
        let mut c1 = c;
        for &(mr0, mc0, mr1, mc1) in &merges {
          if mr0 == r && mc0 == c {
            r1 = mr1;
            c1 = mc1;
            break;
          }
        }
        let left = x + xs[c];
        let right = x + xs[c1 + 1];
        let top = y + ys[r];
        let bottom = y + ys[r1 + 1];
        let (tx, anchor) = match align {
          "L" => (left + font_size * 0.35, "start"),
          "R" => (right - font_size * 0.35, "end"),
          _ => ((left + right) / 2.0, "middle"),
        };
        let ty = (top + bottom) / 2.0 + font_size * 0.35;
        let _ = write!(
          out,
          r#"<text x="{tx:.2}" y="{ty:.2}" fill="{INK}" font-size="{font_size:.2}" font-family="{FONT_STACK}" text-anchor="{anchor}" xml:space="preserve">{}</text>"#,
          xml_escape(&text)
        );
      }
    }
  }
}

fn render_image_placeholder(x: f64, y: f64, props: &Value, out: &mut String) {
  let w = f64_val(props, "widthDots", 80.0).max(1.0);
  let h = f64_val(props, "heightDots", 60.0).max(1.0);
  let rotation = rotation_degrees(&object_rotation(props));
  if rotation != 0 {
    let _ = write!(out, r#"<g transform="rotate({rotation} {x:.2} {y:.2})">"#);
  }
  let _ = write!(
    out,
    r##"<rect x="{x:.2}" y="{y:.2}" width="{w:.2}" height="{h:.2}" fill="#f1f5f9" stroke="#cbd5e1" stroke-width="1.2"/><line x1="{x:.2}" y1="{y:.2}" x2="{x2:.2}" y2="{y2:.2}" stroke="#cbd5e1" stroke-width="1"/><line x1="{x2:.2}" y1="{y:.2}" x2="{x:.2}" y2="{y2:.2}" stroke="#cbd5e1" stroke-width="1"/>"##,
    x2 = x + w,
    y2 = y + h
  );
  if w > 90.0 && h > 36.0 {
    let fs = (w.min(h) * 0.18).clamp(8.0, 20.0);
    let _ = write!(
      out,
      r##"<text x="{cx:.2}" y="{cy:.2}" fill="#64748b" font-size="{fs:.2}" font-family="{FONT_STACK}" text-anchor="middle">IMAGE</text>"##,
      cx = x + w / 2.0,
      cy = y + h / 2.0 + fs * 0.35
    );
  }
  if rotation != 0 {
    out.push_str("</g>");
  }
}

fn barcode_modules(kind: &str, content: &str) -> f64 {
  match kind {
    "ean13" | "upca" => 95.0,
    "ean8" => 67.0,
    "upce" => 51.0,
    "code128" => {
      let digits = !content.is_empty() && content.chars().all(|c| c.is_ascii_digit());
      let data_chars = if digits && content.len() % 2 == 0 {
        (content.len() / 2).max(1)
      } else {
        content.chars().count()
      };
      (11.0 * data_chars as f64 + 35.0).max(35.0)
    }
    _ => ((content.chars().count() as f64) * 11.0 + 35.0).clamp(35.0, 220.0),
  }
}

fn fnv1a(s: &str) -> u32 {
  let mut h: u32 = 2166136261;
  for b in s.as_bytes() {
    h ^= *b as u32;
    h = h.wrapping_mul(16777619);
  }
  h
}

fn lcg(state: &mut u32) -> u32 {
  *state = state.wrapping_mul(1664525).wrapping_add(1013904223);
  *state
}

fn render_barcode_1d(
  kind: &str,
  x: f64,
  y: f64,
  props: &Value,
  vars: &HashMap<String, String>,
  out: &mut String,
) {
  let content = resolve_content(str_val(props, "content", ""), vars);
  let height = f64_val(props, "height", 100.0).clamp(2.0, 2000.0);
  let module_width = f64_val(props, "moduleWidth", 2.0).clamp(0.4, 20.0);
  let rotation = rotation_degrees(&object_rotation(props));
  let total_modules = barcode_modules(kind, &content);
  let width = total_modules * module_width;
  let guard = fnv1a(&format!("{kind}:{content}"));
  let quiet = (total_modules * 0.03).clamp(0.8, 2.0);
  let drawable = (total_modules - quiet * 2.0).max(1.0);
  let start_x = x + quiet * module_width;
  let mut bars = String::new();
  let mut cursor = 0.0;
  let mut rnd = if guard == 0 { 1 } else { guard };
  let mut iterations = 0;
  while cursor < drawable && iterations < 900 {
    iterations += 1;
    let bar_width = 1.0 + (lcg(&mut rnd) % 3) as f64;
    let w = bar_width.min(drawable - cursor);
    let bx = start_x + cursor * module_width;
    let _ = write!(
      bars,
      r#"<rect x="{bx:.2}" y="{y:.2}" width="{bw:.2}" height="{height:.2}" fill="{INK}"/>"#,
      bw = (w * module_width).max(module_width * 0.8)
    );
    let gap = 1.0 + (lcg(&mut rnd) % 2) as f64;
    cursor += w + gap;
  }
  let show_hri = bool_val(props, "printInterpretation", true) && !content.is_empty();
  let hri_above = bool_val(props, "printInterpretationAbove", false);
  let hri_size = if show_hri {
    (height * 0.24)
      .min(width / (content.chars().count().max(1) as f64 * 0.62))
      .clamp(4.0, 60.0)
  } else {
    0.0
  };
  let hri_y = if hri_above {
    y - hri_size * 0.18
  } else {
    y + height + hri_size * 0.9
  };
  if rotation != 0 {
    let _ = write!(out, r#"<g transform="rotate({rotation} {x:.2} {y:.2})">"#);
  }
  out.push_str(&bars);
  if show_hri {
    let _ = write!(
      out,
      r#"<text x="{cx:.2}" y="{hri_y:.2}" fill="{INK}" font-size="{hri_size:.2}" font-family="Consolas, Courier New, monospace" text-anchor="middle" xml:space="preserve">{}</text>"#,
      xml_escape(&content),
      cx = x + width / 2.0
    );
  }
  if rotation != 0 {
    out.push_str("</g>");
  }
}

fn qr_modules(content: &str) -> usize {
  const CAPS: [usize; 19] = [
    11, 20, 32, 46, 60, 74, 86, 108, 124, 154, 180, 206, 244, 261, 292, 332, 362, 405, 450,
  ];
  let bytes = content.len() + 3;
  let version = CAPS
    .iter()
    .position(|cap| bytes <= *cap)
    .map(|i| i + 1)
    .unwrap_or(25);
  17 + version * 4
}

fn cell_bit(seed: u32, row: usize, col: usize) -> bool {
  let mut h =
    seed ^ ((row as u32 + 1).wrapping_mul(374761393)) ^ ((col as u32 + 1).wrapping_mul(668265263));
  h = (h ^ (h >> 13)).wrapping_mul(1274126177);
  ((h ^ (h >> 16)) & 0xffff) < 0x8000
}

fn finder_pixel(r: i32, c: i32) -> bool {
  if !(0..=6).contains(&r) || !(0..=6).contains(&c) {
    return false;
  }
  let edge = r == 0 || r == 6 || c == 0 || c == 6;
  let center = (2..=4).contains(&r) && (2..=4).contains(&c);
  edge || center
}

fn finder_zone(row: usize, col: usize, modules: usize) -> bool {
  let corner = |r0: usize, c0: usize| row >= r0 && row < r0 + 8 && col >= c0 && col < c0 + 8;
  corner(0, 0) || corner(0, modules.saturating_sub(8)) || corner(modules.saturating_sub(8), 0)
}

fn qr_in_finder(row: usize, col: usize, modules: usize) -> bool {
  let r = row as i32;
  let c = col as i32;
  if row < 7 && col < 7 {
    return finder_pixel(r, c);
  }
  if row < 7 && col >= modules - 7 {
    return finder_pixel(r, c - (modules as i32 - 7));
  }
  if row >= modules - 7 && col < 7 {
    return finder_pixel(r - (modules as i32 - 7), c);
  }
  false
}

fn render_qrcode(x: f64, y: f64, props: &Value, vars: &HashMap<String, String>, out: &mut String) {
  let content = resolve_content(str_val(props, "content", ""), vars);
  let modules = qr_modules(&content);
  let mag = f64_val(props, "magnification", 4.0)
    .round()
    .clamp(1.0, 40.0);
  let size = modules as f64 * mag;
  let seed = fnv1a(&format!("qr:{content}"));
  let rotation = rotation_degrees(&object_rotation(props));
  if rotation != 0 {
    let _ = write!(out, r#"<g transform="rotate({rotation} {x:.2} {y:.2})">"#);
  }
  let _ = write!(
    out,
    r##"<rect x="{x:.2}" y="{y:.2}" width="{size:.2}" height="{size:.2}" fill="#ffffff"/><path fill="{INK}" shape-rendering="crispEdges" d=""##,
  );
  for row in 0..modules {
    for col in 0..modules {
      let on = if finder_zone(row, col, modules) {
        qr_in_finder(row, col, modules)
      } else if row == 6 && col > 7 && col + 8 < modules {
        col % 2 == 0
      } else if col == 6 && row > 7 && row + 8 < modules {
        row % 2 == 0
      } else {
        cell_bit(seed, row, col)
      };
      if on {
        let px = x + col as f64 * mag;
        let py = y + row as f64 * mag;
        let _ = write!(out, "M{px:.2} {py:.2}h{mag:.2}v{mag:.2}h-{mag:.2}z");
      }
    }
  }
  out.push_str("\"/>");
  if rotation != 0 {
    out.push_str("</g>");
  }
}

fn datamatrix_modules(content: &str) -> usize {
  const SIZES: [usize; 16] = [
    10, 12, 14, 16, 18, 20, 22, 24, 26, 32, 36, 40, 44, 48, 52, 64,
  ];
  const CAPS: [usize; 16] = [
    3, 5, 8, 12, 18, 22, 30, 36, 44, 62, 86, 114, 144, 174, 204, 280,
  ];
  let bytes = content.len();
  CAPS
    .iter()
    .position(|cap| bytes <= *cap)
    .map(|i| SIZES[i])
    .unwrap_or(52)
}

fn render_datamatrix(
  x: f64,
  y: f64,
  props: &Value,
  vars: &HashMap<String, String>,
  out: &mut String,
) {
  let content = resolve_content(str_val(props, "content", ""), vars);
  let modules = datamatrix_modules(&content);
  let dim = f64_val(props, "dimension", 5.0).round().clamp(1.0, 40.0);
  let size = modules as f64 * dim;
  let seed = fnv1a(&format!("dm:{content}"));
  let rotation = rotation_degrees(&object_rotation(props));
  if rotation != 0 {
    let _ = write!(out, r#"<g transform="rotate({rotation} {x:.2} {y:.2})">"#);
  }
  let _ = write!(
    out,
    r##"<rect x="{x:.2}" y="{y:.2}" width="{size:.2}" height="{size:.2}" fill="#ffffff"/><path fill="{INK}" shape-rendering="crispEdges" d=""##,
  );
  for row in 0..modules {
    for col in 0..modules {
      let on = if col == 0 || row == modules - 1 {
        true
      } else if row == 0 {
        col % 2 == 0
      } else if col == modules - 1 {
        row % 2 == 1
      } else {
        cell_bit(seed, row, col)
      };
      if on {
        let px = x + col as f64 * dim;
        let py = y + row as f64 * dim;
        let _ = write!(out, "M{px:.2} {py:.2}h{dim:.2}v{dim:.2}h-{dim:.2}z");
      }
    }
  }
  out.push_str("\"/>");
  if rotation != 0 {
    out.push_str("</g>");
  }
}

fn render_2d_other(
  kind: &str,
  x: f64,
  y: f64,
  props: &Value,
  vars: &HashMap<String, String>,
  out: &mut String,
) {
  let content = resolve_content(str_val(props, "content", ""), vars);
  let module = f64_val(props, "moduleWidth", 2.0).clamp(0.5, 10.0);
  let rotation = rotation_degrees(&object_rotation(props));
  if rotation != 0 {
    let _ = write!(out, r#"<g transform="rotate({rotation} {x:.2} {y:.2})">"#);
  }
  let seed = fnv1a(&format!("{kind}:{content}"));
  if kind == "pdf417" {
    let width = f64_val(props, "width", 220.0).clamp(20.0, 2000.0);
    let height = f64_val(props, "height", 100.0).clamp(10.0, 2000.0);
    let row_h = f64_val(props, "rowHeight", 8.0).clamp(2.0, 60.0);
    let rows = ((height / (row_h * 2.4)).round() as usize).clamp(2, 20);
    let row_h = height / rows as f64;
    let _ = write!(
      out,
      r##"<rect x="{x:.2}" y="{y:.2}" width="{width:.2}" height="{height:.2}" fill="#ffffff"/>"##
    );
    let mut rnd = if seed == 0 { 7 } else { seed };
    for r in 0..rows {
      let ry = y + r as f64 * row_h;
      let mut col = 0.0;
      let mut i = 0;
      while col < width && i < 140 {
        i += 1;
        let bw = (1.0 + (lcg(&mut rnd) % 3) as f64) * module;
        let gw = (1.0 + (lcg(&mut rnd) % 2) as f64) * module;
        if col + bw > width {
          break;
        }
        let bar_h = (row_h * 0.66).max(1.0);
        let _ = write!(
          out,
          r#"<rect x="{bx:.2}" y="{ry:.2}" width="{bw:.2}" height="{bar_h:.2}" fill="{INK}"/>"#,
          bx = x + col
        );
        col += bw + gw;
      }
    }
  } else {
    let mag = f64_val(props, "magnification", 4.0).clamp(2.0, 20.0);
    let modules = if kind == "maxicode" {
      30
    } else if kind == "aztec" {
      25
    } else {
      24
    };
    let size = modules as f64 * mag;
    let _ = write!(
      out,
      r##"<rect x="{x:.2}" y="{y:.2}" width="{size:.2}" height="{size:.2}" fill="#ffffff"/>"##
    );
    if kind == "maxicode" {
      for r in 1..=3 {
        let rad = r as f64 * mag * 3.0;
        let _ = write!(
          out,
          r#"<circle cx="{cx:.2}" cy="{cy:.2}" r="{rad:.2}" fill="none" stroke="{INK}" stroke-width="{sw:.2}"/>"#,
          cx = x + size / 2.0,
          cy = y + size / 2.0,
          sw = mag
        );
      }
      for i in 0..9 {
        let ang = i as f64 * std::f64::consts::TAU / 9.0;
        let px = x + size / 2.0 + ang.cos() * mag * 12.0;
        let py = y + size / 2.0 + ang.sin() * mag * 12.0;
        let _ = write!(
          out,
          r#"<rect x="{qx:.2}" y="{qy:.2}" width="{s:.2}" height="{s:.2}" fill="{INK}"/>"#,
          qx = px - mag * 1.5,
          qy = py - mag * 1.5,
          s = mag * 3.0
        );
      }
    } else if kind == "aztec" {
      for i in 0..5 {
        let off = i as f64 * mag * 2.0;
        let _ = write!(
          out,
          r#"<rect x="{rx:.2}" y="{ry:.2}" width="{rw:.2}" height="{rh:.2}" fill="none" stroke="{INK}" stroke-width="{sw:.2}"/>"#,
          rx = x + size / 2.0 - size / 2.0 + off * 2.0,
          ry = y + off,
          rw = (size - off * 4.0).max(1.0),
          rh = (size - off * 4.0).max(1.0),
          sw = mag * 0.9
        );
      }
    }
    let _ = write!(
      out,
      r#"<path fill="{INK}" shape-rendering="crispEdges" d=""#
    );
    for row in 0..modules {
      for col in 0..modules {
        if kind == "aztec" && row < 12 && col < 12 {
          continue;
        }
        let on = if kind == "maxicode" {
          let dx = col as f64 - modules as f64 / 2.0;
          let dy = row as f64 - modules as f64 / 2.0;
          let r2 = dx * dx + dy * dy;
          r2 > 72.0 && cell_bit(seed, row, col)
        } else {
          cell_bit(seed, row, col)
        };
        if on {
          let px = x + col as f64 * mag;
          let py = y + row as f64 * mag;
          let _ = write!(out, "M{px:.2} {py:.2}h{mag:.2}v{mag:.2}h-{mag:.2}z");
        }
      }
    }
    out.push_str("\"/>");
  }
  if rotation != 0 {
    out.push_str("</g>");
  }
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn renders_text_shapes_and_variables() {
    let lw = r#"{
            "schemaVersion": 7,
            "label": {"widthMm": 100, "heightMm": 70, "dpmm": 8},
            "variables": [{"name": "mingcheng", "defaultValue": "YY-75B"}],
            "pages": [{"objects": [
                {"id":"t1","type":"text","x":20,"y":20,"rotation":0,"props":{"content":"名称：«mingcheng»","fontHeight":40,"fontWidth":0,"rotation":"N"}},
                {"id":"b1","type":"box","x":10,"y":10,"rotation":0,"props":{"width":300,"height":200,"thickness":4,"filled":false,"color":"B"}},
                {"id":"q1","type":"qrcode","x":400,"y":100,"rotation":0,"props":{"content":"ABC-123","magnification":5}},
                {"id":"c1","type":"code128","x":50,"y":300,"rotation":0,"props":{"content":"12345678","height":60,"moduleWidth":2,"printInterpretation":true}}
            ]}]
        }"#;
    let svg = design_to_svg(lw).expect("svg");
    assert!(svg.contains("名称：YY-75B"));
    assert!(svg.contains("<rect"));
    assert!(svg.contains("<ellipse") || svg.contains("<rect"));
    assert!(svg.contains("12345678"));
    assert!(svg.starts_with("<svg"));
    assert!(svg.ends_with("</svg>"));
  }

  #[test]
  fn rejects_non_design_json() {
    assert!(design_to_svg("not json").is_err());
    assert!(design_to_svg("{}").is_err());
    assert!(design_to_svg(r#"{"label":{"widthMm":50,"heightMm":30},"pages":[]}"#).is_err());
  }

  #[test]
  fn white_and_reverse_graphics_use_visible_ink_and_difference_blend() {
    let lw = r#"{
            "schemaVersion": 7,
            "label": {"widthMm": 50, "heightMm": 30, "dpmm": 8},
            "pages": [{"objects": [
                {"id":"wbox","type":"box","x":20,"y":20,"rotation":0,"props":{
                    "width":80,"height":60,"thickness":6,"filled":false,"color":"W"
                }},
                {"id":"rshape","type":"shape","x":120,"y":20,"rotation":0,"props":{
                    "kind":"hexagon","width":80,"height":60,"thickness":6,"filled":false,"color":"B","reverse":true
                }},
                {"id":"wvec","type":"vector","x":20,"y":120,"rotation":0,"props":{
                    "d":"M 2 2 L 22 22","width":40,"height":40,"strokeWidth":6,"color":"W"
                }}
            ]}]
        }"#;
    let svg = design_to_svg(lw).expect("svg");
    assert!(svg.contains("stroke=\"#cccccc\""));
    assert_eq!(svg.matches("mix-blend-mode:difference").count(), 1);
    assert!(svg.contains("stroke=\"#ffffff\""));
  }

  #[test]
  fn renders_merged_table_cells_and_wrapped_block_text() {
    let lw = r#"{
            "schemaVersion": 7,
            "label": {"widthMm": 100, "heightMm": 70, "dpmm": 8},
            "pages": [{"objects": [
                {"id":"tb","type":"table","x":10,"y":10,"rotation":0,"props":{
                    "rows":2,"cols":2,"cellW":100,"cellH":40,
                    "colWidths":[60,140],"rowHeights":[30,50],
                    "lineWidth":2,"outerLineWidth":4,"cellFontSize":18,"align":"C",
                    "merges":[{"r0":0,"c0":0,"r1":0,"c1":1}],
                    "cells":[["MERGED",""],["A","B"]]
                }},
                {"id":"tx","type":"text","x":20,"y":200,"rotation":0,"props":{
                    "content":"备注：75um蓝色原膜交0-3g","fontHeight":28,"fontWidth":0,
                    "rotation":"N","blockWidth":220,"blockJustify":"C"
                }}
            ]}]
        }"#;
    let svg = design_to_svg(lw).expect("svg");
    assert!(svg.contains("MERGED"));
    assert!(svg.contains("text-anchor=\"middle\""));
    // The long remark wraps into multiple lines and is centered.
    assert!(svg.matches("<tspan").count() >= 2);
    // A merged 2-column cell must not draw the shared middle vertical line
    // on its first row: only the outer 4px vertical segment remains.
    assert!(svg.contains("stroke-width=\"4.00\""));
  }
}
