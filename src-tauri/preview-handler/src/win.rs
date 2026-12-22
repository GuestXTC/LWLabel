//! Windows Shell COM preview handler (`IPreviewHandler` + `IInitializeWithFile`
//! + `IInitializeWithStream`) that hosts a child window on a dedicated UI
//! thread and paints the rendered `.lw` bitmap with GDI.
//! The same module also owns COM registration (HKCU, per-user install).

use crate::render::{render_lw_to_rgba, RenderedImage};
use std::collections::HashMap;
use std::ffi::c_void;
use std::path::{Path, PathBuf};
use std::sync::{Arc, Mutex, Once, OnceLock, Weak};

use windows::core::{implement, w, Interface, Ref, Result, HRESULT, HSTRING, PCWSTR};
use windows::Win32::Foundation::{
  CLASS_E_CLASSNOTAVAILABLE, CLASS_E_NOAGGREGATION, COLORREF, E_FAIL, E_POINTER, HINSTANCE,
  HMODULE, HWND, LPARAM, LRESULT, RECT, S_FALSE, S_OK, WPARAM,
};
use windows::Win32::Graphics::Gdi::{
  BeginPaint, DrawTextW, EndPaint, FillRect, GetSysColor, GetSysColorBrush, InflateRect,
  InvalidateRect, SetBkMode, SetStretchBltMode, SetTextColor, StretchDIBits, UpdateWindow,
  BITMAPINFO, BITMAPINFOHEADER, BI_RGB, COLOR_GRAYTEXT, COLOR_WINDOW, COLOR_WINDOWTEXT,
  DIB_RGB_COLORS, DT_CENTER, DT_NOPREFIX, DT_VCENTER, DT_WORDBREAK, HALFTONE, PAINTSTRUCT, SRCCOPY,
  TRANSPARENT,
};
use windows::Win32::System::Com::{IClassFactory, IClassFactory_Impl, IStream};
use windows::Win32::System::LibraryLoader::{
  GetModuleFileNameW, GetModuleHandleExW, GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS,
  GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT,
};
use windows::Win32::System::Registry::{
  RegCloseKey, RegCreateKeyExW, RegDeleteTreeW, RegDeleteValueW, RegSetValueExW, HKEY,
  HKEY_CURRENT_USER, KEY_WRITE, REG_DWORD, REG_OPTION_NON_VOLATILE, REG_SZ, REG_VALUE_TYPE,
};
use windows::Win32::UI::Input::KeyboardAndMouse::{GetFocus, SetFocus};
use windows::Win32::UI::Shell::PropertiesSystem::{
  IInitializeWithFile, IInitializeWithFile_Impl, IInitializeWithStream, IInitializeWithStream_Impl,
};
use windows::Win32::UI::Shell::{
  IPreviewHandler, IPreviewHandler_Impl, SHChangeNotify, SHCNE_ASSOCCHANGED, SHCNF_IDLIST,
};
use windows::Win32::UI::WindowsAndMessaging::{
  CreateWindowExW, DefWindowProcW, DestroyWindow, DispatchMessageW, GetClientRect, GetMessageW,
  IsWindow, LoadCursorW, MoveWindow, PostQuitMessage, RegisterClassExW, SendMessageW, SetWindowPos,
  ShowWindow, TranslateMessage, CS_HREDRAW, CS_VREDRAW, HWND_TOP, IDC_ARROW, MSG, SWP_NOACTIVATE,
  SWP_NOMOVE, SWP_NOSIZE, SW_SHOWNA, WINDOW_EX_STYLE, WM_DESTROY, WM_ERASEBKGND, WM_NCDESTROY,
  WM_PAINT, WNDCLASSEXW, WS_CHILD, WS_VISIBLE,
};

pub const PREVIEW_CLSID: &str = "{B6D8E6F2-6C1B-4B7E-9D0E-2D5B2C8F7A41}";
const PREVIEW_CLSID_GUID: windows::core::GUID =
  windows::core::GUID::from_u128(0xB6D8E6F2_6C1B_4B7E_9D0E_2D5B2C8F7A41);
