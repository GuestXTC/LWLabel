//! Device capability table: how a printer is recognised, what it speaks, and
//! what the chassis can do. The JSON files live in `src-tauri/profiles/` and
//! are embedded at build time, so a packaged app carries the same table as the
//! source tree and needs no resource path.

use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq, Default)]
#[serde(rename_all = "camelCase")]
pub struct ProfileMatch {
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub usb_vid: Option<String>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub usb_pid: Option<String>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub driver_pattern: Option<String>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub queue_pattern: Option<String>,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Features {
  pub cutter: bool,
  pub peeler: bool,
  pub black_mark: bool,
  pub rfid: bool,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "camelCase")]
pub struct Port {
  pub raw: u16,
  pub usb: bool,
}

#[derive(Debug, Clone, Default, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProfileDefaults {
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub speed: Option<u32>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub density: Option<u32>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub width_mm: Option<f64>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub height_mm: Option<f64>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub gap_mm: Option<f64>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub offset_x_mm: Option<f64>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub offset_y_mm: Option<f64>,
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Calibration {
  pub native: bool,
  #[serde(default)]
  pub commands: Vec<String>,
  /// `none` or `crlf`; TSPL commands need a line terminator, ZPL commands do not.
  #[serde(default = "default_calibration_newline")]
  pub newline: String,
  /// `manual` offers the feed-button fallback, `none` disables it.
  #[serde(default = "default_calibration_fallback")]
  pub fallback: String,
}

fn default_calibration_newline() -> String {
  "none".to_string()
}
fn default_calibration_fallback() -> String {
  "manual".to_string()
}

impl Default for Calibration {
  fn default() -> Self {
    Self {
      native: false,
      commands: Vec::new(),
      newline: default_calibration_newline(),
      fallback: default_calibration_fallback(),
    }
  }
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct StatusSupport {
  /// `zpl`, `tspl`, or `none`.
  #[serde(default = "default_status_dialect")]
  pub dialect: String,
  #[serde(default)]
  pub query: bool,
}

fn default_status_dialect() -> String {
  "none".to_string()
}

impl Default for StatusSupport {
  fn default() -> Self {
    Self {
      dialect: default_status_dialect(),
      query: false,
    }
  }
}

#[derive(Debug, Clone, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct Profile {
  pub id: String,
  pub vendor: String,
  #[serde(rename = "match")]
  pub match_: ProfileMatch,
  pub pdl: Vec<String>,
  pub dpi: Vec<u32>,
  pub max_width_mm: f64,
  pub features: Features,
  pub port: Port,
  pub raw_passthrough: bool,
  #[serde(default)]
  pub defaults: ProfileDefaults,
  #[serde(default)]
  pub calibration: Calibration,
  #[serde(default)]
  pub status: StatusSupport,
  #[serde(default)]
  pub quirks: Vec<String>,
  #[serde(default, skip_serializing_if = "Option::is_none")]
  pub notes: Option<String>,
}

/// The three ways a label reaches a device, once a profile has been resolved.
#[derive(Debug, Clone, Copy, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum Channel {
  /// The local compiler emits the device's own PDL (ZPL/TSPL/EPL) and the bytes go out untouched.
  Native,
  /// Bitmap/command bytes are spooled with DATATYPE=RAW through the vendor driver.
  Raw,
  /// A rendered 1-bit bitmap is drawn through the Windows GDI driver.
  Gdi,
}

pub const BUILTIN: &[&str] = &[
  include_str!("../../profiles/brother-ql800.json"),
  include_str!("../../profiles/deli-dl888d.json"),
  include_str!("../../profiles/gainscha-gp1324d.json"),
  include_str!("../../profiles/godex-ez2250i.json"),
  include_str!("../../profiles/godex-g500.json"),
  include_str!("../../profiles/godex-g530.json"),
  include_str!("../../profiles/godex-rt730i.json"),
  include_str!("../../profiles/honeywell-pc42d.json"),
  include_str!("../../profiles/honeywell-pc42t.json"),
  include_str!("../../profiles/honeywell-pm45a.json"),
  include_str!("../../profiles/hprt-n41.json"),
  include_str!("../../profiles/hprt-sl42.json"),
  include_str!("../../profiles/qr588.json"),
  include_str!("../../profiles/tsc-ml241.json"),
  include_str!("../../profiles/tsc-ta210.json"),
  include_str!("../../profiles/tsc-te244.json"),
  include_str!("../../profiles/tsc-te310.json"),
  include_str!("../../profiles/tsc-ttp244pro.json"),
  include_str!("../../profiles/tsc-ttp345.json"),
  include_str!("../../profiles/xprinter-xp365b.json"),
  include_str!("../../profiles/xprinter-xp420b.json"),
  include_str!("../../profiles/xprinter-xp460b.json"),
  include_str!("../../profiles/xprinter-xp470b.json"),
  include_str!("../../profiles/zebra-gk420t.json"),
  include_str!("../../profiles/zebra-zd230.json"),
  include_str!("../../profiles/zebra-zd411.json"),
  include_str!("../../profiles/zebra-zd421.json"),
  include_str!("../../profiles/zebra-zt231.json"),
  include_str!("../../profiles/zebra-zt411.json"),
  include_str!("../../profiles/zebra-zt421.json"),
];

