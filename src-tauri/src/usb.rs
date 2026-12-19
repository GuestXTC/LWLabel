// Direct USB transport for label printers. Linux writes the kernel usblp char
// device; macOS drives the printer interface via IOKit (nusb); Windows uses the
// in-box usbprint device interface (no vendor driver or queue needed) and also
// lists paired Bluetooth SPP virtual COM ports as part of the same direct path.

/// One USB printer for the picker. `id` is stable across replug (by serial, or
/// by a port-stable fallback when the device has no serial); the caller
/// round-trips it back to send.
#[derive(serde::Serialize)]
pub struct UsbPrinter {
  pub id: String,
  pub name: String,
  pub vendor_id: String, // lowercase hex, so comparisons need no folding
}

#[cfg(any(target_os = "linux", target_os = "macos", windows))]
impl UsbPrinter {
  /// `serial` must be non-empty (callers fall back to a port-stable id) so
  /// identical models can't collide on "vid:pid:".
  fn new(
    vendor_id: String,
    product_id: &str,
    serial: &str,
    manufacturer: &str,
    product: &str,
  ) -> Self {
    let name = format!("{manufacturer} {product}").trim().to_string();
    Self {
      id: format!("{vendor_id}:{product_id}:{serial}"),
      name,
      vendor_id,
    }
  }
}

#[cfg(any(target_os = "linux", target_os = "macos", windows))]
const ZEBRA_VENDOR_ID: &str = "0a5f";

// The printer may consume slowly while storing a ~DY download, so far above
// the TCP socket timeout.
#[cfg(any(target_os = "linux", target_os = "macos", windows))]
const SEND_TIMEOUT: std::time::Duration = std::time::Duration::from_secs(60);

/// Zebra vendor first, then by name, so the label printer beats an office one.
#[cfg(any(target_os = "linux", target_os = "macos", windows))]
fn zebra_first(a: &UsbPrinter, b: &UsbPrinter) -> std::cmp::Ordering {
  (a.vendor_id != ZEBRA_VENDOR_ID, &a.name).cmp(&(b.vendor_id != ZEBRA_VENDOR_ID, &b.name))
}

#[cfg(any(target_os = "linux", target_os = "macos", windows))]
#[derive(Debug, serde::Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum UsbSendResult {
  Sent,
  /// See classify_lp_io_err.
  #[cfg(target_os = "linux")]
  PermissionDenied,
  NotFound,
}

/// Serialized like TcpQueryResult, which shares only the Done shape.
#[cfg(any(target_os = "linux", target_os = "macos", windows))]
#[derive(Debug, serde::Serialize)]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum UsbQueryResult {
  Done(crate::transport::StreamDone),
  /// See classify_lp_io_err.
  #[cfg(target_os = "linux")]
  PermissionDenied,
  NotFound,
}

#[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
#[tauri::command]
pub async fn list_usb_printers() -> Result<Vec<UsbPrinter>, String> {
  Ok(Vec::new())
}

#[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
#[tauri::command]
pub async fn send_zpl_usb(_device: String, _zpl: String) -> Result<(), String> {
  Err("USB transport is not supported on this platform".to_string())
}

#[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
#[tauri::command]
pub async fn query_zpl_usb(
  _device: String,
  _zpl: String,
  _deadline_ms: u64,
  _on_chunk: tauri::ipc::Channel<String>,
) -> Result<(), String> {
  Err("USB query is not supported on this platform".to_string())
}

#[cfg(not(any(target_os = "linux", target_os = "macos", windows)))]
#[tauri::command]
pub async fn send_raw_usb(_device: String, _data: Vec<u8>) -> Result<(), String> {
  Err("USB transport is not supported on this platform".to_string())
}

#[cfg(not(target_os = "linux"))]
#[tauri::command]
pub async fn setup_usb_access() -> Result<(), String> {
  Err("USB setup is Linux only".to_string())
}

#[cfg(windows)]
mod windows {
  use super::{zebra_first, UsbPrinter, UsbQueryResult, UsbSendResult, SEND_TIMEOUT};
  use crate::transport::{blocking, ChunkSink, ReplyEnd, StreamDone};
  use std::mem::size_of;
  use std::sync::atomic::{AtomicBool, Ordering};
  use std::time::{Duration, Instant};
  use windows_sys::core::GUID;
  use windows_sys::Win32::Devices::Communication::SetupComm;
  use windows_sys::Win32::Devices::DeviceAndDriverInstallation::*;
  use windows_sys::Win32::Foundation::*;
  use windows_sys::Win32::Storage::FileSystem::*;
  use windows_sys::Win32::System::Registry::{
    RegCloseKey, RegEnumValueW, RegOpenKeyExW, HKEY, HKEY_LOCAL_MACHINE, KEY_READ, REG_SZ,
  };
  use windows_sys::Win32::System::Threading::{CreateEventW, ResetEvent, WaitForSingleObject};
  use windows_sys::Win32::System::IO::{CancelIoEx, GetOverlappedResult, OVERLAPPED};

  // GUID_DEVINTERFACE_USBPRINT: the in-box usbprint.sys interface every USB
  // printer-class (07) function exposes without a vendor driver or print queue.
  const USBPRINT_GUID: GUID = GUID::from_u128(0x28d78fad_5a12_11d1_ae5b_0000f803a8c2);
  const MAX_RESPONSE_BYTES: usize = 8 * 1024 * 1024;
  const MAX_READ_DEADLINE: Duration = Duration::from_secs(600);
  const WRITE_CHUNK: usize = 32 * 1024;
  const READ_CHUNK: usize = 64 * 1024;

  #[derive(Clone, Copy, PartialEq, Eq)]
  enum DirectKind {
    UsbPrint,
    BluetoothSerial,
  }

  struct DirectDevice {
    printer: UsbPrinter,
    path: String,
    kind: DirectKind,
  }

  fn wide(s: &str) -> Vec<u16> {
    s.encode_utf16().chain(std::iter::once(0)).collect()
  }

  fn from_wide(buf: &[u16]) -> String {
    let len = buf.iter().position(|&c| c == 0).unwrap_or(buf.len());
    String::from_utf16_lossy(&buf[..len])
  }

  unsafe fn read_wide_ptr(ptr: *const u16) -> String {
    let mut len = 0usize;
    while len < 32_768 && *ptr.add(len) != 0 {
      len += 1;
    }
    String::from_utf16_lossy(std::slice::from_raw_parts(ptr, len))
  }

  fn fnv1a(bytes: &[u8]) -> u64 {
    let mut hash = 0xcbf29ce484222325u64;
    for &b in bytes {
      hash ^= u64::from(b);
      hash = hash.wrapping_mul(0x100000001b3);
    }
    hash
  }

  fn hex4(lower: &str, key: &str) -> Option<String> {
    let at = lower.find(key)? + key.len();
    let value = lower.get(at..at + 4)?;
    value
      .bytes()
      .all(|b| b.is_ascii_hexdigit())
      .then(|| value.to_string())
  }

  /// Parses the interface path usbprint exposes:
  /// `\\?\usb#vid_0a5f&pid_0166#<serial>#{28d78fad-...}`.
  pub(super) fn parse_usb_path(path: &str) -> (String, String, String) {
    let lower = path.to_ascii_lowercase();
    let vid = hex4(&lower, "vid_").unwrap_or_else(|| "0000".to_string());
    let pid = hex4(&lower, "pid_").unwrap_or_else(|| "0000".to_string());
    let serial = path
      .split('#')
      .nth(2)
      .map(str::trim)
      .filter(|s| !s.is_empty())
      .map(str::to_string)
      .unwrap_or_else(|| format!("loc:{:016x}", fnv1a(path.as_bytes())));
    (vid, pid, serial)
  }

