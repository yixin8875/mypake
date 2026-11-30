use ab_glyph::{Font, FontRef, Glyph, PxScale};
use base64::{engine::general_purpose::STANDARD, Engine as _};
use image::{imageops::FilterType, ImageEncoder, Rgba, RgbaImage};
use url::Url;

use crate::sites;

pub struct IconAssets {
    pub rgba: RgbaImage,
    pub png512: Vec<u8>,
    pub tray_png: Vec<u8>,
    pub warnings: Vec<String>,
}

impl IconAssets {
    fn from_rgba(rgba: RgbaImage, warnings: Vec<String>) -> Self {
        let png512 = encode_png(&rgba);
        let tray = image::imageops::resize(&rgba, 64, 64, FilterType::Lanczos3);
        let tray_png = encode_png(&tray);
        Self {
            rgba,
            png512,
            tray_png,
            warnings,
        }
    }
}

/// Tries the user's icon, then the recipe's, then the site's, then draws a
/// letter tile. Every failure becomes a warning instead of stopping a build.
pub async fn resolve_icon(
    name: &str,
    url: &str,
    draft_icon: Option<&str>,
    recipe_icon: Option<&str>,
    site_icon: Option<&str>,
) -> IconAssets {
    let mut warnings = Vec::new();
    let mut sources: Vec<(&str, String)> = Vec::new();
    for (label, value) in [
        ("自定义图标", draft_icon),
        ("精选图标", recipe_icon),
        ("网站图标", site_icon),
    ] {
        if let Some(value) = value {
            if !value.trim().is_empty() {
                sources.push((label, value.trim().to_string()));
            }
        }
    }

    for (label, source) in sources {
        match load_source(&source).await {
            Ok(bytes) => match image::load_from_memory(&bytes) {
                Ok(image) => {
                    let rgba = fit_square(image.to_rgba8(), 512);
                    return IconAssets::from_rgba(rgba, warnings);
                }
                Err(error) => match rasterize_svg(&bytes) {
                    Some(image) => {
                        let rgba = fit_square(image, 512);
                        return IconAssets::from_rgba(rgba, warnings);
                    }
                    None => warnings.push(format!("{label}无法解析：{error}")),
                },
            },
            Err(error) => warnings.push(format!("{label}获取失败：{error}")),
        }
    }

    if draft_icon.is_some() || recipe_icon.is_some() || site_icon.is_some() {
        warnings.push("没有可用的图标，已用一个字母图标代替".into());
    }
    IconAssets::from_rgba(letter_icon(initial_char(name, url), name), warnings)
}

async fn load_source(source: &str) -> Result<Vec<u8>, String> {
    if source.starts_with("data:") {
        let (_, payload) = source
            .split_once(',')
            .ok_or_else(|| "数据 URL 格式不正确".to_string())?;
        if source.contains(";base64") {
            STANDARD
                .decode(payload.trim())
                .map_err(|error| format!("图标数据不是有效的 base64：{error}"))
        } else {
            Ok(payload.as_bytes().to_vec())
        }
    } else if source.starts_with("http://") || source.starts_with("https://") {
        sites::fetch_image_bytes(source).await
    } else {
        std::fs::read(source).map_err(|error| format!("无法读取文件：{error}"))
    }
}

fn encode_png(image: &RgbaImage) -> Vec<u8> {
    let mut output = Vec::new();
    image::codecs::png::PngEncoder::new(&mut output)
        .write_image(
            image.as_raw(),
            image.width(),
            image.height(),
            image::ExtendedColorType::Rgba8,
        )
        .expect("PNG encoding cannot fail for RGBA8");
    output
}

/// Rasterizes an SVG favicon. The `image` crate has no SVG decoder, and a lot
/// of sites publish only `<link rel="icon" href="/favicon.svg">`.
fn rasterize_svg(bytes: &[u8]) -> Option<RgbaImage> {
    let head = &bytes[..bytes.len().min(1024)];
    if !String::from_utf8_lossy(head).contains("<svg") {
        return None;
    }
    let tree = resvg::usvg::Tree::from_data(bytes, &resvg::usvg::Options::default()).ok()?;
    let size = tree.size();
    let longest = size.width().max(size.height());
    if !longest.is_finite() || longest <= 0.0 {
        return None;
    }
    let scale = (1024.0 / longest).clamp(0.01, 4.0);
    let width = (size.width() * scale).round().max(1.0) as u32;
    let height = (size.height() * scale).round().max(1.0) as u32;
    let mut pixmap = resvg::tiny_skia::Pixmap::new(width, height)?;
    resvg::render(
        &tree,
        resvg::tiny_skia::Transform::from_scale(scale, scale),
        &mut pixmap.as_mut(),
    );
    // tiny-skia stores premultiplied pixels; PNG (and `image`) want straight alpha.
    let mut pixels = pixmap.data().to_vec();
    for pixel in pixels.chunks_exact_mut(4) {
        let alpha = pixel[3] as u32;
        if alpha == 0 || alpha == 255 {
            continue;
        }
        for channel in &mut pixel[..3] {
            *channel = ((*channel as u32 * 255 + alpha / 2) / alpha).min(255) as u8;
        }
    }
    RgbaImage::from_raw(width, height, pixels)
}

