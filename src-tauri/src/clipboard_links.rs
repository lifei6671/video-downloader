//! Local-only supported-link recognition; no network or raw clipboard persistence.
use serde::Serialize;
#[derive(Clone, Debug, Serialize)]
pub struct Candidate {
    pub url: String,
    pub platform: &'static str,
}
pub fn candidate(text: &str) -> Option<Candidate> {
    if text.len() > 8192 {
        return None;
    }
    let start = [text.find("https://"), text.find("http://")]
        .into_iter()
        .flatten()
        .min()?;
    let tail = &text[start..];
    let end = tail
        .find(|ch: char| ch.is_whitespace() || matches!(ch, '<' | '>' | '"'))
        .unwrap_or(tail.len());
    if tail[end..].contains("http://") || tail[end..].contains("https://") {
        return None;
    }
    let raw =
        tail[..end].trim_end_matches(['.', ',', ';', ')', '，', '。', '；', '！', '）', '》']);
    let mut url = url::Url::parse(raw).ok()?;
    if !url.username().is_empty() || url.password().is_some() || url.port().is_some() {
        return None;
    }
    let host = url.host_str()?;
    let path = url.path();
    let parts: Vec<_> = path.trim_matches('/').split('/').collect();
    let slug = |value: &str| {
        !value.is_empty()
            && value.len() <= 128
            && value
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-' | b'.'))
    };
    let number = |value: &str| {
        !value.is_empty() && value.len() <= 30 && value.bytes().all(|c| c.is_ascii_digit())
    };
    let author = |value: &str| {
        (10..=256).contains(&value.len())
            && value
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
    };
    let short = parts.len() == 1 && slug(parts[0]);
    let youtube_id = |value: &str| {
        value.len() == 11
            && value
                .bytes()
                .all(|c| c.is_ascii_alphanumeric() || matches!(c, b'_' | b'-'))
    };
    let platform = match host {
        _ if crate::douyin_browser::video_id(&url).is_some() => "douyin",
        "v.douyin.com" if short => "douyin",
        "douyin.com" | "www.douyin.com"
            if matches!(parts.as_slice(), ["note", id] if number(id))
                || matches!(parts.as_slice(), ["user", id] if author(id)) =>
        {
            "douyin"
        }
        "iesdouyin.com" | "www.iesdouyin.com" if matches!(parts.as_slice(), ["share", "user", id] if author(id)) => {
            "douyin"
        }
        "xiaohongshu.com" | "www.xiaohongshu.com" if matches!(parts.as_slice(), ["explore", id] | ["discovery", "item", id] if slug(id)) => {
            "xiaohongshu"
        }
        "xhslink.com" | "www.xhslink.com" | "xhslink.cn" | "www.xhslink.cn"
            if parts.iter().all(|p| slug(p)) =>
        {
            "xiaohongshu"
        }
        "youtube.com" | "www.youtube.com" | "m.youtube.com"
            if path == "/watch"
                && url
                    .query_pairs()
                    .find(|(k, _)| k == "v")
                    .is_some_and(|(_, v)| youtube_id(&v))
                || matches!(parts.as_slice(), ["shorts"|"embed", id] if youtube_id(id)) =>
        {
            "youtube"
        }
        "youtu.be" if parts.len() == 1 && youtube_id(parts[0]) => "youtube",
        "tiktok.com" | "www.tiktok.com" if matches!(parts.as_slice(), [author, "video"|"photo", id] if author.starts_with('@') && author.len()>1 && number(id)) => {
            "tiktok"
        }
        "vm.tiktok.com" | "vt.tiktok.com" if short => "tiktok",
        "bilibili.com" | "www.bilibili.com" | "m.bilibili.com"
            if matches!(parts.as_slice(), ["video", id] if id.strip_prefix("av").is_some_and(number)
            || id.len()==12 && id.starts_with("BV") && id.bytes().all(|c|c.is_ascii_alphanumeric())) =>
        {
            "bilibili"
        }
        "b23.tv" if short => "bilibili",
        "weixin.qq.com" if crate::files::valid_weixin_share(raw) => "weixin",
        "t.me" | "telegram.me" if crate::telegram_download::message_link(raw).is_ok() => "telegram",
        _ => return None,
    };
    url.set_scheme("https").ok()?;
    Some(Candidate {
        url: url.into(),
        platform,
    })
}
#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn author_ids_and_telegram_channels_keep_native_boundaries() {
        for prefix in [
            "https://www.douyin.com/user/",
            "https://www.iesdouyin.com/share/user/",
        ] {
            for id in ["a".into(), "bad.author-id".into(), "a".repeat(257)] {
                assert!(candidate(&format!("{prefix}{id}")).is_none());
            }
            for length in [10, 129, 256] {
                assert_eq!(
                    candidate(&format!("{prefix}{}", "a".repeat(length)))
                        .unwrap()
                        .platform,
                    "douyin"
                );
            }
        }
        assert!(candidate("https://t.me/c/9223372036854775807/12").is_some());
        assert!(candidate("https://t.me/c/9223372036854775808/12").is_none());
    }
    #[test]
    fn clipboard_matches_only_supported_links() {
        assert_eq!(
            candidate("分享 https://www.youtube.com/watch?v=abcdefghijk")
                .unwrap()
                .platform,
            "youtube"
        );
        assert_eq!(
            candidate("https://v.douyin.com/abc/").unwrap().platform,
            "douyin"
        );
        for raw in [
            "https://www.youtube.com.evil.test/watch?v=abcdefghijk",
            "https://user:pass@youtu.be/abcdefghijk",
            "https://youtu.be:8443/abcdefghijk",
            "password",
            "https://v.douyin.com/a/ https://v.douyin.com/b/",
        ] {
            assert!(candidate(raw).is_none(), "{raw}");
        }
        for raw in [
            "https://www.iesdouyin.com/share/video/123456/",
            "https://www.douyin.com/jingxuan?modal_id=123456",
            "https://www.douyin.com/user/fixture?modal_id=123456",
        ] {
            assert_eq!(candidate(raw).unwrap().platform, "douyin");
        }
        assert_eq!(
            candidate("https://www.tiktok.com/@fixture/photo/123")
                .unwrap()
                .platform,
            "tiktok"
        );
        assert_eq!(
            candidate("https://m.bilibili.com/video/av123")
                .unwrap()
                .platform,
            "bilibili"
        );
    }
}