  unsafe fn device_property(
    hdev: HDEVINFO,
    info: *const SP_DEVINFO_DATA,
    property: u32,
  ) -> Option<String> {
    let mut reg_type = 0u32;
    let mut needed = 0u32;
    let mut buf = [0u8; 1024];
    if SetupDiGetDeviceRegistryPropertyW(
      hdev,
      info,
      property,
      &mut reg_type,
      buf.as_mut_ptr(),
      buf.len() as u32,
      &mut needed,
    ) == 0
    {
      return None;
    }
    if needed < 2 {
      return None;
    }
    let words = std::slice::from_raw_parts(
      buf.as_ptr() as *const u16,
      (needed as usize / 2).min(buf.len() / 2),
    );
    let value = from_wide(words);
    let value = value.trim();
    (!value.is_empty()).then(|| value.to_string())
  }

  fn usbprint_devices() -> Vec<DirectDevice> {
    let mut out = Vec::new();
    unsafe {
      let hdev = SetupDiGetClassDevsW(
        &USBPRINT_GUID,
        std::ptr::null(),
        std::ptr::null_mut(),
        DIGCF_PRESENT | DIGCF_DEVICEINTERFACE,
      );
      if hdev == -1isize {
        return out;
      }
      let mut seen = std::collections::HashSet::new();
      let mut index = 0u32;
      loop {
        let mut iface: SP_DEVICE_INTERFACE_DATA = std::mem::zeroed();
        iface.cbSize = size_of::<SP_DEVICE_INTERFACE_DATA>() as u32;
        if SetupDiEnumDeviceInterfaces(hdev, std::ptr::null(), &USBPRINT_GUID, index, &mut iface)
          == 0
        {
          break;
        }
        index += 1;
        let mut needed = 0u32;
        SetupDiGetDeviceInterfaceDetailW(
          hdev,
          &iface,
          std::ptr::null_mut(),
          0,
          &mut needed,
          std::ptr::null_mut(),
        );
        if needed == 0 {
          continue;
        }
        let mut buf = vec![0u8; needed as usize];
        let detail = buf.as_mut_ptr() as *mut SP_DEVICE_INTERFACE_DETAIL_DATA_W;
        (*detail).cbSize = size_of::<SP_DEVICE_INTERFACE_DETAIL_DATA_W>() as u32;
        let mut devinfo: SP_DEVINFO_DATA = std::mem::zeroed();
        devinfo.cbSize = size_of::<SP_DEVINFO_DATA>() as u32;
        if SetupDiGetDeviceInterfaceDetailW(hdev, &iface, detail, needed, &mut needed, &mut devinfo)
          == 0
        {
          continue;
        }
        let path = read_wide_ptr(std::ptr::addr_of!((*detail).DevicePath) as *const u16);
        let (vid, pid, serial) = parse_usb_path(&path);
        let friendly = device_property(hdev, &devinfo, SPDRP_FRIENDLYNAME)
          .or_else(|| device_property(hdev, &devinfo, SPDRP_DEVICEDESC))
          .unwrap_or_else(|| "USB Printer".to_string());
        let mut printer = UsbPrinter::new(
          vid.clone(),
          &pid,
          &serial,
          &friendly,
          &format!("({vid}:{pid})"),
        );
        if !seen.insert(printer.id.clone()) {
          printer.id = format!("{}#loc:{:016x}", printer.id, fnv1a(path.as_bytes()));
        }
        out.push(DirectDevice {
          printer,
          path,
          kind: DirectKind::UsbPrint,
        });
      }
      SetupDiDestroyDeviceInfoList(hdev);
    }
    out
  }

  /// Paired Bluetooth printers appear in Windows as Standard Serial over
  /// Bluetooth (SPP) COM ports under `\Device\BthModemN`.
  fn bluetooth_serial_devices() -> Vec<DirectDevice> {
    let mut out = Vec::new();
    unsafe {
      let subkey = wide("HARDWARE\\DEVICEMAP\\SERIALCOMM");
      let mut hkey: HKEY = std::ptr::null_mut();
      if RegOpenKeyExW(HKEY_LOCAL_MACHINE, subkey.as_ptr(), 0, KEY_READ, &mut hkey) != ERROR_SUCCESS
      {
        return out;
      }
      let mut seen = std::collections::HashSet::new();
      let mut index = 0u32;
      loop {
        let mut name_buf = [0u16; 256];
        let mut name_len = name_buf.len() as u32;
        let mut data_buf = [0u8; 512];
        let mut data_len = data_buf.len() as u32;
        let mut reg_type = 0u32;
        let rc = RegEnumValueW(
          hkey,
          index,
          name_buf.as_mut_ptr(),
          &mut name_len,
          std::ptr::null(),
          &mut reg_type,
          data_buf.as_mut_ptr(),
          &mut data_len,
        );
        index += 1;
        if rc == ERROR_NO_MORE_ITEMS {
          break;
        }
        if rc != ERROR_SUCCESS || reg_type != REG_SZ {
          continue;
        }
        let device_name = from_wide(&name_buf);
        if !device_name.to_ascii_lowercase().contains("bthmodem") {
          continue;
        }
        let port = from_wide(std::slice::from_raw_parts(
          data_buf.as_ptr() as *const u16,
          data_len as usize / 2,
        ))
        .trim()
        .to_ascii_uppercase();
        if !port.starts_with("COM") || !seen.insert(port.clone()) {
          continue;
        }
        out.push(DirectDevice {
          printer: UsbPrinter {
            id: format!("bth:{port}"),
            name: format!("Bluetooth SPP ({port})"),
            vendor_id: "0000".to_string(),
          },
          path: format!("\\\\.\\{port}"),
          kind: DirectKind::BluetoothSerial,
        });
      }
      RegCloseKey(hkey);
    }
    out
  }

  fn enumerate() -> Vec<DirectDevice> {
    let mut all = usbprint_devices();
    all.extend(bluetooth_serial_devices());
    all.sort_by(|a, b| zebra_first(&a.printer, &b.printer));
    all
  }

  pub(super) fn list() -> Result<Vec<UsbPrinter>, String> {
    Ok(enumerate().into_iter().map(|d| d.printer).collect())
  }

  fn resolve(id: &str) -> Option<DirectDevice> {
    enumerate().into_iter().find(|d| d.printer.id == id)
  }

  enum OpenFailure {
    NotFound,
    Message(String),
  }

  struct Handle {
    h: HANDLE,
    event: HANDLE,
  }

  // The raw handle is only used from the single blocking task that opened it.
  unsafe impl Send for Handle {}

  impl Drop for Handle {
    fn drop(&mut self) {
      unsafe {
        CloseHandle(self.h);
        if !self.event.is_null() {
          CloseHandle(self.event);
        }
      }
    }
  }

  fn open_failure(code: u32) -> OpenFailure {
    match code {
      2 | 3 | 433 | 1167 | 1168 => OpenFailure::NotFound,
      5 => OpenFailure::Message("设备被占用或无权访问（可能已被系统打印队列占用）".to_string()),
      32 => OpenFailure::Message("设备正被其他程序使用".to_string()),
      _ => OpenFailure::Message(format!("打开设备失败（Windows 错误 {code}）")),
    }
  }