fn fit_square(image: RgbaImage, size: u32) -> RgbaImage {
    let (width, height) = image.dimensions();
    if width == 0 || height == 0 {
        return RgbaImage::new(size, size);
    }
    let scale = (size as f32 / width as f32).min(size as f32 / height as f32);
    let target_width = ((width as f32 * scale).round() as u32).clamp(1, size);
    let target_height = ((height as f32 * scale).round() as u32).clamp(1, size);
    let resized = image::imageops::resize(&image, target_width, target_height, FilterType::Lanczos3);
    if target_width == size && target_height == size {
        return resized;
    }
    let mut canvas = RgbaImage::new(size, size);
    image::imageops::overlay(
        &mut canvas,
        &resized,
        ((size - target_width) / 2) as i64,
        ((size - target_height) / 2) as i64,
    );
    canvas
}

fn initial_char(name: &str, url: &str) -> char {
    name.chars()
        .find(|ch| ch.is_ascii_alphanumeric())
        .map(|ch| ch.to_ascii_uppercase())
        .or_else(|| name.chars().find(|ch| !ch.is_whitespace()))
        .or_else(|| {
            Url::parse(url)
                .ok()
                .and_then(|url| url.host_str().and_then(|host| host.chars().next()))
                .map(|ch| ch.to_ascii_uppercase())
        })
        .unwrap_or('P')
}

fn hash_seed(seed: &str) -> u32 {
    let mut hash: u32 = 0x811c_9dc5;
    for byte in seed.as_bytes() {
        hash ^= *byte as u32;
        hash = hash.wrapping_mul(0x0100_0193);
    }
    hash
}

fn letter_icon(letter: char, seed: &str) -> RgbaImage {
    const PALETTE: [[u8; 3]; 6] = [
        [47, 111, 94],
        [176, 89, 56],
        [70, 91, 140],
        [118, 79, 128],
        [92, 111, 61],
        [155, 116, 43],
    ];
    let color = PALETTE[(hash_seed(seed) as usize) % PALETTE.len()];
    let size = 512i32;
    let half = size as f32 / 2.0;
    let radius = 110.0f32;
    let mut canvas = RgbaImage::new(size as u32, size as u32);
    for y in 0..size {
        for x in 0..size {
            let px = x as f32 + 0.5;
            let py = y as f32 + 0.5;
            let qx = (px - half).abs() - (half - radius);
            let qy = (py - half).abs() - (half - radius);
            let outside = (qx.max(0.0).hypot(qy.max(0.0)) + qx.max(qy).min(0.0)) - radius;
            let coverage = (0.75 - outside).clamp(0.0, 1.0);
            if coverage > 0.0 {
                canvas.put_pixel(
                    x as u32,
                    y as u32,
                    Rgba([color[0], color[1], color[2], (255.0 * coverage) as u8]),
                );
            }
        }
    }
    draw_letter(&mut canvas, letter);
    canvas
}

