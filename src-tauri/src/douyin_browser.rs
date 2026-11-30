//! Ephemeral public-video page capture. Raw responses never become task metadata.
use anyhow::{bail, Result};
use serde_json::Value;
use std::{future::Future, pin::Pin, sync::Arc};
use tokio::sync::watch;

#[derive(Clone)]
pub struct Request {
    pub video_id: String,
    pub proxy: Option<String>,
    pub cancel: watch::Receiver<bool>,
}
pub struct Capture {
    pub detail: Value,
    pub user_agent: String,
}
pub type Reader =
    Arc<dyn Fn(Request) -> Pin<Box<dyn Future<Output = Result<Capture>> + Send>> + Send + Sync>;

/// A selected video takes precedence over the author page containing its modal.
pub fn video_id(url: &url::Url) -> Option<String> {
    if !matches!(url.scheme(), "https" | "http")
        || !matches!(
            url.host_str(),
            Some("douyin.com" | "www.douyin.com" | "iesdouyin.com" | "www.iesdouyin.com")
        )
        || !url.username().is_empty()
        || url.password().is_some()
        || url.port().is_some()
    {
        return None;
    }
    let digits =
        |id: &str| !id.is_empty() && id.len() <= 30 && id.bytes().all(|byte| byte.is_ascii_digit());
    let path = url.path().trim_end_matches('/');
    for prefix in ["/video/", "/share/video/"] {
        if let Some(id) = path.strip_prefix(prefix).filter(|id| digits(id)) {
            return Some(id.into());
        }
    }
    if path.starts_with("/note/") {
        return None;
    }
    url.query_pairs()
        .find(|(key, _)| key == "modal_id")
        .and_then(|(_, id)| digits(&id).then(|| id.into_owned()))
}

/// A public page can transiently reject its own signed request. Reopen only
/// that bounded failure; authentication, browser and malformed-data errors stop.
pub async fn read(reader: &Reader, request: Request) -> Result<Capture> {
    let mut attempt = 0;
    loop {
        if *request.cancel.borrow() {
            bail!("CANCELED");
        }
        attempt += 1;
        match reader(request.clone()).await {
            Err(error) if error.to_string() == "RISK_CONTROL" && attempt < 3 => {
                eprintln!("douyin_public_page attempt={attempt} event=retry reason=RISK_CONTROL");
            }
            result => return result,
        }
    }
}

pub fn anonymous(profiles: &Value) -> bool {
    let profile = &profiles["douyin"];
    profile["cookie"].as_str().unwrap_or("").is_empty() && profile["login_session"] != true
}

