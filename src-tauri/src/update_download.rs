use crate::updates::{self, InstallerAsset, UpdateCheck};
use reqwest::Client;
use serde::Serialize;
use sha2::{Digest, Sha256};
use std::{
    collections::HashMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
    time::{Duration, Instant},
};
use tempfile::NamedTempFile;
use tokio::{
    io::{AsyncReadExt, AsyncWriteExt},
    sync::watch,
    task::JoinHandle,
};

#[derive(Clone, Debug, PartialEq, Serialize)]
#[serde(rename_all = "snake_case")]
pub enum Phase {
    Preparing,
    Downloading,
    Verifying,
    Canceling,
    Completed,
    Canceled,
    Failed,
}

#[derive(Clone, Debug, Serialize)]
pub struct DownloadStatus {
    pub id: String,
    pub revision: u64,
    pub release: UpdateCheck,
    pub phase: Phase,
    pub downloaded_bytes: u64,
    pub total_bytes: Option<u64>,
    pub filename: Option<String>,
    pub error: Option<String>,
}

struct Installer {
    id: String,
    path: PathBuf,
    size: u64,
    sha256: String,
}
struct Downloaded {
    file: NamedTempFile,
    filename: String,
    size: u64,
    sha256: String,
}
#[derive(Default)]
struct Inner {
    closing: bool,
    // Reminders and open dialogs may still display earlier verified releases.
    checked: HashMap<String, UpdateCheck>,
    status: Option<DownloadStatus>,
    cancel: Option<watch::Sender<bool>>,
    task: Option<JoinHandle<()>>,
    installer: Option<Installer>,
    revision: u64,
    automatic_task: Option<JoinHandle<()>>,
    available: Option<UpdateCheck>,
}

pub struct UpdateDownloads {
    directory: PathBuf,
    current: String,
    inner: Mutex<Inner>,
    emit: Box<dyn Fn(&DownloadStatus) + Send + Sync>,
    automatic_enabled: watch::Sender<bool>,
}

// Check immediately when enabled, then six hours after each completed attempt.
const AUTOMATIC_CHECK_INTERVAL: Duration = Duration::from_secs(6 * 60 * 60);

async fn poll_updates<F, Fut>(mut enabled: watch::Receiver<bool>, mut check: F)
where
    F: FnMut() -> Fut,
    Fut: std::future::Future<Output = ()>,
{
    loop {
        let active = *enabled.borrow_and_update();
        if active {
            tokio::select! {
                biased;
                changed = enabled.changed() => { if changed.is_err() { return; } continue; }
                () = check() => {}
            }
            tokio::select! {
                changed = enabled.changed() => { if changed.is_err() { return; } }
                () = tokio::time::sleep(AUTOMATIC_CHECK_INTERVAL) => {}
            }
        } else if enabled.changed().await.is_err() {
            return;
        }
    }
}

fn cached_installer_version(name: &str) -> Option<semver::Version> {
    uuid::Uuid::parse_str(name.get(..36)?).ok()?;
    let filename = name.get(36..)?.strip_prefix('-')?;
    updates::installer_filename_version(filename)
}

// Only completed installers named by this module are candidates. Read the full
// list before deleting, and never recurse into directories or follow symlinks.
fn cleanup_cache(directory: &Path, preferred: Option<&Path>) -> std::io::Result<Option<PathBuf>> {
    let entries = match std::fs::read_dir(directory) {
        Ok(entries) => entries,
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => return Ok(None),
        Err(error) => return Err(error),
    };
    let mut installers = Vec::new();
    for entry in entries {
        let entry = entry?;
        let Some(version) = entry
            .file_name()
            .to_str()
            .and_then(cached_installer_version)
        else {
            continue;
        };
        if !entry.file_type()?.is_file() {
            continue;
        }
        let modified = entry
            .metadata()?
            .modified()
            .unwrap_or(std::time::UNIX_EPOCH);
        installers.push((version, modified, entry.path()));
    }
    let retained = installers
        .iter()
        .max_by(|a, b| {
            a.0.cmp_precedence(&b.0)
                .then_with(|| {
                    (Some(a.2.as_path()) == preferred).cmp(&(Some(b.2.as_path()) == preferred))
                })
                .then_with(|| a.1.cmp(&b.1))
                .then_with(|| a.2.cmp(&b.2))
        })
        .map(|item| item.2.clone());
    for (_, _, path) in installers {
        if Some(&path) == retained.as_ref() {
            continue;
        }
        if let Err(error) = std::fs::remove_file(path) {
            // A running Windows installer may still hold a file. Keep it and
            // retry at the next cleanup; a verified download remains usable.
            eprintln!(
                "Unable to remove outdated update installer: {}",
                error.kind()
            );
        }
    }
    Ok(retained)
}

