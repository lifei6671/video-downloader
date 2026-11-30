//! Native anonymous Douyin page reader. This WebView has no Tauri capability.
use anyhow::{bail, Context, Result};
use base64::{engine::general_purpose::STANDARD, Engine};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{sync::Arc, time::Duration};
use tauri::{webview::NewWindowResponse, Manager, WebviewUrl, WebviewWindow, WebviewWindowBuilder};
use tokio::sync::{mpsc, Mutex};
use yingqu_core::douyin_browser::{Capture, Reader, Request};

pub fn reader(app: tauri::AppHandle) -> Reader {
    let lock = Arc::new(Mutex::new(()));
    Arc::new(move |request| {
        let app = app.clone();
        let lock = lock.clone();
        Box::pin(async move {
            let mut cancel = request.cancel.clone();
            if *cancel.borrow() {
                bail!("CANCELED");
            }
            let _lease = tokio::select! {
                lease = lock.lock() => lease,
                _ = cancel.wait_for(|value| *value) => bail!("CANCELED"),
            };
            capture(&app, request).await
        })
    })
}

struct HiddenPage(WebviewWindow);
impl Drop for HiddenPage {
    fn drop(&mut self) {
        // Queue destruction on the UI thread, including on cancellation. Each request
        // has a unique label because native destruction completes asynchronously.
        // Retain the visitor profile; never delete a live WebView2 data directory.
        let _ = self.0.destroy();
    }
}

fn report(url: &url::Url, video_id: &str) -> Result<Option<Capture>> {
    if url.host_str() != Some("yingqu-public-page.invalid") {
        return Ok(None);
    }
    if url.query().is_none() && url.fragment().is_none() {
        match url.path() {
            "/blocked" => {
                eprintln!("douyin_public_page event=blocked");
                bail!("RISK_CONTROL");
            }
            "/unavailable" => bail!("NOT_FOUND"),
            "/unsupported" => bail!("UNSUPPORTED_CONTENT"),
            "/album" => bail!("DOUYIN_ALBUM_AUTH_REQUIRED"),
            _ => {}
        }
    }
    let encoded = url.fragment().context("INVALID_ENGINE_RESULT")?;
    if url.path() != "/detail" || encoded.len() > 950_000 {
        bail!("INVALID_ENGINE_RESULT");
    }
    let bytes = STANDARD.decode(encoded).context("INVALID_ENGINE_RESULT")?;
    let value: Value = serde_json::from_slice(&bytes).context("INVALID_ENGINE_RESULT")?;
    let result = Capture {
        detail: value["detail"].clone(),
        user_agent: value["user_agent"]
            .as_str()
            .context("INVALID_ENGINE_RESULT")?
            .into(),
    };
    result.validate(video_id)?;
    Ok(Some(result))
}