const PREVIEWER_SHELLEX_KEY: &str = r"ShellEx\{8895B1C6-B41F-4C1C-A562-0D564250836F}";
const MAX_FILE_BYTES: u64 = 64 * 1024 * 1024;
const PREVIEW_MAX_EDGE: u32 = 1600;
const WM_DESTROY_PANE: u32 = 0x8001;

struct Bitmap {
  width: u32,
  height: u32,
  bgra: Vec<u8>,
}

unsafe impl Send for PreviewState {}

struct PreviewState {
  child: Option<HWND>,
  rect: RECT,
  bitmap: Option<Bitmap>,
  error: Option<String>,
  loading: bool,
  closing: bool,
}

impl Drop for PreviewState {
  fn drop(&mut self) {
    if let Some(hwnd) = self.child.take() {
      if let Ok(mut map) = pane_states().lock() {
        map.remove(&(hwnd.0 as isize));
      }
      unsafe {
        let _ = SendMessageW(hwnd, WM_DESTROY_PANE, None, None);
      }
    }
  }
}

impl PreviewState {
  fn new() -> Self {
    Self {
      child: None,
      rect: RECT::default(),
      bitmap: None,
      error: None,
      loading: false,
      closing: false,
    }
  }
}

fn pane_states() -> &'static Mutex<HashMap<isize, Weak<Mutex<PreviewState>>>> {
  static STATES: OnceLock<Mutex<HashMap<isize, Weak<Mutex<PreviewState>>>>> = OnceLock::new();
  STATES.get_or_init(|| Mutex::new(HashMap::new()))
}

static CLASS_REGISTERED: Once = Once::new();

fn current_module() -> HMODULE {
  // `GetModuleHandleW(None)` would return the host process executable (e.g.
  // prevhost.exe or regsvr32.exe), not this DLL. Resolve the module that owns
  // this function's address instead.
  let mut module = HMODULE::default();
  let addr = current_module as *const () as usize as *const u16;
  let flags = GET_MODULE_HANDLE_EX_FLAG_FROM_ADDRESS | GET_MODULE_HANDLE_EX_FLAG_UNCHANGED_REFCOUNT;
  let ok = unsafe { GetModuleHandleExW(flags, PCWSTR(addr), &mut module).is_ok() };
  if ok {
    module
  } else {
    HMODULE::default()
  }
}

fn dll_path() -> Option<PathBuf> {
  let mut buf = vec![0u16; 32768];
  let len = unsafe { GetModuleFileNameW(Some(current_module()), &mut buf) } as usize;
  if len == 0 {
    return None;
  }
  Some(PathBuf::from(String::from_utf16_lossy(&buf[..len])))
}

fn bundled_fonts_dir() -> Option<PathBuf> {
  let resources = dll_path().and_then(|p| p.parent().map(Path::to_path_buf))?;
  [
    resources.join("fonts"),
    resources.join("resources").join("fonts"),
  ]
  .into_iter()
  .find(|dir| dir.is_dir())
}

fn pcwstr_to_string(p: PCWSTR) -> Option<String> {
  if p.0.is_null() {
    return None;
  }
  unsafe {
    let mut len = 0usize;
    while *p.0.add(len) != 0 {
      len += 1;
    }
    Some(String::from_utf16_lossy(std::slice::from_raw_parts(
      p.0, len,
    )))
  }
}

#[implement(IPreviewHandler, IInitializeWithFile, IInitializeWithStream)]
struct PreviewHandler {
  state: Arc<Mutex<PreviewState>>,
  path: Mutex<Option<PathBuf>>,
  data: Mutex<Option<Vec<u8>>>,
  ui_thread: Mutex<Option<std::thread::JoinHandle<()>>>,
}

