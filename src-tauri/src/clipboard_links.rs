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
    let platform = match host {
        _ if crate::douyin_browser::video_id(&url).is_some() => "douyin",
        "v.douyin.com" => "douyin",
        "douyin.com" | "www.douyin.com"
            if path.starts_with("/video/")
                || path.starts_with("/note/")
                || path.starts_with("/user/") =>
        {
            "douyin"
        }
        "xiaohongshu.com" | "www.xiaohongshu.com"
            if path.starts_with("/explore/") || path.starts_with("/discovery/item/") =>
        {
            "xiaohongshu"
        }
        "xhslink.com" | "www.xhslink.com" | "xhslink.cn" | "www.xhslink.cn" => "xiaohongshu",
        "youtube.com" | "www.youtube.com" | "m.youtube.com"
            if path == "/watch" && url.query_pairs().any(|(k, v)| k == "v" && v.len() == 11)
                || path.starts_with("/shorts/")
                || path.starts_with("/embed/") =>
        {
            "youtube"
        }
        "youtu.be" if path.trim_matches('/').len() == 11 => "youtube",
        "tiktok.com" | "www.tiktok.com" if path.contains("/video/") || path.contains("/photo/") => {
            "tiktok"
        }
        "vm.tiktok.com" | "vt.tiktok.com" => "tiktok",
        "bilibili.com" | "www.bilibili.com" | "m.bilibili.com"
            if path.starts_with("/video/BV") || path.starts_with("/video/av") =>
        {
            "bilibili"
        }
        "b23.tv" => "bilibili",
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
