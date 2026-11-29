use crate::model::SiteInfo;
use regex::Regex;
use std::sync::OnceLock;
use std::time::Duration;
use url::Url;

const BROWSER_UA: &str = "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/147.0.0.0 Safari/537.36";

fn client() -> Result<reqwest::Client, String> {
    reqwest::Client::builder()
        .user_agent(BROWSER_UA)
        .timeout(Duration::from_secs(15))
        .redirect(reqwest::redirect::Policy::limited(8))
        .build()
        .map_err(|error| format!("无法创建网络客户端：{error}"))
}

/// Adds `https://` to a bare domain and rejects anything that is not a web page.
pub fn normalize_web_url(input: &str) -> Result<String, String> {
    let trimmed = input.trim();
    if trimmed.is_empty() {
        return Err("请输入网址".into());
    }
    let candidate = if trimmed.starts_with("http://") || trimmed.starts_with("https://") {
        trimmed.to_string()
    } else {
        if trimmed.chars().any(char::is_whitespace) {
            return Err("网址里不能有空格".into());
        }
        format!("https://{trimmed}")
    };
    let url = Url::parse(&candidate).map_err(|_| "网址格式不正确".to_string())?;
    if !matches!(url.scheme(), "http" | "https") {
        return Err("只支持 http 或 https 网址".into());
    }
    let Some(host) = url.host_str() else {
        return Err("网址缺少域名".into());
    };
    if host.contains(['*', '?', '\\']) {
        return Err("网址里的域名无效".into());
    }
    Ok(url.to_string())
}

fn title_regex() -> &'static Regex {
    static TITLE: OnceLock<Regex> = OnceLock::new();
    TITLE.get_or_init(|| Regex::new(r"(?is)<title[^>]*>(.*?)</title>").unwrap())
}

fn link_tag_regex() -> &'static Regex {
    static LINK: OnceLock<Regex> = OnceLock::new();
    LINK.get_or_init(|| Regex::new(r"(?is)<link\b[^>]*>").unwrap())
}

fn meta_tag_regex() -> &'static Regex {
    static META: OnceLock<Regex> = OnceLock::new();
    META.get_or_init(|| Regex::new(r"(?is)<meta\b[^>]*>").unwrap())
}

fn attribute_regex() -> &'static Regex {
    static ATTR: OnceLock<Regex> = OnceLock::new();
    ATTR.get_or_init(|| {
        Regex::new(r#"(?is)([a-z][a-z0-9:_-]*)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))"#).unwrap()
    })
}

fn decode_entities(value: &str) -> String {
    let mut decoded = value
        .replace("&amp;", "&")
        .replace("&lt;", "<")
        .replace("&gt;", ">")
        .replace("&quot;", "\"")
        .replace("&#39;", "'")
        .replace("&apos;", "'")
        .replace("&nbsp;", " ");
    let numeric = Regex::new(r"&#(\d{1,7});").unwrap();
    loop {
        let Some(caps) = numeric.captures(&decoded) else {
            break;
        };
        let Some(digits) = caps.get(1) else {
            break;
        };
        let Ok(code) = digits.as_str().parse::<u32>() else {
            break;
        };
        let Some(ch) = char::from_u32(code) else {
            break;
        };
        let whole = caps.get(0).unwrap().as_str().to_string();
        decoded = decoded.replace(&whole, &ch.to_string());
        if decoded.len() > value.len() * 2 {
            break;
        }
    }
    decoded
}

fn extract_title(html: &str) -> Option<String> {
    let raw = title_regex().captures(html)?.get(1)?.as_str();
    let text = Regex::new(r"(?is)<[^>]+>")
        .unwrap()
        .replace_all(raw, " ")
        .to_string();
    let text = decode_entities(&text)
        .split_whitespace()
        .collect::<Vec<_>>()
        .join(" ");
    let title: String = text.chars().take(80).collect();
    (!title.is_empty()).then_some(title)
}

fn host_title(url: &Url) -> String {
    url.host_str()
        .unwrap_or("App")
        .trim_start_matches("www.")
        .to_string()
}

fn parse_attrs(tag: &str) -> Vec<(String, String)> {
    attribute_regex()
        .captures_iter(tag)
        .filter_map(|caps| {
            let name = caps.get(1)?.as_str().to_ascii_lowercase();
            let value = caps
                .get(2)
                .or_else(|| caps.get(3))
                .or_else(|| caps.get(4))?
                .as_str()
                .to_string();
            Some((name, decode_entities(&value)))
        })
        .collect()
}

