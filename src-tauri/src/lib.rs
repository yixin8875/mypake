mod commands;
mod export;
mod gallery;
mod icons;
mod install;
mod model;
mod sites;
mod store;
#[cfg(windows)]
mod winicon;

use tauri::Manager;

/// Handles `Pake UI.exe --uninstall-app <id>`, the command Windows' Apps &
/// features runs for an app made here. Returns true when the process should
/// exit without opening a window.
pub fn handle_cli_uninstall() -> bool {
    let args: Vec<String> = std::env::args().collect();
    let Some(flag) = args
        .iter()
        .position(|arg| arg == "--uninstall-app" || arg == "--uninstall")
    else {
        return false;
    };
    let Some(id) = args.get(flag + 1) else {
        eprintln!("[Pake UI] --uninstall-app needs an app id");
        return true;
    };
    match install::uninstall_app(id, false) {
        Ok(()) => true,
        Err(error) => {
            eprintln!("[Pake UI] could not uninstall {id}: {error}");
            true
        }
    }
}

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.show();
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .plugin(tauri_plugin_updater::Builder::new().build())
        .plugin(tauri_plugin_process::init())
        .setup(|app| {
            // The window is created hidden so it never flashes at the default
            // size before the saved appearance preferences are applied.
            if let Some(window) = app.get_webview_window("main") {
                let prefs = commands::fit_prefs(&window, store::load_prefs());
                let _ = window.set_size(tauri::LogicalSize::new(
                    prefs.window_width,
                    prefs.window_height,
                ));
                let _ = window.center();
                window.show()?;
            }
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            commands::bootstrap,
            commands::save_prefs,
            commands::fetch_site_info,
            commands::create_app,
            commands::update_app,
            commands::duplicate_app,
            commands::launch_app,
            commands::uninstall_app,
            commands::reveal_app,
            commands::export_apps,
            commands::parse_pake_file,
            commands::update_runtime,
            commands::open_apps_folder,
        ])
        .run(tauri::generate_context!())
        .expect("error while running Pake UI");
}
