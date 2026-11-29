use crate::model::GalleryApp;
use serde::Deserialize;

#[derive(Deserialize)]
struct RuntimeVersionFile {
    version: String,
}

/// The recipes bundled with this build. They are compiled in so the gallery
/// works offline; the UI can refresh them from upstream later.
pub fn gallery() -> Vec<GalleryApp> {
    serde_json::from_str(include_str!("../resources/gallery.json")).unwrap_or_else(|error| {
        eprintln!("[Pake UI] bundled gallery could not be read: {error}");
        Vec::new()
    })
}

pub fn runtime_version() -> String {
    serde_json::from_str::<RuntimeVersionFile>(include_str!("../resources/runtime/version.json"))
        .map(|file| file.version)
        .unwrap_or_else(|_| "0.0.0".into())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn bundled_gallery_parses() {
        let recipes = gallery();
        assert!(recipes.len() >= 30);
        assert!(recipes.iter().any(|recipe| recipe.id == "chatgpt"));
    }

    #[test]
    fn runtime_version_is_semver_like() {
        let version = runtime_version();
        assert_eq!(version.split('.').count(), 3, "{version}");
    }
}