fn draw_letter(canvas: &mut RgbaImage, letter: char) {
    let Some((bytes, index)) = font_for(letter) else {
        return;
    };
    let Ok(font) = FontRef::try_from_slice_and_index(&bytes, index) else {
        return;
    };
    let glyph_id = font.glyph_id(letter);
    if glyph_id.0 == 0 {
        return;
    }
    let scale = PxScale::from(300.0);
    let glyph = Glyph {
        id: glyph_id,
        scale,
        position: ab_glyph::point(0.0, 0.0),
    };
    let Some(outlined) = font.outline_glyph(glyph) else {
        return;
    };
    let bounds = outlined.px_bounds();
    // `OutlinedGlyph::draw` reports pixels inside the glyph's own bounds, so
    // centering uses the size only; subtracting `min` would push the glyph
    // down by its ascender and clip tall CJK glyphs.
    let offset_x = (canvas.width() as f32 - bounds.width()) / 2.0;
    let offset_y = (canvas.height() as f32 - bounds.height()) / 2.0 - 12.0;
    outlined.draw(|x, y, coverage| {
        let px = (x as f32 + offset_x).round() as i32;
        let py = (y as f32 + offset_y).round() as i32;
        if px < 0 || py < 0 || px >= canvas.width() as i32 || py >= canvas.height() as i32 {
            return;
        }
        let existing = canvas.get_pixel(px as u32, py as u32).0;
        let alpha = coverage.clamp(0.0, 1.0);
        let blend = |under: u8, over: u8| -> u8 {
            (under as f32 * (1.0 - alpha) + over as f32 * alpha).round() as u8
        };
        canvas.put_pixel(
            px as u32,
            py as u32,
            Rgba([
                blend(existing[0], 244),
                blend(existing[1], 239),
                blend(existing[2], 228),
                255,
            ]),
        );
    });
}

/// Picks the first installed font that actually has a glyph for `letter`.
/// Segoe UI has no CJK coverage, so a Chinese name used to draw nothing.
fn font_for(letter: char) -> Option<(Vec<u8>, u32)> {
    const CANDIDATES: [(&str, u32); 9] = [
        (r"C:\Windows\Fonts\msyhbd.ttc", 0),
        (r"C:\Windows\Fonts\msyh.ttc", 0),
        (r"C:\Windows\Fonts\simhei.ttf", 0),
        (r"C:\Windows\Fonts\segoeuib.ttf", 0),
        (r"C:\Windows\Fonts\arialbd.ttf", 0),
        ("/System/Library/Fonts/PingFang.ttc", 0),
        ("/System/Library/Fonts/Supplemental/Arial Bold.ttf", 0),
        ("/usr/share/fonts/opentype/noto/NotoSansCJK-Bold.ttc", 0),
        ("/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf", 0),
    ];
    for (path, index) in CANDIDATES {
        let Ok(bytes) = std::fs::read(path) else {
            continue;
        };
        let Ok(font) = FontRef::try_from_slice_and_index(&bytes, index) else {
            continue;
        };
        if font.glyph_id(letter).0 != 0 {
            return Some((bytes, index));
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn letter_icon_is_opaque_and_square() {
        let icon = letter_icon('A', "Example");
        assert_eq!(icon.dimensions(), (512, 512));
        assert_eq!(icon.get_pixel(256, 256)[3], 255);
    }

    #[test]
    fn fit_square_centers_non_square_images() {
        let image = RgbaImage::from_pixel(100, 50, Rgba([255, 0, 0, 255]));
        let canvas = fit_square(image, 512);
        assert_eq!(canvas.dimensions(), (512, 512));
        assert_eq!(canvas.get_pixel(256, 256), &Rgba([255, 0, 0, 255]));
        assert_eq!(canvas.get_pixel(256, 10)[3], 0);
    }

    #[test]
    fn letter_icon_keeps_the_glyph_inside_the_tile() {
        if font_for('韓').is_none() {
            return;
        }
        let icon = letter_icon('韓', "韓漫基地");
        let height = icon.height();
        for y in [0, height - 1] {
            for x in 0..icon.width() {
                assert!(icon.get_pixel(x, y)[0] < 200, "glyph touches row {y}");
            }
        }
    }

    #[test]
    fn rasterizes_svg_favicons() {
        let svg = br##"<svg xmlns="http://www.w3.org/2000/svg" width="64" height="64"><rect width="64" height="64" fill="#2fae84"/></svg>"##;
        let icon = rasterize_svg(svg).expect("svg should rasterize");
        assert_eq!(icon.dimensions(), (256, 256));
        assert_eq!(icon.get_pixel(128, 128)[3], 255);
    }

    #[test]
    fn ignores_non_svg_bytes() {
        assert!(rasterize_svg(b"not an image").is_none());
    }

    #[test]
    fn cjk_letters_use_a_font_with_the_glyph() {
        if let Some((bytes, index)) = font_for('韓') {
            let font = FontRef::try_from_slice_and_index(&bytes, index).unwrap();
            assert_ne!(font.glyph_id('韓').0, 0);
        }
    }

    #[test]
    fn initial_prefers_ascii() {
        assert_eq!(initial_char("微信读书", "https://weread.qq.com"), '微');
        assert_eq!(initial_char("Notion", "https://notion.so"), 'N');
    }
}
