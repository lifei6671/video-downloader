//! UI-thread WebView2 cookie operations with asynchronous completion.

use std::{cell::RefCell, rc::Rc, sync::Arc, time::Duration};

use tauri::{webview::Cookie, WebviewWindow};
use tokio::sync::oneshot;
use webview2_com::{
    take_pwstr, GetCookiesCompletedHandler,
    Microsoft::Web::WebView2::Win32::{
        ICoreWebView2Cookie, ICoreWebView2CookieList, ICoreWebView2CookieManager, ICoreWebView2_2,
    },
};
use windows::core::{Interface, PCWSTR, PWSTR};

use super::{should_clear_cookie, Site};

const COOKIE_ERROR: &str = "PLATFORM_COOKIE_READ_FAILED";
// A destroyed WebView may never invoke a pending native callback.
const COOKIE_TIMEOUT: Duration = Duration::from_secs(10);

type NativeResult<T> = windows::core::Result<T>;

/// Start on the owning UI thread, return immediately, then await only the callback.
async fn query<T: Send + 'static>(
    window: &WebviewWindow,
    url: Option<tauri::Url>,
    process: impl FnOnce(&ICoreWebView2CookieManager, Option<ICoreWebView2CookieList>) -> NativeResult<T>
        + Send
        + 'static,
) -> Result<T, &'static str> {
    let (sender, receiver) = oneshot::channel();
    window
        .with_webview(move |webview| {
            // SAFETY: with_webview runs on the controller's STA thread. All COM
            // handles and properties stay on that thread, including the callback.
            let manager = unsafe {
                webview
                    .controller()
                    .CoreWebView2()
                    .and_then(|view| view.cast::<ICoreWebView2_2>())
                    .and_then(|view| view.CookieManager())
            };
            let manager = match manager {
                Ok(manager) => manager,
                Err(_) => {
                    let _ = sender.send(Err(COOKIE_ERROR));
                    return;
                }
            };
            let completion = Rc::new(RefCell::new(Some((sender, process))));
            let callback_completion = completion.clone();
            let callback_manager = manager.clone();
            let callback = GetCookiesCompletedHandler::create(Box::new(move |status, list| {
                let complete = callback_completion.borrow_mut().take();
                if let Some((sender, process)) = complete {
                    if !sender.is_closed() {
                        let result = status.and_then(|_| process(&callback_manager, list));
                        let _ = sender.send(result.map_err(|_| COOKIE_ERROR));
                    }
                }
                Ok(())
            }));
            let uri = url.map(|url| windows::core::HSTRING::from(url.as_str()));
            let uri = uri
                .as_ref()
                .map_or(PCWSTR::null(), |uri| PCWSTR(uri.as_ptr()));
            // SAFETY: URI remains valid for the call; WebView2 retains the COM
            // callback. It is never synchronously waited on by this UI thread.
            if unsafe { manager.GetCookies(uri, &callback) }.is_err() {
                if let Some((sender, _)) = completion.borrow_mut().take() {
                    let _ = sender.send(Err(COOKIE_ERROR));
                }
            }
        })
        .map_err(|_| COOKIE_ERROR)?;
    tokio::time::timeout(COOKIE_TIMEOUT, receiver)
        .await
        .map_err(|_| COOKIE_ERROR)?
        .map_err(|_| COOKIE_ERROR)?
}

fn text(get: impl FnOnce(*mut PWSTR) -> NativeResult<()>) -> NativeResult<String> {
    let mut value = PWSTR::null();
    get(&mut value)?;
    // The successful COM getter transfers its allocated string to take_pwstr.
    Ok(take_pwstr(value))
}

fn scope(raw: &ICoreWebView2Cookie) -> NativeResult<Cookie<'static>> {
    // SAFETY: native cookies are accessed only within their owning STA callback.
    let (name, domain) = unsafe { (text(|out| raw.Name(out))?, text(|out| raw.Domain(out))?) };
    let mut cookie = Cookie::new(name, String::new());
    cookie.set_domain(domain);
    Ok(cookie)
}