impl UpdateDownloads {
    pub fn new(
        directory: PathBuf,
        current: String,
        emit: impl Fn(&DownloadStatus) + Send + Sync + 'static,
    ) -> Arc<Self> {
        if let Err(error) = cleanup_cache(&directory, None) {
            eprintln!("Unable to inspect update cache: {}", error.kind());
        }
        Arc::new(Self {
            directory,
            current,
            inner: Mutex::new(Inner::default()),
            emit: Box::new(emit),
            automatic_enabled: watch::channel(false).0,
        })
    }

    pub fn start_automatic(
        self: &Arc<Self>,
        enabled: bool,
        emit: impl Fn(&UpdateCheck) + Send + Sync + 'static,
    ) {
        self.automatic_enabled.send_replace(enabled);
        let receiver = self.automatic_enabled.subscribe();
        let manager = self.clone();
        let mut inner = self.inner.lock().unwrap();
        if inner.closing || inner.automatic_task.is_some() {
            return;
        }
        inner.automatic_task = Some(tokio::spawn(async move {
            poll_updates(receiver, || async {
                match manager.check().await {
                    Ok(update) if update.has_update => {
                        manager.inner.lock().unwrap().available = Some(update.clone());
                        emit(&update);
                    }
                    Ok(_) => {}
                    Err(error) => eprintln!("Automatic update check failed: {error}"),
                }
            })
            .await;
        }));
    }

    pub fn set_automatic(&self, enabled: bool) {
        self.automatic_enabled.send_if_modified(|current| {
            if *current == enabled {
                return false;
            }
            *current = enabled;
            true
        });
    }

    pub fn available(&self) -> Option<UpdateCheck> {
        self.inner.lock().unwrap().available.clone()
    }

    pub async fn check(&self) -> Result<UpdateCheck, String> {
        if self.inner.lock().unwrap().closing {
            return Err("UPDATE_DOWNLOAD_SHUTTING_DOWN".into());
        }
        self.finish_check(updates::check(&self.current).await?)
    }

    fn finish_check(&self, checked: UpdateCheck) -> Result<UpdateCheck, String> {
        let mut inner = self.inner.lock().unwrap();
        if inner.closing {
            return Err("UPDATE_DOWNLOAD_SHUTTING_DOWN".into());
        }
        inner
            .checked
            .insert(checked.release_tag.clone(), checked.clone());
        Ok(checked)
    }

    pub fn status(&self) -> Option<DownloadStatus> {
        self.inner.lock().unwrap().status.clone()
    }

    pub fn start(self: &Arc<Self>, tag: &str) -> Result<DownloadStatus, String> {
        let mut inner = self.inner.lock().unwrap();
        if inner.closing {
            return Err("UPDATE_DOWNLOAD_SHUTTING_DOWN".into());
        }
        if inner.cancel.is_some() {
            return Err("UPDATE_DOWNLOAD_BUSY".into());
        }
        let checked = inner
            .checked
            .get(tag)
            .filter(|result| result.has_update)
            .ok_or("UPDATE_CHECK_REQUIRED")?
            .clone();
        if checked.installer.is_none() {
            return Err("UPDATE_NO_INSTALLER".into());
        }
        let (cancel, mut canceled) = watch::channel(false);
        inner.revision += 1;
        let status = DownloadStatus {
            id: uuid::Uuid::new_v4().to_string(),
            revision: inner.revision,
            filename: checked.installer.as_ref().map(|info| info.name.clone()),
            total_bytes: checked.installer.as_ref().map(|info| info.size),
            release: checked,
            phase: Phase::Preparing,
            downloaded_bytes: 0,
            error: None,
        };
        inner.status = Some(status.clone());
        inner.installer = None;
        inner.cancel = Some(cancel);
        let manager = self.clone();
        let operation = status.clone();
        inner.task = Some(tokio::spawn(async move {
            let result = tokio::select! {
                biased;
                _ = canceled.changed() => Err("UPDATE_DOWNLOAD_CANCELED".into()),
                result = manager.transfer(&operation) => result,
            };
            manager.finish(&operation.id, result);
        }));
        drop(inner);
        (self.emit)(&status);
        Ok(status)
    }

    pub fn cancel(&self, id: &str) -> Result<DownloadStatus, String> {
        let mut inner = self.inner.lock().unwrap();
        if !inner.status.as_ref().is_some_and(|status| status.id == id) {
            return Err("UPDATE_DOWNLOAD_NOT_FOUND".into());
        }
        if let Some(sender) = &inner.cancel {
            sender.send_replace(true);
            inner.revision += 1;
            let revision = inner.revision;
            let status = inner.status.as_mut().unwrap();
            status.revision = revision;
            status.phase = Phase::Canceling;
        }
        let status = inner.status.clone().unwrap();
        drop(inner);
        (self.emit)(&status);
        Ok(status)
    }

