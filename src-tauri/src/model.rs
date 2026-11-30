use serde::{Deserialize, Serialize};

/// Every option a Pake runtime app reads from `pake-runtime/pake.json`, in the
/// shape the desktop UI edits them.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct Settings {
    pub width: f64,
    pub height: f64,
    pub min_width: f64,
    pub min_height: f64,
    pub zoom: u32,
    pub fullscreen: bool,
    pub maximize: bool,
    pub hide_title_bar: bool,
    pub transparent_title_bar: bool,
    pub hide_window_decorations: bool,
    pub dark_mode: bool,
    pub hide_on_close: bool,
    pub start_to_tray: bool,
    pub show_system_tray: bool,
    pub navigation_buttons: bool,
    pub navigation_bar_style: String,
    pub navigation_bar_position: String,
    pub hide_dock_icon: bool,
    pub launch_at_login: bool,
    pub restore_last_url: bool,
    pub multi_window: bool,
    pub multi_instance: bool,
    pub new_window: bool,
    pub always_on_top: bool,
    pub incognito: bool,
    pub enable_find: bool,
    pub password_autosave: bool,
    pub enable_wasm: bool,
    pub ignore_certificate_errors: bool,
    pub basic_auth: bool,
    pub disabled_web_shortcuts: bool,
    pub force_internal_navigation: bool,
    pub user_agent: String,
    pub internal_url_regex: String,
    pub activation_shortcut: String,
    pub proxy_url: String,
    pub download_dir: String,
    pub content_blocking: Vec<String>,
    pub custom_css: String,
    pub custom_js: String,
}

impl Default for Settings {
    fn default() -> Self {
        let mac = cfg!(target_os = "macos");
        Self {
            width: 1200.0,
            height: 780.0,
            min_width: 0.0,
            min_height: 0.0,
            zoom: 100,
            fullscreen: false,
            maximize: false,
            hide_title_bar: false,
            transparent_title_bar: false,
            hide_window_decorations: false,
            dark_mode: false,
            hide_on_close: mac,
            start_to_tray: false,
            show_system_tray: false,
            navigation_buttons: false,
            navigation_bar_style: "tab".into(),
            navigation_bar_position: "bottom_left".into(),
            hide_dock_icon: false,
            launch_at_login: false,
            restore_last_url: false,
            multi_window: false,
            multi_instance: false,
            new_window: false,
            always_on_top: false,
            incognito: false,
            enable_find: mac,
            password_autosave: false,
            enable_wasm: false,
            ignore_certificate_errors: false,
            basic_auth: false,
            disabled_web_shortcuts: false,
            force_internal_navigation: false,
            user_agent: String::new(),
            internal_url_regex: String::new(),
            activation_shortcut: String::new(),
            proxy_url: String::new(),
            download_dir: String::new(),
            content_blocking: Vec::new(),
            custom_css: String::new(),
            custom_js: String::new(),
        }
    }
}

pub const CONTENT_BLOCKING_GROUPS: [&str; 4] = ["ads", "trackers", "cookies", "china"];

pub const NAVIGATION_BAR_STYLES: [&str; 5] = ["tab", "hot", "ghost", "reveal", "classic"];

pub const NAVIGATION_BAR_POSITIONS: [&str; 5] = [
    "bottom_left",
    "bottom_right",
    "top_left",
    "top_right",
    "bottom_center",
];

impl Settings {
    pub fn validate(&self) -> Result<(), String> {
        if !(200.0..=10000.0).contains(&self.width) || !(200.0..=10000.0).contains(&self.height) {
            return Err("窗口宽高需要在 200 到 10000 之间".into());
        }
        if !(0.0..=10000.0).contains(&self.min_width) || !(0.0..=10000.0).contains(&self.min_height) {
            return Err("最小宽高需要在 0 到 10000 之间".into());
        }
        if !(50..=200).contains(&self.zoom) {
            return Err("页面缩放需要在 50 到 200 之间".into());
        }
        for group in &self.content_blocking {
            if !CONTENT_BLOCKING_GROUPS.contains(&group.as_str()) {
                return Err(format!("未知的广告过滤规则：{group}"));
            }
        }
        if !NAVIGATION_BAR_STYLES.contains(&self.navigation_bar_style.as_str()) {
            return Err(format!("未知的导航条样式：{}", self.navigation_bar_style));
        }
        if !NAVIGATION_BAR_POSITIONS.contains(&self.navigation_bar_position.as_str()) {
            return Err(format!(
                "未知的导航条位置：{}",
                self.navigation_bar_position
            ));
        }
        if !self.proxy_url.trim().is_empty() {
            let proxy = self.proxy_url.trim();
            if !(proxy.starts_with("http://")
                || proxy.starts_with("https://")
                || proxy.starts_with("socks5://"))
            {
                return Err("代理地址需要以 http://、https:// 或 socks5:// 开头".into());
            }
        }
        if !self.internal_url_regex.trim().is_empty() {
            regex::Regex::new(&self.internal_url_regex)
                .map_err(|error| format!("内部链接正则无效：{error}"))?;
        }
        if self.user_agent.len() > 1024 {
            return Err("User Agent 过长".into());
        }
        if self.custom_css.len() > 1024 * 1024 || self.custom_js.len() > 1024 * 1024 {
            return Err("注入的 CSS 或 JavaScript 超过 1 MB".into());
        }
        if self.activation_shortcut.len() > 128 {
            return Err("全局快捷键过长".into());
        }
        Ok(())
    }
}