/// Parses the embedded table. Panics on a malformed builtin: that is a build
/// defect the unit tests catch, never a runtime input.
pub fn builtin() -> Vec<Profile> {
  BUILTIN
    .iter()
    .map(|raw| serde_json::from_str::<Profile>(raw).expect("builtin profile is valid JSON"))
    .collect()
}

/// What the OS tells us about a device. Every field is optional because no
/// single source has all of them (the spooler knows driver/queue, USB knows
/// VID, and a manually picked profile knows neither).
#[derive(Debug, Clone, Default)]
pub struct DeviceInfo {
  pub usb_vid: Option<String>,
  pub usb_pid: Option<String>,
  pub driver: Option<String>,
  pub queue: Option<String>,
}

/// Below this, a match is a coincidence (one VID shared by a whole brand).
pub const MIN_SCORE: u32 = 2;

pub fn score(profile: &Profile, info: &DeviceInfo) -> u32 {
  let mut score = 0;
  if let (Some(vid), Some(want)) = (&info.usb_vid, &profile.match_.usb_vid) {
    if vid.eq_ignore_ascii_case(want) {
      score += 3;
    }
  }
  if let (Some(pid), Some(want)) = (&info.usb_pid, &profile.match_.usb_pid) {
    if pid.eq_ignore_ascii_case(want) {
      score += 1;
    }
  }
  if let (Some(driver), Some(pattern)) = (&info.driver, &profile.match_.driver_pattern) {
    if wildcard_match(pattern, driver) {
      score += 3;
    }
  }
  if let (Some(queue), Some(pattern)) = (&info.queue, &profile.match_.queue_pattern) {
    if wildcard_match(pattern, queue) {
      score += 2;
    }
  }
  score
}

/// Picks the best-scoring profile; a manual id wins outright. Ties keep the
/// earlier profile, so a brand-only VID match resolves to the first listed
/// model of that brand instead of flapping.
pub fn resolve<'a>(
  profiles: &'a [Profile],
  info: &DeviceInfo,
  manual: Option<&str>,
) -> Option<&'a Profile> {
  if let Some(id) = manual {
    if let Some(picked) = profiles.iter().find(|p| p.id == id) {
      return Some(picked);
    }
  }
  let mut best: Option<(u32, &Profile)> = None;
  for profile in profiles {
    let score = score(profile, info);
    if score >= MIN_SCORE && best.is_none_or(|(top, _)| score > top) {
      best = Some((score, profile));
    }
  }
  best.map(|(_, profile)| profile)
}

/// Case-insensitive wildcard match over `*` and `?`. Anchored at both ends, so
/// a pattern only matches a name fragment when it starts and ends with `*`.
pub fn wildcard_match(pattern: &str, text: &str) -> bool {
  let pattern: Vec<char> = pattern.to_lowercase().chars().collect();
  let text: Vec<char> = text.to_lowercase().chars().collect();
  let (mut pi, mut ti) = (0usize, 0usize);
  let (mut star, mut mark) = (usize::MAX, 0usize);
  while ti < text.len() {
    if pi < pattern.len() && (pattern[pi] == '?' || pattern[pi] == text[ti]) {
      pi += 1;
      ti += 1;
    } else if pi < pattern.len() && pattern[pi] == '*' {
      star = pi;
      mark = ti;
      pi += 1;
    } else if star != usize::MAX {
      pi = star + 1;
      mark += 1;
      ti = mark;
    } else {
      return false;
    }
  }
  while pi < pattern.len() && pattern[pi] == '*' {
    pi += 1;
  }
  pi == pattern.len()
}