fn convert(raw: &ICoreWebView2Cookie) -> NativeResult<Cookie<'static>> {
    let mut cookie = scope(raw)?;
    let mut secure = windows::core::BOOL::default();
    let mut http_only = windows::core::BOOL::default();
    let mut session = windows::core::BOOL::default();
    let mut expires = 0.0;
    // SAFETY: this function is called only by the UI-thread GetCookies callback.
    unsafe {
        cookie.set_value(text(|out| raw.Value(out))?);
        cookie.set_path(text(|out| raw.Path(out))?);
        raw.IsSecure(&mut secure)?;
        raw.IsHttpOnly(&mut http_only)?;
        raw.IsSession(&mut session)?;
        raw.Expires(&mut expires)?;
    }
    cookie.set_secure(secure.as_bool());
    cookie.set_http_only(http_only.as_bool());
    if !session.as_bool() {
        let time =
            tauri::webview::cookie::time::OffsetDateTime::from_unix_timestamp(expires as i64)
                .map_err(|_| {
                    windows::core::Error::from(windows::Win32::Foundation::E_INVALIDARG)
                })?;
        cookie.set_expires(time);
    }
    Ok(cookie)
}

pub(super) async fn cookies(
    window: &WebviewWindow,
    url: Option<tauri::Url>,
) -> Result<Vec<Cookie<'static>>, &'static str> {
    query(window, url, |_, list| {
        let Some(list) = list else {
            return Ok(Vec::new());
        };
        let mut count = 0;
        // SAFETY: list and each cookie are used only on their owning STA thread.
        unsafe {
            list.Count(&mut count)?;
            (0..count)
                .map(|index| convert(&list.GetValueAtIndex(index)?))
                .collect()
        }
    })
    .await
}

pub(super) async fn clear(
    window: &WebviewWindow,
    site: Arc<Site>,
    auth_only: bool,
) -> Result<(), &'static str> {
    let clearing = async {
        let delete_site = site.clone();
        query(window, None, move |manager, list| {
            let Some(list) = list else {
                return Ok(());
            };
            let mut count = 0;
            // SAFETY: COM objects remain on the owning STA thread. Snapshot the
            // selected original objects before modifying the native cookie store.
            unsafe {
                list.Count(&mut count)?;
                let mut targets = Vec::new();
                for index in 0..count {
                    let raw = list.GetValueAtIndex(index)?;
                    if should_clear_cookie(&delete_site, &scope(&raw)?, auth_only) {
                        targets.push(raw);
                    }
                }
                for raw in targets {
                    manager.DeleteCookie(&raw)?;
                }
            }
            Ok(())
        })
        .await?;
        // DeleteCookie queues changes to the browser's cookie service. Read back
        // metadata until those deletions are visible before reporting success.
        loop {
            let verify_site = site.clone();
            let remaining = query(window, None, move |_, list| {
                let Some(list) = list else {
                    return Ok(false);
                };
                let mut count = 0;
                // SAFETY: the callback reads only native names/domains on its STA.
                unsafe {
                    list.Count(&mut count)?;
                    for index in 0..count {
                        if should_clear_cookie(
                            &verify_site,
                            &scope(&list.GetValueAtIndex(index)?)?,
                            auth_only,
                        ) {
                            return Ok(true);
                        }
                    }
                }
                Ok(false)
            })
            .await?;
            if !remaining {
                return Ok(());
            }
            tokio::time::sleep(Duration::from_millis(50)).await;
        }
    };
    tokio::time::timeout(COOKIE_TIMEOUT, clearing)
        .await
        .map_err(|_| COOKIE_ERROR)?
}

#[cfg(test)]
mod tests {
    use super::*;
    use anyhow::{ensure, Context};
    use std::{collections::BTreeSet, path::Path};
    use tauri::{Manager, WebviewUrl, WebviewWindowBuilder};
    use windows::core::HSTRING;

    type Keys = BTreeSet<(String, String, String)>;

    async fn keys(window: &WebviewWindow) -> anyhow::Result<Keys> {
        query(window, None, |_, list| {
            let mut out = Keys::new();
            if let Some(list) = list {
                let mut count = 0;
                // SAFETY: the query closure runs on the native STA thread.
                unsafe {
                    list.Count(&mut count)?;
                    for index in 0..count {
                        let raw = list.GetValueAtIndex(index)?;
                        out.insert((
                            text(|out| raw.Name(out))?,
                            text(|out| raw.Domain(out))?,
                            text(|out| raw.Path(out))?,
                        ));
                    }
                }
            }
            Ok(out)
        })
        .await
        .map_err(anyhow::Error::msg)
    }

