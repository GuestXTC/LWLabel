//! Tiny developer CLI: render a `.lw` design to a PNG and print the SVG/bitmap
//! dimensions. Used to verify the renderer without opening Explorer.

use lwlabel_preview::render::render_lw_to_rgba;
use std::path::PathBuf;
use std::process::ExitCode;

fn main() -> ExitCode {
  let mut args = std::env::args().skip(1);
  let Some(input) = args.next() else {
    eprintln!("usage: lwlabel-preview-cli <input.lw> <output.png> [fonts-dir]");
    return ExitCode::from(2);
  };
  let Some(output) = args.next() else {
    eprintln!("usage: lwlabel-preview-cli <input.lw> <output.png> [fonts-dir]");
    return ExitCode::from(2);
  };
  let fonts: Option<PathBuf> = args.next().map(PathBuf::from);
  let text = match std::fs::read_to_string(&input) {
    Ok(t) => t,
    Err(e) => {
      eprintln!("error: cannot read {input}: {e}");
      return ExitCode::from(1);
    }
  };
  let img = match render_lw_to_rgba(&text, fonts.as_deref(), 1600) {
    Ok(i) => i,
    Err(e) => {
      eprintln!("error: {e}");
      return ExitCode::from(1);
    }
  };
  let file = match std::fs::File::create(&output) {
    Ok(f) => f,
    Err(e) => {
      eprintln!("error: cannot create {output}: {e}");
      return ExitCode::from(1);
    }
  };
  let mut encoder = png::Encoder::new(std::io::BufWriter::new(file), img.width, img.height);
  encoder.set_color(png::ColorType::Rgba);
  encoder.set_depth(png::BitDepth::Eight);
  let result = encoder
    .write_header()
    .and_then(|mut w| w.write_image_data(&img.rgba).map(|_| ()));
  match result {
    Ok(()) => {
      println!("wrote {output} ({}x{})", img.width, img.height);
      ExitCode::SUCCESS
    }
    Err(e) => {
      eprintln!("error: cannot write PNG: {e}");
      ExitCode::from(1)
    }
  }
}