/// Native when the device has a compiler target, RAW when its driver passes
/// bytes, GDI when only a bitmap will do.
pub fn suggested_channel(profile: &Profile) -> Channel {
  if profile
    .pdl
    .iter()
    .any(|pdl| matches!(pdl.as_str(), "zpl" | "tspl" | "epl" | "cpcl"))
  {
    Channel::Native
  } else if profile.raw_passthrough {
    Channel::Raw
  } else {
    Channel::Gdi
  }
}

#[derive(Debug, Clone, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ProfileResolution {
  pub profile: Option<Profile>,
  pub channel: Channel,
  /// Why this channel: `profile:<id>` or `no-profile`, so the log and the UI
  /// can both explain a fallback.
  pub reason: String,
}

#[tauri::command]
pub fn list_profiles() -> Vec<Profile> {
  builtin()
}

/// Resolves one spooler queue against the embedded table. VID matching is not
/// attempted here: the spooler does not expose it, so driver and queue names
/// are the only honest signals on this path.
#[tauri::command]
pub async fn resolve_printer_profile(
  printer: String,
  manual: Option<String>,
) -> Result<ProfileResolution, String> {
  let info = tauri::async_runtime::spawn_blocking(move || {
    printers::get_printers()
      .into_iter()
      .find(|p| p.system_name == printer)
      .map(|p| DeviceInfo {
        usb_vid: None,
        usb_pid: None,
        driver: Some(p.driver_name),
        queue: Some(p.system_name),
      })
  })
  .await
  .map_err(|e| e.to_string())?
  .ok_or_else(|| "unknown printer".to_string())?;

  let profiles = builtin();
  let picked = resolve(&profiles, &info, manual.as_deref());
  Ok(match picked {
    Some(profile) => ProfileResolution {
      channel: suggested_channel(profile),
      reason: format!("profile:{}", profile.id),
      profile: Some(profile.clone()),
    },
    None => ProfileResolution {
      channel: Channel::Gdi,
      reason: "no-profile".to_string(),
      profile: None,
    },
  })
}

#[cfg(test)]
mod tests {
  use super::*;

  fn sample(info: &ProfileMatch) -> DeviceInfo {
    DeviceInfo {
      usb_vid: info.usb_vid.clone(),
      usb_pid: info.usb_pid.clone(),
      driver: info.driver_pattern.as_ref().map(|p| p.replace('*', "X")),
      queue: info.queue_pattern.as_ref().map(|p| p.replace('*', "X")),
    }
  }

  #[test]
  fn the_builtin_table_parses_and_has_thirty_unique_ids() {
    let profiles = builtin();
    assert_eq!(profiles.len(), 30);
    let mut ids: Vec<&str> = profiles.iter().map(|p| p.id.as_str()).collect();
    ids.sort_unstable();
    ids.dedup();
    assert_eq!(ids.len(), 30);
    assert!(profiles
      .iter()
      .all(|p| !p.pdl.is_empty() && !p.dpi.is_empty()));
  }

  #[test]
  fn every_profile_matches_its_own_sample() {
    let profiles = builtin();
    for profile in &profiles {
      let info = sample(&profile.match_);
      let picked = resolve(&profiles, &info, None);
      assert_eq!(
        picked.map(|p| p.id.as_str()),
        Some(profile.id.as_str()),
        "{}",
        profile.id
      );
    }
  }

  #[test]
  fn a_brand_only_vid_resolves_to_the_first_listed_model() {
    let profiles = builtin();
    let info = DeviceInfo {
      usb_vid: Some("0a5f".into()),
      ..DeviceInfo::default()
    };
    assert_eq!(
      resolve(&profiles, &info, None).map(|p| p.id.as_str()),
      Some("zebra-zd230")
    );
  }

  #[test]
  fn an_unknown_device_matches_nothing() {
    let profiles = builtin();
    let info = DeviceInfo {
      driver: Some("Generic / Text Only".into()),
      queue: Some("\\\\server\\printer".into()),
      ..DeviceInfo::default()
    };
    assert!(resolve(&profiles, &info, None).is_none());
  }