    async fn seed(
        window: &WebviewWindow,
        entries: &'static [(&str, &str, &str)],
    ) -> anyhow::Result<()> {
        query(window, None, move |manager, _| {
            for (name, domain, path) in entries {
                // SAFETY: all synthetic cookies are created and inserted on the
                // owning UI thread, in a fresh test-only profile.
                unsafe {
                    let raw = manager.CreateCookie(
                        &HSTRING::from(*name),
                        &HSTRING::from("synthetic"),
                        &HSTRING::from(*domain),
                        &HSTRING::from(*path),
                    )?;
                    raw.SetIsSecure(true)?;
                    raw.SetIsHttpOnly(true)?;
                    raw.SetExpires((chrono::Utc::now().timestamp() + 3600) as f64)?;
                    manager.AddOrUpdateCookie(&raw)?;
                }
            }
            Ok(())
        })
        .await
        .map_err(anyhow::Error::msg)
    }

    fn hidden_window(
        app: &tauri::AppHandle,
        label: &str,
        directory: &Path,
    ) -> tauri::Result<WebviewWindow> {
        WebviewWindowBuilder::new(
            app,
            label,
            WebviewUrl::External("about:blank".parse().unwrap()),
        )
        .visible(false)
        .data_directory(directory.to_owned())
        .on_navigation(|url| url.as_str() == "about:blank")
        .build()
    }

    async fn exercise(
        window: WebviewWindow,
        other: WebviewWindow,
        directory: std::path::PathBuf,
    ) -> anyhow::Result<()> {
        const YOUTUBE: &[(&str, &str, &str)] = &[
            ("SAPISID", ".youtube.com", "/"),
            ("SAPISID", "youtube.com", "/"),
            ("SAPISID", "www.youtube.com", "/nested"),
            ("PREF", ".youtube.com", "/"),
            ("SID", ".google.com", "/"),
            ("SID", "google.com", "/"),
            ("SID", "accounts.google.com", "/nested"),
            ("consent", "consent.youtube.com", "/"),
            ("SESSDATA", ".bilibili.com", "/"),
            ("other", ".notgoogle.com", "/"),
            ("other", ".google.com.evil.test", "/"),
        ];
        seed(&window, YOUTUBE).await?;
        seed(&other, &[("SAPISID", ".youtube.com", "/")]).await?;
        let before = keys(&window).await?;
        ensure!(
            before.contains(&("SAPISID".into(), ".youtube.com".into(), "/".into())),
            "native parent-domain fixture missing"
        );
        ensure!(
            before.contains(&("SAPISID".into(), "youtube.com".into(), "/".into())),
            "native host-only fixture missing"
        );
        let other_before = keys(&other).await?;
        let exported = cookies(&window, Some("https://www.youtube.com/".parse()?))
            .await
            .map_err(anyhow::Error::msg)?;
        let marker = exported
            .iter()
            .find(|cookie| cookie.name() == "SAPISID")
            .context("marker not read")?;
        ensure!(
            marker.secure() == Some(true) && marker.http_only() == Some(true),
            "native flags lost"
        );
        ensure!(
            marker
                .expires_datetime()
                .is_some_and(|expires| expires.unix_timestamp() > chrono::Utc::now().timestamp()),
            "native expiry lost"
        );
        ensure!(
            super::super::session_header(
                &super::super::site("youtube").unwrap(),
                &exported,
                &"https://www.youtube.com/".parse()?,
                chrono::Utc::now().timestamp()
            )
            .is_some(),
            "login session not recognized"
        );
        ensure!(
            !exported
                .iter()
                .any(|cookie| cookie.name() == "SID" || cookie.name() == "SESSDATA"),
            "foreign-domain Cookie exported"
        );
        // Establish the old adapter's behavior without requiring future SDKs to
        // retain the bug. Native deletion below must succeed in either case.
        window.delete_cookie(marker.clone())?;
        let old_parent_remains =
            keys(&window)
                .await?
                .contains(&("SAPISID".into(), ".youtube.com".into(), "/".into()));
        eprintln!("Synthetic native test: parent cookie remains after old adapter deletion = {old_parent_remains}");
        super::super::remove_site_cookies(
            &window,
            Arc::new(super::super::site("youtube").unwrap()),
            false,
        )
        .await
        .map_err(anyhow::Error::msg)?;
        let expected: Keys = [
            ("SESSDATA".into(), ".bilibili.com".into(), "/".into()),
            ("other".into(), ".notgoogle.com".into(), "/".into()),
            ("other".into(), ".google.com.evil.test".into(), "/".into()),
        ]
        .into();
        let actual = keys(&window).await?;
        ensure!(
            actual == expected,
            "synthetic YouTube clear key mismatch: actual={actual:?}, expected={expected:?}"
        );
        ensure!(
            keys(&other).await? == other_before,
            "another profile was modified"
        );
        super::super::remove_site_cookies(
            &window,
            Arc::new(super::super::site("youtube").unwrap()),
            false,
        )
        .await
        .map_err(anyhow::Error::msg)?;
        ensure!(
            keys(&window).await? == expected,
            "repeated clear changed unrelated cookies"
        );
        seed(
            &window,
            &[
                ("SESSDATA", "bilibili.com", "/nested"),
                ("SESSDATA", "passport.bilibili.com", "/"),
                ("buvid3", ".bilibili.com", "/"),
            ],
        )
        .await?;
        super::super::remove_site_cookies(
            &window,
            Arc::new(super::super::site("bilibili").unwrap()),
            true,
        )
        .await
        .map_err(anyhow::Error::msg)?;
        let bili = keys(&window).await?;
        ensure!(
            !bili.iter().any(|(name, _, _)| name == "SESSDATA"),
            "authentication marker survived relogin clear"
        );
        ensure!(
            bili.contains(&("buvid3".into(), ".bilibili.com".into(), "/".into())),
            "device cookie was removed by auth-only clear"
        );
        ensure!(
            keys(&other).await? == other_before,
            "other profile changed during relogin clear"
        );
        // Reopen the same synthetic directory: native deletion must persist.
        let app = window.app_handle().clone();
        window.destroy()?;
        ensure!(
            cookies(&window, None).await.is_err(),
            "destroyed window read falsely succeeded"
        );
        ensure!(
            clear(
                &window,
                Arc::new(super::super::site("youtube").unwrap()),
                false
            )
            .await
            .is_err(),
            "destroyed window clear falsely succeeded"
        );
        let (sender, receiver) = oneshot::channel();
        let app_for_window = app.clone();
        app.run_on_main_thread(move || {
            let _ = sender.send(hidden_window(
                &app_for_window,
                "cookie-restored",
                &directory,
            ));
        })?;
        let restored = receiver.await??;
        let restored_keys = keys(&restored).await?;
        ensure!(
            restored_keys == bili,
            "synthetic reopen key mismatch: actual={restored_keys:?}, expected={bili:?}"
        );
        ensure!(
            keys(&other).await? == other_before,
            "other profile changed after reopening"
        );
        super::super::remove_site_cookies(
            &restored,
            Arc::new(super::super::site("bilibili").unwrap()),
            false,
        )
        .await
        .map_err(anyhow::Error::msg)?;
        ensure!(
            !keys(&restored)
                .await?
                .iter()
                .any(|(_, domain, _)| domain.ends_with("bilibili.com")),
            "full clear preserved device cookies"
        );
        ensure!(
            keys(&other).await? == other_before,
            "full clear modified other profile"
        );
        restored.destroy()?;
        other.destroy()?;
        Ok(())
    }

