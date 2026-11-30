use crate::model::*;
use crate::sites;
use crate::store;
use chrono::Utc;
use serde_json::{json, Value};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use uuid::Uuid;

const UA_MACOS: &str = "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const UA_LINUX: &str = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15";
const UA_WINDOWS: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36";

pub const APP_EXISTS: &str = "APP_EXISTS";

pub fn install_root() -> PathBuf {
    #[cfg(windows)]
    {
        if let Some(local) = std::env::var_os("LOCALAPPDATA") {
            return PathBuf::from(local).join("Programs").join("Pake Apps");
        }
    }
    dirs::home_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("Applications")
        .join("Pake Apps")
}

pub fn runtime_binary(app: &AppHandle) -> Result<PathBuf, String> {
    let name = if cfg!(windows) {
        "PakeRuntime.exe"
    } else {
        "PakeRuntime"
    };
    if let Ok(dir) = app.path().resource_dir() {
        let candidate = dir.join("resources").join("runtime").join(name);
        if candidate.is_file() {
            return Ok(candidate);
        }
    }
    let candidate = Path::new(env!("CARGO_MANIFEST_DIR"))
        .join("resources")
        .join("runtime")
        .join(name);
    if candidate.is_file() {
        return Ok(candidate);
    }
    Err("运行时模板缺失，请先运行 `pnpm build:runtime` 生成 src-tauri/resources/runtime/PakeRuntime.exe".into())
}

pub fn clean_name(input: &str) -> Result<String, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("请输入应用名称".into());
    }
    if trimmed.chars().count() > 60 {
        return Err("应用名称不能超过 60 个字符".into());
    }
    let cleaned: String = trimmed.chars().filter(|ch| !ch.is_control()).collect();
    if cleaned.trim().is_empty() {
        return Err("请输入应用名称".into());
    }
    Ok(cleaned.trim().to_string())
}