    fn progress(&self, id: &str, phase: Phase, downloaded: u64, asset: &InstallerAsset) {
        let mut inner = self.inner.lock().unwrap();
        if !inner
            .status
            .as_ref()
            .is_some_and(|status| status.id == id && status.phase != Phase::Canceling)
        {
            return;
        }
        inner.revision += 1;
        let revision = inner.revision;
        let status = inner.status.as_mut().unwrap();
        status.revision = revision;
        status.phase = phase;
        status.downloaded_bytes = downloaded;
        status.total_bytes = Some(asset.asset.size);
        status.filename = Some(asset.asset.name.clone());
        let status = status.clone();
        drop(inner);
        (self.emit)(&status);
    }

    async fn transfer(&self, status: &DownloadStatus) -> Result<Downloaded, String> {
        let asset = updates::installer_for_tag(&status.release.release_tag, &self.current).await?;
        self.download_asset(&status.id, &asset, &download_client(&self.current)?)
            .await
    }

    async fn download_asset(
        &self,
        id: &str,
        selected: &InstallerAsset,
        client: &Client,
    ) -> Result<Downloaded, String> {
        tokio::fs::create_dir_all(&self.directory)
            .await
            .map_err(|_| "IO_ERROR")?;
        let file = tempfile::Builder::new()
            .prefix(".update-")
            .suffix(".part")
            .tempfile_in(&self.directory)
            .map_err(|_| "IO_ERROR")?;
        let mut writer = tokio::fs::File::from_std(file.reopen().map_err(|_| "IO_ERROR")?);
        let mut response = client
            .get(&selected.asset.browser_download_url)
            .send()
            .await
            .map_err(download_error)?;
        if response.status() != reqwest::StatusCode::OK {
            return Err("UPDATE_DOWNLOAD_FAILED".into());
        }
        if response
            .content_length()
            .is_some_and(|length| length != selected.asset.size)
        {
            return Err("UPDATE_SIZE_MISMATCH".into());
        }
        self.progress(id, Phase::Downloading, 0, selected);
        let mut downloaded = 0u64;
        let mut hash = Sha256::new();
        let mut last = Instant::now();
        while let Some(chunk) = response.chunk().await.map_err(download_error)? {
            downloaded += chunk.len() as u64;
            if downloaded > selected.asset.size {
                return Err("UPDATE_SIZE_MISMATCH".into());
            }
            writer.write_all(&chunk).await.map_err(|_| "IO_ERROR")?;
            hash.update(&chunk);
            if last.elapsed() >= Duration::from_millis(100) || downloaded == selected.asset.size {
                self.progress(id, Phase::Downloading, downloaded, selected);
                last = Instant::now();
            }
        }
        self.progress(id, Phase::Verifying, downloaded, selected);
        if downloaded != selected.asset.size {
            return Err("UPDATE_SIZE_MISMATCH".into());
        }
        if format!("{:x}", hash.finalize()) != selected.sha256 {
            return Err("UPDATE_CHECKSUM_MISMATCH".into());
        }
        writer.flush().await.map_err(|_| "IO_ERROR")?;
        writer.sync_all().await.map_err(|_| "IO_ERROR")?;
        drop(writer);
        Ok(Downloaded {
            file,
            filename: selected.asset.name.clone(),
            size: downloaded,
            sha256: selected.sha256.clone(),
        })
    }

    fn finish(&self, id: &str, mut result: Result<Downloaded, String>) {
        let mut inner = self.inner.lock().unwrap();
        if !inner.status.as_ref().is_some_and(|status| status.id == id) {
            return;
        }
        if inner.cancel.as_ref().is_some_and(|sender| *sender.borrow()) {
            result = Err("UPDATE_DOWNLOAD_CANCELED".into());
        }
        let result = result.and_then(|download| {
            let path = self.directory.join(format!("{id}-{}", download.filename));
            download
                .file
                .persist_noclobber(&path)
                .map_err(|_| "IO_ERROR".to_string())?;
            match cleanup_cache(&self.directory, Some(&path)) {
                Ok(Some(retained)) if retained != path => {
                    return Err("UPDATE_NEWER_INSTALLER_CACHED".into());
                }
                Err(error) => eprintln!("Unable to inspect update cache: {}", error.kind()),
                _ => {}
            }
            Ok(Installer {
                id: id.to_owned(),
                path,
                size: download.size,
                sha256: download.sha256,
            })
        });
        inner.cancel = None;
        inner.revision += 1;
        let revision = inner.revision;
        let status = inner.status.as_mut().unwrap();
        status.revision = revision;
        match &result {
            Ok(installer) => {
                status.phase = Phase::Completed;
                status.downloaded_bytes = installer.size;
            }
            Err(error) if error == "UPDATE_DOWNLOAD_CANCELED" => {
                status.phase = Phase::Canceled;
            }
            Err(error) => {
                status.phase = Phase::Failed;
                status.error = Some(error.clone());
            }
        }
        inner.installer = result.ok();
        let status = inner.status.clone().unwrap();
        drop(inner);
        (self.emit)(&status);
    }