impl PreviewHandler {
  fn new() -> Self {
    Self {
      state: Arc::new(Mutex::new(PreviewState::new())),
      path: Mutex::new(None),
      data: Mutex::new(None),
      ui_thread: Mutex::new(None),
    }
  }
}

fn ensure_window_class() {
  CLASS_REGISTERED.call_once(|| unsafe {
    let hinstance = HINSTANCE(current_module().0);
    let wc = WNDCLASSEXW {
      cbSize: std::mem::size_of::<WNDCLASSEXW>() as u32,
      style: CS_HREDRAW | CS_VREDRAW,
      lpfnWndProc: Some(wnd_proc),
      cbClsExtra: 0,
      cbWndExtra: 0,
      hInstance: hinstance,
      hIcon: Default::default(),
      hCursor: LoadCursorW(None, IDC_ARROW).unwrap_or_default(),
      hbrBackground: GetSysColorBrush(COLOR_WINDOW),
      lpszMenuName: PCWSTR::null(),
      lpszClassName: w!("LWLabelPreviewPane"),
      hIconSm: Default::default(),
    };
    RegisterClassExW(&wc);
  });
}

fn create_child_window(
  parent: HWND,
  rect: &RECT,
  state: &Arc<Mutex<PreviewState>>,
) -> Result<HWND> {
  ensure_window_class();
  let hinstance = HINSTANCE(current_module().0);
  let width = (rect.right - rect.left).max(1);
  let height = (rect.bottom - rect.top).max(1);
  let child = unsafe {
    CreateWindowExW(
      WINDOW_EX_STYLE(0),
      w!("LWLabelPreviewPane"),
      w!("LWLabel design preview"),
      WS_CHILD | WS_VISIBLE,
      rect.left,
      rect.top,
      width,
      height,
      Some(parent),
      None,
      Some(hinstance),
      None,
    )?
  };
  if let Ok(mut map) = pane_states().lock() {
    map.insert(child.0 as isize, Arc::downgrade(state));
  }
  unsafe {
    let _ = SetWindowPos(
      child,
      Some(HWND_TOP),
      0,
      0,
      0,
      0,
      SWP_NOMOVE | SWP_NOSIZE | SWP_NOACTIVATE,
    );
    let _ = ShowWindow(child, SW_SHOWNA);
  }
  Ok(child)
}

fn spawn_ui_thread(parent: HWND, state: Arc<Mutex<PreviewState>>) -> std::thread::JoinHandle<()> {
  let parent_raw = parent.0 as isize;
  std::thread::spawn(move || {
    let parent = HWND(parent_raw as *mut c_void);
    let rect = state.lock().map(|st| st.rect).unwrap_or_default();
    match create_child_window(parent, &rect, &state) {
      Ok(child) => {
        let (latest_rect, closing) = {
          let Ok(mut st) = state.lock() else {
            return;
          };
          if st.closing {
            drop(st);
            unsafe {
              let _ = DestroyWindow(child);
            }
            return;
          }
          st.child = Some(child);
          (st.rect, st.closing)
        };
        if closing {
          return;
        }
        move_child(child, &latest_rect);
        unsafe {
          let _ = InvalidateRect(Some(child), None, true);
          let _ = UpdateWindow(child);
        }
        let mut msg = MSG::default();
        while unsafe { GetMessageW(&mut msg, None, 0, 0) }.0 > 0 {
          unsafe {
            let _ = TranslateMessage(&msg);
            DispatchMessageW(&msg);
          }
        }
      }
      Err(e) => {
        if let Ok(mut st) = state.lock() {
          st.error = Some(format!("无法创建预览窗口：{}", e.message()));
        }
      }
    }
  })
}

fn move_child(child: HWND, rect: &RECT) {
  let width = (rect.right - rect.left).max(1);
  let height = (rect.bottom - rect.top).max(1);
  unsafe {
    let _ = MoveWindow(child, rect.left, rect.top, width, height, true);
  }
}