pub fn safe_file_name(name: &str) -> String {
    let replaced: String = name
        .chars()
        .map(|ch| if r#"<>:"/\|?*"#.contains(ch) { '_' } else { ch })
        .collect();
    let trimmed = replaced.trim().trim_end_matches('.').trim();
    let trimmed = if trimmed.is_empty() { "App" } else { trimmed };
    trimmed.chars().take(60).collect()
}

fn slug(name: &str) -> String {
    let mut out = String::new();
    let mut dash = false;
    for ch in name.chars() {
        if ch.is_ascii_alphanumeric() {
            out.push(ch.to_ascii_lowercase());
            dash = false;
        } else if !dash {
            out.push('-');
            dash = true;
        }
    }
    let out = out.trim_matches('-');
    let out = if out.is_empty() { "app" } else { out };
    out.chars().take(24).collect()
}

fn gen_identifier(name: &str) -> String {
    let unique = Uuid::new_v4().simple().to_string();
    format!("com.pakeui.{}.{}", slug(name), &unique[..6])
}

fn same_path(left: &Path, right: &Path) -> bool {
    if left == right {
        return true;
    }
    match (left.canonicalize(), right.canonicalize()) {
        (Ok(left), Ok(right)) => left == right,
        _ => {
            left.to_string_lossy().to_ascii_lowercase()
                == right.to_string_lossy().to_ascii_lowercase()
        }
    }
}

fn name_taken(name: &str, apps: &[AppRecord]) -> bool {
    let target = install_root().join(safe_file_name(name));
    target.exists()
        || apps.iter().any(|app| {
            app.name.eq_ignore_ascii_case(name)
                || same_path(Path::new(&app.install_dir), &target)
        })
}

fn unique_name(base: &str, apps: &[AppRecord]) -> String {
    let base = base.trim();
    for index in 2..1000 {
        let candidate = format!("{base} {index}");
        if !name_taken(&candidate, apps) {
            return candidate;
        }
    }
    format!("{base} {}", &Uuid::new_v4().simple().to_string()[..6])
}

/// The runtime's own `pake.json`, with the values a generated app needs.
pub fn build_pake_json(settings: &Settings, url: &str) -> Value {
    let mac = cfg!(target_os = "macos");
    let tray = settings.show_system_tray || settings.start_to_tray || (!mac && settings.hide_on_close);
    let start_to_tray = settings.start_to_tray && tray;
    let hide_dock_icon = mac && settings.hide_dock_icon && tray;
    let navigation_buttons = settings.navigation_buttons;
    let user_agent = settings.user_agent.trim();
    let user_agent = if user_agent.is_empty() {
        json!({
            "macos": UA_MACOS,
            "linux": UA_LINUX,
            "windows": UA_WINDOWS
        })
    } else {
        json!({
            "macos": user_agent,
            "linux": user_agent,
            "windows": user_agent
        })
    };

    json!({
        "windows": [{
            "url": url,
            "url_type": "web",
            "hide_title_bar": settings.hide_title_bar,
            "transparent_title_bar": settings.transparent_title_bar && !settings.hide_title_bar,
            "hide_window_decorations": settings.hide_window_decorations,
            "fullscreen": settings.fullscreen,
            "maximize": settings.maximize,
            "width": settings.width,
            "height": settings.height,
            "resizable": true,
            "always_on_top": settings.always_on_top,
            "dark_mode": settings.dark_mode,
            "disabled_web_shortcuts": settings.disabled_web_shortcuts,
            "activation_shortcut": settings.activation_shortcut,
            "hide_on_close": settings.hide_on_close,
            "incognito": settings.incognito,
            "restore_last_url": settings.restore_last_url,
            "password_autosave": settings.password_autosave,
            "title": Value::Null,
            "enable_wasm": settings.enable_wasm,
            "new_window": settings.new_window,
            "start_to_tray": start_to_tray,
            "force_internal_navigation": settings.force_internal_navigation,
            "internal_url_regex": settings.internal_url_regex,
            "enable_find": settings.enable_find,
            "navigation_buttons": navigation_buttons,
            "navigation_bar_style": settings.navigation_bar_style,
            "navigation_bar_position": settings.navigation_bar_position,
            "hide_dock_icon": hide_dock_icon,
            "site_styles": true,
            "zoom": settings.zoom,
            "min_width": settings.min_width,
            "min_height": settings.min_height,
            "ignore_certificate_errors": settings.ignore_certificate_errors
        }],
        "user_agent": user_agent,
        "system_tray": {
            "macos": tray,
            "linux": tray,
            "windows": tray
        },
        "system_tray_path": "tray.png",
        "proxy_url": settings.proxy_url,
        "download_dir": settings.download_dir,
        "basic_auth": settings.basic_auth,
        "multi_instance": settings.multi_instance,
        "multi_window": settings.multi_window,
        "launch_at_login": settings.launch_at_login,
        "content_blocking": settings.content_blocking
    })
}

/// CSS and JavaScript are folded into the one file the runtime injects.
pub fn build_custom_js(settings: &Settings) -> Option<String> {
    let css = settings.custom_css.trim();
    let js = settings.custom_js.trim();
    if css.is_empty() && js.is_empty() {
        return None;
    }
    let mut output = String::new();
    if !css.is_empty() {
        let css_literal = serde_json::to_string(settings.custom_css.as_str()).unwrap();
        output.push_str("(() => {\n");
        output.push_str(&format!("  const css = {css_literal};\n"));
        output.push_str("  const apply = () => {\n");
        output.push_str("    if (document.getElementById('pake-ui-style')) return;\n");
        output.push_str("    const style = document.createElement('style');\n");
        output.push_str("    style.id = 'pake-ui-style';\n");
        output.push_str("    style.textContent = css;\n");
        output.push_str("    (document.head || document.documentElement).appendChild(style);\n");
        output.push_str("  };\n");
        output.push_str("  if (document.readyState === 'loading') {\n");
        output.push_str("    document.addEventListener('DOMContentLoaded', apply, { once: true });\n");
        output.push_str("  }\n");
        output.push_str("  apply();\n");
        output.push_str("})();\n");
    }
    if !js.is_empty() {
        output.push_str("try {\n");
        output.push_str(&settings.custom_js);
        output.push_str("\n} catch (error) { console.error('[Pake UI] injected script failed', error); }\n");
    }
    Some(output)
}

fn write_runtime_config(dir: &Path, draft: &AppDraft, identifier: &str) -> Result<(), String> {
    let runtime = dir.join("pake-runtime");
    std::fs::create_dir_all(&runtime).map_err(|error| format!("无法创建配置目录：{error}"))?;
    let pake = build_pake_json(&draft.settings, &draft.url);
    std::fs::write(
        runtime.join("pake.json"),
        serde_json::to_string_pretty(&pake).unwrap(),
    )
    .map_err(|error| format!("无法写入 pake.json：{error}"))?;
    let app = json!({
        "identifier": identifier,
        "productName": draft.name
    });
    std::fs::write(
        runtime.join("app.json"),
        serde_json::to_string_pretty(&app).unwrap(),
    )
    .map_err(|error| format!("无法写入 app.json：{error}"))?;
    match build_custom_js(&draft.settings) {
        Some(script) => std::fs::write(runtime.join("custom.js"), script)
            .map_err(|error| format!("无法写入 custom.js：{error}"))?,
        None => {
            let custom = runtime.join("custom.js");
            if custom.exists() {
                let _ = std::fs::remove_file(custom);
            }
        }
    }
    Ok(())
}

#[cfg(windows)]
pub fn install(
    app: &AppHandle,
    draft: AppDraft,
    icon: crate::icons::IconAssets,
    replace: bool,
    rename_on_conflict: bool,
    existing_id: Option<String>,
) -> Result<InstallResult, String> {
    install_windows(app, draft, icon, replace, rename_on_conflict, existing_id)
}

#[cfg(not(windows))]
pub fn install(
    _app: &AppHandle,
    _draft: AppDraft,
    _icon: crate::icons::IconAssets,
    _replace: bool,
    _rename_on_conflict: bool,
    _existing_id: Option<String>,
) -> Result<InstallResult, String> {
    Err("当前版本仅支持在 Windows 上创建应用；macOS 与 Linux 的应用安装将在后续版本提供".into())
}

#[cfg(windows)]
fn install_windows(
    app: &AppHandle,
    mut draft: AppDraft,
    icon: crate::icons::IconAssets,
    replace: bool,
    rename_on_conflict: bool,
    existing_id: Option<String>,
) -> Result<InstallResult, String> {
    use std::fs;

    draft.name = clean_name(&draft.name)?;
    draft.url = sites::normalize_web_url(&draft.url)?;
    draft.settings.validate()?;

    let mut store_file = store::load();
    let mut existing = existing_id
        .as_deref()
        .and_then(|id| store_file.get(id).cloned());
    if existing.is_some() && !replace {
        return Err(APP_EXISTS.into());
    }

    if rename_on_conflict {
        draft.name = unique_name(&draft.name, &store_file.apps);
    }

    let mut file = safe_file_name(&draft.name);
    let mut target = install_root().join(&file);
    let occupant = store_file
        .apps
        .iter()
        .find(|candidate| same_path(Path::new(&candidate.install_dir), &target))
        .cloned();

    if let Some(occupant) = &occupant {
        let same_record = existing
            .as_ref()
            .map(|record| record.id == occupant.id)
            .unwrap_or(false);
        if !same_record {
            if rename_on_conflict {
                draft.name = unique_name(&draft.name, &store_file.apps);
                file = safe_file_name(&draft.name);
                target = install_root().join(&file);
            } else if replace && existing.is_none() {
                // Creating over an app with the same name keeps its identity,
                // so its login state and web data survive the replacement.
                existing = Some(occupant.clone());
            } else {
                return Err(APP_EXISTS.into());
            }
        }
    } else if target.exists() && !replace && !rename_on_conflict {
        return Err(APP_EXISTS.into());
    }

    if let Some(record) = &existing {
        if !same_path(Path::new(&record.install_dir), &target) && target.exists() {
            return Err(APP_EXISTS.into());
        }
    }

    let now = Utc::now().to_rfc3339();
    let id = existing
        .as_ref()
        .map(|record| record.id.clone())
        .unwrap_or_else(|| Uuid::new_v4().to_string());
    let identifier = existing
        .as_ref()
        .map(|record| record.identifier.clone())
        .unwrap_or_else(|| gen_identifier(&draft.name));
    let created_at = existing
        .as_ref()
        .map(|record| record.created_at.clone())
        .unwrap_or_else(|| now.clone());

    let root = install_root();
    fs::create_dir_all(&root).map_err(|error| format!("无法创建应用目录：{error}"))?;
    let temp = root.join(format!(".pake-ui-build-{}", Uuid::new_v4().simple()));
    let exe_name = format!("{file}.exe");

    let built = (|| -> Result<Vec<String>, String> {
        fs::create_dir_all(temp.join("pake-runtime"))
            .map_err(|error| format!("无法创建临时目录：{error}"))?;
        let exe_temp = temp.join(&exe_name);
        fs::copy(runtime_binary(app)?, &exe_temp)
            .map_err(|error| format!("无法复制运行时：{error}"))?;
        crate::winicon::replace_exe_icons(&exe_temp, &icon.rgba)?;
        fs::write(temp.join("pake-runtime").join("icon.png"), &icon.png512)
            .map_err(|error| format!("无法写入图标：{error}"))?;
        fs::write(temp.join("pake-runtime").join("tray.png"), &icon.tray_png)
            .map_err(|error| format!("无法写入托盘图标：{error}"))?;
        write_runtime_config(&temp, &draft, &identifier)?;
        Ok(icon.warnings.clone())
    })();

    let mut warnings = match built {
        Ok(warnings) => warnings,
        Err(error) => {
            let _ = fs::remove_dir_all(&temp);
            return Err(error);
        }
    };

    let exe_path = target.join(&exe_name);
    if target.exists() {
        stop_app_path(&exe_path);
        let backup = root.join(format!(".pake-ui-old-{}", Uuid::new_v4().simple()));
        fs::rename(&target, &backup).map_err(|error| format!("无法替换旧应用：{error}"))?;
        if let Err(error) = fs::rename(&temp, &target) {
            let _ = fs::rename(&backup, &target);
            let _ = fs::remove_dir_all(&temp);
            return Err(format!("无法安装应用：{error}"));
        }
        let _ = fs::remove_dir_all(&backup);
    } else {
        fs::rename(&temp, &target).map_err(|error| {
            let _ = fs::remove_dir_all(&temp);
            format!("无法安装应用：{error}")
        })?;
    }

    let icon_path = target.join("pake-runtime").join("icon.png");
    if let Err(error) = create_start_menu_shortcut(&draft.name, &exe_path, &target) {
        warnings.push(format!("开始菜单快捷方式创建失败：{error}"));
    }
    if let Err(error) = write_uninstall_entry(&id, &draft.name, &target, &exe_path) {
        warnings.push(format!("卸载信息写入失败：{error}"));
    }

    if let Some(old) = &existing {
        if !same_path(Path::new(&old.install_dir), &target) {
            stop_app_path(Path::new(&old.exe_path));
            let _ = remove_start_menu_shortcut(&old.name);
            let _ = remove_uninstall_entry(&old.id);
            let _ = fs::remove_dir_all(&old.install_dir);
        }
    }

    let record = AppRecord {
        id,
        name: draft.name.clone(),
        url: draft.url.clone(),
        identifier,
        settings: draft.settings.clone(),
        install_dir: target.to_string_lossy().into_owned(),
        exe_path: exe_path.to_string_lossy().into_owned(),
        icon_path: icon_path.to_string_lossy().into_owned(),
        recipe_id: draft.recipe_id.clone(),
        recipe_version: draft.recipe_version,
        customized_fields: draft.customized_fields.clone(),
        runtime_version: crate::gallery::runtime_version(),
        created_at,
        updated_at: now,
    };
    store_file.upsert(record.clone());
    store::save(&store_file)?;
    Ok(InstallResult {
        app: record,
        warnings,
    })
}

#[cfg(windows)]
fn start_menu_dir() -> Option<PathBuf> {
    std::env::var_os("APPDATA").map(|appdata| {
        PathBuf::from(appdata)
            .join("Microsoft")
            .join("Windows")
            .join("Start Menu")
            .join("Programs")
            .join("Pake Apps")
    })
}

#[cfg(windows)]
fn ps_quote(value: &str) -> String {
    value.replace('\'', "''")
}

#[cfg(windows)]
fn run_powershell(script: &str) -> Result<(), String> {
    use std::os::windows::process::CommandExt;
    const CREATE_NO_WINDOW: u32 = 0x0800_0000;
    let output = std::process::Command::new("powershell")
        .args([
            "-NoProfile",
            "-NonInteractive",
            "-ExecutionPolicy",
            "Bypass",
            "-Command",
            script,
        ])
        .creation_flags(CREATE_NO_WINDOW)
        .output()
        .map_err(|error| format!("无法运行 PowerShell：{error}"))?;
    if output.status.success() {
        Ok(())
    } else {
        let stderr = String::from_utf8_lossy(&output.stderr).trim().to_string();
        Err(if stderr.is_empty() {
            format!("PowerShell exited with {}", output.status)
        } else {
            stderr
        })
    }
}

#[cfg(windows)]
fn create_start_menu_shortcut(name: &str, exe: &Path, working: &Path) -> Result<(), String> {
    let dir = start_menu_dir().ok_or("找不到开始菜单目录")?;
    std::fs::create_dir_all(&dir).map_err(|error| format!("无法创建开始菜单目录：{error}"))?;
    let shortcut = dir.join(format!("{}.lnk", safe_file_name(name)));
    let script = format!(
        "$ws = New-Object -ComObject WScript.Shell; \
         $sc = $ws.CreateShortcut('{}'); \
         $sc.TargetPath = '{}'; \
         $sc.WorkingDirectory = '{}'; \
         $sc.IconLocation = '{},0'; \
         $sc.Description = '{}'; \
         $sc.Save()",
        ps_quote(&shortcut.to_string_lossy()),
        ps_quote(&exe.to_string_lossy()),
        ps_quote(&working.to_string_lossy()),
        ps_quote(&exe.to_string_lossy()),
        ps_quote(name),
    );
    run_powershell(&script)
}

#[cfg(windows)]
fn remove_start_menu_shortcut(name: &str) -> Result<(), String> {
    let Some(dir) = start_menu_dir() else {
        return Ok(());
    };
    let shortcut = dir.join(format!("{}.lnk", safe_file_name(name)));
    if shortcut.exists() {
        std::fs::remove_file(&shortcut).map_err(|error| format!("无法删除快捷方式：{error}"))?;
    }
    Ok(())
}

#[cfg(windows)]
fn write_uninstall_entry(id: &str, name: &str, dir: &Path, exe: &Path) -> Result<(), String> {
    use winreg::enums::{HKEY_CURRENT_USER, KEY_WRITE};
    use winreg::RegKey;

    let key_path =
        format!("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\PakeUI.{id}");
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let (key, _) = hkcu
        .create_subkey_with_flags(&key_path, KEY_WRITE)
        .map_err(|error| format!("无法写入卸载信息：{error}"))?;
    let current = std::env::current_exe().map_err(|error| format!("找不到当前程序：{error}"))?;
    let uninstall = format!("\"{}\" --uninstall-app {id}", current.to_string_lossy());
    key.set_value("DisplayName", &name)
        .map_err(|error| error.to_string())?;
    key.set_value("DisplayVersion", &"1.0.0")
        .map_err(|error| error.to_string())?;
    key.set_value("Publisher", &"Pane")
        .map_err(|error| error.to_string())?;
    key.set_value("InstallLocation", &dir.to_string_lossy().to_string())
        .map_err(|error| error.to_string())?;
    key.set_value("DisplayIcon", &format!("{},0", exe.to_string_lossy()))
        .map_err(|error| error.to_string())?;
    key.set_value("UninstallString", &uninstall)
        .map_err(|error| error.to_string())?;
    key.set_value("QuietUninstallString", &uninstall)
        .map_err(|error| error.to_string())?;
    key.set_value("NoModify", &1u32)
        .map_err(|error| error.to_string())?;
    key.set_value("NoRepair", &1u32)
        .map_err(|error| error.to_string())?;
    let size = dir_size(dir) / 1024;
    key.set_value("EstimatedSize", &(size.min(u32::MAX as u64) as u32))
        .map_err(|error| error.to_string())?;
    Ok(())
}

#[cfg(windows)]
fn remove_uninstall_entry(id: &str) -> Result<(), String> {
    use winreg::enums::HKEY_CURRENT_USER;
    use winreg::RegKey;

    let key_path =
        format!("Software\\Microsoft\\Windows\\CurrentVersion\\Uninstall\\PakeUI.{id}");
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    match hkcu.delete_subkey_all(&key_path) {
        Ok(()) => Ok(()),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(()),
        Err(error) => Err(format!("无法删除卸载信息：{error}")),
    }
}

fn dir_size(dir: &Path) -> u64 {
    let mut total = 0;
    if let Ok(entries) = std::fs::read_dir(dir) {
        for entry in entries.flatten() {
            let path = entry.path();
            if let Ok(metadata) = entry.metadata() {
                if metadata.is_dir() {
                    total += dir_size(&path);
                } else {
                    total += metadata.len();
                }
            }
        }
    }
    total
}

#[cfg(windows)]
fn stop_app_path(exe: &Path) {
    let path = ps_quote(&exe.to_string_lossy());
    let script = format!(
        "Get-CimInstance Win32_Process | Where-Object {{ $_.ExecutablePath -eq '{}' }} | \
         ForEach-Object {{ Stop-Process -Id $_.ProcessId -Force -ErrorAction SilentlyContinue }}",
        path
    );
    let _ = run_powershell(&script);
    std::thread::sleep(std::time::Duration::from_millis(250));
}

#[cfg(not(windows))]
fn stop_app_path(_exe: &Path) {}

pub fn launch_app(id: &str) -> Result<(), String> {
    let store_file = store::load();
    let record = store_file.get(id).ok_or("找不到这个应用")?;
    if !Path::new(&record.exe_path).exists() {
        return Err("应用文件不存在，请在“我的应用”里重新创建".into());
    }
    std::process::Command::new(&record.exe_path)
        .current_dir(&record.install_dir)
        .spawn()
        .map(|_| ())
        .map_err(|error| format!("无法启动应用：{error}"))
}

pub fn reveal_app(id: &str) -> Result<(), String> {
    let store_file = store::load();
    let record = store_file.get(id).ok_or("找不到这个应用")?;
    let path = Path::new(&record.exe_path);
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        if path.exists() {
            std::process::Command::new("explorer.exe")
                .arg(format!("/select,{}", path.to_string_lossy()))
                .creation_flags(CREATE_NO_WINDOW)
                .spawn()
                .map_err(|error| format!("无法打开文件位置：{error}"))?;
        } else {
            std::process::Command::new("explorer.exe")
                .arg(&record.install_dir)
                .creation_flags(CREATE_NO_WINDOW)
                .spawn()
                .map_err(|error| format!("无法打开文件夹：{error}"))?;
        }
        Ok(())
    }
    #[cfg(not(windows))]
    {
        let _ = path;
        Err("当前平台暂不支持在文件管理器中定位".into())
    }
}