async fn capture(app: &tauri::AppHandle, request: Request) -> Result<Capture> {
    let Request {
        video_id,
        proxy,
        mut cancel,
    } = request;
    if video_id.is_empty() || !video_id.bytes().all(|byte| byte.is_ascii_digit()) {
        bail!("UNSUPPORTED_CONTENT");
    }
    let proxy_url = proxy
        .as_deref()
        .map(url::Url::parse)
        .transpose()
        .context("CONFIG_INVALID")?;
    if proxy_url.as_ref().is_some_and(|url| {
        !matches!(url.scheme(), "http" | "socks5")
            || !url.username().is_empty()
            || url.password().is_some()
    }) {
        // Wry omits proxy credentials. Do not silently change the configured network route.
        bail!("BROWSER_PROXY_UNSUPPORTED");
    }
    let route = format!("{:x}", Sha256::digest(proxy.as_deref().unwrap_or("direct")));
    let directory = app
        .path()
        .app_local_data_dir()?
        .join("platform-browser")
        .join("douyin-public")
        .join(&route[..16]);
    std::fs::create_dir_all(&directory).context("IO_ERROR")?;
    let (sender, mut receiver) = mpsc::channel(1);
    let expected = video_id.clone();
    let script = include_str!("douyin-page.js")
        .replace("__YINGQU_VIDEO_ID__", &serde_json::to_string(&video_id)?);
    let label = format!("douyin-public-{}", uuid::Uuid::new_v4());
    let builder =
        WebviewWindowBuilder::new(app, label, WebviewUrl::External("about:blank".parse()?))
            .title("公开视频解析")
            .inner_size(1280.0, 800.0)
            .visible(false)
            .focused(false)
            .skip_taskbar(true)
            .devtools(false)
            .data_directory(directory)
            .initialization_script(script)
            .background_throttling(tauri::utils::config::BackgroundThrottlingPolicy::Disabled)
            .on_navigation(move |url| {
                match report(url, &expected) {
                    Ok(Some(capture)) => {
                        let _ = sender.try_send(Ok(capture));
                        return false;
                    }
                    Err(error) => {
                        let code = match error.to_string().as_str() {
                            "RISK_CONTROL" => "RISK_CONTROL",
                            "NOT_FOUND" => "NOT_FOUND",
                            "UNSUPPORTED_CONTENT" => "UNSUPPORTED_CONTENT",
                            "DOUYIN_ALBUM_AUTH_REQUIRED" => "DOUYIN_ALBUM_AUTH_REQUIRED",
                            _ => "INVALID_ENGINE_RESULT",
                        };
                        let _ = sender.try_send(Err(anyhow::anyhow!(code)));
                        return false;
                    }
                    Ok(None) => {}
                }
                url.as_str() == "about:blank"
                    || url.scheme() == "https"
                        && matches!(url.host_str(), Some("www.douyin.com" | "douyin.com"))
            })
            .on_new_window(|_, _| NewWindowResponse::Deny);
    #[cfg(windows)]
    let builder = builder.additional_browser_args(if proxy_url.is_none() {
        "--no-proxy-server --autoplay-policy=user-gesture-required"
    } else {
        "--autoplay-policy=user-gesture-required"
    });
    #[cfg(target_os = "macos")]
    let builder = builder.incognito(true);
    let builder = if let Some(proxy) = proxy_url {
        builder.proxy_url(proxy)
    } else {
        builder
    };
    let page = HiddenPage(builder.build().context("BROWSER_UNAVAILABLE")?);
    #[cfg(windows)]
    page.0
        .with_webview(|webview| {
            use webview2_com::Microsoft::Web::WebView2::Win32::ICoreWebView2_8;
            use windows::core::Interface;
            // SAFETY: the controller and COM interface remain on the owning STA thread.
            unsafe {
                if let Ok(view) = webview
                    .controller()
                    .CoreWebView2()
                    .and_then(|view| view.cast::<ICoreWebView2_8>())
                {
                    let _ = view.SetIsMuted(true);
                }
            }
        })
        .context("BROWSER_UNAVAILABLE")?;
    if *cancel.borrow() {
        bail!("CANCELED");
    }
    page.0
        .navigate(format!("https://www.douyin.com/video/{video_id}").parse()?)
        .context("BROWSER_UNAVAILABLE")?;
    tokio::select! {
        result = receiver.recv() => result.context("BROWSER_UNAVAILABLE")?,
        _ = cancel.wait_for(|value| *value) => Err(anyhow::anyhow!("CANCELED")),
        _ = tokio::time::sleep(Duration::from_secs(25)) => {
            eprintln!("douyin_public_page event=timeout");
            Err(anyhow::anyhow!("RISK_CONTROL"))
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn report_distinguishes_bounded_page_rejection_from_bad_bridge_data() {
        let blocked = "https://yingqu-public-page.invalid/blocked"
            .parse()
            .unwrap();
        assert_eq!(
            report(&blocked, "123").err().unwrap().to_string(),
            "RISK_CONTROL"
        );
        for address in [
            "https://yingqu-public-page.invalid/blocked?x=1",
            "https://yingqu-public-page.invalid/blocked#data",
        ] {
            let error = report(&address.parse().unwrap(), "123").err().unwrap();
            assert_ne!(error.to_string(), "RISK_CONTROL");
        }
        assert!(
            report(&"https://www.douyin.com/video/123".parse().unwrap(), "123")
                .unwrap()
                .is_none()
        );
        let body =
            serde_json::json!({"detail":{"aweme_id":"123","video":{}},"user_agent":"fixture"});
        let encoded = STANDARD.encode(serde_json::to_vec(&body).unwrap());
        let address = format!("https://yingqu-public-page.invalid/detail#{encoded}")
            .parse()
            .unwrap();
        assert!(report(&address, "123").unwrap().is_some());
        assert!(report(&address, "456").is_err());
        for (path, code) in [
            ("unavailable", "NOT_FOUND"),
            ("unsupported", "UNSUPPORTED_CONTENT"),
            ("album", "DOUYIN_ALBUM_AUTH_REQUIRED"),
        ] {
            let url = format!("https://yingqu-public-page.invalid/{path}")
                .parse()
                .unwrap();
            assert_eq!(report(&url, "123").err().unwrap().to_string(), code);
            let malformed = format!("https://yingqu-public-page.invalid/{path}?reason=untrusted")
                .parse()
                .unwrap();
            assert_ne!(report(&malformed, "123").err().unwrap().to_string(), code);
        }
    }
}
