use crate::model::*;
use base64::{engine::general_purpose::STANDARD, Engine as _};
use chrono::Utc;
use image::ImageEncoder;
use std::path::Path;

const MAX_BYTES: u64 = 32 * 1024 * 1024;
const MAX_APPS: usize = 100;

pub fn export(records: &[AppRecord], path: &Path) -> Result<(), String> {
    let apps: Vec<ExportApp> = records
        .iter()
        .map(|record| ExportApp {
            name: record.name.clone(),
            url: record.url.clone(),
            settings: record.settings.clone(),
            icon: icon_data_url(Path::new(&record.icon_path)),
            recipe_id: record.recipe_id.clone(),
            recipe_version: record.recipe_version,
            customized_fields: record.customized_fields.clone(),
        })
        .collect();
    let file = ExportFile {
        format: EXPORT_FORMAT.to_string(),
        version: EXPORT_VERSION,
        exported_at: Utc::now().to_rfc3339(),
        apps,
    };
    let json = serde_json::to_string_pretty(&file).map_err(|error| error.to_string())?;
    if json.len() as u64 > MAX_BYTES {
        return Err("配置文件超过 32 MB，请分几次导出".into());
    }
    std::fs::write(path, json).map_err(|error| format!("无法写入配置文件：{error}"))
}

fn icon_data_url(path: &Path) -> Option<String> {
    let bytes = std::fs::read(path).ok()?;
    let image = image::load_from_memory(&bytes).ok()?.to_rgba8();
    let thumbnail = image::imageops::resize(&image, 256, 256, image::imageops::FilterType::Lanczos3);
    let mut png = Vec::new();
    image::codecs::png::PngEncoder::new(&mut png)
        .write_image(
            thumbnail.as_raw(),
            thumbnail.width(),
            thumbnail.height(),
            image::ExtendedColorType::Rgba8,
        )
        .ok()?;
    Some(format!("data:image/png;base64,{}", STANDARD.encode(png)))
}

pub fn parse(path: &Path) -> Result<Vec<AppDraft>, String> {
    let metadata = std::fs::metadata(path).map_err(|error| format!("无法读取配置文件：{error}"))?;
    if metadata.len() > MAX_BYTES {
        return Err("配置文件超过 32 MB".into());
    }
    let contents =
        std::fs::read_to_string(path).map_err(|error| format!("无法读取配置文件：{error}"))?;
    let file: ExportFile =
        serde_json::from_str(&contents).map_err(|_| "配置文件无效或已损坏".to_string())?;
    if file.format != EXPORT_FORMAT {
        return Err("这不是 Pake UI 的配置文件".into());
    }
    if file.version > EXPORT_VERSION {
        return Err("配置文件来自更新的 Pake UI，请先升级".into());
    }
    if file.apps.is_empty() {
        return Err("配置文件里没有应用".into());
    }
    if file.apps.len() > MAX_APPS {
        return Err(format!("一个配置文件最多包含 {MAX_APPS} 个应用"));
    }

    let mut drafts = Vec::with_capacity(file.apps.len());
    for app in file.apps {
        let name = crate::install::clean_name(&app.name)?;
        let url = crate::sites::normalize_web_url(&app.url)?;
        app.settings.validate()?;
        drafts.push(AppDraft {
            name,
            url,
            icon: app.icon,
            settings: app.settings,
            recipe_id: app.recipe_id,
            recipe_version: app.recipe_version,
            customized_fields: app.customized_fields,
        });
    }
    Ok(drafts)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_unknown_format() {
        let dir = std::env::temp_dir().join(format!("pake-ui-export-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("bad.pake");
        std::fs::write(
            &path,
            r#"{"format":"other","version":1,"exportedAt":"2026-11-28T00:00:00Z","apps":[]}"#,
        )
        .unwrap();
        assert!(parse(&path).unwrap_err().contains("Pake UI"));
        let _ = std::fs::remove_dir_all(dir);
    }

    #[test]
    fn parses_a_minimal_file() {
        let dir = std::env::temp_dir().join(format!("pake-ui-export-{}", uuid::Uuid::new_v4()));
        std::fs::create_dir_all(&dir).unwrap();
        let path = dir.join("ok.pake");
        std::fs::write(
            &path,
            r#"{
              "format": "pake-ui",
              "version": 1,
              "exportedAt": "2026-11-28T00:00:00Z",
              "apps": [{ "name": "Notion", "url": "https://notion.so", "settings": {} }]
            }"#,
        )
        .unwrap();
        let drafts = parse(&path).unwrap();
        assert_eq!(drafts.len(), 1);
        assert_eq!(drafts[0].name, "Notion");
        assert_eq!(drafts[0].url, "https://notion.so/");
        let _ = std::fs::remove_dir_all(dir);
    }
}