fn paint_pane(hwnd: HWND, hdc: windows::Win32::Graphics::Gdi::HDC) {
  unsafe {
    let mut rc = RECT::default();
    let _ = GetClientRect(hwnd, &mut rc);
    let bg = GetSysColorBrush(COLOR_WINDOW);
    FillRect(hdc, &rc, bg);

    let weak = pane_states()
      .lock()
      .ok()
      .and_then(|map| map.get(&(hwnd.0 as isize)).cloned());
    let Some(state_arc) = weak.and_then(|w| w.upgrade()) else {
      return;
    };
    let Ok(state) = state_arc.lock() else {
      return;
    };

    if let Some(bitmap) = state.bitmap.as_ref() {
      let cw = (rc.right - rc.left).max(1);
      let ch = (rc.bottom - rc.top).max(1);
      let margin = 14i32;
      let avail_w = (cw - margin * 2).max(1);
      let avail_h = (ch - margin * 2).max(1);
      let scale = (avail_w as f32 / bitmap.width as f32)
        .min(avail_h as f32 / bitmap.height as f32)
        .min(4.0)
        .max(0.001);
      let dw = ((bitmap.width as f32 * scale).round() as i32).max(1);
      let dh = ((bitmap.height as f32 * scale).round() as i32).max(1);
      let dx = (cw - dw) / 2;
      let dy = (ch - dh) / 2;
      let bmi = BITMAPINFO {
        bmiHeader: BITMAPINFOHEADER {
          biSize: std::mem::size_of::<BITMAPINFOHEADER>() as u32,
          biWidth: bitmap.width as i32,
          biHeight: -(bitmap.height as i32),
          biPlanes: 1,
          biBitCount: 32,
          biCompression: BI_RGB.0,
          biSizeImage: bitmap.bgra.len() as u32,
          ..Default::default()
        },
        ..Default::default()
      };
      SetStretchBltMode(hdc, HALFTONE);
      let _ = StretchDIBits(
        hdc,
        dx,
        dy,
        dw,
        dh,
        0,
        0,
        bitmap.width as i32,
        bitmap.height as i32,
        Some(bitmap.bgra.as_ptr() as *const c_void),
        &bmi,
        DIB_RGB_COLORS,
        SRCCOPY,
      );
    } else {
      let text = if let Some(err) = state.error.as_deref() {
        err
      } else if state.loading {
        "正在生成预览…"
      } else {
        "LWLabel 设计预览"
      };
      let mut wide: Vec<u16> = text.encode_utf16().collect();
      let mut text_rc = rc;
      let _ = InflateRect(&mut text_rc, -20, -20);
      SetBkMode(hdc, TRANSPARENT);
      SetTextColor(
        hdc,
        COLORREF(if state.error.is_some() {
          GetSysColor(COLOR_GRAYTEXT)
        } else {
          GetSysColor(COLOR_WINDOWTEXT)
        }),
      );
      let _ = DrawTextW(
        hdc,
        &mut wide,
        &mut text_rc,
        DT_CENTER | DT_VCENTER | DT_WORDBREAK | DT_NOPREFIX,
      );
    }
  }
}

unsafe extern "system" fn wnd_proc(
  hwnd: HWND,
  msg: u32,
  wparam: WPARAM,
  lparam: LPARAM,
) -> LRESULT {
  match msg {
    WM_PAINT => {
      let mut ps = PAINTSTRUCT::default();
      let hdc = unsafe { BeginPaint(hwnd, &mut ps) };
      paint_pane(hwnd, hdc);
      unsafe {
        let _ = EndPaint(hwnd, &ps);
      }
      LRESULT(0)
    }
    WM_ERASEBKGND => LRESULT(1),
    WM_DESTROY_PANE => {
      unsafe {
        let _ = DestroyWindow(hwnd);
      }
      LRESULT(0)
    }
    WM_DESTROY => {
      if let Ok(mut map) = pane_states().lock() {
        map.remove(&(hwnd.0 as isize));
      }
      unsafe {
        PostQuitMessage(0);
      }
      LRESULT(0)
    }
    WM_NCDESTROY => {
      if let Ok(mut map) = pane_states().lock() {
        map.remove(&(hwnd.0 as isize));
      }
      unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) }
    }
    _ => unsafe { DefWindowProcW(hwnd, msg, wparam, lparam) },
  }
}