    pub async fn installer_path(&self, id: &str) -> Result<PathBuf, String> {
        let (path, size, sha256) = {
            let inner = self.inner.lock().unwrap();
            let installer = inner
                .installer
                .as_ref()
                .filter(|item| item.id == id)
                .ok_or("UPDATE_INSTALLER_NOT_READY")?;
            (
                installer.path.clone(),
                installer.size,
                installer.sha256.clone(),
            )
        };
        let metadata = tokio::fs::symlink_metadata(&path)
            .await
            .map_err(|_| "UPDATE_INSTALLER_MISSING")?;
        if !metadata.is_file() || metadata.len() != size {
            return Err("UPDATE_CHECKSUM_MISMATCH".into());
        }
        let mut file = tokio::fs::File::open(&path)
            .await
            .map_err(|_| "UPDATE_INSTALLER_MISSING")?;
        let mut hash = Sha256::new();
        let mut buffer = vec![0u8; 65536];
        loop {
            let count = file.read(&mut buffer).await.map_err(|_| "IO_ERROR")?;
            if count == 0 {
                break;
            }
            hash.update(&buffer[..count]);
        }
        if format!("{:x}", hash.finalize()) != sha256 {
            return Err("UPDATE_CHECKSUM_MISMATCH".into());
        }
        Ok(path)
    }

    pub async fn shutdown(&self) {
        let (task, automatic_task) = {
            let mut inner = self.inner.lock().unwrap();
            inner.closing = true;
            if let Some(cancel) = &inner.cancel {
                cancel.send_replace(true);
            }
            (inner.task.take(), inner.automatic_task.take())
        };
        if let Some(task) = automatic_task {
            task.abort();
            let _ = task.await;
        }
        if let Some(task) = task {
            let _ = task.await;
        }
    }
}

fn download_error(error: reqwest::Error) -> String {
    if error.is_timeout() {
        "UPDATE_DOWNLOAD_TIMEOUT".into()
    } else {
        "UPDATE_DOWNLOAD_FAILED".into()
    }
}

