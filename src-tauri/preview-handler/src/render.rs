//! Rasterises the generated `.lw` SVG with resvg (pure Rust, no browser or app
//! process needed inside Explorer's preview host).

use crate::design::design_to_svg;
use std::path::{Path, PathBuf};
use std::sync::OnceLock;

/// An opaque, white-composited RGBA bitmap ready for PNG or GDI.
#[derive(Clone, Debug)]
pub struct RenderedImage {
  pub width: u32,
  pub height: u32,
  pub rgba: Vec<u8>,
}

impl RenderedImage {
  /// Convert to top-down BGRA (GDI's 32-bit BI_RGB layout).
  pub fn to_bgra(&self) -> Vec<u8> {
    let mut out = vec![0u8; self.rgba.len()];
    for (src, dst) in self.rgba.chunks_exact(4).zip(out.chunks_exact_mut(4)) {
      dst[0] = src[2];
      dst[1] = src[1];
      dst[2] = src[0];
      dst[3] = 255;
    }
    out
  }
}

static FONT_RESOLVER: OnceLock<usvg::FontdbResolver> = OnceLock::new();

fn pick_family(db: &usvg::fontdb::Database, candidates: &[&str], fallback: &str) -> String {
  for candidate in candidates {
    if db.faces().any(|face| {
      face
        .families
        .iter()
        .any(|(name, _)| name.eq_ignore_ascii_case(candidate))
    }) {
      return (*candidate).to_string();
    }
  }
  db.faces()
    .next()
    .and_then(|face| face.families.first().map(|(name, _)| name.clone()))
    .unwrap_or_else(|| fallback.to_string())
}

fn font_resolver(fonts_dir: Option<&Path>) -> &'static usvg::FontdbResolver {
  FONT_RESOLVER.get_or_init(|| {
    let extra: Option<PathBuf> = fonts_dir.map(Path::to_path_buf);
    usvg::FontdbResolver::new(move || {
      let mut db = usvg::fontdb::Database::new();
      db.load_system_fonts();
      if let Some(dir) = extra {
        db.load_fonts_dir(dir);
      }
      // Keep the same families as the Windows handler when installed beside
      // the app; fall back to fonts available on the host OS otherwise.
      let sans = pick_family(
        &db,
        &[
          "Microsoft YaHei",
          "Noto Sans SC",
          "Noto Sans CJK SC",
          "PingFang SC",
          "Hiragino Sans GB",
          "WenQuanYi Micro Hei",
          "DejaVu Sans",
          "Arial",
        ],
        "sans-serif",
      );
      let serif = pick_family(
        &db,
        &[
          "SimSun",
          "Noto Serif SC",
          "Noto Serif CJK SC",
          "Songti SC",
          "DejaVu Serif",
          "Times New Roman",
        ],
        "serif",
      );
      let mono = pick_family(
        &db,
        &[
          "Consolas",
          "Sarasa Mono SC",
          "Menlo",
          "DejaVu Sans Mono",
          "Courier New",
        ],
        "monospace",
      );
      db.set_sans_serif_family(sans);
      db.set_serif_family(serif);
      db.set_monospace_family(mono);
      db
    })
  })
}

fn default_font_family() -> &'static str {
  if cfg!(target_os = "windows") {
    "Microsoft YaHei"
  } else if cfg!(target_os = "macos") {
    "PingFang SC"
  } else {
    "Noto Sans SC"
  }
}

/// Render a `.lw` file's text into an opaque RGBA bitmap. The longest edge is
/// capped at `max_edge` pixels so a 600 dpi label cannot allocate huge pixmaps.
pub fn render_lw_to_rgba(
  text: &str,
  fonts_dir: Option<&Path>,
  max_edge: u32,
) -> Result<RenderedImage, String> {
  let svg = design_to_svg(text)?;
  let resolver = font_resolver(fonts_dir);
  let options = usvg::Options {
    font_family: default_font_family().to_string(),
    font_size: 12.0,
    ..Default::default()
  };
  let resolvers = usvg::Resolvers {
    font: resolver,
    ..Default::default()
  };
  let tree = usvg::Tree::from_str(&svg, &options, &resolvers)
    .map_err(|e| format!("SVG parse failed: {e}"))?;
  let size = tree.size();
  let w = size.width().max(1.0);
  let h = size.height().max(1.0);
  let cap = max_edge.max(64) as f32;
  let scale = (cap / w.max(h)).min(1.0).max(0.001);
  let pw = (w * scale).ceil().max(1.0) as u32;
  let ph = (h * scale).ceil().max(1.0) as u32;
  let mut pixmap = tiny_skia::Pixmap::new(pw, ph)
    .ok_or_else(|| "could not allocate preview bitmap".to_string())?;
  vg_render(&tree, scale, &mut pixmap);

  // tiny-skia stores premultiplied RGBA; composite onto white for GDI.
  let mut rgba = vec![0u8; (pw * ph * 4) as usize];
  for (src, dst) in pixmap.data().chunks_exact(4).zip(rgba.chunks_exact_mut(4)) {
    let a = src[3] as u32;
    let inv = 255 - a;
    dst[0] = (src[0] as u32 + inv).min(255) as u8;
    dst[1] = (src[1] as u32 + inv).min(255) as u8;
    dst[2] = (src[2] as u32 + inv).min(255) as u8;
    dst[3] = 255;
  }
  Ok(RenderedImage {
    width: pw,
    height: ph,
    rgba,
  })
}