impl IPreviewHandler_Impl for PreviewHandler_Impl {
  fn SetWindow(&self, hwnd: HWND, rect: *const RECT) -> Result<()> {
    let rect = if rect.is_null() {
      RECT::default()
    } else {
      unsafe { *rect }
    };
    let existing = {
      let mut st = self.state.lock().map_err(|_| E_FAIL)?;
      st.rect = rect;
      st.closing = false;
      st.child
    };
    if let Some(child) = existing {
      if unsafe { IsWindow(Some(child)).as_bool() } {
        move_child(child, &rect);
        return Ok(());
      }
    }
    let handle = spawn_ui_thread(hwnd, Arc::clone(&self.state));
    if let Ok(mut thread) = self.ui_thread.lock() {
      *thread = Some(handle);
    }
    Ok(())
  }

  fn SetRect(&self, rect: *const RECT) -> Result<()> {
    let (rect, child) = {
      let mut st = self.state.lock().map_err(|_| E_FAIL)?;
      if !rect.is_null() {
        st.rect = unsafe { *rect };
      }
      (st.rect, st.child)
    };
    if let Some(child) = child {
      move_child(child, &rect);
    }
    Ok(())
  }

  fn DoPreview(&self) -> Result<()> {
    let path = self.path.lock().map_err(|_| E_FAIL)?.clone();
    let data = self.data.lock().map_err(|_| E_FAIL)?.clone();
    let (result, error) = if let Some(path) = path {
      render_path(&path)
    } else if let Some(data) = data {
      render_bytes(&data)
    } else {
      return Err(E_FAIL.into());
    };
    let child = {
      let mut st = self.state.lock().map_err(|_| E_FAIL)?;
      st.loading = false;
      st.error = error;
      if let Some(img) = result {
        let bgra = img.to_bgra();
        st.bitmap = Some(Bitmap {
          width: img.width,
          height: img.height,
          bgra,
        });
      } else {
        st.bitmap = None;
      }
      st.child
    };
    if let Some(child) = child {
      unsafe {
        let _ = InvalidateRect(Some(child), None, true);
        let _ = UpdateWindow(child);
      }
    }
    Ok(())
  }

  fn Unload(&self) -> Result<()> {
    let (child, thread) = {
      let mut st = self.state.lock().map_err(|_| E_FAIL)?;
      st.bitmap = None;
      st.error = None;
      st.closing = true;
      let child = st.child.take();
      let thread = self.ui_thread.lock().map_err(|_| E_FAIL)?.take();
      (child, thread)
    };
    if let Some(child) = child {
      if let Ok(mut map) = pane_states().lock() {
        map.remove(&(child.0 as isize));
      }
      unsafe {
        let _ = SendMessageW(child, WM_DESTROY_PANE, None, None);
      }
    }
    if let Some(thread) = thread {
      let _ = thread.join();
    }
    *self.path.lock().map_err(|_| E_FAIL)? = None;
    *self.data.lock().map_err(|_| E_FAIL)? = None;
    Ok(())
  }

  fn SetFocus(&self) -> Result<()> {
    let child = self.state.lock().map_err(|_| E_FAIL)?.child;
    if let Some(child) = child {
      unsafe {
        SetFocus(Some(child))?;
      }
    }
    Ok(())
  }

  fn QueryFocus(&self) -> Result<HWND> {
    Ok(unsafe { GetFocus() })
  }

  fn TranslateAccelerator(&self, _pmsg: *const MSG) -> Result<()> {
    Err(S_FALSE.into())
  }
}