  fn open_device(path: &str, kind: DirectKind, read_back: bool) -> Result<Handle, OpenFailure> {
    let path = wide(path);
    let access = if read_back {
      GENERIC_READ | GENERIC_WRITE
    } else {
      GENERIC_WRITE
    };
    let share = if kind == DirectKind::BluetoothSerial {
      0
    } else {
      FILE_SHARE_READ | FILE_SHARE_WRITE
    };
    let h = unsafe {
      CreateFileW(
        path.as_ptr(),
        access,
        share,
        std::ptr::null(),
        OPEN_EXISTING,
        FILE_ATTRIBUTE_NORMAL | FILE_FLAG_OVERLAPPED,
        std::ptr::null_mut(),
      )
    };
    if h == INVALID_HANDLE_VALUE {
      return Err(open_failure(unsafe { GetLastError() }));
    }
    let event = unsafe { CreateEventW(std::ptr::null(), 1, 0, std::ptr::null()) };
    if event.is_null() {
      let code = unsafe { GetLastError() };
      unsafe { CloseHandle(h) };
      return Err(OpenFailure::Message(format!(
        "创建 I/O 事件失败（Windows 错误 {code}）"
      )));
    }
    if kind == DirectKind::BluetoothSerial {
      unsafe {
        SetupComm(h, 64 * 1024, 64 * 1024);
      }
    }
    Ok(Handle { h, event })
  }

  fn write_all(handle: &Handle, data: &[u8]) -> Result<(), String> {
    let mut offset = 0usize;
    while offset < data.len() {
      let chunk = (data.len() - offset).min(WRITE_CHUNK);
      unsafe {
        ResetEvent(handle.event);
        let mut ov: OVERLAPPED = std::mem::zeroed();
        ov.hEvent = handle.event;
        let mut written = 0u32;
        let ok = WriteFile(
          handle.h,
          data.as_ptr().add(offset),
          chunk as u32,
          &mut written,
          &mut ov,
        );
        if ok == 0 {
          let err = GetLastError();
          if err != ERROR_IO_PENDING {
            return Err(format!("写入打印机失败（Windows 错误 {err}）"));
          }
          let wait = WaitForSingleObject(handle.event, SEND_TIMEOUT.as_millis() as u32);
          if wait != WAIT_OBJECT_0 {
            CancelIoEx(handle.h, &ov);
            let mut drained = 0u32;
            GetOverlappedResult(handle.h, &ov, &mut drained, 1);
            return Err("write timed out".to_string());
          }
          if GetOverlappedResult(handle.h, &ov, &mut written, 0) == 0 {
            let err = GetLastError();
            return Err(format!("写入打印机失败（Windows 错误 {err}）"));
          }
        }
        if written == 0 {
          return Err("write returned 0 bytes".to_string());
        }
        offset += written as usize;
      }
    }
    Ok(())
  }

  fn send_blocking(device: &str, data: &[u8]) -> Result<UsbSendResult, String> {
    let Some(found) = resolve(device) else {
      return Ok(UsbSendResult::NotFound);
    };
    let handle = match open_device(&found.path, found.kind, false) {
      Ok(h) => h,
      Err(OpenFailure::NotFound) => return Ok(UsbSendResult::NotFound),
      Err(OpenFailure::Message(message)) => return Err(message),
    };
    write_all(&handle, data)?;
    Ok(UsbSendResult::Sent)
  }

  fn finish(end: ReplyEnd, sink: &mut ChunkSink<'_>) -> Result<UsbQueryResult, String> {
    Ok(UsbQueryResult::Done(StreamDone {
      end,
      chunks: sink.finish()?,
    }))
  }

  pub(super) fn query_blocking(
    device: &str,
    data: &[u8],
    deadline: Duration,
    stop: &AtomicBool,
    sink: &mut ChunkSink<'_>,
  ) -> Result<UsbQueryResult, String> {
    let Some(found) = resolve(device) else {
      return Ok(UsbQueryResult::NotFound);
    };
    let handle = match open_device(&found.path, found.kind, true) {
      Ok(h) => h,
      Err(OpenFailure::NotFound) => return Ok(UsbQueryResult::NotFound),
      Err(OpenFailure::Message(message)) => return Err(message),
    };
    write_all(&handle, data)?;
    let until = Instant::now() + deadline.min(MAX_READ_DEADLINE);
    let mut buf = vec![0u8; READ_CHUNK];
    let mut total = 0usize;
    loop {
      if stop.load(Ordering::Relaxed) {
        return finish(ReplyEnd::Stopped, sink);
      }
      let now = Instant::now();
      if now >= until {
        return finish(ReplyEnd::Deadline, sink);
      }
      let mut ov: OVERLAPPED = unsafe { std::mem::zeroed() };
      ov.hEvent = handle.event;
      let mut read = 0u32;
      let ok = unsafe {
        ResetEvent(handle.event);
        ReadFile(
          handle.h,
          buf.as_mut_ptr(),
          buf.len() as u32,
          &mut read,
          &mut ov,
        )
      };
      if ok == 0 {
        let err = unsafe { GetLastError() };
        if err != ERROR_IO_PENDING {
          return finish(ReplyEnd::Lost, sink);
        }
        loop {
          if stop.load(Ordering::Relaxed) {
            unsafe {
              CancelIoEx(handle.h, &ov);
              let mut drained = 0u32;
              GetOverlappedResult(handle.h, &ov, &mut drained, 1);
            }
            return finish(ReplyEnd::Stopped, sink);
          }
          let now = Instant::now();
          if now >= until {
            unsafe {
              CancelIoEx(handle.h, &ov);
              let mut drained = 0u32;
              GetOverlappedResult(handle.h, &ov, &mut drained, 1);
            }
            return finish(ReplyEnd::Deadline, sink);
          }
          let remain = until
            .saturating_duration_since(now)
            .as_millis()
            .clamp(1, 250) as u32;
          let wait = unsafe { WaitForSingleObject(handle.event, remain) };
          if wait == WAIT_OBJECT_0 {
            let mut got = 0u32;
            if unsafe { GetOverlappedResult(handle.h, &ov, &mut got, 0) } != 0 {
              read = got;
              break;
            }
            let err = unsafe { GetLastError() };
            if err == 995 {
              return finish(
                if stop.load(Ordering::Relaxed) {
                  ReplyEnd::Stopped
                } else if Instant::now() >= until {
                  ReplyEnd::Deadline
                } else {
                  ReplyEnd::Lost
                },
                sink,
              );
            }
            return finish(ReplyEnd::Lost, sink);
          }
          if wait == WAIT_TIMEOUT {
            continue;
          }
          unsafe {
            CancelIoEx(handle.h, &ov);
            let mut drained = 0u32;
            GetOverlappedResult(handle.h, &ov, &mut drained, 1);
          }
          return finish(ReplyEnd::Lost, sink);
        }
      }
      if read > 0 {
        total += read as usize;
        if total > MAX_RESPONSE_BYTES {
          return Err("response too large".to_string());
        }
        sink.push(&buf[..read as usize])?;
      } else {
        std::thread::sleep(Duration::from_millis(20));
      }
    }
  }