pub fn open_apps_folder() -> Result<(), String> {
    let dir = install_root();
    std::fs::create_dir_all(&dir).map_err(|error| format!("无法创建应用目录：{error}"))?;
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x0800_0000;
        std::process::Command::new("explorer.exe")
            .arg(&dir)
            .creation_flags(CREATE_NO_WINDOW)
            .spawn()
            .map_err(|error| format!("无法打开文件夹：{error}"))?;
        Ok(())
    }
    #[cfg(not(windows))]
    {
        Err("当前平台暂不支持打开应用目录".into())
    }
}

pub fn uninstall_app(id: &str, delete_data: bool) -> Result<(), String> {
    let mut store_file = store::load();
    let record = store_file.remove(id).ok_or("找不到这个应用")?;

    #[cfg(windows)]
    {
        stop_app_path(Path::new(&record.exe_path));
        let _ = remove_start_menu_shortcut(&record.name);
        let _ = remove_uninstall_entry(&record.id);
        let install_dir = Path::new(&record.install_dir);
        if install_dir.exists() {
            std::fs::remove_dir_all(install_dir)
                .map_err(|error| format!("无法删除应用目录：{error}"))?;
        }
    }
    #[cfg(not(windows))]
    {
        let install_dir = Path::new(&record.install_dir);
        if install_dir.exists() {
            std::fs::remove_dir_all(install_dir)
                .map_err(|error| format!("无法删除应用目录：{error}"))?;
        }
    }

    if delete_data {
        if let Some(dir) = dirs::data_dir() {
            let _ = std::fs::remove_dir_all(dir.join(&record.identifier));
        }
        if let Some(dir) = dirs::data_local_dir() {
            let _ = std::fs::remove_dir_all(dir.join(&record.identifier));
        }
    }

    store::save(&store_file)
}