impl IInitializeWithFile_Impl for PreviewHandler_Impl {
  fn Initialize(&self, pszfilepath: &PCWSTR, _grfmode: u32) -> Result<()> {
    let Some(path) = pcwstr_to_string(*pszfilepath) else {
      return Err(E_POINTER.into());
    };
    *self.path.lock().map_err(|_| E_FAIL)? = Some(PathBuf::from(path));
    *self.data.lock().map_err(|_| E_FAIL)? = None;
    Ok(())
  }
}

impl IInitializeWithStream_Impl for PreviewHandler_Impl {
  fn Initialize(&self, pstream: Ref<IStream>, _grfmode: u32) -> Result<()> {
    let stream = pstream.ok()?;
    let mut data = Vec::new();
    let mut buf = [0u8; 64 * 1024];
    loop {
      let mut read = 0u32;
      let hr = unsafe {
        stream.Read(
          buf.as_mut_ptr() as *mut c_void,
          buf.len() as u32,
          Some(&mut read),
        )
      };
      hr.ok()?;
      if read == 0 {
        break;
      }
      if data.len() + read as usize > MAX_FILE_BYTES as usize {
        return Err(E_FAIL.into());
      }
      data.extend_from_slice(&buf[..read as usize]);
      if hr == S_FALSE {
        break;
      }
    }
    *self.path.lock().map_err(|_| E_FAIL)? = None;
    *self.data.lock().map_err(|_| E_FAIL)? = Some(data);
    Ok(())
  }
}

fn preview_error_text(path: &Path, reason: &str) -> String {
  let name = path
    .file_name()
    .map(|n| n.to_string_lossy().to_string())
    .unwrap_or_else(|| "设计文件".to_string());
  format!("无法预览 {name}\n{reason}")
}

fn render_path(path: &Path) -> (Option<RenderedImage>, Option<String>) {
  let meta = match std::fs::metadata(path) {
    Ok(m) => m,
    Err(_) => return (None, Some(preview_error_text(path, "无法读取文件"))),
  };
  if meta.len() > MAX_FILE_BYTES {
    return (
      None,
      Some(preview_error_text(path, "文件过大（超过 64 MB）")),
    );
  }
  let bytes = match std::fs::read(path) {
    Ok(b) => b,
    Err(_) => return (None, Some(preview_error_text(path, "无法读取文件"))),
  };
  render_bytes(&bytes)
}

fn render_bytes(bytes: &[u8]) -> (Option<RenderedImage>, Option<String>) {
  let name = Path::new("设计文件");
  if bytes.len() as u64 > MAX_FILE_BYTES {
    return (
      None,
      Some(preview_error_text(name, "文件过大（超过 64 MB）")),
    );
  }
  let text = match std::str::from_utf8(bytes) {
    Ok(t) => t,
    Err(_) => {
      return (
        None,
        Some(preview_error_text(name, "不是有效的 LWLabel 设计文件")),
      )
    }
  };
  let fonts_dir = bundled_fonts_dir();
  match render_lw_to_rgba(text, fonts_dir.as_deref(), PREVIEW_MAX_EDGE) {
    Ok(img) => (Some(img), None),
    Err(e) => {
      let reason = if e.contains("invalid JSON")
        || e.contains("missing label")
        || e.contains("no pages")
        || e.contains("not a JSON")
      {
        "不是有效的 LWLabel 设计文件"
      } else if e.contains("SVG") {
        "设计内容无法渲染"
      } else {
        "无法生成预览"
      };
      (None, Some(preview_error_text(name, reason)))
    }
  }
}

#[implement(IClassFactory)]
struct PreviewFactory;