  pub(super) async fn send(device: &str, data: &[u8]) -> Result<UsbSendResult, String> {
    let device = device.to_string();
    let data = data.to_vec();
    blocking(move || send_blocking(&device, &data)).await?
  }
}

#[cfg(windows)]
#[tauri::command]
pub async fn list_usb_printers() -> Result<Vec<UsbPrinter>, String> {
  crate::transport::blocking(windows::list).await?
}

#[cfg(windows)]
#[tauri::command]
pub async fn send_zpl_usb(device: String, zpl: String) -> Result<UsbSendResult, String> {
  crate::transport::check_payload(zpl.len())?;
  windows::send(&device, zpl.as_bytes()).await
}

#[cfg(windows)]
#[tauri::command]
pub async fn send_raw_usb(device: String, data: Vec<u8>) -> Result<UsbSendResult, String> {
  crate::transport::check_payload(data.len())?;
  windows::send(&device, &data).await
}

#[cfg(windows)]
#[tauri::command]
pub async fn query_zpl_usb(
  device: String,
  zpl: String,
  deadline_ms: u64,
  on_chunk: tauri::ipc::Channel<String>,
  stops: tauri::State<'_, crate::transport::QueryStops>,
) -> Result<UsbQueryResult, String> {
  crate::transport::check_payload(zpl.len())?;
  let stop = stops.begin(on_chunk.id());
  let flag = stop.flag.clone();
  let deadline = std::time::Duration::from_millis(deadline_ms);
  crate::transport::blocking(move || {
    let mut sink = crate::transport::ChunkSink::new(&on_chunk);
    windows::query_blocking(&device, zpl.as_bytes(), deadline, &flag, &mut sink)
  })
  .await?
}

#[cfg(target_os = "macos")]
mod macos {
  use super::{zebra_first, UsbPrinter, UsbQueryResult, UsbSendResult, SEND_TIMEOUT};
  use crate::transport::{stream_done, ChunkSink, StopFlag};
  use nusb::descriptors::TransferType;
  use nusb::transfer::{Bulk, Direction, In, Out};
  use nusb::{DeviceInfo, Interface};
  use std::time::Duration;
  use tokio::io::AsyncWriteExt;
  use tokio::time::timeout;

  /// USB base class 07: printer.
  const PRINTER_CLASS: u8 = 7;
  // nusb splits larger payloads across transfers, so this only sizes the buffer.
  const TRANSFER_SIZE: usize = 64 * 1024;

  fn printer_interface(info: &DeviceInfo) -> Option<u8> {
    info
      .interfaces()
      .find(|i| i.class() == PRINTER_CLASS)
      .map(|i| i.interface_number())
  }

  fn to_printer(info: &DeviceInfo) -> UsbPrinter {
    // No serial: the IOKit location id is stable per physical port (mirrors
    // the Linux sysfs-path fallback).
    let serial = info
      .serial_number()
      .filter(|s| !s.is_empty())
      .map(str::to_string)
      .unwrap_or_else(|| format!("loc:{:08x}", info.location_id()));
    UsbPrinter::new(
      format!("{:04x}", info.vendor_id()),
      &format!("{:04x}", info.product_id()),
      &serial,
      info.manufacturer_string().unwrap_or_default(),
      info.product_string().unwrap_or_default(),
    )
  }

  pub(super) async fn list() -> Result<Vec<UsbPrinter>, String> {
    let devices = nusb::list_devices().await.map_err(|e| e.to_string())?;
    let mut out: Vec<UsbPrinter> = devices
      .filter(|d| printer_interface(d).is_some())
      .map(|d| to_printer(&d))
      .collect();
    out.sort_by(zebra_first);
    Ok(out)
  }

  // The id is resolved fresh against the current device list, never trusted
  // from the caller; None means the printer was unplugged.
  async fn resolve(id: &str) -> Result<Option<(DeviceInfo, u8)>, String> {
    let mut devices = nusb::list_devices().await.map_err(|e| e.to_string())?;
    Ok(devices.find_map(|d| {
      let interface = printer_interface(&d)?;
      (to_printer(&d).id == id).then_some((d, interface))
    }))
  }

  async fn claim(info: &DeviceInfo, interface: u8) -> Result<Interface, String> {
    let device = info.open().await.map_err(|e| e.to_string())?;
    // Fails with "exclusive access" while CUPS is mid-job on the same printer.
    device
      .claim_interface(interface)
      .await
      .map_err(|e| e.to_string())
  }

  fn bulk_endpoint(interface: &Interface, direction: Direction) -> Option<u8> {
    interface.descriptor()?.endpoints().find_map(|e| {
      (e.transfer_type() == TransferType::Bulk && e.direction() == direction).then(|| e.address())
    })
  }

  async fn write_zpl(interface: &Interface, zpl: &[u8]) -> Result<(), String> {
    let out = bulk_endpoint(interface, Direction::Out)
      .ok_or_else(|| "printer has no bulk-out endpoint".to_string())?;
    let mut writer = interface
      .endpoint::<Bulk, Out>(out)
      .map_err(|e| e.to_string())?
      .writer(TRANSFER_SIZE);
    timeout(SEND_TIMEOUT, async {
      writer.write_all(zpl).await?;
      // flush_end (not flush) terminates with a short/zero-length packet, so a
      // payload that is an exact multiple of the endpoint max packet size is
      // still marked complete instead of leaving the printer waiting for more.
      writer.flush_end_async().await
    })
    .await
    .map_err(|_| "write timed out".to_string())?
    .map_err(|e| e.to_string())
  }

  pub(super) async fn send(device: &str, zpl: &[u8]) -> Result<UsbSendResult, String> {
    let Some((info, interface)) = resolve(device).await? else {
      return Ok(UsbSendResult::NotFound);
    };
    let interface = claim(&info, interface).await?;
    write_zpl(&interface, zpl).await?;
    Ok(UsbSendResult::Sent)
  }

