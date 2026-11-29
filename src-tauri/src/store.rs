use crate::model::{AppRecord, UiPrefs};
use serde::{Deserialize, Serialize};
use std::path::PathBuf;

pub const STORE_VERSION: u32 = 1;

#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StoreFile {
    pub version: u32,
    pub apps: Vec<AppRecord>,
}

impl Default for StoreFile {
    fn default() -> Self {
        Self {
            version: STORE_VERSION,
            apps: Vec::new(),
        }
    }
}

impl StoreFile {
    pub fn get(&self, id: &str) -> Option<&AppRecord> {
        self.apps.iter().find(|app| app.id == id)
    }

    pub fn upsert(&mut self, record: AppRecord) {
        match self.apps.iter().position(|app| app.id == record.id) {
            Some(index) => self.apps[index] = record,
            None => self.apps.push(record),
        }
    }

    pub fn remove(&mut self, id: &str) -> Option<AppRecord> {
        let index = self.apps.iter().position(|app| app.id == id)?;
        Some(self.apps.remove(index))
    }
}

pub fn data_dir() -> PathBuf {
    dirs::data_dir()
        .unwrap_or_else(|| PathBuf::from("."))
        .join("PakeUI")
}

pub fn store_path() -> PathBuf {
    data_dir().join("apps.json")
}

pub fn prefs_path() -> PathBuf {
    data_dir().join("prefs.json")
}

pub fn load_prefs() -> UiPrefs {
    let Ok(contents) = std::fs::read_to_string(prefs_path()) else {
        return UiPrefs::default();
    };
    serde_json::from_str::<UiPrefs>(&contents)
        .map(UiPrefs::clamped)
        .unwrap_or_default()
}

pub fn save_prefs(prefs: &UiPrefs) -> Result<(), String> {
    let dir = data_dir();
    std::fs::create_dir_all(&dir).map_err(|error| format!("无法创建数据目录：{error}"))?;
    let json = serde_json::to_string_pretty(prefs).map_err(|error| error.to_string())?;
    let target = prefs_path();
    let tmp = target.with_extension("json.tmp");
    std::fs::write(&tmp, json).map_err(|error| format!("无法写入 prefs.json：{error}"))?;
    if target.exists() {
        std::fs::remove_file(&target).map_err(|error| format!("无法替换 prefs.json：{error}"))?;
    }
    std::fs::rename(&tmp, &target).map_err(|error| format!("无法保存 prefs.json：{error}"))
}

pub fn load() -> StoreFile {
    let path = store_path();
    let Ok(contents) = std::fs::read_to_string(&path) else {
        return StoreFile::default();
    };
    match serde_json::from_str::<StoreFile>(&contents) {
        Ok(store) => store,
        Err(error) => {
            eprintln!("[Pake UI] apps.json could not be read ({error}); keeping a copy");
            let _ = std::fs::copy(&path, data_dir().join("apps.corrupt.json"));
            StoreFile::default()
        }
    }
}

pub fn save(store: &StoreFile) -> Result<(), String> {
    let dir = data_dir();
    std::fs::create_dir_all(&dir).map_err(|error| format!("无法创建数据目录：{error}"))?;
    let json = serde_json::to_string_pretty(store).map_err(|error| error.to_string())?;
    let target = store_path();
    let tmp = target.with_extension("json.tmp");
    std::fs::write(&tmp, json).map_err(|error| format!("无法写入 apps.json：{error}"))?;
    if target.exists() {
        std::fs::remove_file(&target).map_err(|error| format!("无法替换 apps.json：{error}"))?;
    }
    std::fs::rename(&tmp, &target).map_err(|error| format!("无法保存 apps.json：{error}"))
}