impl IClassFactory_Impl for PreviewFactory_Impl {
  fn CreateInstance(
    &self,
    punkouter: Ref<windows::core::IUnknown>,
    riid: *const windows::core::GUID,
    ppvobject: *mut *mut c_void,
  ) -> Result<()> {
    if !punkouter.is_null() {
      return Err(CLASS_E_NOAGGREGATION.into());
    }
    if riid.is_null() || ppvobject.is_null() {
      return Err(E_POINTER.into());
    }
    unsafe {
      *ppvobject = std::ptr::null_mut();
    }
    let handler: IPreviewHandler = PreviewHandler::new().into();
    let unknown: windows::core::IUnknown = handler.cast()?;
    let hr = unsafe { unknown.query(riid, ppvobject) };
    hr.ok()
  }

  fn LockServer(&self, _flock: windows::core::BOOL) -> Result<()> {
    Ok(())
  }
}

// ---------------------------------------------------------------------------
// COM exports
// ---------------------------------------------------------------------------

#[no_mangle]
pub unsafe extern "system" fn DllGetClassObject(
  rclsid: *const windows::core::GUID,
  riid: *const windows::core::GUID,
  ppv: *mut *mut c_void,
) -> HRESULT {
  if ppv.is_null() {
    return E_POINTER;
  }
  unsafe {
    *ppv = std::ptr::null_mut();
  }
  if rclsid.is_null() || riid.is_null() {
    return E_POINTER;
  }
  if unsafe { *rclsid } != PREVIEW_CLSID_GUID {
    return CLASS_E_CLASSNOTAVAILABLE;
  }
  let factory: IClassFactory = PreviewFactory.into();
  unsafe { factory.query(riid, ppv) }
}

#[no_mangle]
pub extern "system" fn DllCanUnloadNow() -> HRESULT {
  // Keeping the module resident avoids a reload race while Explorer tears
  // down the preview pane and immediately previews the next .lw file.
  S_FALSE
}

// ---------------------------------------------------------------------------
// Registration (HKCU, per-user)
// ---------------------------------------------------------------------------

fn wide_bytes(s: &str) -> Vec<u8> {
  let mut out = Vec::with_capacity((s.len() + 1) * 2);
  for u in s.encode_utf16() {
    out.extend_from_slice(&u.to_le_bytes());
  }
  out.extend_from_slice(&0u16.to_le_bytes());
  out
}

fn set_value(hkey: HKEY, name: PCWSTR, ty: REG_VALUE_TYPE, data: &[u8]) -> Result<()> {
  let rc = unsafe { RegSetValueExW(hkey, name, None, ty, Some(data)) };
  if rc.0 != 0 {
    return Err(windows::core::Error::from(rc));
  }
  Ok(())
}

fn set_sz(hkey: HKEY, name: PCWSTR, value: &str) -> Result<()> {
  set_value(hkey, name, REG_SZ, &wide_bytes(value))
}

fn create_key(subkey: &str) -> Result<HKEY> {
  let mut key = HKEY::default();
  let subkey = HSTRING::from(subkey);
  let rc = unsafe {
    RegCreateKeyExW(
      HKEY_CURRENT_USER,
      &subkey,
      Some(0),
      w!(""),
      REG_OPTION_NON_VOLATILE,
      KEY_WRITE,
      None,
      &mut key,
      None,
    )
  };
  if rc.0 != 0 {
    return Err(windows::core::Error::from(rc));
  }
  Ok(key)
}

fn close_key(key: HKEY) {
  unsafe {
    let _ = RegCloseKey(key);
  }
}

fn register_progid_handler(key_path: &str) -> Result<()> {
  let key = create_key(key_path)?;
  set_sz(key, w!(""), PREVIEW_CLSID)?;
  close_key(key);
  Ok(())
}