  pub(super) async fn query(
    device: &str,
    zpl: &[u8],
    deadline: Duration,
    stop: &StopFlag,
    sink: &mut ChunkSink<'_>,
  ) -> Result<UsbQueryResult, String> {
    let Some((info, interface)) = resolve(device).await? else {
      return Ok(UsbQueryResult::NotFound);
    };
    let interface = claim(&info, interface).await?;
    // Probe the read channel before sending: a unidirectional interface can't
    // answer, and the job must not print as a side effect of a failed preview.
    let input = bulk_endpoint(&interface, Direction::In)
      .ok_or_else(|| "printer interface has no read-back endpoint".to_string())?;
    // Not until_short_packet: it ends the read at the first transfer, ahead of an answer behind the print.
    let mut reader = interface
      .endpoint::<Bulk, In>(input)
      .map_err(|e| e.to_string())?
      .reader(TRANSFER_SIZE);
    write_zpl(&interface, zpl).await?;
    Ok(UsbQueryResult::Done(
      stream_done(&mut reader, deadline, stop, sink).await?,
    ))
  }
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn list_usb_printers() -> Result<Vec<UsbPrinter>, String> {
  macos::list().await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn send_zpl_usb(device: String, zpl: String) -> Result<UsbSendResult, String> {
  crate::transport::check_payload(zpl.len())?;
  macos::send(&device, zpl.as_bytes()).await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn send_raw_usb(device: String, data: Vec<u8>) -> Result<UsbSendResult, String> {
  crate::transport::check_payload(data.len())?;
  macos::send(&device, &data).await
}

#[cfg(target_os = "macos")]
#[tauri::command]
pub async fn query_zpl_usb(
  device: String,
  zpl: String,
  deadline_ms: u64,
  on_chunk: tauri::ipc::Channel<String>,
  stops: tauri::State<'_, crate::transport::QueryStops>,
) -> Result<UsbQueryResult, String> {
  crate::transport::check_payload(zpl.len())?;
  let stop = stops.begin(on_chunk.id());
  let mut sink = crate::transport::ChunkSink::new(&on_chunk);
  macos::query(
    &device,
    zpl.as_bytes(),
    std::time::Duration::from_millis(deadline_ms),
    &stop.flag,
    &mut sink,
  )
  .await
}

#[cfg(target_os = "linux")]
use crate::transport::{blocking, check_payload};
#[cfg(target_os = "linux")]
use std::path::{Path, PathBuf};

// Reads one sysfs attribute, trimmed. Missing, unreadable, or empty becomes
// None so an empty `serial` file falls back to the path id instead of yielding
// a colliding "vid:pid:" that would route to the wrong printer.
#[cfg(target_os = "linux")]
fn attr(dir: &Path, name: &str) -> Option<String> {
  std::fs::read_to_string(dir.join(name))
    .ok()
    .map(|s| s.trim().to_string())
    .filter(|s| !s.is_empty())
}

#[cfg(target_os = "linux")]
fn parse_printer(usb_dev_dir: &Path) -> Option<UsbPrinter> {
  let vendor_id = attr(usb_dev_dir, "idVendor")?;
  let product_id = attr(usb_dev_dir, "idProduct")?;
  // No serial: derive a port-stable id from the canonical sysfs device path.
  // canonicalize resolves the volatile lpN symlink to /sys/devices/.../<bus-port>,
  // so the id survives replug into the same port instead of embedding lpN.
  let serial = attr(usb_dev_dir, "serial").unwrap_or_else(|| {
    std::fs::canonicalize(usb_dev_dir)
      .unwrap_or_else(|_| usb_dev_dir.to_path_buf())
      .to_string_lossy()
      .into_owned()
  });
  let manufacturer = attr(usb_dev_dir, "manufacturer").unwrap_or_default();
  let product = attr(usb_dev_dir, "product").unwrap_or_default();
  Some(UsbPrinter::new(
    vendor_id,
    &product_id,
    &serial,
    &manufacturer,
    &product,
  ))
}

// Each /sys/class/usbmisc/lpN has a "device" symlink to the USB interface,
// whose parent is the USB device carrying idVendor/idProduct/serial.
#[cfg(target_os = "linux")]
fn enumerate(usbmisc_root: &Path) -> Vec<(String, UsbPrinter)> {
  let Ok(entries) = std::fs::read_dir(usbmisc_root) else {
    return Vec::new();
  };
  let mut out: Vec<(String, UsbPrinter)> = entries
    .flatten()
    .filter_map(|entry| {
      let node = entry.file_name().to_string_lossy().into_owned();
      if !node.starts_with("lp") {
        return None;
      }
      // Attributes sit on the interface's parent device; fixtures flatten them
      // under "device", so probe there first, then the parent.
      let base = entry.path().join("device");
      let dev_dir = if base.join("idVendor").exists() {
        base
      } else {
        base.join("..")
      };
      parse_printer(&dev_dir).map(|p| (node, p))
    })
    .collect();
  out.sort_by(|a, b| zebra_first(&a.1, &b.1));
  out
}

#[cfg(target_os = "linux")]
#[tauri::command]
pub async fn list_usb_printers() -> Result<Vec<UsbPrinter>, String> {
  blocking(|| {
    enumerate(Path::new("/sys/class/usbmisc"))
      .into_iter()
      .map(|(_, p)| p)
      .collect::<Vec<_>>()
  })
  .await
}

// The two sysfs/dev roots the send and query paths both resolve through.
#[cfg(target_os = "linux")]
const USBMISC_ROOT: &str = "/sys/class/usbmisc";
#[cfg(target_os = "linux")]
const DEV_USB_ROOT: &str = "/dev/usb";

// Map the stable id back to the current char device. lpN numbering can change
// across replug, so it is resolved fresh here, never trusted from the caller.
#[cfg(target_os = "linux")]
fn resolve_node(usbmisc_root: &Path, dev_root: &Path, id: &str) -> Result<PathBuf, UsbSendResult> {
  let node = enumerate(usbmisc_root)
    .into_iter()
    .find(|(_, p)| p.id == id)
    .map(|(node, _)| node)
    .ok_or(UsbSendResult::NotFound)?;
  Ok(dev_root.join(node))
}

// EACCES: the udev uaccess rule has not applied yet. ENOENT: the node vanished
// on replug. Anything else, such as EBUSY while CUPS holds it, is a genuine error.
#[cfg(target_os = "linux")]
fn classify_lp_io_err<T>(e: std::io::Error, on_perm: T, on_missing: T) -> Result<T, String> {
  match e.kind() {
    std::io::ErrorKind::PermissionDenied => Ok(on_perm),
    std::io::ErrorKind::NotFound => Ok(on_missing),
    _ => Err(e.to_string()),
  }
}

#[cfg(target_os = "linux")]
#[tauri::command]
pub async fn send_zpl_usb(device: String, zpl: String) -> Result<UsbSendResult, String> {
  check_payload(zpl.len())?;
  blocking(move || {
    let path = match resolve_node(Path::new(USBMISC_ROOT), Path::new(DEV_USB_ROOT), &device) {
      Ok(p) => p,
      Err(r) => return Ok(r),
    };
    use std::io::Write;
    let result = std::fs::OpenOptions::new()
      .write(true)
      .open(&path)
      .and_then(|mut f| f.write_all(zpl.as_bytes()));
    match result {
      Ok(()) => Ok(UsbSendResult::Sent),
      Err(e) => classify_lp_io_err(e, UsbSendResult::PermissionDenied, UsbSendResult::NotFound),
    }
  })
  .await?
}

#[cfg(target_os = "linux")]
#[tauri::command]
pub async fn send_raw_usb(device: String, data: Vec<u8>) -> Result<UsbSendResult, String> {
  check_payload(data.len())?;
  blocking(move || {
    let path = match resolve_node(Path::new(USBMISC_ROOT), Path::new(DEV_USB_ROOT), &device) {
      Ok(p) => p,
      Err(r) => return Ok(r),
    };
    use std::io::Write;
    let result = std::fs::OpenOptions::new()
      .write(true)
      .open(&path)
      .and_then(|mut f| f.write_all(&data));
    match result {
      Ok(()) => Ok(UsbSendResult::Sent),
      Err(e) => classify_lp_io_err(e, UsbSendResult::PermissionDenied, UsbSendResult::NotFound),
    }
  })
  .await?
}

// One source of truth for the rule text: the packaged file is embedded so the
// pkexec path and the package payload never drift.
#[cfg(target_os = "linux")]
const UDEV_RULE: &str = include_str!("../packaging/udev/70-lwlabel.rules");

#[cfg(target_os = "linux")]
#[tauri::command]
pub async fn setup_usb_access() -> Result<(), String> {
  // No pkexec in the sandbox and the host /etc is out of reach.
  if crate::package::is_flatpak() {
    return Err("flatpak".to_string());
  }
  // Used by AppImage (no installer) and as a repair path. Writes to
  // /etc/udev/rules.d (writable on immutable distros, the right place for a
  // runtime rule); set -e so a failed step surfaces instead of being swallowed.
  let script = format!(
    "set -e\ninstall -Dm644 /dev/stdin /etc/udev/rules.d/70-lwlabel.rules <<'ZEBRA_UDEV_RULE_EOF'\n{UDEV_RULE}\nZEBRA_UDEV_RULE_EOF\nrm -f /usr/lib/udev/rules.d/70-zplab.rules /etc/udev/rules.d/70-zplab.rules /usr/lib/udev/rules.d/99-zebraprintlab.rules /etc/udev/rules.d/99-zebraprintlab.rules /etc/udev/rules.d/70-zebraprintlab.rules /usr/lib/udev/rules.d/70-zebraprintlab.rules || true\nudevadm control --reload-rules || true\nudevadm trigger --subsystem-match=usbmisc --subsystem-match=usb || true"
  );
  blocking(move || {
    let status = std::process::Command::new("pkexec")
      .args(["sh", "-c", &script])
      .status()
      .map_err(|e| e.to_string())?;
    if status.success() {
      Ok(())
    } else {
      match status.code() {
        // pkexec: 126 = auth dialog dismissed, 127 = not authorized.
        Some(126) | Some(127) => Err("setup cancelled".to_string()),
        _ => Err("setup failed".to_string()),
      }
    }
  })
  .await?
}

// AsyncRead/AsyncWrite over the non-blocking usblp fd, so the shared
// transport::stream_reply loop drives the char device like a socket.
#[cfg(target_os = "linux")]
mod lp_io {
  use std::fs::File;
  use std::io::{Read, Write};
  use std::pin::Pin;
  use std::task::{Context, Poll};
  use tokio::io::unix::AsyncFd;
  use tokio::io::{AsyncRead, AsyncWrite, ReadBuf};

  pub(super) struct LpDevice(AsyncFd<File>);

  impl LpDevice {
    pub(super) fn new(file: File) -> std::io::Result<Self> {
      // SAFETY: the File owns the fd for the whole lifetime of the AsyncFd.
      Ok(Self(unsafe { AsyncFd::register(file) }?))
    }
  }

  impl AsyncRead for LpDevice {
    fn poll_read(
      self: Pin<&mut Self>,
      cx: &mut Context<'_>,
      buf: &mut ReadBuf<'_>,
    ) -> Poll<std::io::Result<()>> {
      let this = self.get_mut();
      loop {
        let mut guard = match this.0.poll_read_ready_mut(cx) {
          Poll::Ready(r) => r?,
          Poll::Pending => return Poll::Pending,
        };
        match guard.try_io(|inner| inner.get_mut().read(buf.initialize_unfilled())) {
          // A zero-length packet reads 0 on usblp and an end comes as ENODEV, so yield and read on.
          Ok(Ok(0)) => {
            cx.waker().wake_by_ref();
            return Poll::Pending;
          }
          Ok(Ok(n)) => {
            buf.advance(n);
            return Poll::Ready(Ok(()));
          }
          Ok(Err(e)) => return Poll::Ready(Err(e)),
          Err(_would_block) => continue,
        }
      }
    }
  }

  impl AsyncWrite for LpDevice {
    fn poll_write(
      self: Pin<&mut Self>,
      cx: &mut Context<'_>,
      buf: &[u8],
    ) -> Poll<std::io::Result<usize>> {
      let this = self.get_mut();
      loop {
        let mut guard = match this.0.poll_write_ready_mut(cx) {
          Poll::Ready(r) => r?,
          Poll::Pending => return Poll::Pending,
        };
        match guard.try_io(|inner| inner.get_mut().write(buf)) {
          Ok(result) => return Poll::Ready(result),
          Err(_would_block) => continue,
        }
      }
    }

    // usblp has no userspace buffer to flush and no half-close.
    fn poll_flush(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
      Poll::Ready(Ok(()))
    }

    fn poll_shutdown(self: Pin<&mut Self>, _cx: &mut Context<'_>) -> Poll<std::io::Result<()>> {
      Poll::Ready(Ok(()))
    }
  }
}

#[cfg(target_os = "linux")]
#[tauri::command]
pub async fn query_zpl_usb(
  device: String,
  zpl: String,
  deadline_ms: u64,
  on_chunk: tauri::ipc::Channel<String>,
  stops: tauri::State<'_, crate::transport::QueryStops>,
) -> Result<UsbQueryResult, String> {
  check_payload(zpl.len())?;
  let stop = stops.begin(on_chunk.id());
  let mut sink = crate::transport::ChunkSink::new(&on_chunk);
  query_lp(
    device,
    zpl.as_bytes(),
    std::time::Duration::from_millis(deadline_ms),
    &stop.flag,
    &mut sink,
  )
  .await
}

#[cfg(target_os = "linux")]
async fn query_lp(
  device: String,
  zpl: &[u8],
  deadline: std::time::Duration,
  stop: &crate::transport::StopFlag,
  sink: &mut crate::transport::ChunkSink<'_>,
) -> Result<UsbQueryResult, String> {
  // Resolve (sysfs walk) and open (a char-device open can sleep) off the runtime
  // like the send path; only the read-back needs it.
  let opened = blocking(
    move || -> Result<Result<std::fs::File, UsbQueryResult>, String> {
      let path = match resolve_node(Path::new(USBMISC_ROOT), Path::new(DEV_USB_ROOT), &device) {
        Ok(p) => p,
        Err(_) => return Ok(Err(UsbQueryResult::NotFound)),
      };
      use std::os::unix::fs::OpenOptionsExt;
      match std::fs::OpenOptions::new()
        .read(true)
        .write(true)
        .custom_flags(libc::O_NONBLOCK)
        .open(&path)
      {
        Ok(f) => Ok(Ok(f)),
        Err(e) => classify_lp_io_err(
          e,
          UsbQueryResult::PermissionDenied,
          UsbQueryResult::NotFound,
        )
        .map(Err),
      }
    },
  )
  .await??;
  let file = match opened {
    Ok(f) => f,
    Err(result) => return Ok(result),
  };
  let mut dev = lp_io::LpDevice::new(file).map_err(|e| e.to_string())?;
  use tokio::io::AsyncWriteExt;
  tokio::time::timeout(SEND_TIMEOUT, dev.write_all(zpl))
    .await
    .map_err(|_| "write timed out".to_string())?
    .map_err(|e| e.to_string())?;
  Ok(UsbQueryResult::Done(
    crate::transport::stream_done(&mut dev, deadline, stop, sink).await?,
  ))
}

#[cfg(all(test, any(target_os = "linux", target_os = "macos", windows)))]
mod tests {
  use super::*;

  // Pins the wire formats the frontend parses.
  #[test]
  fn send_result_serializes_with_kind_tag() {
    let json = serde_json::to_string(&UsbSendResult::NotFound).unwrap();
    assert_eq!(json, r#"{"kind":"not_found"}"#);
  }

  #[test]
  fn query_result_serializes_with_kind_tag() {
    let json = serde_json::to_string(&UsbQueryResult::Done(crate::transport::StreamDone {
      end: crate::transport::ReplyEnd::Closed,
      chunks: 1,
    }))
    .unwrap();
    assert_eq!(json, r#"{"kind":"done","end":"closed","chunks":1}"#);
    let json = serde_json::to_string(&UsbQueryResult::NotFound).unwrap();
    assert_eq!(json, r#"{"kind":"not_found"}"#);
  }

  #[test]
  fn printer_ctor_builds_id_and_trims_name() {
    let p = UsbPrinter::new(
      "0a5f".to_string(),
      "0166",
      "D4J260700032",
      "Zebra Technologies",
      "ZTC ZD230-203dpi ZPL",
    );
    assert_eq!(p.id, "0a5f:0166:D4J260700032");
    assert_eq!(p.vendor_id, "0a5f");
    assert_eq!(p.name, "Zebra Technologies ZTC ZD230-203dpi ZPL");
    // Missing strings must not leave stray whitespace in the name.
    let anon = UsbPrinter::new("0a5f".to_string(), "0166", "S", "", "ZD230");
    assert_eq!(anon.name, "ZD230");
  }

  #[test]
  fn zebra_sorts_before_other_vendors() {
    let mut printers = [
      UsbPrinter::new("03f0".to_string(), "0512", "S1", "HP", "LaserJet"),
      UsbPrinter::new("0a5f".to_string(), "0166", "S2", "Zebra", "ZD230"),
    ];
    printers.sort_by(zebra_first);
    assert_eq!(printers[0].vendor_id, "0a5f");
  }

  #[cfg(windows)]
  #[test]
  fn parses_usbprint_interface_path() {
    let path = r"\\?\usb#vid_0a5f&pid_0166#d4j260700032#{28d78fad-5a12-11d1-ae5b-0000f803a8c2}";
    let (vid, pid, serial) = windows::parse_usb_path(path);
    assert_eq!(vid, "0a5f");
    assert_eq!(pid, "0166");
    assert_eq!(serial, "d4j260700032");
  }

  #[cfg(windows)]
  #[test]
  fn serialless_usbprint_path_falls_back_to_location_id() {
    let path = r"\\?\usb#vid_04b8&pid_0202##{28d78fad-5a12-11d1-ae5b-0000f803a8c2}";
    let (vid, pid, serial) = windows::parse_usb_path(path);
    assert_eq!(vid, "04b8");
    assert_eq!(pid, "0202");
    assert!(serial.starts_with("loc:"));
    assert_ne!(serial, "loc:");
  }
}

// Linux usblp paths (enumerate/parse/resolve); every case builds sysfs fixtures.
#[cfg(all(test, target_os = "linux"))]
mod linux_tests {
  use super::*;

  #[test]
  fn permission_denied_serializes_with_kind_tag() {
    let json = serde_json::to_string(&UsbSendResult::PermissionDenied).unwrap();
    assert_eq!(json, r#"{"kind":"permission_denied"}"#);
  }

  #[test]
  fn query_permission_denied_serializes_with_kind_tag() {
    let json = serde_json::to_string(&UsbQueryResult::PermissionDenied).unwrap();
    assert_eq!(json, r#"{"kind":"permission_denied"}"#);
  }

  // A pipe stands in for the usblp node: both deliver readiness via poll.
  #[test]
  fn lp_device_streams_what_the_pipe_holds_until_the_deadline() {
    use std::io::Write;
    use std::os::fd::FromRawFd;
    let mut fds = [0i32; 2];
    assert_eq!(
      unsafe { libc::pipe2(fds.as_mut_ptr(), libc::O_NONBLOCK) },
      0
    );
    let (read_end, mut write_end) = unsafe {
      (
        std::fs::File::from_raw_fd(fds[0]),
        std::fs::File::from_raw_fd(fds[1]),
      )
    };
    // Written before the reader starts, so the paused clock's auto-advance
    // cannot outrun fd readiness.
    write_end.write_all(b"~HIreply").unwrap();
    let rt = tokio::runtime::Builder::new_current_thread()
      .enable_all()
      .start_paused(true)
      .build()
      .unwrap();
    rt.block_on(async {
      let mut dev = lp_io::LpDevice::new(read_end).unwrap();
      let mut body = Vec::new();
      let end = crate::transport::stream_reply(
        &mut dev,
        std::time::Duration::from_secs(5),
        &crate::transport::StopFlag::default(),
        |chunk| {
          body.extend_from_slice(chunk);
          Ok(())
        },
      )
      .await
      .unwrap();
      assert_eq!(body, b"~HIreply");
      assert_eq!(end, crate::transport::ReplyEnd::Deadline);
    });
  }

  #[test]
  fn enumerates_and_sorts_zebra_first() {
    use std::fs;
    let root = std::env::temp_dir().join(format!("zpl_usbmisc_{}", std::process::id()));
    // Two usbmisc entries: lp0 generic, lp1 Zebra, each with a "device" dir of
    // USB attributes.
    for (node, vid, pid, ser, man, prod) in [
      ("lp0", "03f0", "0512", "S1", "HP", "LaserJet"),
      ("lp1", "0a5f", "0166", "S2", "Zebra Technologies", "ZD230"),
    ] {
      let dev = root.join(node).join("device");
      fs::create_dir_all(&dev).unwrap();
      for (f, v) in [
        ("idVendor", vid),
        ("idProduct", pid),
        ("serial", ser),
        ("manufacturer", man),
        ("product", prod),
      ] {
        fs::write(dev.join(f), format!("{v}\n")).unwrap();
      }
    }
    let out = enumerate(&root);
    assert_eq!(out.len(), 2);
    assert_eq!(out[0].1.vendor_id, "0a5f");
    assert_eq!(out[0].0, "lp1");
    fs::remove_dir_all(&root).ok();
  }

  #[test]
  fn resolve_node_maps_missing_device_to_not_found() {
    use std::fs;
    let root = std::env::temp_dir().join(format!("zpl_resolve_{}", std::process::id()));
    let dev = root.join("lp0").join("device");
    fs::create_dir_all(&dev).unwrap();
    for (f, v) in [
      ("idVendor", "0a5f"),
      ("idProduct", "0166"),
      ("serial", "S2"),
    ] {
      fs::write(dev.join(f), format!("{v}\n")).unwrap();
    }
    let dev_root = root.join("dev");
    fs::create_dir_all(&dev_root).unwrap();
    let ok = resolve_node(&root, &dev_root, "0a5f:0166:S2").unwrap();
    assert_eq!(ok, dev_root.join("lp0"));
    let miss = resolve_node(&root, &dev_root, "dead:beef:X").unwrap_err();
    assert!(matches!(miss, UsbSendResult::NotFound));
    fs::remove_dir_all(&root).ok();
  }

  #[test]
  fn enumerates_via_device_parent_and_serialless_id() {
    use std::fs;
    let root = std::env::temp_dir().join(format!("zpl_parent_{}", std::process::id()));
    // Real sysfs: lpN/device is the interface (no idVendor); the device one
    // level up carries the attributes. Also omit serial.
    let node = root.join("lp0");
    fs::create_dir_all(node.join("device")).unwrap();
    for (f, v) in [
      ("idVendor", "0a5f"),
      ("idProduct", "0166"),
      ("manufacturer", "Zebra Technologies"),
      ("product", "ZD230"),
    ] {
      fs::write(node.join(f), format!("{v}\n")).unwrap();
    }
    let out = enumerate(&root);
    assert_eq!(out.len(), 1);
    assert_eq!(out[0].1.vendor_id, "0a5f");
    // No serial: id falls back to the sysfs device path.
    assert!(out[0].1.id.starts_with("0a5f:0166:"));
    assert!(out[0].1.id.contains("lp0"));
    fs::remove_dir_all(&root).ok();
  }

  #[test]
  fn empty_serial_falls_back_to_path_not_colliding_id() {
    use std::fs;
    let dir = std::env::temp_dir().join(format!("zpl_emptyser_{}", std::process::id()));
    let dev = dir.join("1-6");
    fs::create_dir_all(&dev).unwrap();
    // A present-but-empty serial file must not yield "vid:pid:" (which would
    // collide across identical models); it falls back to the unique path.
    for (f, v) in [
      ("idVendor", "0a5f"),
      ("idProduct", "0166"),
      ("serial", "  \n"),
    ] {
      fs::write(dev.join(f), v).unwrap();
    }
    let p = parse_printer(&dev).unwrap();
    assert_ne!(p.id, "0a5f:0166:");
    assert!(p.id.starts_with("0a5f:0166:"));
    assert!(p.id.contains("1-6"));
    fs::remove_dir_all(&dir).ok();
  }

  #[test]
  fn parses_printer_from_sysfs_dir() {
    use std::fs;
    let dir = std::env::temp_dir().join(format!("zpl_sysfs_{}", std::process::id()));
    let dev = dir.join("1-6");
    fs::create_dir_all(&dev).unwrap();
    for (f, v) in [
      ("idVendor", "0a5f"),
      ("idProduct", "0166"),
      ("serial", "D4J260700032"),
      ("manufacturer", "Zebra Technologies"),
      ("product", "ZTC ZD230-203dpi ZPL"),
    ] {
      fs::write(dev.join(f), format!("{v}\n")).unwrap();
    }
    let p = parse_printer(&dev).unwrap();
    assert_eq!(p.id, "0a5f:0166:D4J260700032");
    assert_eq!(p.vendor_id, "0a5f");
    assert_eq!(p.name, "Zebra Technologies ZTC ZD230-203dpi ZPL");
    fs::remove_dir_all(&dir).ok();
  }
}

// Talks to real hardware; excluded from the default run. With the ZD230
// attached: cd src-tauri && cargo test -- --ignored
#[cfg(all(test, target_os = "macos"))]
mod hardware_tests {
  // No stop here, so the deadline ends every read: the printer never closes the pipe.
  async fn query_body(device: &str, zpl: &[u8]) -> String {
    let (channel, texts) = crate::transport::collecting_channel();
    let mut sink = crate::transport::ChunkSink::new(&channel);
    let res = super::macos::query(
      device,
      zpl,
      std::time::Duration::from_secs(5),
      &crate::transport::StopFlag::default(),
      &mut sink,
    )
    .await
    .unwrap();
    assert!(
      matches!(res, super::UsbQueryResult::Done(_)),
      "expected a stream, got {res:?}"
    );
    let body = texts.lock().unwrap().concat();
    body
  }

  #[test]
  #[ignore = "needs a USB printer attached"]
  fn lists_and_queries_the_attached_printer() {
    let rt = tokio::runtime::Builder::new_current_thread()
      .enable_all()
      .build()
      .unwrap();
    rt.block_on(async {
      let printers = super::macos::list().await.unwrap();
      let printer = printers.first().expect("a USB printer should be attached");
      assert!(!printer.id.is_empty());
      // ~HI answers with the model string, e.g. "ZD230-203dpi,V84.20.18Z,...".
      let body = query_body(&printer.id, b"~HI").await;
      assert!(!body.is_empty(), "expected a ~HI reply");
      println!("~HI reply: {body}");
      // Plain send path: an empty format is accepted without feeding a label.
      let res = super::macos::send(&printer.id, b"^XA^XZ").await.unwrap();
      assert!(matches!(res, super::UsbSendResult::Sent));
      // The preview flow the frontend runs: store the rendered format without
      // printing (^IS..,N), then upload its bitmap (^HY answers with ~DY).
      let preview = b"^XA^FO30,30^A0N,40,40^FDUSB Preview^FS^ISR:PRE.GRF,N^XZ\n^XA^HYR:PRE.GRF^XZ";
      let body = query_body(&printer.id, preview).await;
      assert!(body.contains("~DY"), "expected a ~DY graphic upload");
      println!("preview reply: {} bytes", body.len());
    });
  }
}

#[cfg(all(test, target_os = "linux"))]
mod linux_hardware_tests {
  // usblp never reports an end, so the deadline ends every read.
  async fn query_body(device: &str, zpl: &str) -> String {
    let (channel, texts) = crate::transport::collecting_channel();
    let mut sink = crate::transport::ChunkSink::new(&channel);
    let res = super::query_lp(
      device.to_string(),
      zpl.as_bytes(),
      std::time::Duration::from_secs(5),
      &crate::transport::StopFlag::default(),
      &mut sink,
    )
    .await
    .unwrap();
    assert!(
      matches!(res, super::UsbQueryResult::Done(_)),
      "expected a stream, got {res:?}"
    );
    let body = texts.lock().unwrap().concat();
    body
  }

  #[test]
  #[ignore = "needs a USB printer attached"]
  fn queries_the_attached_printer() {
    let rt = tokio::runtime::Builder::new_current_thread()
      .enable_all()
      .build()
      .unwrap();
    rt.block_on(async {
      let printers = super::list_usb_printers().await.unwrap();
      let printer = printers.first().expect("a USB printer should be attached");
      let body = query_body(&printer.id, "~HI").await;
      assert!(!body.is_empty(), "expected a ~HI reply");
      println!("~HI reply: {body}");
      let preview = "^XA^FO30,30^A0N,40,40^FDUSB Preview^FS^ISR:PRE.GRF,N^XZ\n^XA^HYR:PRE.GRF^XZ";
      let body = query_body(&printer.id, preview).await;
      assert!(body.contains("~DY"), "expected a ~DY graphic upload");
      println!("preview reply: {} bytes", body.len());
      // Dense varied text resists Z64, so this ~DY spans many USB packets. Two
      // identical replies past the CRC prove no packet boundary ends the read.
      let mut big = String::from("^XA^PW812^LL1218");
      let mut y = 0;
      while y < 1180 {
        big.push_str(&format!(
          "^FO5,{y}^A0N,18,18^FD{y} the quick brown fox 0123456789 ABCDEFGHIJKLM^FS"
        ));
        y += 20;
      }
      big.push_str("^ISR:PRE.GRF,N^XZ\n^XA^HYR:PRE.GRF^XZ");
      let a = query_body(&printer.id, &big).await;
      // Sequential: usblp is single-opener.
      let b = query_body(&printer.id, &big).await;
      println!("multi-packet reply: {} bytes", a.len());
      assert!(
        a.len() > 4000,
        "expected a multi-packet reply, got {}",
        a.len()
      );
      assert_eq!(a, b, "reply differed across runs (truncation)");
      // A complete Z64 stream ends with a four-digit hex crc16, a truncated one does not.
      assert!(a.contains(":Z64:"), "expected a Z64 payload");
      let crc = a.trim_end().rsplit(':').next().unwrap_or_default();
      assert!(
        crc.len() == 4 && crc.bytes().all(|c| c.is_ascii_hexdigit()),
        "reply did not end with a Z64 CRC: {crc:?}"
      );
    });
  }
}