    #[test]
    #[ignore = "Requires Windows WebView2; uses only fresh synthetic browser profiles"]
    fn native_cookie_cleanup_preserves_scope_and_survives_reopen() {
        let profiles = tempfile::tempdir().expect("create isolated native test profiles");
        let root = profiles.path().to_owned();
        let (sender, receiver) = std::sync::mpsc::channel();
        let app = tauri::Builder::default()
            .any_thread()
            .setup(move |app| {
                let directory = root.join("target");
                let other_directory = root.join("other");
                std::fs::create_dir_all(&directory)?;
                std::fs::create_dir_all(&other_directory)?;
                let window = hidden_window(app.handle(), "cookie-target", &directory)?;
                let other = hidden_window(app.handle(), "cookie-other", &other_directory)?;
                let handle = app.handle().clone();
                tauri::async_runtime::spawn(async move {
                    let job = tauri::async_runtime::spawn(exercise(window, other, directory));
                    let result = tokio::time::timeout(Duration::from_secs(45), job)
                        .await
                        .map_err(|_| "native cookie regression timed out".to_owned())
                        .and_then(|result| result.map_err(|error| error.to_string()))
                        .and_then(|result| result.map_err(|error| error.to_string()));
                    let _ = sender.send(result);
                    handle.exit(0);
                });
                Ok(())
            })
            .build(tauri::generate_context!())
            .expect("build isolated native test app");
        app.run_return(|_, event| {
            if let tauri::RunEvent::ExitRequested {
                code: None, api, ..
            } = event
            {
                api.prevent_exit();
            }
        });
        receiver
            .recv_timeout(Duration::from_secs(5))
            .expect("native result delivered")
            .expect("native Cookie cleanup, isolation and reopen regression");
    }
}