fn icon_score(rel: &str, href: &str) -> i32 {
    let rel = rel.to_ascii_lowercase();
    let mut score = if rel.contains("apple-touch-icon") {
        40
    } else if rel.split_whitespace().any(|part| part == "icon") {
        25
    } else {
        0
    };
    if rel.contains("mask-icon") {
        score = 1;
    }
    if href.starts_with("data:") {
        score -= 5;
    }
    let lower = href.to_ascii_lowercase();
    if lower.contains(".svg") {
        score -= 20;
    }
    if lower.contains(".png") || lower.contains(".ico") || lower.contains(".webp") {
        score += 4;
    }
    score
}

fn pick_icon(html: &str, base: &Url) -> Option<String> {
    let mut candidates: Vec<(i32, String)> = Vec::new();
    for tag in link_tag_regex().find_iter(html).map(|m| m.as_str()) {
        let attrs = parse_attrs(tag);
        let rel = attrs
            .iter()
            .find(|(name, _)| name == "rel")
            .map(|(_, value)| value.as_str())
            .unwrap_or("");
        let Some((_, href)) = attrs.iter().find(|(name, _)| name == "href") else {
            continue;
        };
        let score = icon_score(rel, href);
        if score <= 0 {
            continue;
        }
        if let Ok(resolved) = base.join(href) {
            candidates.push((score, resolved.to_string()));
        }
    }
    for tag in meta_tag_regex().find_iter(html).map(|m| m.as_str()) {
        let attrs = parse_attrs(tag);
        let property = attrs
            .iter()
            .find(|(name, _)| name == "property" || name == "name")
            .map(|(_, value)| value.to_ascii_lowercase())
            .unwrap_or_default();
        if property == "og:image" {
            if let Some((_, content)) = attrs.iter().find(|(name, _)| name == "content") {
                if let Ok(resolved) = base.join(content) {
                    candidates.push((5, resolved.to_string()));
                }
            }
        }
    }
    for fallback in ["/apple-touch-icon.png", "/favicon.ico"] {
        if let Ok(resolved) = base.join(fallback) {
            candidates.push((0, resolved.to_string()));
        }
    }
    candidates.sort_by(|left, right| right.0.cmp(&left.0));
    let mut seen = Vec::new();
    for (_, url) in candidates {
        if seen.contains(&url) {
            continue;
        }
        seen.push(url.clone());
        return Some(url);
    }
    None
}

pub async fn fetch_site_info(input: &str) -> Result<SiteInfo, String> {
    let url = normalize_web_url(input)?;
    let response = client()?
        .get(&url)
        .send()
        .await
        .map_err(|error| format!("无法访问网站：{error}"))?;
    let final_url = response.url().clone();
    let status = response.status();
    let body = response.text().await.unwrap_or_default();
    let title = extract_title(&body).unwrap_or_else(|| host_title(&final_url));
    let icon_url = if status.is_success() {
        pick_icon(&body, &final_url)
    } else {
        None
    };
    Ok(SiteInfo { title, icon_url })
}

pub async fn fetch_image_bytes(url: &str) -> Result<Vec<u8>, String> {
    let response = client()?
        .get(url)
        .send()
        .await
        .map_err(|error| format!("图片下载失败：{error}"))?;
    if !response.status().is_success() {
        return Err(format!("图片下载失败：HTTP {}", response.status()));
    }
    if let Some(length) = response.content_length() {
        if length > 8 * 1024 * 1024 {
            return Err("图片超过 8 MB".into());
        }
    }
    let bytes = response
        .bytes()
        .await
        .map_err(|error| format!("图片下载失败：{error}"))?;
    if bytes.len() > 8 * 1024 * 1024 {
        return Err("图片超过 8 MB".into());
    }
    Ok(bytes.to_vec())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn normalizes_bare_domain() {
        assert_eq!(normalize_web_url("example.com").unwrap(), "https://example.com/");
    }

    #[test]
    fn keeps_existing_scheme() {
        assert_eq!(
            normalize_web_url("http://example.com/a").unwrap(),
            "http://example.com/a"
        );
    }

    #[test]
    fn rejects_spaces() {
        assert!(normalize_web_url("exa mple.com").is_err());
    }

    #[test]
    fn extracts_and_decodes_title() {
        let html = "<html><head><title> Hello &amp; World </title></head></html>";
        assert_eq!(extract_title(html).as_deref(), Some("Hello & World"));
    }

    #[test]
    fn picks_apple_touch_icon_and_resolves_relative_urls() {
        let base = Url::parse("https://example.com/some/page").unwrap();
        let html = r#"<link rel="icon" href="/favicon.ico"><link rel="apple-touch-icon" href="../touch.png">"#;
        let icon = pick_icon(html, &base).unwrap();
        assert_eq!(icon, "https://example.com/touch.png");
    }
}
