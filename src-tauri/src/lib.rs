mod ai;
mod credentials;
mod dataset;
mod db;
mod excel;
mod gdi;
mod mcp;
mod os_open;
mod package;
mod print;
mod print_log;
mod profile_migration;
mod profiles;
mod scope;
mod system_fonts;
mod templates;
mod transport;
mod updates;
mod usb;
mod wps;

pub use db::{clear_inherited_pg_env, PgEnvCleared};

use tauri::Manager;

pub fn run(_: PgEnvCleared) {
  // Must run before the webview is created: it relocates the old identifier's
  // WebView/config trees so existing installs keep settings and templates.
  profile_migration::migrate_legacy_profile();
  let builder = tauri::Builder::default()
    .manage(mcp::McpState::default())
    .manage(wps::WpsState::default())
    .manage(system_fonts::SystemFonts::default())
    .manage(transport::QueryStops::default())
    // In setup, not manage(): loading the persisted grants needs the app paths.
    .setup(|app| {
      let grants = scope::PathGrants::load(app.handle());
      app.manage(grants);
      // The audit trail needs the config dir before any send runs.
      print_log::init(app.handle());
      // AI provider schemes live in app config; API keys live in the OS keyring.
      app.manage(ai::AiState::load(app.handle()));
      // Loopback HTTP bridge for the WPS add-in (LWLABEL_WPS_PORT, 0 = off).
      wps::start(app.handle().clone());
      Ok(())
    })
    .invoke_handler(tauri::generate_handler![
      print::send_zpl_tcp,
      print::send_raw_tcp,
      print::query_zpl_tcp,
      transport::query_stop,
      print::list_printers,
      print::send_zpl_local,
      print::send_raw_local,
      print::probe_local_printer,
      print::probe_network_printer,
      gdi::print_gdi_bitmap,
      profiles::list_profiles,
      profiles::resolve_printer_profile,
      print_log::print_log_read,
      print_log::print_log_clear,
      print_log::print_log_payload,
      usb::list_usb_printers,
      usb::send_zpl_usb,
      usb::send_raw_usb,
      usb::query_zpl_usb,
      usb::setup_usb_access,
      system_fonts::list_system_fonts,
      system_fonts::read_system_font,
      db::db_list_tables,
      db::db_fetch,
      db::db_test_query,
      db::db_set_password,
      excel::excel_list_sheets,
      excel::excel_list_regions,
      excel::excel_fetch,
      scope::pick_sqlite_file,
      scope::pick_excel_file,
      scope::revoke_db_path,
      templates::pick_template_dir,
      templates::list_local_templates,
      templates::read_local_template,
      templates::write_local_template,
      credentials::credential_get,
      credentials::credential_set,
      credentials::credential_delete,
      ai::ai_config_get,
      ai::ai_config_save,
      ai::ai_key_set,
      ai::ai_key_delete,
      ai::ai_test_connection,
      ai::ai_chat_stream,
      ai::ai_chat_cancel,
      ai::ai_embed,
      mcp::mcp_start,
      mcp::mcp_stop,
      mcp::mcp_status,
      mcp::mcp_listeners_ready,
      mcp::mcp_reply,
      wps::wps_listeners_ready,
      wps::wps_reply,
      updates::app_update_supported,
      os_open::open_design_arg,
      os_open::open_design_ready,
      os_open::read_design_file,
      os_open::write_design_file
    ]);
  // On the builder, not in setup(): config windows exist before the setup
  // closure runs, and window-state only restores/tracks via on_window_ready.
  #[cfg(desktop)]
  let builder = builder
    // 必须在其它插件之前：它要在启动早期接管第二实例的参数。
    // 程序已在运行时双击 .zpl，会把路径转给已有窗口（前端监听 open-design-file）。
    .plugin(tauri_plugin_single_instance::init(|app, argv, _cwd| {
      if let Some(path) = os_open::design_path_from_args(&argv) {
        use tauri::Emitter;
        // 前端还没注册监听时先暂存，由 open_design_ready 取走；否则直接转发。
        if let Some(ready_path) = os_open::deliver_or_queue(path) {
          let _ = app.emit("open-design-file", ready_path);
        }
        if let Some(window) = app.get_webview_window("main") {
          let _ = window.unminimize();
          let _ = window.set_focus();
        }
      }
    }))
    // 窗口装饰由 tauri.conf 决定（decorations:false，自绘标题栏）。这里必须把
    // DECORATIONS 从持久化状态里剔掉，否则旧版本存下的 "decorated": true 会在启动时
    // 把系统标题栏又贴回来，配置里关掉也没用。
    .plugin(
      tauri_plugin_window_state::Builder::default()
        .with_state_flags(
          tauri_plugin_window_state::StateFlags::all()
            .difference(tauri_plugin_window_state::StateFlags::DECORATIONS),
        )
        .build(),
    )
    .plugin(tauri_plugin_process::init())
    .plugin(tauri_plugin_opener::init())
    .plugin(tauri_plugin_dialog::init())
    .plugin(tauri_plugin_fs::init());
  let context = tauri::generate_context!();
  credentials::init_service(&context.config().identifier);
  #[cfg(desktop)]
  let builder = if updates::self_update_enabled(context.config()) {
    builder.plugin(tauri_plugin_updater::Builder::new().build())
  } else {
    builder
  };
  builder
    .build(context)
    .expect("error while building tauri application")
    .run(|app, event| {
      // Kill the MCP child on exit so it never outlives the app window.
      if let tauri::RunEvent::Exit = event {
        app.state::<mcp::McpState>().kill();
      }
    });
}
