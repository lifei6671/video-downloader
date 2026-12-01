use anyhow::{bail, Context, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use sha2::{Digest, Sha256};
use std::{
    fs,
    io::Read,
    path::{Path, PathBuf},
};

#[derive(Deserialize)]
pub struct Video {
    pub platform: String,
    pub video_id: String,
    pub canonical_url: String,
    #[serde(default = "video_kind")]
    pub kind: String,
    #[serde(default = "default_resolver")]
    pub resolver: String,
}

fn video_kind() -> String {
    "video".into()
}
fn default_resolver() -> String {
    "yt-dlp".into()
}

impl Video {
    pub fn validate(&self) -> Result<()> {
        if self.platform == "bilibili" {
            if self.kind != "video"
                || self.resolver != "yt-dlp"
                || !valid_bilibili_identity(&self.video_id, &self.canonical_url)
            {
                bail!("INVALID_ENGINE_RESULT");
            }
            return Ok(());
        }
        if self.platform == "weixin" {
            if self.kind != "video"
                || self.resolver != "weixin"
                || self.video_id.len() != 64
                || !self
                    .video_id
                    .bytes()
                    .all(|c| c.is_ascii_digit() || matches!(c, b'a'..=b'f'))
                || !valid_weixin_share(&self.canonical_url)
            {
                bail!("INVALID_ENGINE_RESULT");
            }
            return Ok(());
        }
        if self.platform == "telegram" {
            if self.kind != "video"
                || !matches!(self.resolver.as_str(), "grammers" | "tdl")
                || !crate::telegram_download::validate_identity(&self.video_id, &self.canonical_url)
            {
                bail!("INVALID_ENGINE_RESULT");
            }
            return Ok(());
        }
        if self.platform == "xiaohongshu" {
            let url = url::Url::parse(&self.canonical_url).context("INVALID_ENGINE_RESULT")?;
            if !matches!(self.kind.as_str(), "video" | "image_album")
                || self.resolver != "yt-dlp"
                || self.video_id.len() != 24
                || !self
                    .video_id
                    .bytes()
                    .all(|c| c.is_ascii_digit() || matches!(c, b'a'..=b'f'))
                || url.scheme() != "https"
                || url.host_str() != Some("www.xiaohongshu.com")
                || !url.username().is_empty()
                || url.password().is_some()
                || url.port().is_some()
                || url.fragment().is_some()
                || !["/explore/", "/discovery/item/"]
                    .iter()
                    .any(|prefix| url.path().strip_prefix(prefix) == Some(&self.video_id))
                || url
                    .query_pairs()
                    .any(|(key, _)| !matches!(key.as_ref(), "xsec_token" | "xsec_source"))
            {
                bail!("INVALID_ENGINE_RESULT");
            }
            return Ok(());
        }
        if !matches!(self.kind.as_str(), "video" | "image_album")
            || !matches!(self.resolver.as_str(), "yt-dlp" | "dtk")
            || (self.kind == "image_album" && self.resolver != "dtk")
            || if self.platform == "youtube" {
                self.resolver != "yt-dlp"
                    || self.kind != "video"
                    || self.video_id.len() != 11
                    || !self
                        .video_id
                        .bytes()
                        .all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
            } else {
                !matches!(self.platform.as_str(), "douyin" | "tiktok")
                    || self.video_id.is_empty()
                    || self.video_id.len() > 30
                    || !self.video_id.bytes().all(|c| c.is_ascii_digit())
            }
        {
            bail!("INVALID_ENGINE_RESULT");
        }
        Ok(())
    }
}

pub(crate) fn valid_weixin_share(raw: &str) -> bool {
    raw.strip_prefix("https://weixin.qq.com/sph/")
        .is_some_and(|token| {
            !token.is_empty()
                && token.len() <= 128
                && token
                    .bytes()
                    .all(|c| c.is_ascii_alphanumeric() || c == b'_' || c == b'-')
        })
}

pub(crate) fn valid_bilibili_identity(id: &str, raw: &str) -> bool {
    let Some((bvid, page)) = id.rsplit_once("_p") else {
        return false;
    };
    if bvid.len() != 12
        || !bvid.starts_with("BV")
        || !bvid[2..].bytes().all(|b| b.is_ascii_alphanumeric())
        || page.is_empty()
        || page.len() > 4
        || page.starts_with('0')
        || !page.bytes().all(|b| b.is_ascii_digit())
    {
        return false;
    }
    let Ok(url) = url::Url::parse(raw) else {
        return false;
    };
    url.scheme() == "https"
        && url.host_str() == Some("www.bilibili.com")
        && url.username().is_empty()
        && url.password().is_none()
        && url.port().is_none()
        && url.fragment().is_none()
        && url.path() == format!("/video/{bvid}/")
        && url.query() == Some(format!("p={page}").as_str())
}

#[derive(Serialize)]
pub struct Downloaded {
    pub path: PathBuf,
    pub bytes: u64,
}

pub fn finalize(
    video: &Video,
    result: &Value,
    staging: &Path,
    directory: &Path,
) -> Result<Downloaded> {
    if video.kind == "image_album" {
        return finalize_album(
            video,
            result,
            staging,
            &directory.join(format!("{}_{}", video.platform, video.video_id)),
            |_, _, _| Ok(()),
        );
    }
    let container = result["container"]
        .as_str()
        .context("INVALID_ENGINE_RESULT")?;
    let path = directory.join(format!(
        "{}_{}.{}",
        video.platform, video.video_id, container
    ));
    finalize_to(video, result, staging, &path, |_, _| Ok(()))
}

pub fn finalize_to(
    video: &Video,
    result: &Value,
    staging: &Path,
    path: &Path,
    before_move: impl FnOnce(&Path, u64) -> Result<()>,
) -> Result<Downloaded> {
    finalize_to_with(video, result, staging, path, |source, size| {
        before_move(source, size)?;
        // Keep the existing create-if-absent behavior for ordinary downloads.
        tempfile::TempPath::try_from_path(source)
            .context("IO_ERROR")?
            .persist_noclobber(path)
            .map_err(|_| anyhow::anyhow!("IO_ERROR: destination exists or cannot finalize"))
    })
}

pub(crate) fn finalize_to_with(
    video: &Video,
    result: &Value,
    staging: &Path,
    path: &Path,
    commit: impl FnOnce(&Path, u64) -> Result<()>,
) -> Result<Downloaded> {
    let (source, size) = validate_staged(video, result, staging)?;
    commit(&source, size)?;
    Ok(Downloaded {
        path: path.to_owned(),
        bytes: size,
    })
}

pub(crate) fn validate_staged(
    video: &Video,
    result: &Value,
    staging: &Path,
) -> Result<(PathBuf, u64)> {
    video.validate()?;
    if result["platform"] != video.platform || result["video_id"] != video.video_id {
        bail!("INVALID_ENGINE_RESULT");
    }
    let container = result["container"]
        .as_str()
        .context("INVALID_ENGINE_RESULT")?;
    if !matches!(container, "mp4" | "webm" | "mkv" | "mp3" | "aac" | "flac")
        && !(video.platform == "telegram" && matches!(container, "mov" | "mkv"))
    {
        bail!("INVALID_MEDIA_CONTENT");
    }
    let filename = format!("video.{container}");
    if result["filename"] != filename {
        bail!("INVALID_ENGINE_RESULT");
    }
    let source = staging.join(filename);
    let metadata = fs::symlink_metadata(&source).context("IO_ERROR")?;
    if !metadata.is_file() || metadata.file_type().is_symlink() {
        bail!("INVALID_ENGINE_RESULT");
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes() & 0x400 != 0 {
            bail!("INVALID_ENGINE_RESULT");
        }
    }
    let size = metadata.len();
    if size == 0 || result["bytes"].as_u64() != Some(size) {
        bail!("INCOMPLETE_MEDIA");
    }
    let mut file = fs::OpenOptions::new()
        .read(true)
        .write(true)
        .open(&source)
        .context("IO_ERROR")?;
    let mut head = [0; 12];
    file.read_exact(&mut head)
        .context("INVALID_MEDIA_CONTENT")?;
    let valid = video_header_valid(container, &head);
    if !valid {
        bail!("INVALID_MEDIA_CONTENT");
    }
    file.sync_all().context("IO_ERROR")?;
    drop(file);
    Ok((source, size))
}

pub(crate) fn video_header_valid(container: &str, head: &[u8]) -> bool {
    match container {
        "mp4" => head.get(4..8) == Some(b"ftyp"),
        "mov" => matches!(head.get(4..8), Some(b"ftyp" | b"moov" | b"mdat" | b"wide")),
        "webm" | "mkv" => head.starts_with(&[0x1a, 0x45, 0xdf, 0xa3]),
        "mp3" => {
            head.starts_with(b"ID3")
                || head.first() == Some(&0xff)
                    && head
                        .get(1)
                        .is_some_and(|b| b & 0xe0 == 0xe0 && b & 0x06 != 0)
        }
        "aac" => head.first() == Some(&0xff) && head.get(1).is_some_and(|b| b & 0xf6 == 0xf0),
        "flac" => head.starts_with(b"fLaC"),
        _ => false,
    }
}

pub(crate) fn video_recovery_valid(path: &Path, size: u64) -> bool {
    let Ok(metadata) = fs::symlink_metadata(path) else {
        return false;
    };
    if !metadata.is_file() || metadata.file_type().is_symlink() || metadata.len() != size {
        return false;
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes() & 0x400 != 0 {
            return false;
        }
    }
    let Some(container) = path.extension().and_then(|e| e.to_str()) else {
        return false;
    };
    let mut head = [0; 12];
    fs::File::open(path)
        .and_then(|mut file| file.read_exact(&mut head))
        .is_ok()
        && video_header_valid(container, &head)
}

pub fn read_cover(path: &Path) -> Result<Vec<u8>> {
    let metadata = fs::symlink_metadata(path).context("IO_ERROR")?;
    if !metadata.is_file() || metadata.file_type().is_symlink() || metadata.len() > 10 * 1024 * 1024
    {
        bail!("INVALID_MEDIA_CONTENT");
    }
    let bytes = fs::read(path).context("IO_ERROR")?;
    if !(bytes.starts_with(&[0xff, 0xd8, 0xff])
        || bytes.starts_with(b"\x89PNG\r\n\x1a\n")
        || (bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP")))
    {
        bail!("INVALID_MEDIA_CONTENT");
    }
    Ok(bytes)
}

pub fn staged_cover(result: &Value, staging: &Path) -> Result<Vec<u8>> {
    if result["cover_filename"] != "cover" {
        bail!("INVALID_ENGINE_RESULT");
    }
    let bytes = read_cover(&staging.join("cover"))?;
    if result["cover_bytes"].as_u64() != Some(bytes.len() as u64) {
        bail!("INCOMPLETE_MEDIA");
    }
    Ok(bytes)
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AlbumFile {
    pub filename: String,
    pub bytes: u64,
    pub sha256: String,
    pub width: Option<u32>,
    pub height: Option<u32>,
    pub quality_source: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub video: Option<AlbumVideoFile>,
}

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct AlbumVideoFile {
    pub filename: String,
    pub bytes: u64,
    pub sha256: String,
}

pub(crate) fn image_extension(bytes: &[u8]) -> Option<&'static str> {
    if bytes.starts_with(&[0xff, 0xd8, 0xff]) {
        Some("jpeg")
    } else if bytes.starts_with(b"\x89PNG\r\n\x1a\n") {
        Some("png")
    } else if bytes.starts_with(b"RIFF") && bytes.get(8..12) == Some(b"WEBP") {
        Some("webp")
    } else if bytes.starts_with(b"GIF87a") || bytes.starts_with(b"GIF89a") {
        Some("gif")
    } else if bytes.get(4..8) == Some(b"ftyp")
        && matches!(bytes.get(8..12), Some(b"avif" | b"avis"))
    {
        Some("avif")
    } else if bytes.get(4..8) == Some(b"ftyp")
        && matches!(
            bytes.get(8..12),
            Some(b"heic" | b"heix" | b"hevc" | b"hevx")
        )
    {
        Some("heic")
    } else {
        None
    }
}

pub fn read_image(path: &Path) -> Result<Vec<u8>> {
    let bytes = read_album_media(path)?;
    if image_extension(&bytes).is_none() {
        bail!("INVALID_MEDIA_CONTENT");
    }
    Ok(bytes)
}

fn read_album_media(path: &Path) -> Result<Vec<u8>> {
    let metadata = fs::symlink_metadata(path).context("FILE_MISSING")?;
    if !metadata.is_file() || metadata.file_type().is_symlink() || metadata.len() > 32 * 1024 * 1024
    {
        bail!("INVALID_MEDIA_CONTENT");
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes() & 0x400 != 0 {
            bail!("INVALID_MEDIA_CONTENT");
        }
    }
    fs::read(path).context("IO_ERROR")
}

pub fn validate_album(directory: &Path, files: &[AlbumFile]) -> Result<u64> {
    validate_album_remaining(directory, files, &[])
}

pub(crate) fn validate_album_remaining(
    directory: &Path,
    files: &[AlbumFile],
    removed: &[usize],
) -> Result<u64> {
    let metadata = fs::symlink_metadata(directory).context("FILE_MISSING")?;
    if !metadata.is_dir()
        || metadata.file_type().is_symlink()
        || files.is_empty()
        || files.len() > 64
    {
        bail!("INVALID_ENGINE_RESULT");
    }
    #[cfg(windows)]
    {
        use std::os::windows::fs::MetadataExt;
        if metadata.file_attributes() & 0x400 != 0 {
            bail!("INVALID_ENGINE_RESULT");
        }
    }
    let mut total = 0u64;
    for (index, file) in files.iter().enumerate() {
        // Retained members keep their original manifest positions and filenames.
        if removed.contains(&index) {
            continue;
        }
        let extension = file
            .filename
            .rsplit_once('.')
            .context("INVALID_ENGINE_RESULT")?
            .1;
        if !matches!(extension, "jpeg" | "png" | "webp" | "gif" | "heic" | "avif")
            || file.filename != format!("{:03}.{extension}", index + 1)
            || !matches!(file.quality_source.as_str(), "original" | "high_definition")
        {
            bail!("INVALID_ENGINE_RESULT");
        }
        let body = read_image(&directory.join(&file.filename))?;
        if image_extension(&body) != Some(extension)
            || body.len() as u64 != file.bytes
            || format!("{:x}", Sha256::digest(&body)) != file.sha256
        {
            bail!("INCOMPLETE_MEDIA");
        }
        total = total
            .checked_add(file.bytes)
            .context("INVALID_ENGINE_RESULT")?;
        if let Some(video) = &file.video {
            if video.filename != format!("{:03}.mp4", index + 1) {
                bail!("INVALID_ENGINE_RESULT");
            }
            let body = read_album_media(&directory.join(&video.filename))?;
            if body.len() < 12
                || !video_header_valid("mp4", &body)
                || image_extension(&body).is_some()
                || body.len() as u64 != video.bytes
                || format!("{:x}", Sha256::digest(&body)) != video.sha256
            {
                bail!("INCOMPLETE_MEDIA");
            }
            total = total
                .checked_add(video.bytes)
                .context("INVALID_ENGINE_RESULT")?;
        }
    }
    Ok(total)
}

pub(crate) fn move_noclobber(source: &Path, target: &Path) -> Result<()> {
    #[cfg(unix)]
    {
        use std::{ffi::CString, os::unix::ffi::OsStrExt};
        let source = CString::new(source.as_os_str().as_bytes()).context("IO_ERROR")?;
        let target = CString::new(target.as_os_str().as_bytes()).context("IO_ERROR")?;
        #[cfg(target_os = "macos")]
        let result =
            unsafe { libc::renamex_np(source.as_ptr(), target.as_ptr(), libc::RENAME_EXCL) };
        #[cfg(target_os = "linux")]
        let result = unsafe {
            libc::renameat2(
                libc::AT_FDCWD,
                source.as_ptr(),
                libc::AT_FDCWD,
                target.as_ptr(),
                libc::RENAME_NOREPLACE,
            )
        };
        #[cfg(not(any(target_os = "macos", target_os = "linux")))]
        let result = -1;
        if result != 0 {
            return Err(std::io::Error::last_os_error()).context("IO_ERROR");
        }
    }
    #[cfg(windows)]
    {
        use std::os::windows::ffi::OsStrExt;
        let source: Vec<u16> = source.as_os_str().encode_wide().chain(Some(0)).collect();
        let target: Vec<u16> = target.as_os_str().encode_wide().chain(Some(0)).collect();
        // Flags 0: same-volume move, no overwrite of an existing directory.
        if unsafe {
            windows_sys::Win32::Storage::FileSystem::MoveFileExW(
                source.as_ptr(),
                target.as_ptr(),
                0,
            )
        } == 0
        {
            return Err(std::io::Error::last_os_error()).context("IO_ERROR");
        }
    }
    Ok(())
}

pub fn finalize_album(
    video: &Video,
    result: &Value,
    staging: &Path,
    target: &Path,
    before_move: impl FnOnce(&Path, u64, &[AlbumFile]) -> Result<()>,
) -> Result<Downloaded> {
    finalize_album_with(video, result, staging, target, |source, size, files| {
        before_move(source, size, files)?;
        move_noclobber(source, target)
    })
}

pub(crate) fn finalize_album_with(
    video: &Video,
    result: &Value,
    staging: &Path,
    target: &Path,
    commit: impl FnOnce(&Path, u64, &[AlbumFile]) -> Result<()>,
) -> Result<Downloaded> {
    video.validate()?;
    if video.kind != "image_album"
        || result["kind"] != "image_album"
        || result["platform"] != video.platform
        || result["video_id"] != video.video_id
    {
        bail!("INVALID_ENGINE_RESULT");
    }
    let files: Vec<AlbumFile> =
        serde_json::from_value(result["files"].clone()).context("INVALID_ENGINE_RESULT")?;
    let source = staging.join("album");
    if fs::read_dir(&source)?.count()
        != files.len() + files.iter().filter(|f| f.video.is_some()).count()
    {
        bail!("INCOMPLETE_MEDIA");
    }
    let size = validate_album(&source, &files)?;
    if result["bytes"].as_u64() != Some(size) {
        bail!("INCOMPLETE_MEDIA");
    }
    for file in &files {
        // Windows FlushFileBuffers requires a handle opened with write access.
        fs::OpenOptions::new()
            .write(true)
            .open(source.join(&file.filename))?
            .sync_all()?;
        if let Some(video) = &file.video {
            fs::OpenOptions::new()
                .write(true)
                .open(source.join(&video.filename))?
                .sync_all()?;
        }
    }
    commit(&source, size, &files)?;
    Ok(Downloaded {
        path: target.to_owned(),
        bytes: size,
    })
}

#[cfg(test)]
mod tests {
    #[test]
    fn bilibili_identity_binds_bv_and_part_to_a_single_official_url() {
        use super::*;
        let mut video = Video {
            platform: "bilibili".into(),
            video_id: "BV13XH56SEYt_p1".into(),
            canonical_url: "https://www.bilibili.com/video/BV13XH56SEYt/?p=1".into(),
            kind: "video".into(),
            resolver: "yt-dlp".into(),
        };
        video.validate().unwrap();
        for url in [
            "https://www.bilibili.com/video/BV13XH56SEYt/?p=2",
            "https://www.bilibili.com.evil.test/video/BV13XH56SEYt/?p=1",
            "https://www.bilibili.com/video/BV13XH56SEYt/?p=1&SESSDATA=fixture",
        ] {
            video.canonical_url = url.into();
            assert!(video.validate().is_err());
        }
    }
    use super::*;
    use serde_json::json;
    fn video() -> Video {
        Video {
            platform: "tiktok".into(),
            video_id: "123".into(),
            canonical_url: "unused".into(),
            kind: "video".into(),
            resolver: "yt-dlp".into(),
        }
    }
    fn result(size: usize) -> Value {
        json!({"platform":"tiktok","video_id":"123","container":"mp4","filename":"video.mp4","bytes":size})
    }
    #[test]
    fn xiaohongshu_album_requires_a_matching_note_url() {
        let id = "a0123456789abcdef0123456";
        let canonical_url = format!("https://www.xiaohongshu.com/discovery/item/{id}");
        let mut video = Video {
            platform: "xiaohongshu".into(),
            video_id: id.into(),
            canonical_url: format!("{canonical_url}?xsec_token=fixture&xsec_source=pc_share"),
            kind: "image_album".into(),
            resolver: "yt-dlp".into(),
        };
        assert!(video.validate().is_ok());
        video.canonical_url = format!("{canonical_url}?cookie=fixture");
        assert!(video.validate().is_err());
        video.canonical_url = canonical_url;
        video.video_id = "b".repeat(24);
        assert!(video.validate().is_err());
    }
    #[test]
    fn saves_without_overwriting_and_rejects_bad_content() {
        let root = tempfile::tempdir().unwrap();
        let stage = tempfile::tempdir_in(root.path()).unwrap();
        let body = b"\x00\x00\x00\x18ftypmp42payload";
        fs::write(stage.path().join("video.mp4"), body).unwrap();
        let saved = finalize(&video(), &result(body.len()), stage.path(), root.path()).unwrap();
        assert_eq!(fs::read(&saved.path).unwrap(), body);
        fs::write(stage.path().join("video.mp4"), body).unwrap();
        assert!(finalize(&video(), &result(body.len()), stage.path(), root.path()).is_err());
        assert_eq!(fs::read(&saved.path).unwrap(), body);
        fs::write(stage.path().join("video.mp4"), b"<html>error page</html>").unwrap();
        assert!(finalize(&video(), &result(23), stage.path(), root.path()).is_err());
    }
    #[test]
    fn rejects_path_identity_and_size_mismatch() {
        let root = tempfile::tempdir().unwrap();
        for (key, value) in [
            ("filename", json!("../video.mp4")),
            ("platform", json!("douyin")),
            ("video_id", json!("456")),
            ("container", json!("exe")),
        ] {
            let mut bad = result(12);
            bad[key] = value;
            assert!(finalize(&video(), &bad, root.path(), root.path()).is_err());
        }
        fs::write(root.path().join("video.mp4"), b"\x00\x00\x00\x18ftypmp42").unwrap();
        assert!(finalize(&video(), &result(99), root.path(), root.path()).is_err());
        assert!(!root.path().join("tiktok_123.mp4").exists());
    }
    #[test]
    fn staged_cover_validates_content_path_size_without_moving_bytes() {
        let stage = tempfile::tempdir().unwrap();
        let source = stage.path().join("cover");
        let body = b"\xff\xd8\xffimage";
        fs::write(&source, body).unwrap();
        assert!(staged_cover(
            &json!({"cover_filename":"../cover","cover_bytes":body.len()}),
            stage.path(),
        )
        .is_err());
        assert!(staged_cover(
            &json!({"cover_filename":"cover","cover_bytes":100}),
            stage.path(),
        )
        .is_err());
        let result = json!({"cover_filename":"cover","cover_bytes":body.len()});
        assert_eq!(staged_cover(&result, stage.path()).unwrap(), body);
        assert_eq!(fs::read(&source).unwrap(), body);
        fs::write(&source, b"<html>error</html>").unwrap();
        assert!(staged_cover(&result, stage.path()).is_err());
    }
    #[test]
    fn album_commit_never_overwrites_and_requires_complete_evidence() {
        let root = tempfile::tempdir().unwrap();
        let stage = root.path().join("stage");
        fs::create_dir_all(stage.join("album")).unwrap();
        let body = b"\xff\xd8\xfffixture";
        fs::write(stage.join("album/001.jpeg"), body).unwrap();
        let mut identity = video();
        identity.kind = "image_album".into();
        identity.resolver = "dtk".into();
        let result = json!({"platform":"tiktok","video_id":"123","kind":"image_album","bytes":body.len(),
            "files":[{"filename":"001.jpeg","bytes":body.len(),"sha256":format!("{:x}",Sha256::digest(body)),"quality_source":"high_definition"}]});
        let target = root.path().join("album");
        assert!(
            finalize_album(&identity, &result, &stage, &target, |_, _, _| bail!(
                "DATABASE_ERROR"
            ))
            .is_err()
        );
        assert!(!target.exists());
        fs::create_dir(&target).unwrap();
        fs::write(target.join("user.txt"), "preserve").unwrap();
        assert!(finalize_album(&identity, &result, &stage, &target, |_, _, _| Ok(())).is_err());
        assert_eq!(fs::read(target.join("user.txt")).unwrap(), b"preserve");
        assert!(stage.join("album/001.jpeg").is_file());
        let target = root.path().join("new-album");
        let saved = finalize_album(&identity, &result, &stage, &target, |_, _, _| Ok(())).unwrap();
        let files: Vec<AlbumFile> = serde_json::from_value(result["files"].clone()).unwrap();
        assert_eq!(
            validate_album(&saved.path, &files).unwrap(),
            body.len() as u64
        );
        fs::write(saved.path.join("001.jpeg"), b"\xff\xd8\xffchanged").unwrap();
        assert!(validate_album(&saved.path, &files).is_err());
    }

    #[test]
    fn live_album_requires_verified_clip_before_commit_and_recovery() {
        let root = tempfile::tempdir().unwrap();
        let stage = root.path().join("stage");
        let album = stage.join("album");
        fs::create_dir_all(&album).unwrap();
        let still = b"\xff\xd8\xfffixture";
        let clip = b"\0\0\0\x18ftypmp42live-fixture";
        fs::write(album.join("001.jpeg"), still).unwrap();
        let total = (still.len() + clip.len()) as u64;
        let mut identity = video();
        identity.kind = "image_album".into();
        identity.resolver = "dtk".into();
        let result = json!({"platform":"tiktok","video_id":"123","kind":"image_album","bytes":total,
            "files":[{"filename":"001.jpeg","bytes":still.len(),"sha256":format!("{:x}",Sha256::digest(still)),
                "quality_source":"high_definition","video":{"filename":"001.mp4","bytes":clip.len(),
                    "sha256":format!("{:x}",Sha256::digest(clip))}}]});
        let files: Vec<AlbumFile> = serde_json::from_value(result["files"].clone()).unwrap();
        let target = root.path().join("saved");
        assert!(
            finalize_album(&identity, &result, &stage, &target, |_, _, _| panic!(
                "must not commit missing clip"
            ))
            .is_err()
        );
        assert!(!target.exists());
        fs::write(album.join("001.mp4"), b"\0\0\0\x18ftypmp42bad!-fixture").unwrap();
        assert!(
            finalize_album(&identity, &result, &stage, &target, |_, _, _| panic!(
                "must not commit corrupt clip"
            ))
            .is_err()
        );
        fs::write(album.join("001.mp4"), clip).unwrap();
        let mut invalid = files.clone();
        invalid[0].video.as_mut().unwrap().filename = "../outside.mp4".into();
        assert!(validate_album(&album, &invalid).is_err());
        let mut image_clip = files.clone();
        let image = b"\0\0\0\x18ftypavifimage-fixture";
        fs::write(album.join("001.mp4"), image).unwrap();
        let video = image_clip[0].video.as_mut().unwrap();
        video.bytes = image.len() as u64;
        video.sha256 = format!("{:x}", Sha256::digest(image));
        assert!(validate_album(&album, &image_clip).is_err());
        fs::write(album.join("001.mp4"), clip).unwrap();
        let saved = finalize_album(&identity, &result, &stage, &target, |_, bytes, manifest| {
            assert_eq!(bytes, total);
            assert!(manifest[0].video.is_some());
            Ok(())
        })
        .unwrap();
        assert_eq!(validate_album(&saved.path, &files).unwrap(), total);
        fs::remove_file(saved.path.join("001.mp4")).unwrap();
        assert!(validate_album(&saved.path, &files).is_err());
    }
}