// Kept as a tiny wrapper so the resvg call signature lives in one place.
fn vg_render(tree: &usvg::Tree, scale: f32, pixmap: &mut tiny_skia::Pixmap) {
  resvg::render(
    tree,
    tiny_skia::Transform::from_scale(scale, scale),
    &mut pixmap.as_mut(),
  );
}

/// Encode a rendered bitmap as an 8-bit RGBA PNG. Optional key/value pairs
/// become PNG `tEXt` chunks (used for the freedesktop Thumbnail Managing
/// Standard's `Thumb::URI` and `Thumb::MTime` fields).
#[cfg(feature = "cli")]
pub fn encode_png(img: &RenderedImage, metadata: &[(&str, String)]) -> Result<Vec<u8>, String> {
  let mut out = Vec::new();
  let mut encoder = png::Encoder::new(&mut out, img.width, img.height);
  encoder.set_color(png::ColorType::Rgba);
  encoder.set_depth(png::BitDepth::Eight);
  for (key, value) in metadata {
    encoder
      .add_text_chunk((*key).to_string(), value.clone())
      .map_err(|e| format!("PNG metadata failed: {e}"))?;
  }
  let mut writer = encoder
    .write_header()
    .map_err(|e| format!("PNG header failed: {e}"))?;
  writer
    .write_image_data(&img.rgba)
    .map_err(|e| format!("PNG encode failed: {e}"))?;
  writer
    .finish()
    .map_err(|e| format!("PNG finish failed: {e}"))?;
  Ok(out)
}

#[cfg(test)]
mod tests {
  use super::*;

  #[test]
  fn renders_white_and_reverse_graphics_against_white_and_black() {
    let lw = r#"{
            "schemaVersion": 7,
            "label": {"widthMm": 50, "heightMm": 30, "dpmm": 8},
            "pages": [{"objects": [
                {"id":"wbox","type":"box","x":20,"y":20,"rotation":0,"props":{
                    "width":80,"height":60,"thickness":6,"filled":false,"color":"W"
                }},
                {"id":"rbox","type":"box","x":120,"y":20,"rotation":0,"props":{
                    "width":80,"height":60,"thickness":6,"filled":false,"color":"B","reverse":true
                }},
                {"id":"black","type":"box","x":20,"y":120,"rotation":0,"props":{
                    "width":160,"height":80,"thickness":2,"filled":true,"color":"B"
                }},
                {"id":"rfill","type":"box","x":80,"y":140,"rotation":0,"props":{
                    "width":60,"height":40,"thickness":2,"filled":true,"color":"B","reverse":true
                }}
            ]}]
        }"#;
    let img = render_lw_to_rgba(lw, None, 800).expect("render");
    let pixel = |x: u32, y: u32| -> [u8; 3] {
      let i = ((y * img.width + x) * 4) as usize;
      [img.rgba[i], img.rgba[i + 1], img.rgba[i + 2]]
    };

    // White (`color: "W"`) non-reverse artwork stays visible as light grey on
    // the white label, matching the canvas editor.
    let white_box_edge = pixel(22, 50);
    assert!(
      (180..=230).contains(&white_box_edge[0])
        && (180..=230).contains(&white_box_edge[1])
        && (180..=230).contains(&white_box_edge[2]),
      "white box edge pixel: {white_box_edge:?}"
    );

    // A reverse outline blends to black over the white label background.
    let reverse_edge = pixel(122, 50);
    assert!(
      reverse_edge.iter().all(|&v| v < 80),
      "reverse box edge pixel: {reverse_edge:?}"
    );

    // A reverse fill knocks the black box beneath it back to near-white.
    let knocked_out = pixel(110, 160);
    assert!(
      knocked_out.iter().all(|&v| v > 200),
      "reverse fill knockout pixel: {knocked_out:?}"
    );
    let black_only = pixel(40, 160);
    assert!(
      black_only.iter().all(|&v| v < 80),
      "black box pixel: {black_only:?}"
    );
  }

  #[test]
  fn rasterizes_a_simple_label_to_opaque_pixels() {
    let lw = r#"{
            "schemaVersion": 7,
            "label": {"widthMm": 50, "heightMm": 30, "dpmm": 8},
            "pages": [{"objects": [
                {"id":"t1","type":"text","x":10,"y":10,"rotation":0,"props":{"content":"HELLO","fontHeight":40,"fontWidth":0,"rotation":"N"}},
                {"id":"b1","type":"box","x":5,"y":5,"rotation":0,"props":{"width":390,"height":230,"thickness":6,"filled":false,"color":"B"}}
            ]}]
        }"#;
    let img = render_lw_to_rgba(lw, None, 800).expect("render");
    assert!(img.width > 100 && img.height > 100);
    assert_eq!(img.rgba.len(), (img.width * img.height * 4) as usize);
    assert!(img.rgba.chunks_exact(4).all(|p| p[3] == 255));
    // White background plus black ink somewhere in the image.
    assert!(img
      .rgba
      .chunks_exact(4)
      .any(|p| p[0] > 240 && p[1] > 240 && p[2] > 240));
    assert!(img
      .rgba
      .chunks_exact(4)
      .any(|p| p[0] < 40 && p[1] < 40 && p[2] < 40));
  }
}