pub fn update_runtime(app: &AppHandle, id: &str) -> Result<AppRecord, String> {
    let mut store_file = store::load();
    let record = store_file.get(id).cloned().ok_or("找不到这个应用")?;
    let version = crate::gallery::runtime_version();
    if record.runtime_version == version {
        return Ok(record);
    }
    let source = runtime_binary(app)?;
    let exe = PathBuf::from(&record.exe_path);
    if !exe.exists() {
        return Err("应用文件不存在，请重新创建".into());
    }
    stop_app_path(&exe);
    let temp = exe.with_extension("exe.new");
    std::fs::copy(&source, &temp).map_err(|error| format!("无法复制新运行时：{error}"))?;
    if let Some(image) = std::fs::read(&record.icon_path)
        .ok()
        .and_then(|bytes| image::load_from_memory(&bytes).ok())
    {
        #[cfg(windows)]
        if let Err(error) = crate::winicon::replace_exe_icons(&temp, &image.to_rgba8()) {
            eprintln!("[Pake UI] could not reapply the icon: {error}");
        }
    }
    if exe.exists() {
        let _ = std::fs::remove_file(&exe);
    }
    std::fs::rename(&temp, &exe).map_err(|error| format!("无法替换运行时：{error}"))?;
    let updated = AppRecord {
        runtime_version: version,
        updated_at: Utc::now().to_rfc3339(),
        ..record
    };
    store_file.upsert(updated.clone());
    store::save(&store_file)?;
    Ok(updated)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn cleans_and_sanitizes_names() {
        assert_eq!(clean_name("  Notion  ").unwrap(), "Notion");
        assert_eq!(safe_file_name("a/b:c*d"), "a_b_c_d");
        assert_eq!(safe_file_name("   "), "App");
        assert!(clean_name("   ").is_err());
    }

    #[test]
    fn identifiers_follow_the_runtime_rules() {
        let identifier = gen_identifier("Notion Work");
        assert!(identifier.starts_with("com.pakeui.notion-work."));
    }

    #[test]
    fn navigation_buttons_are_opt_in_on_every_platform() {
        let mut settings = Settings::default();
        assert!(!settings.navigation_buttons);
        let off = build_pake_json(&settings, "https://example.com");
        assert_eq!(off["windows"][0]["navigation_buttons"], false);

        settings.navigation_buttons = true;
        let on = build_pake_json(&settings, "https://example.com");
        assert_eq!(on["windows"][0]["navigation_buttons"], true);
    }

    #[test]
    fn navigation_bar_style_and_position_reach_pake_json() {
        let mut settings = Settings::default();
        assert_eq!(settings.navigation_bar_style, "tab");
        assert_eq!(settings.navigation_bar_position, "bottom_left");
        let json = build_pake_json(&settings, "https://example.com");
        assert_eq!(json["windows"][0]["navigation_bar_style"], "tab");
        assert_eq!(json["windows"][0]["navigation_bar_position"], "bottom_left");

        settings.navigation_bar_style = "ghost".into();
        settings.navigation_bar_position = "top_right".into();
        let json = build_pake_json(&settings, "https://example.com");
        assert_eq!(json["windows"][0]["navigation_bar_style"], "ghost");
        assert_eq!(json["windows"][0]["navigation_bar_position"], "top_right");
    }

    #[test]
    fn tray_is_forced_when_the_app_hides_on_close_on_windows() {
        if cfg!(target_os = "macos") {
            return;
        }
        let mut settings = Settings::default();
        settings.hide_on_close = true;
        let json = build_pake_json(&settings, "https://example.com");
        assert_eq!(json["system_tray"]["windows"], true);
    }

    #[test]
    fn custom_css_and_js_become_one_script() {
        let mut settings = Settings::default();
        settings.custom_css = "body { background: black; }".into();
        settings.custom_js = "console.log('hi')".into();
        let script = build_custom_js(&settings).unwrap();
        assert!(script.contains("pake-ui-style"));
        assert!(script.contains("console.log('hi')"));
        assert!(build_custom_js(&Settings::default()).is_none());
    }

    #[test]
    fn pake_json_uses_the_configured_window() {
        let mut settings = Settings::default();
        settings.width = 900.0;
        settings.height = 700.0;
        settings.content_blocking = vec!["ads".into()];
        let json = build_pake_json(&settings, "https://example.com/");
        assert_eq!(json["windows"][0]["width"], 900.0);
        assert_eq!(json["windows"][0]["zoom"], 100);
        assert_eq!(json["content_blocking"][0], "ads");
        assert_eq!(json["windows"][0]["url_type"], "web");
    }
}