impl Capture {
    pub fn validate(&self, video_id: &str) -> Result<()> {
        if self.detail["aweme_id"].as_str() != Some(video_id)
            || !self.detail["video"].is_object()
            || self.detail["images"]
                .as_array()
                .is_some_and(|images| !images.is_empty())
        {
            bail!("UPSTREAM_CHANGED");
        }
        if self.user_agent.is_empty()
            || self.user_agent.len() > 1024
            || self.user_agent.contains(['\r', '\n'])
            || serde_json::to_vec(&self.detail)?.len() > 700_000
        {
            bail!("INVALID_ENGINE_RESULT");
        }
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use std::sync::atomic::{AtomicUsize, Ordering};

    fn request() -> Request {
        Request {
            video_id: "123".into(),
            proxy: None,
            cancel: watch::channel(false).1,
        }
    }

    #[tokio::test]
    async fn transient_page_failure_reopens_and_returns_the_matching_capture() {
        let calls = Arc::new(AtomicUsize::new(0));
        let count = calls.clone();
        let reader: Reader = Arc::new(move |request| {
            let attempt = count.fetch_add(1, Ordering::SeqCst);
            Box::pin(async move {
                if attempt < 2 {
                    bail!("RISK_CONTROL");
                }
                Ok(Capture {
                    detail: json!({"aweme_id":request.video_id,"video":{}}),
                    user_agent: "fixture".into(),
                })
            })
        });
        let capture = read(&reader, request()).await.unwrap();
        capture.validate("123").unwrap();
        assert_eq!(calls.load(Ordering::SeqCst), 3);
    }

    #[tokio::test]
    async fn persistent_rejection_is_bounded_and_other_errors_are_not_retried() {
        for (error, expected) in [
            ("RISK_CONTROL", 3),
            ("BROWSER_UNAVAILABLE", 1),
            ("INVALID_ENGINE_RESULT", 1),
            ("NOT_FOUND", 1),
            ("UNSUPPORTED_CONTENT", 1),
            ("DOUYIN_ALBUM_AUTH_REQUIRED", 1),
            ("CANCELED", 1),
        ] {
            let calls = Arc::new(AtomicUsize::new(0));
            let count = calls.clone();
            let reader: Reader = Arc::new(move |_| {
                count.fetch_add(1, Ordering::SeqCst);
                Box::pin(async move { bail!(error) })
            });
            assert_eq!(
                read(&reader, request()).await.err().unwrap().to_string(),
                error
            );
            assert_eq!(calls.load(Ordering::SeqCst), expected);
        }
    }

    #[tokio::test]
    async fn cancellation_before_or_between_attempts_never_opens_another_page() {
        for already_canceled in [false, true] {
            let (cancel, receiver) = watch::channel(already_canceled);
            let calls = Arc::new(AtomicUsize::new(0));
            let count = calls.clone();
            let reader: Reader = Arc::new(move |_| {
                count.fetch_add(1, Ordering::SeqCst);
                cancel.send_replace(true);
                Box::pin(async { bail!("RISK_CONTROL") })
            });
            let request = Request {
                cancel: receiver,
                ..request()
            };
            assert_eq!(
                read(&reader, request).await.err().unwrap().to_string(),
                "CANCELED"
            );
            assert_eq!(calls.load(Ordering::SeqCst), usize::from(!already_canceled));
        }
    }
    #[test]
    fn only_effective_anonymous_auth_uses_browser() {
        assert!(anonymous(&json!({})));
        assert!(anonymous(
            &json!({"douyin":{"cookie":"","login_session":false}})
        ));
        assert!(!anonymous(&json!({"douyin":{"cookie":"UIFID=fixture"}})));
        assert!(!anonymous(&json!({"douyin":{"login_session":true}})));
    }
    #[test]
    fn rejects_other_video_album_and_invalid_ua() {
        let mut capture = Capture {
            detail: json!({"aweme_id":"123","video":{}}),
            user_agent: "fixture".into(),
        };
        assert!(capture.validate("123").is_ok());
        assert!(capture.validate("456").is_err());
        capture.detail["images"] = json!([{}]);
        assert!(capture.validate("123").is_err());
        capture.detail["images"] = Value::Null;
        capture.user_agent = "bad\nua".into();
        assert!(capture.validate("123").is_err());
    }
    #[test]
    fn selected_video_aliases_preserve_album_author_and_host_boundaries() {
        for raw in [
            "https://www.iesdouyin.com/share/video/123456/?region=CN",
            "https://www.douyin.com/jingxuan?modal_id=123456",
            "https://www.douyin.com/user/fixture?modal_id=123456",
        ] {
            assert_eq!(video_id(&raw.parse().unwrap()).as_deref(), Some("123456"));
        }
        for raw in [
            "https://live.douyin.com/123456?modal_id=123456",
            "https://www.douyin.com/note/123?modal_id=123456",
            "https://www.douyin.com/user/fixture",
            "https://www.iesdouyin.com.evil.test/share/video/123456",
            "https://user:secret@www.douyin.com/video/123456",
            "https://www.douyin.com:444/video/123456",
        ] {
            assert!(video_id(&raw.parse().unwrap()).is_none(), "{raw}");
        }
        assert_eq!(
            video_id(
                &"https://www.douyin.com/video/456?modal_id=123"
                    .parse()
                    .unwrap()
            )
            .as_deref(),
            Some("456")
        );
    }
}
