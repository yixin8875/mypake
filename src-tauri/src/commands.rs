use crate::model::*;
use crate::{export, gallery, icons, install, sites, store};
use std::path::Path;
use tauri::{AppHandle, Manager};

fn platform() -> String {
    if cfg!(target_os = "windows") {
        "windows".into()
    } else if cfg!(target_os = "macos") {
        "macos".into()
    } else {
        "linux".into()
    }
}

fn recipe_icon(draft: &AppDraft) -> Option<String> {
    let id = draft.recipe_id.as_deref()?;
    gallery::gallery()
        .into_iter()
        .find(|recipe| recipe.id == id)
        .map(|recipe| recipe.icon)
}

#[tauri::command]
pub fn bootstrap() -> Result<Bootstrap, String> {
    Ok(Bootstrap {
        platform: platform(),
        app_version: env!("CARGO_PKG_VERSION").into(),
        runtime_version: gallery::runtime_version(),
        default_settings: Settings::default(),
        prefs: store::load_prefs(),
        gallery: gallery::gallery(),
        apps: store::load().apps,
    })
}

/// Keeps a requested window size inside the current monitor: the title bar and
/// taskbar have to fit too, otherwise the window opens partly off screen.
pub fn fit_prefs(window: &tauri::WebviewWindow, prefs: UiPrefs) -> UiPrefs {
    let mut prefs = prefs.clamped();
    if let Ok(Some(monitor)) = window.current_monitor() {
        let scale = monitor.scale_factor().max(0.1);
        let width = (monitor.size().width as f64 / scale).round() as u32;
        let height = (monitor.size().height as f64 / scale).round() as u32;
        prefs.window_width = prefs.window_width.min(width.saturating_sub(80).max(480));
        prefs.window_height = prefs.window_height.min(height.saturating_sub(120).max(520));
    }
    prefs
}

#[tauri::command]
pub fn save_prefs(app: AppHandle, prefs: UiPrefs) -> Result<UiPrefs, String> {
    let Some(window) = app.get_webview_window("main") else {
        let prefs = prefs.clamped();
        store::save_prefs(&prefs)?;
        return Ok(prefs);
    };
    let prefs = fit_prefs(&window, prefs);
    store::save_prefs(&prefs)?;
    window
        .set_size(tauri::LogicalSize::new(prefs.window_width, prefs.window_height))
        .map_err(|error| format!("无法调整窗口大小：{error}"))?;
    Ok(prefs)
}

#[tauri::command]
pub async fn fetch_site_info(url: String) -> Result<SiteInfo, String> {
    sites::fetch_site_info(&url).await
}

#[tauri::command]
pub async fn create_app(
    app: AppHandle,
    draft: AppDraft,
    replace: bool,
    rename_on_conflict: bool,
) -> Result<InstallResult, String> {
    let mut draft = draft;
    draft.name = install::clean_name(&draft.name)?;
    draft.url = sites::normalize_web_url(&draft.url)?;
    draft.settings.validate()?;

    let recipe_icon = recipe_icon(&draft);
    let site_icon = if draft.icon.is_none() {
        sites::fetch_site_info(&draft.url)
            .await
            .ok()
            .and_then(|info| info.icon_url)
    } else {
        None
    };
    let assets = icons::resolve_icon(
        &draft.name,
        &draft.url,
        draft.icon.as_deref(),
        recipe_icon.as_deref(),
        site_icon.as_deref(),
    )
    .await;

    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        install::install(&handle, draft, assets, replace, rename_on_conflict, None)
    })
    .await
    .map_err(|error| format!("安装任务失败：{error}"))?
}

#[tauri::command]
pub async fn update_app(
    app: AppHandle,
    id: String,
    draft: AppDraft,
) -> Result<InstallResult, String> {
    let existing = store::load().get(&id).cloned().ok_or("找不到这个应用")?;
    let mut draft = draft;
    draft.name = install::clean_name(&draft.name)?;
    draft.url = sites::normalize_web_url(&draft.url)?;
    draft.settings.validate()?;
    if draft.icon.is_none() {
        draft.icon = Some(existing.icon_path.clone());
    }
    if draft.recipe_id.is_none() {
        draft.recipe_id = existing.recipe_id.clone();
        draft.recipe_version = existing.recipe_version;
    }

    let recipe_icon = recipe_icon(&draft);
    let site_icon = if draft.icon.as_deref().unwrap_or("").is_empty() {
        sites::fetch_site_info(&draft.url)
            .await
            .ok()
            .and_then(|info| info.icon_url)
    } else {
        None
    };
    let assets = icons::resolve_icon(
        &draft.name,
        &draft.url,
        draft.icon.as_deref(),
        recipe_icon.as_deref(),
        site_icon.as_deref(),
    )
    .await;

    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        install::install(&handle, draft, assets, true, false, Some(id))
    })
    .await
    .map_err(|error| format!("安装任务失败：{error}"))?
}

#[tauri::command]
pub async fn duplicate_app(app: AppHandle, id: String) -> Result<InstallResult, String> {
    let record = store::load().get(&id).cloned().ok_or("找不到这个应用")?;
    let draft = AppDraft {
        name: record.name.clone(),
        url: record.url.clone(),
        icon: Some(record.icon_path.clone()),
        settings: record.settings.clone(),
        recipe_id: record.recipe_id.clone(),
        recipe_version: record.recipe_version,
        customized_fields: record.customized_fields.clone(),
    };
    let assets =
        icons::resolve_icon(&draft.name, &draft.url, draft.icon.as_deref(), None, None).await;
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        install::install(&handle, draft, assets, false, true, None)
    })
    .await
    .map_err(|error| format!("安装任务失败：{error}"))?
}

#[tauri::command]
pub fn launch_app(id: String) -> Result<(), String> {
    install::launch_app(&id)
}

#[tauri::command]
pub fn uninstall_app(id: String, delete_data: bool) -> Result<(), String> {
    install::uninstall_app(&id, delete_data)
}

#[tauri::command]
pub fn reveal_app(id: String) -> Result<(), String> {
    install::reveal_app(&id)
}

#[tauri::command]
pub fn open_apps_folder() -> Result<(), String> {
    install::open_apps_folder()
}

#[tauri::command]
pub fn export_apps(ids: Vec<String>, path: String) -> Result<(), String> {
    let store_file = store::load();
    let records: Vec<AppRecord> = if ids.is_empty() {
        store_file.apps
    } else {
        store_file
            .apps
            .into_iter()
            .filter(|record| ids.iter().any(|id| id == &record.id))
            .collect()
    };
    if records.is_empty() {
        return Err("没有可导出的应用".into());
    }
    export::export(&records, Path::new(&path))
}

#[tauri::command]
pub fn parse_pake_file(path: String) -> Result<Vec<AppDraft>, String> {
    export::parse(Path::new(&path))
}

#[tauri::command]
pub async fn update_runtime(app: AppHandle, ids: Vec<String>) -> Result<Vec<AppRecord>, String> {
    let targets = if ids.is_empty() {
        store::load()
            .apps
            .into_iter()
            .map(|record| record.id)
            .collect::<Vec<_>>()
    } else {
        ids
    };
    let handle = app.clone();
    tauri::async_runtime::spawn_blocking(move || {
        for id in &targets {
            install::update_runtime(&handle, id)?;
        }
        Ok(store::load().apps)
    })
    .await
    .map_err(|error| format!("更新任务失败：{error}"))?
}