pub fn register_server(dll: &str) -> Result<()> {
  let clsid_base = format!(r"Software\Classes\CLSID\{PREVIEW_CLSID}");
  let key = create_key(&clsid_base)?;
  set_sz(key, w!(""), "LWLabel Design Preview Handler")?;
  set_sz(key, w!("DisplayName"), "LWLabel Design Preview Handler")?;
  // Prevhost.exe surrogate host + opt out of low-integrity isolation so the
  // handler runs in a normal desktop-integrity prevhost and can load fonts.
  set_sz(key, w!("AppID"), "{6D2B5079-2F0B-48DD-AB7F-97CEC514D30B}")?;
  set_value(
    key,
    w!("DisableLowILProcessIsolation"),
    REG_DWORD,
    &1u32.to_le_bytes(),
  )?;
  close_key(key);

  let inproc = create_key(&format!(r"{clsid_base}\InprocServer32"))?;
  set_sz(inproc, w!(""), dll)?;
  set_sz(inproc, w!("ThreadingModel"), "Apartment")?;
  set_sz(inproc, w!("ProgID"), "LWLabel.Design")?;
  set_sz(inproc, w!("VersionIndependentProgID"), "LWLabel.Design")?;
  close_key(inproc);

  let list = create_key(r"Software\Microsoft\Windows\CurrentVersion\PreviewHandlers")?;
  set_sz(
    list,
    w!("{B6D8E6F2-6C1B-4B7E-9D0E-2D5B2C8F7A41}"),
    "LWLabel Design Preview Handler",
  )?;
  close_key(list);
  // Remove the legacy subkey form written by older builds; Explorer looks
  // for a REG_SZ value named after the CLSID under PreviewHandlers.
  {
    let legacy = HSTRING::from(format!(
      r"Software\Microsoft\Windows\CurrentVersion\PreviewHandlers\{PREVIEW_CLSID}"
    ));
    unsafe {
      let _ = RegDeleteTreeW(HKEY_CURRENT_USER, &legacy);
    }
  }

  register_progid_handler(&format!(r"Software\Classes\.lw\{PREVIEWER_SHELLEX_KEY}"))?;
  register_progid_handler(&format!(
    r"Software\Classes\SystemFileAssociations\.lw\{PREVIEWER_SHELLEX_KEY}"
  ))?;
  register_progid_handler(&format!(
    r"Software\Classes\LWLabel.Design\{PREVIEWER_SHELLEX_KEY}"
  ))?;

  // Tell Explorer's shell association cache that preview registration changed.
  unsafe {
    SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None);
  }
  Ok(())
}

pub fn unregister_server() -> Result<()> {
  let keys = [
    format!(r"Software\Classes\CLSID\{PREVIEW_CLSID}"),
    format!(r"Software\Microsoft\Windows\CurrentVersion\PreviewHandlers\{PREVIEW_CLSID}"),
    format!(r"Software\Classes\.lw\{PREVIEWER_SHELLEX_KEY}"),
    format!(r"Software\Classes\SystemFileAssociations\.lw\{PREVIEWER_SHELLEX_KEY}"),
    format!(r"Software\Classes\LWLabel.Design\{PREVIEWER_SHELLEX_KEY}"),
  ];
  for k in keys {
    let k = HSTRING::from(k);
    unsafe {
      let _ = RegDeleteTreeW(HKEY_CURRENT_USER, &k);
    }
  }
  if let Ok(list) = create_key(r"Software\Microsoft\Windows\CurrentVersion\PreviewHandlers") {
    let name = HSTRING::from(PREVIEW_CLSID);
    unsafe {
      let _ = RegDeleteValueW(list, &name);
    }
    close_key(list);
  }
  unsafe {
    SHChangeNotify(SHCNE_ASSOCCHANGED, SHCNF_IDLIST, None, None);
  }
  Ok(())
}

#[no_mangle]
pub extern "system" fn DllRegisterServer() -> HRESULT {
  let result = dll_path()
    .ok_or_else(|| windows::core::Error::from(E_FAIL))
    .and_then(|p| register_server(&p.to_string_lossy()));
  match result {
    Ok(()) => S_OK,
    Err(e) => e.code(),
  }
}

#[no_mangle]
pub extern "system" fn DllUnregisterServer() -> HRESULT {
  match unregister_server() {
    Ok(()) => S_OK,
    Err(e) => e.code(),
  }
}
