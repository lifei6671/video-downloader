//! Local album member actions. Portable album manifests and cloud copies stay immutable.
use super::{Core, Status};
use crate::{backup::{album, model::Asset, repository, restore}, files::AlbumFile};
use anyhow::{bail, Context, Result};
use std::path::PathBuf;

impl Core {
    fn local_album(&self, id: &str) -> Result<Asset> {
        let inner = self.inner.lock().unwrap();
        let asset = if let Some(task) = inner.tasks.iter().find(|task| task.id == id) {
            if task.status != Status::Completed || task.canceling {
                bail!("INVALID_STATE");
            }
            repository::asset(&inner.db, task.asset_id.as_deref().context("FILE_MISSING")?)?
        } else {
            repository::asset(&inner.db, id)?
        }.context("BACKUP_ASSET_NOT_FOUND")?;
        if !album::is_album(&asset) { bail!("INVALID_STATE"); }
        Ok(asset)
    }

    pub fn local_album_members(&self, id: &str) -> Result<Vec<usize>> {
        let asset = self.local_album(id)?;
        let files = album::files(&asset.metadata)?;
        let Some(root) = &asset.path else { return Ok(Vec::new()); };
        album::directory(root)?;
        files.iter().enumerate().filter_map(|(index, file)| {
            match restore::regular(&root.join(&file.filename)) {
                Ok(Some(_)) => Some(Ok(index)), Ok(None) => None, Err(error) => Some(Err(error)),
            }
        }).collect()
    }

    pub fn export_album_image(&self, id: &str, index: usize) -> Result<(String, Vec<u8>)> {
        let body = self.image(id, index)?;
        let extension = crate::files::image_extension(&body).context("INVALID_MEDIA_CONTENT")?;
        Ok((format!("{:03}.{extension}", index + 1), body))
    }

    pub async fn delete_album_image(&self, id: &str, index: usize) -> Result<Vec<usize>> {
        let asset = self.local_album(id)?;
        let _writer = self.backup_write_lock.read().await;
        let _file = self.restore_file_guard(&asset.asset_id).await;
        // Re-read after waiting: restore/replacement may have changed the local source.
        let asset = self.local_album(id)?;
        let files = album::files(&asset.metadata)?;
        let file: &AlbumFile = files.get(index).context("INVALID_INPUT")?;
        let root = asset.path.as_ref().context("FILE_MISSING")?;
        album::directory(root)?;
        let paths: Vec<PathBuf> = std::iter::once(root.join(&file.filename))
            .chain(file.video.iter().map(|video| root.join(&video.filename))).collect();
        for path in &paths { restore::regular(path)?; }
        self.backup_db(|db| {
            let shared: bool = db.query_row("SELECT EXISTS(SELECT 1 FROM asset_local_files WHERE asset_id<>?1 AND path=?2)",rusqlite::params![asset.asset_id,root.to_string_lossy()],|row|row.get(0))?;
            if shared { bail!("BACKUP_LOCAL_CHANGED"); }
            Ok(())
        })?;
        // Only these validated fixed member names are removed, never the directory.
        // Missing members are accepted so a failed companion deletion can be retried.
        for path in paths {
            match std::fs::remove_file(path) {
                Ok(()) => (), Err(error) if error.kind()==std::io::ErrorKind::NotFound => (),
                Err(error) => return Err(error).context("IO_ERROR"),
            }
        }
        let mut inner = self.inner.lock().unwrap();
        let changed: Vec<_> = inner.tasks.iter().filter(|task| task.asset_id.as_deref()==Some(&asset.asset_id)).cloned().collect();
        for mut task in changed {
            if !task.local_removed_images.contains(&index) { task.local_removed_images.push(index); }
            task.revision += 1;
            // Do not register a new media revision or alter the remote manifest.
            super::persist(&inner.db, &task)?;
            super::emit_published(&mut inner, task, &*self.emit);
        }
        drop(inner);
        self.local_album_members(id)
    }
}