  #[test]
  fn a_manual_pick_wins_even_when_the_sample_matches_another() {
    let profiles = builtin();
    let info = sample(
      &profiles
        .iter()
        .find(|p| p.id == "zebra-zd230")
        .unwrap()
        .match_,
    );
    let picked = resolve(&profiles, &info, Some("zebra-zd411"));
    assert_eq!(picked.map(|p| p.id.as_str()), Some("zebra-zd411"));
  }

  #[test]
  fn an_unknown_manual_pick_falls_back_to_the_sample() {
    let profiles = builtin();
    let info = sample(&profiles.iter().find(|p| p.id == "qr588").unwrap().match_);
    let picked = resolve(&profiles, &info, Some("nope"));
    assert_eq!(picked.map(|p| p.id.as_str()), Some("qr588"));
  }

  #[test]
  fn wildcards_are_case_insensitive_and_anchored() {
    assert!(wildcard_match("*zd230*", "ZDesigner ZD230-203dpi ZPL"));
    assert!(wildcard_match("zdesigner*zd230*", "ZDesigner ZD230"));
    assert!(!wildcard_match("zd230", "ZDesigner ZD230"));
    assert!(!wildcard_match("Z?230", "ZDesigner ZD230"));
    assert!(wildcard_match("?????", "Zebra"));
  }

  /// T4.7 bench sweep: pushes every queue installed on this machine through
  /// the same resolution the command uses, prints one line per queue, and
  /// asserts the families LW1 has attached. Ignored by default because it
  /// asserts against specific hardware; run it with
  /// `cargo test --lib t47 -- --ignored --nocapture`.
  #[test]
  #[ignore = "T4.7 real-device sweep; run on the bench machine with --ignored"]
  fn t47_local_queues_resolve() {
    let profiles = builtin();
    let mut qr588 = 0;
    let mut unrecognised = 0;
    println!(
      "\n{:<40} | {:<34} | {:<8} | reason",
      "queue", "driver", "channel"
    );
    for printer in printers::get_printers() {
      let info = DeviceInfo {
        usb_vid: None,
        usb_pid: None,
        driver: Some(printer.driver_name.clone()),
        queue: Some(printer.system_name.clone()),
      };
      let picked = resolve(&profiles, &info, None);
      let channel = picked.map(suggested_channel).unwrap_or(Channel::Gdi);
      let reason = picked
        .map(|p| format!("profile:{}", p.id))
        .unwrap_or_else(|| "no-profile".to_string());
      println!(
        "{:<40} | {:<34} | {:<8} | {}",
        printer.system_name,
        printer.driver_name,
        format!("{:?}", channel).to_lowercase(),
        reason
      );
      match picked {
        Some(profile) => {
          if profile.id == "qr588" {
            qr588 += 1;
            assert_eq!(suggested_channel(profile), Channel::Native);
          }
        }
        None => unrecognised += 1,
      }
    }
    assert!(qr588 > 0, "no QR-588 queue installed on this machine");
    assert!(
      unrecognised > 0,
      "expected at least one queue outside the table (HP / virtual / Nantian)"
    );
  }

  #[test]
  fn builtin_profiles_carry_protocol_defaults_calibration_and_status() {
    let profiles = builtin();
    let by = |id: &str| profiles.iter().find(|p| p.id == id).unwrap();
    let zebra = by("zebra-zd230");
    assert_eq!(zebra.defaults.density, Some(8));
    assert!(zebra.calibration.native);
    assert_eq!(zebra.calibration.commands, vec!["~JC"]);
    assert_eq!(zebra.status.dialect, "zpl");
    assert!(zebra.status.query);

    let qr = by("qr588");
    assert_eq!(qr.defaults.gap_mm, Some(2.0));
    assert!(qr.calibration.native);
    assert_eq!(qr.calibration.newline, "crlf");
    assert_eq!(qr.calibration.commands, vec!["GAPDETECT"]);
    assert_eq!(qr.status.dialect, "tspl");
    assert!(!qr.status.query);

    let brother = by("brother-ql800");
    assert!(!brother.calibration.native);
    assert_eq!(brother.status.dialect, "none");
  }

  #[test]
  fn the_channel_follows_pdl_then_raw_then_gdi() {
    let profiles = builtin();
    let by = |id: &str| profiles.iter().find(|p| p.id == id).unwrap();
    assert_eq!(suggested_channel(by("zebra-zd230")), Channel::Native);
    assert_eq!(suggested_channel(by("qr588")), Channel::Native);
    assert_eq!(suggested_channel(by("brother-ql800")), Channel::Gdi);
  }
}