#[derive(Clone, Debug, Default, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct AppDraft {
    pub name: String,
    pub url: String,
    /// A local path, an http(s) URL, or a data: URL.
    pub icon: Option<String>,
    pub settings: Settings,
    pub recipe_id: Option<String>,
    pub recipe_version: Option<u32>,
    pub customized_fields: Vec<String>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppRecord {
    pub id: String,
    pub name: String,
    pub url: String,
    pub identifier: String,
    pub settings: Settings,
    pub install_dir: String,
    pub exe_path: String,
    pub icon_path: String,
    #[serde(default)]
    pub recipe_id: Option<String>,
    #[serde(default)]
    pub recipe_version: Option<u32>,
    #[serde(default)]
    pub customized_fields: Vec<String>,
    pub runtime_version: String,
    pub created_at: String,
    pub updated_at: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Localized {
    pub en: String,
    #[serde(rename = "zh-Hans")]
    pub zh_hans: String,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct GalleryApp {
    pub id: String,
    pub version: u32,
    pub name: Localized,
    pub url: String,
    pub category: String,
    pub description: Localized,
    pub icon: String,
    #[serde(default)]
    pub window: serde_json::Value,
    #[serde(default)]
    pub inject_css: String,
    #[serde(default)]
    pub inject_js: String,
    #[serde(default)]
    pub platforms: Vec<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Bootstrap {
    pub platform: String,
    pub app_version: String,
    pub runtime_version: String,
    pub default_settings: Settings,
    pub prefs: UiPrefs,
    pub gallery: Vec<GalleryApp>,
    pub apps: Vec<AppRecord>,
}

/// Appearance of the Pake UI shell itself: window size and gallery icon size.
/// Stored in `prefs.json` next to `apps.json`.
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase", default)]
pub struct UiPrefs {
    pub window_width: u32,
    pub window_height: u32,
    pub icon_size: u32,
}

impl Default for UiPrefs {
    fn default() -> Self {
        Self {
            window_width: 520,
            window_height: 760,
            icon_size: 64,
        }
    }
}

impl UiPrefs {
    pub fn clamped(self) -> Self {
        Self {
            window_width: self.window_width.clamp(480, 1000),
            window_height: self.window_height.clamp(520, 1200),
            icon_size: self.icon_size.clamp(40, 112),
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SiteInfo {
    pub title: String,
    pub icon_url: Option<String>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct InstallResult {
    pub app: AppRecord,
    pub warnings: Vec<String>,
}

pub const EXPORT_FORMAT: &str = "pake-ui";
pub const EXPORT_VERSION: u32 = 1;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportFile {
    pub format: String,
    pub version: u32,
    pub exported_at: String,
    pub apps: Vec<ExportApp>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct ExportApp {
    pub name: String,
    pub url: String,
    pub settings: Settings,
    #[serde(default)]
    pub icon: Option<String>,
    #[serde(default)]
    pub recipe_id: Option<String>,
    #[serde(default)]
    pub recipe_version: Option<u32>,
    #[serde(default)]
    pub customized_fields: Vec<String>,
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn defaults_are_valid() {
        Settings::default().validate().unwrap();
    }

    #[test]
    fn rejects_bad_window_size() {
        let mut settings = Settings::default();
        settings.width = 100.0;
        assert!(settings.validate().is_err());
    }

    #[test]
    fn rejects_unknown_filter_group() {
        let mut settings = Settings::default();
        settings.content_blocking.push("everything".into());
        assert!(settings.validate().is_err());
    }

    #[test]
    fn rejects_invalid_internal_regex() {
        let mut settings = Settings::default();
        settings.internal_url_regex = "(".into();
        assert!(settings.validate().is_err());
    }

    #[test]
    fn rejects_unknown_navigation_bar_style_and_position() {
        let mut settings = Settings::default();
        settings.navigation_bar_style = "pill".into();
        assert!(settings.validate().is_err());

        let mut settings = Settings::default();
        settings.navigation_bar_position = "center".into();
        assert!(settings.validate().is_err());
    }
}