fn download_client(current: &str) -> Result<Client, String> {
    Client::builder()
        .user_agent(format!("Yingqu/{current}"))
        .connect_timeout(Duration::from_secs(15))
        .read_timeout(Duration::from_secs(30))
        .timeout(Duration::from_secs(15 * 60))
        .redirect(updates::release_redirect_policy())
        .build()
        .map_err(|_| "UPDATE_DOWNLOAD_FAILED".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    use tokio::net::TcpListener;

    #[tokio::test(start_paused = true)]
    async fn automatic_updates_wait_until_enabled_repeat_and_stop_when_disabled() {
        let (enabled, receiver) = watch::channel(false);
        let (attempts, mut received) = tokio::sync::mpsc::unbounded_channel();
        let task = tokio::spawn(poll_updates(receiver, move || {
            attempts.send(()).unwrap();
            std::future::ready(())
        }));
        tokio::task::yield_now().await;
        tokio::time::advance(AUTOMATIC_CHECK_INTERVAL * 2).await;
        assert!(received.try_recv().is_err());
        enabled.send_replace(true);
        received.recv().await.unwrap();
        tokio::time::advance(AUTOMATIC_CHECK_INTERVAL - Duration::from_secs(1)).await;
        assert!(received.try_recv().is_err());
        tokio::time::advance(Duration::from_secs(1)).await;
        received.recv().await.unwrap();
        enabled.send_replace(false);
        tokio::task::yield_now().await;
        tokio::time::advance(AUTOMATIC_CHECK_INTERVAL * 2).await;
        assert!(received.try_recv().is_err());
        enabled.send_replace(true);
        received.recv().await.unwrap();
        drop(enabled);
        task.await.unwrap();
    }

    #[tokio::test]
    async fn automatic_updates_cancel_inflight_check_on_disable() {
        let (enabled, receiver) = watch::channel(true);
        let (started, mut starts) = tokio::sync::mpsc::unbounded_channel();
        let (finished, mut finishes) = tokio::sync::mpsc::unbounded_channel();
        let (release, waiting) = watch::channel(false);
        let task = tokio::spawn(poll_updates(receiver, move || {
            let mut waiting = waiting.clone();
            let started = started.clone();
            let finished = finished.clone();
            async move {
                started.send(()).unwrap();
                waiting.changed().await.unwrap();
                finished.send(()).unwrap();
            }
        }));
        starts.recv().await.unwrap();
        enabled.send_replace(false);
        tokio::task::yield_now().await;
        release.send_replace(true);
        tokio::task::yield_now().await;
        assert!(finishes.try_recv().is_err());
        drop(enabled);
        task.await.unwrap();
    }

    fn checked() -> UpdateCheck {
        UpdateCheck {
            current_version: "1.0.0".into(),
            latest_version: "1.2.0".into(),
            release_tag: "v1.2.0".into(),
            has_update: true,
            release_notes: "更新说明".into(),
            published_at: None,
            installer: Some(updates::InstallerInfo {
                name: "Yingqu_1.2.0_x64-setup.exe".into(),
                size: 4096,
            }),
        }
    }

    fn manager() -> (tempfile::TempDir, Arc<UpdateDownloads>) {
        let directory = tempfile::tempdir().unwrap();
        let manager = UpdateDownloads::new(directory.path().to_owned(), "1.0.0".into(), |_| {});
        manager.finish_check(checked()).unwrap();
        (directory, manager)
    }

    fn newer_checked() -> UpdateCheck {
        UpdateCheck {
            latest_version: "1.3.0".into(),
            release_tag: "v1.3.0".into(),
            release_notes: "新版更新说明".into(),
            installer: Some(updates::InstallerInfo {
                name: "Yingqu_1.3.0_x64-setup.exe".into(),
                size: 8192,
            }),
            ..checked()
        }
    }

    #[tokio::test]
    async fn sidebar_update_remains_downloadable_after_manual_check_finds_newer_release() {
        let (_directory, manager) = manager();
        manager.inner.lock().unwrap().available = Some(checked());
        manager.finish_check(newer_checked()).unwrap();

        let reminder = manager.available().unwrap();
        assert_eq!(reminder.release_tag, "v1.2.0");
        let download = manager.start(&reminder.release_tag).unwrap();
        assert_eq!(download.release.release_tag, reminder.release_tag);
        assert_eq!(download.release.release_notes, reminder.release_notes);
        assert_eq!(download.filename, Some("Yingqu_1.2.0_x64-setup.exe".into()));
        assert_eq!(download.total_bytes, Some(4096));
        // Cancel before yielding to the transfer task; no public network request runs.
        manager.shutdown().await;
    }

    #[tokio::test]
    async fn open_update_remains_downloadable_after_automatic_check_finds_newer_release() {
        let (_directory, manager) = manager();
        let displayed = checked();
        let newer = manager.finish_check(newer_checked()).unwrap();
        manager.inner.lock().unwrap().available = Some(newer);

        assert_eq!(manager.available().unwrap().release_tag, "v1.3.0");
        let download = manager.start(&displayed.release_tag).unwrap();
        assert_eq!(download.release.release_tag, displayed.release_tag);
        assert_eq!(download.release.latest_version, displayed.latest_version);
        assert_eq!(download.release.release_notes, displayed.release_notes);
        assert_eq!(download.filename, Some("Yingqu_1.2.0_x64-setup.exe".into()));
        manager.shutdown().await;
    }

    fn cached_file(directory: &Path, name: &str) -> PathBuf {
        let path = directory.join(format!("{}-{name}", uuid::Uuid::new_v4()));
        std::fs::write(&path, b"cached installer").unwrap();
        path
    }

    #[test]
    fn startup_cleanup_keeps_highest_semver_and_ignores_unmanaged_entries() {
        let directory = tempfile::tempdir().unwrap();
        let old = cached_file(directory.path(), "Yingqu_1.9.0_x64-setup.exe");
        let latest = cached_file(directory.path(), "Yingqu-windows-x64-setup-1.10.0.exe");
        let late_old = cached_file(directory.path(), "Yingqu-darwin-aarch64-1.2.0.dmg");
        let duplicate = cached_file(directory.path(), "Yingqu-darwin-x64-1.10.0.dmg");
        let unmanaged = directory.path().join("Yingqu_9.0.0_x64-setup.exe");
        let noncanonical = cached_file(directory.path(), "Yingqu-windows-x64-setup-v9.0.0.exe");
        let partial = directory.path().join(".update-fixture.part");
        let nested = directory.path().join(format!(
            "{}-Yingqu_9.0.0_x64-setup.exe",
            uuid::Uuid::new_v4()
        ));
        std::fs::write(&unmanaged, b"user file").unwrap();
        std::fs::write(&partial, b"partial").unwrap();
        std::fs::create_dir(&nested).unwrap();
        std::fs::write(nested.join("keep.txt"), b"keep").unwrap();
        let _manager = UpdateDownloads::new(directory.path().to_owned(), "1.10.0".into(), |_| {});
        assert!(!old.exists() && !late_old.exists());
        assert_eq!(
            usize::from(latest.exists()) + usize::from(duplicate.exists()),
            1
        );
        assert_eq!(std::fs::read(unmanaged).unwrap(), b"user file");
        assert_eq!(std::fs::read(noncanonical).unwrap(), b"cached installer");
        assert!(partial.is_file() && nested.join("keep.txt").is_file());
    }

    #[tokio::test]
    async fn successful_download_cleanup_keeps_the_active_duplicate_and_installer_checks_work() {
        let (directory, manager) = manager();
        let old = cached_file(directory.path(), "Yingqu_1.1.0_x64-setup.exe");
        let duplicate = cached_file(directory.path(), "Yingqu_1.2.0_x64-setup.exe");
        let id = preparing(&manager);
        let file = tempfile::NamedTempFile::new_in(directory.path()).unwrap();
        std::fs::write(file.path(), b"new verified installer").unwrap();
        manager.finish(
            &id,
            Ok(Downloaded {
                file,
                filename: "Yingqu-windows-x64-setup-1.2.0.exe".into(),
                size: 22,
                sha256: format!("{:x}", Sha256::digest(b"new verified installer")),
            }),
        );
        {
            let inner = manager.inner.lock().unwrap();
            assert_eq!(inner.status.as_ref().unwrap().phase, Phase::Completed);
            let installer = inner.installer.as_ref().unwrap();
            assert_eq!(
                std::fs::read(&installer.path).unwrap(),
                b"new verified installer"
            );
            assert!(!old.exists() && !duplicate.exists());
        }
        assert!(manager.installer_path(&id).await.unwrap().is_file());
        assert_eq!(std::fs::read_dir(directory.path()).unwrap().count(), 1);
    }

    #[test]
    fn failed_or_canceled_download_keeps_previous_complete_package() {
        for error in ["UPDATE_DOWNLOAD_CANCELED", "UPDATE_CHECKSUM_MISMATCH"] {
            let (directory, manager) = manager();
            let previous = cached_file(directory.path(), "Yingqu_1.1.0_x64-setup.exe");
            let id = preparing(&manager);
            manager.finish(&id, Err(error.into()));
            assert_eq!(std::fs::read(previous).unwrap(), b"cached installer");
            assert_eq!(std::fs::read_dir(directory.path()).unwrap().count(), 1);
        }
    }

    #[cfg(windows)]
    #[test]
    fn locked_old_installer_does_not_block_cleanup_and_is_removed_on_next_attempt() {
        use std::os::windows::fs::OpenOptionsExt;
        let directory = tempfile::tempdir().unwrap();
        let old = cached_file(directory.path(), "Yingqu_1.0.0_x64-setup.exe");
        let latest = cached_file(directory.path(), "Yingqu_2.0.0_x64-setup.exe");
        let held = std::fs::OpenOptions::new()
            .read(true)
            .share_mode(1)
            .open(&old)
            .unwrap();
        assert_eq!(
            cleanup_cache(directory.path(), None).unwrap(),
            Some(latest.clone())
        );
        assert!(old.exists() && latest.exists());
        drop(held);
        cleanup_cache(directory.path(), None).unwrap();
        assert!(!old.exists() && latest.exists());
    }

    #[test]
    fn lower_download_cannot_remove_newer_cache_or_offer_a_deleted_installer() {
        let (directory, manager) = manager();
        let latest = cached_file(directory.path(), "Yingqu-windows-x64-setup-2.0.0.exe");
        let id = preparing(&manager);
        let file = tempfile::NamedTempFile::new_in(directory.path()).unwrap();
        std::fs::write(file.path(), b"older").unwrap();
        manager.finish(
            &id,
            Ok(Downloaded {
                file,
                filename: "Yingqu_1.2.0_x64-setup.exe".into(),
                size: 5,
                sha256: format!("{:x}", Sha256::digest(b"older")),
            }),
        );
        let inner = manager.inner.lock().unwrap();
        assert_eq!(inner.status.as_ref().unwrap().phase, Phase::Failed);
        assert_eq!(
            inner.status.as_ref().unwrap().error.as_deref(),
            Some("UPDATE_NEWER_INSTALLER_CACHED")
        );
        assert!(inner.installer.is_none() && latest.is_file());
        assert_eq!(std::fs::read_dir(directory.path()).unwrap().count(), 1);
    }

    #[test]
    fn cleanup_reports_invalid_directory_and_accepts_a_missing_directory() {
        let directory = tempfile::tempdir().unwrap();
        let file = directory.path().join("file");
        std::fs::write(&file, b"keep").unwrap();
        assert!(cleanup_cache(&file, None).is_err());
        assert!(cleanup_cache(&directory.path().join("missing"), None)
            .unwrap()
            .is_none());
        assert_eq!(std::fs::read(file).unwrap(), b"keep");
    }

    fn selected(url: &str, body: &[u8]) -> InstallerAsset {
        InstallerAsset { asset: serde_json::from_value(json!({"name":"Yingqu_1.2.0_x64-setup.exe","size":body.len(),"browser_download_url":url,"state":"uploaded","digest":null})).unwrap(), sha256: format!("{:x}", Sha256::digest(body)) }
    }

    fn preparing(manager: &UpdateDownloads) -> String {
        let mut inner = manager.inner.lock().unwrap();
        let id = uuid::Uuid::new_v4().to_string();
        inner.status = Some(DownloadStatus {
            id: id.clone(),
            revision: 1,
            release: checked(),
            phase: Phase::Preparing,
            downloaded_bytes: 0,
            total_bytes: None,
            filename: None,
            error: None,
        });
        inner.revision = 1;
        id
    }

    async fn server(
        body: Vec<u8>,
        status: u16,
        declared: usize,
        delay: Duration,
    ) -> (String, JoinHandle<()>) {
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}/installer", listener.local_addr().unwrap());
        let task = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut request = [0u8; 4096];
            let length = socket.read(&mut request).await.unwrap();
            let request = String::from_utf8_lossy(&request[..length]).to_lowercase();
            assert!(!request.contains("cookie:"));
            assert!(!request.contains("authorization:"));
            socket.write_all(format!("HTTP/1.1 {status} Test\r\nContent-Length: {declared}\r\nConnection: close\r\n\r\n").as_bytes()).await.unwrap();
            tokio::time::sleep(delay).await;
            let _ = socket.write_all(&body).await;
        });
        (url, task)
    }

    #[tokio::test]
    async fn downloads_verifies_and_only_opens_known_completed_file() {
        let (dir, manager) = manager();
        let id = preparing(&manager);
        let body = vec![42; 4096];
        let (url, task) = server(body.clone(), 200, body.len(), Duration::ZERO).await;
        let client = Client::builder().no_proxy().build().unwrap();
        let result = manager
            .download_asset(&id, &selected(&url, &body), &client)
            .await;
        assert_eq!(manager.status().unwrap().phase, Phase::Verifying);
        assert!(manager.installer_path(&id).await.is_err());
        manager.finish(&id, result);
        task.await.unwrap();
        let status = manager.status().unwrap();
        assert_eq!(status.phase, Phase::Completed);
        assert_eq!(status.downloaded_bytes, 4096);
        let path = manager.installer_path(&id).await.unwrap();
        assert_eq!(manager.cancel(&id).unwrap().phase, Phase::Completed);
        assert!(path.starts_with(dir.path()));
        assert_eq!(tokio::fs::read(&path).await.unwrap(), body);
        assert!(manager.installer_path("../../arbitrary.exe").await.is_err());
        tokio::fs::write(&path, vec![43; 4096]).await.unwrap();
        assert_eq!(
            manager.installer_path(&id).await.unwrap_err(),
            "UPDATE_CHECKSUM_MISMATCH"
        );
        tokio::fs::remove_file(&path).await.unwrap();
        assert_eq!(
            manager.installer_path(&id).await.unwrap_err(),
            "UPDATE_INSTALLER_MISSING"
        );
    }

    #[test]
    fn installer_path_future_fits_desktop_command_stack() {
        let (_dir, manager) = manager();
        let future = manager.installer_path("test");
        let bytes = std::mem::size_of_val(&future);
        // Tauri moves this future through command wrappers on the Windows main
        // thread's 1 MiB stack before spawning it; keep the read buffer off-stack.
        assert!(
            bytes < 4096,
            "installer verification future is {bytes} bytes"
        );
    }

    #[tokio::test]
    async fn errors_remove_part_files_and_never_enable_open() {
        for case in ["checksum", "size", "http", "timeout"] {
            let (dir, manager) = manager();
            let id = preparing(&manager);
            let body = vec![42; 4096];
            let (url, task) = server(
                body.clone(),
                if case == "http" { 500 } else { 200 },
                if case == "size" { 4097 } else { 4096 },
                if case == "timeout" {
                    Duration::from_secs(1)
                } else {
                    Duration::ZERO
                },
            )
            .await;
            let client = Client::builder()
                .no_proxy()
                .timeout(Duration::from_millis(300))
                .build()
                .unwrap();
            let mut asset = selected(&url, &body);
            if case == "checksum" {
                asset.sha256 = "0".repeat(64);
            }
            let result = manager.download_asset(&id, &asset, &client).await;
            assert!(result.is_err(), "{case}");
            manager.finish(&id, result);
            assert_eq!(manager.status().unwrap().phase, Phase::Failed);
            assert!(manager.installer_path(&id).await.is_err());
            assert_eq!(
                std::fs::read_dir(dir.path()).unwrap().count(),
                0,
                "part left after {case}"
            );
            task.abort();
        }
    }

    #[tokio::test]
    async fn cancel_reserved_download_prevents_network_and_allows_retry() {
        let (dir, manager) = manager();
        assert!(matches!(manager.start("v9.0.0"), Err(error) if error=="UPDATE_CHECK_REQUIRED"));
        let first = manager.start("v1.2.0").unwrap();
        assert!(matches!(manager.start("v1.2.0"),Err(error) if error=="UPDATE_DOWNLOAD_BUSY"));
        assert!(manager.cancel("wrong-id").is_err());
        assert_eq!(manager.cancel(&first.id).unwrap().phase, Phase::Canceling);
        let canceled_task = manager.inner.lock().unwrap().task.take().unwrap();
        canceled_task.await.unwrap();
        assert_eq!(manager.status().unwrap().phase, Phase::Canceled);
        assert!(manager.installer_path(&first.id).await.is_err());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
        let next = manager.start("v1.2.0").unwrap();
        assert_ne!(next.id, first.id);
        assert!(next.revision > first.revision);
        manager.cancel(&next.id).unwrap();
        manager.shutdown().await;
        assert!(
            matches!(manager.start("v1.2.0"),Err(error) if error=="UPDATE_DOWNLOAD_SHUTTING_DOWN")
        );
        assert!(
            matches!(manager.check().await,Err(error) if error=="UPDATE_DOWNLOAD_SHUTTING_DOWN")
        );
    }

    #[tokio::test]
    async fn cancellation_before_commit_removes_already_verified_temporary_package() {
        let (dir, manager) = manager();
        let id = preparing(&manager);
        let body = vec![42; 4096];
        let (sender, _receiver) = watch::channel(false);
        manager.inner.lock().unwrap().cancel = Some(sender);
        let (url, task) = server(body.clone(), 200, body.len(), Duration::ZERO).await;
        let result = manager
            .download_asset(
                &id,
                &selected(&url, &body),
                &Client::builder().no_proxy().build().unwrap(),
            )
            .await;
        assert!(result.is_ok());
        assert_eq!(manager.status().unwrap().phase, Phase::Verifying);
        manager.cancel(&id).unwrap();
        manager.finish(&id, result);
        task.await.unwrap();
        assert_eq!(manager.status().unwrap().phase, Phase::Canceled);
        assert!(manager.installer_path(&id).await.is_err());
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    #[tokio::test]
    async fn dropping_inflight_transfer_disconnects_and_removes_partial_file() {
        let (dir, manager) = manager();
        let id = preparing(&manager);
        let listener = TcpListener::bind("127.0.0.1:0").await.unwrap();
        let url = format!("http://{}/slow", listener.local_addr().unwrap());
        let server = tokio::spawn(async move {
            let (mut socket, _) = listener.accept().await.unwrap();
            let mut request = [0; 4096];
            assert!(socket.read(&mut request).await.unwrap() > 0);
            socket
                .write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 4096\r\n\r\n")
                .await
                .unwrap();
            tokio::time::sleep(Duration::from_millis(150)).await;
            socket.write_all(&vec![42; 1024]).await.unwrap();
            assert_eq!(
                tokio::time::timeout(Duration::from_secs(2), socket.read(&mut request))
                    .await
                    .unwrap()
                    .unwrap(),
                0
            );
        });
        let owner = manager.clone();
        let asset = selected(&url, &vec![42; 4096]);
        let task = tokio::spawn(async move {
            owner
                .download_asset(&id, &asset, &Client::builder().no_proxy().build().unwrap())
                .await
        });
        tokio::time::timeout(Duration::from_secs(2), async {
            while manager.status().unwrap().downloaded_bytes == 0 {
                tokio::time::sleep(Duration::from_millis(10)).await;
            }
        })
        .await
        .unwrap();
        task.abort();
        let _ = task.await;
        server.await.unwrap();
        assert_eq!(std::fs::read_dir(dir.path()).unwrap().count(), 0);
    }

    #[test]
    fn redirects_remain_https_on_github_release_hosts() {
        for value in [
            "https://github.com/release",
            "https://release-assets.githubusercontent.com/signed?token=public",
            "https://objects.githubusercontent.com/file",
        ] {
            assert!(updates::allowed_redirect(&url::Url::parse(value).unwrap()));
        }
        for value in [
            "http://github.com/file",
            "https://example.com/file",
            "https://github.com.evil.test/file",
            "https://user@github.com/file",
            "https://github.com:8443/file",
            "file:///C:/arbitrary.exe",
        ] {
            assert!(!updates::allowed_redirect(&url::Url::parse(value).unwrap()));
        }
    }

    #[tokio::test]
    #[ignore = "requires live GitHub connectivity and downloads an installer without executing it"]
    async fn github_live_installer_download() {
        let (_directory, manager) = manager();
        let checked = manager.check().await.unwrap();
        assert!(checked.installer.is_some());
        let status = manager.start(&checked.release_tag).unwrap();
        tokio::time::timeout(Duration::from_secs(120), async {
            loop {
                let status = manager.status().unwrap();
                if matches!(
                    status.phase,
                    Phase::Completed | Phase::Canceled | Phase::Failed
                ) {
                    break;
                }
                tokio::time::sleep(Duration::from_millis(100)).await;
            }
        })
        .await
        .unwrap();
        let final_status = manager.status().unwrap();
        assert_eq!(final_status.phase, Phase::Completed, "{final_status:?}");
        assert!(manager.installer_path(&status.id).await.unwrap().is_file());
        manager.shutdown().await;
    }
}
