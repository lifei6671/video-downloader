//! Local output preparation using the existing bounded FFmpeg process owner.
use crate::{download_options::OutputPreset, local_media};
use anyhow::{bail, Context, Result};
use serde_json::Value;
use std::{
    ffi::OsString,
    path::{Path, PathBuf},
    time::Duration,
};
use tokio::sync::watch;

pub(crate) struct Tools {
    ffmpeg: PathBuf,
    ffprobe: PathBuf,
}
pub(crate) async fn tools(
    preset: OutputPreset,
    album: bool,
    runtime: &Path,
    mut cancel: watch::Receiver<bool>,
) -> Result<Option<Tools>> {
    if preset.is_original() || album {
        return Ok(None);
    }
    let ffmpeg = local_media::tool("ffmpeg", runtime, async {
        let _ = cancel.wait_for(|v| *v).await;
    })
    .await
    .map_err(|e| {
        if e.to_string() == "CANCELED" {
            e
        } else {
            anyhow::anyhow!("FFMPEG_UNAVAILABLE")
        }
    })?;
    let ffprobe = local_media::tool("ffprobe", runtime, async {
        let _ = cancel.wait_for(|v| *v).await;
    })
    .await?;
    Ok(Some(Tools { ffmpeg, ffprobe }))
}

pub(crate) async fn prepare(
    preset: OutputPreset,
    tools: Option<&Tools>,
    mut result: Value,
    directory: &Path,
    mut cancel: watch::Receiver<bool>,
) -> Result<Value> {
    let Some(tools) = tools else {
        return Ok(result);
    };
    let filename = result["filename"]
        .as_str()
        .context("INVALID_ENGINE_RESULT")?;
    if !matches!(
        filename,
        "video.mp4" | "video.webm" | "video.mov" | "video.mkv"
    ) {
        bail!("INVALID_ENGINE_RESULT");
    }
    let source = directory.join(filename);
    let info = local_media::streams(&source, &tools.ffprobe, async {
        let _ = cancel.wait_for(|v| *v).await;
    })
    .await?;
    let streams = info["streams"]
        .as_array()
        .context("INVALID_MEDIA_CONTENT")?;
    let video = streams
        .iter()
        .find(|s| s["codec_type"] == "video" && s["disposition"]["attached_pic"] != 1)
        .context("INVALID_MEDIA_CONTENT")?;
    let audio = streams.iter().find(|s| s["codec_type"] == "audio");
    if preset.audio() && audio.is_none() {
        bail!("AUDIO_UNAVAILABLE");
    }
    let attrs = local_media::attributes(&info)?;
    let width = attrs["width"].as_u64().unwrap_or(0);
    let height = attrs["height"].as_u64().unwrap_or(0);
    let resize = preset
        .ceiling()
        .is_some_and(|limit| width.min(height) > limit);
    let target = preset.container().context("CONFIG_INVALID")?;
    let vcodec = video["codec_name"].as_str().unwrap_or("");
    let acodec = audio.and_then(|s| s["codec_name"].as_str());
    let compatible = match target {
        "mp4" => vcodec == "h264" && acodec.is_none_or(|c| c == "aac"),
        "webm" => {
            matches!(vcodec, "vp8" | "vp9" | "av1")
                && acodec.is_none_or(|c| matches!(c, "opus" | "vorbis"))
        }
        "mkv" => true,
        _ => false,
    };
    if !preset.audio() && !resize && compatible && result["container"] == target {
        for field in ["width", "height", "duration_ms"] {
            result[field] = attrs[field].clone();
        }
        return Ok(result);
    }
    let prepared = directory.join(format!("prepared.{target}"));
    let mut args: Vec<OsString> = [
        "-nostdin",
        "-v",
        "error",
        "-xerror",
        "-n",
        "-protocol_whitelist",
        "file",
        "-i",
    ]
    .into_iter()
    .map(Into::into)
    .collect();
    args.push(source.as_os_str().to_owned());
    if preset.audio() {
        args.extend(["-map", "0:a:0", "-vn"].map(Into::into));
        args.extend(
            match preset {
                OutputPreset::Mp3 => vec!["-c:a", "libmp3lame", "-q:a", "2"],
                OutputPreset::Aac => vec!["-c:a", "aac", "-b:a", "192k"],
                OutputPreset::Flac => vec!["-c:a", "flac"],
                _ => unreachable!(),
            }
            .into_iter()
            .map(Into::into),
        );
    } else {
        args.extend(["-map", "0:v:0", "-map", "0:a:0?"].map(Into::into));
        if compatible && !resize {
            args.extend(["-c", "copy"].map(Into::into));
        } else if target == "webm" {
            args.extend(
                [
                    "-c:v",
                    "libvpx-vp9",
                    "-crf",
                    "30",
                    "-b:v",
                    "0",
                    "-cpu-used",
                    "4",
                    "-c:a",
                    "libopus",
                ]
                .map(Into::into),
            );
        } else {
            args.extend(
                [
                    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
                    "-c:a", "aac",
                ]
                .map(Into::into),
            );
        }
        if resize {
            let limit = preset.ceiling().unwrap();
            args.push("-vf".into());
            args.push(
                if width >= height {
                    format!("scale=-2:{limit}")
                } else {
                    format!("scale={limit}:-2")
                }
                .into(),
            );
        }
    }
    args.extend(["-map_metadata", "-1"].map(Into::into));
    if target == "mp4" {
        args.extend(["-movflags", "+faststart"].map(Into::into));
    }
    args.push(prepared.as_os_str().to_owned());
    local_media::run(&tools.ffmpeg, &args, Duration::from_secs(1800), async {
        let _ = cancel.wait_for(|v| *v).await;
    })
    .await
    .map_err(|e| {
        if matches!(e.to_string().as_str(), "CANCELED" | "TIMEOUT") {
            e
        } else {
            anyhow::anyhow!("MEDIA_CONVERSION_FAILED")
        }
    })?;
    let output = local_media::streams(&prepared, &tools.ffprobe, async {
        let _ = cancel.wait_for(|v| *v).await;
    })
    .await?;
    if preset.audio() {
        let streams = output["streams"]
            .as_array()
            .context("INVALID_MEDIA_CONTENT")?;
        if !streams.iter().any(|s| s["codec_type"] == "audio")
            || streams.iter().any(|s| s["codec_type"] == "video")
        {
            bail!("INVALID_MEDIA_CONTENT");
        }
        result["width"] = Value::Null;
        result["height"] = Value::Null;
    } else {
        let attrs = local_media::attributes(&output)?;
        for field in ["width", "height", "duration_ms"] {
            result[field] = attrs[field].clone();
        }
    }
    let target_path = directory.join(format!("video.{target}"));
    if target_path == source {
        std::fs::remove_file(&source).context("IO_ERROR")?;
    } else if target_path.exists() {
        bail!("IO_ERROR");
    }
    std::fs::rename(&prepared, &target_path).context("IO_ERROR")?;
    result["filename"] = format!("video.{target}").into();
    result["container"] = target.into();
    result["bytes"] = std::fs::metadata(&target_path)
        .context("IO_ERROR")?
        .len()
        .into();
    Ok(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;
    #[tokio::test]
    #[ignore = "requires existing FFmpeg/FFprobe; run explicitly for output acceptance"]
    async fn real_output_presets_audio_validation_and_cancellation() {
        let root = tempfile::tempdir().unwrap();
        let (_sender, cancel) = watch::channel(false);
        let tools = tools(OutputPreset::Mp4Best, false, root.path(), cancel.clone())
            .await
            .unwrap()
            .unwrap();
        let original = root.path().join("original.mp4");
        let mut args: Vec<OsString> = [
            "-nostdin",
            "-v",
            "error",
            "-f",
            "lavfi",
            "-i",
            "color=c=blue:s=1920x1080:r=5:d=0.4",
            "-f",
            "lavfi",
            "-i",
            "sine=frequency=440:duration=0.4",
            "-c:v",
            "libx264",
            "-pix_fmt",
            "yuv420p",
            "-c:a",
            "aac",
            "-shortest",
        ]
        .map(Into::into)
        .into();
        args.push(original.as_os_str().into());
        local_media::run(
            &tools.ffmpeg,
            &args,
            Duration::from_secs(30),
            std::future::pending(),
        )
        .await
        .unwrap();
        for preset in [
            OutputPreset::Mp4Best,
            OutputPreset::Mp4_1080,
            OutputPreset::Mp4_720,
            OutputPreset::WebmBest,
            OutputPreset::MkvBest,
            OutputPreset::Original,
            OutputPreset::Mp3,
            OutputPreset::Aac,
            OutputPreset::Flac,
        ] {
            let dir = root
                .path()
                .join(serde_json::to_string(&preset).unwrap().trim_matches('"'));
            std::fs::create_dir(&dir).unwrap();
            std::fs::copy(&original, dir.join("video.mp4")).unwrap();
            let result = json!({"filename":"video.mp4","container":"mp4","bytes":std::fs::metadata(&original).unwrap().len(),"platform":"youtube","video_id":"abcdefghijk","format_id":"source"});
            let result = prepare(
                preset,
                if preset.is_original() {
                    None
                } else {
                    Some(&tools)
                },
                result,
                &dir,
                cancel.clone(),
            )
            .await
            .unwrap();
            let path = dir.join(result["filename"].as_str().unwrap());
            assert!(
                crate::files::video_recovery_valid(&path, result["bytes"].as_u64().unwrap()),
                "{preset:?}"
            );
            assert_eq!(result["format_id"], "source");
            let output = local_media::streams(&path, &tools.ffprobe, std::future::pending())
                .await
                .unwrap();
            let streams = output["streams"].as_array().unwrap();
            if preset.audio() {
                assert!(streams.iter().all(|s| s["codec_type"] == "audio"));
                assert_eq!(
                    streams[0]["codec_name"],
                    match preset {
                        OutputPreset::Mp3 => "mp3",
                        OutputPreset::Aac => "aac",
                        _ => "flac",
                    }
                );
                assert!(result["width"].is_null());
            } else {
                let video = streams.iter().find(|s| s["codec_type"] == "video").unwrap();
                assert_eq!(
                    video["height"],
                    if preset == OutputPreset::Mp4_720 {
                        720
                    } else {
                        1080
                    }
                );
                if preset == OutputPreset::WebmBest {
                    assert_eq!(video["codec_name"], "vp9");
                }
            }
        }
        let silent = root.path().join("silent");
        std::fs::create_dir(&silent).unwrap();
        let mut args: Vec<OsString> = ["-nostdin", "-v", "error", "-i"].map(Into::into).into();
        args.push(original.as_os_str().into());
        args.extend(["-an", "-c:v", "copy"].map(Into::into));
        args.push(silent.join("video.mp4").into_os_string());
        local_media::run(
            &tools.ffmpeg,
            &args,
            Duration::from_secs(20),
            std::future::pending(),
        )
        .await
        .unwrap();
        let result = json!({"filename":"video.mp4","container":"mp4"});
        assert_eq!(
            prepare(
                OutputPreset::Mp3,
                Some(&tools),
                result.clone(),
                &silent,
                cancel.clone()
            )
            .await
            .unwrap_err()
            .to_string(),
            "AUDIO_UNAVAILABLE"
        );
        let (sender, canceled) = watch::channel(false);
        sender.send_replace(true);
        assert_eq!(
            prepare(
                OutputPreset::WebmBest,
                Some(&tools),
                result,
                &silent,
                canceled
            )
            .await
            .unwrap_err()
            .to_string(),
            "CANCELED"
        );
        assert!(silent.join("video.mp4").exists());
        assert!(!silent.join("video.webm").exists());
        assert!(tools_for_original(root.path()).await);
    }
    async fn tools_for_original(root: &Path) -> bool {
        let (_sender, cancel) = watch::channel(false);
        tools(OutputPreset::Original, false, root, cancel.clone())
            .await
            .unwrap()
            .is_none()
            && tools(OutputPreset::Mp3, true, root, cancel)
                .await
                .unwrap()
                .is_none()
    }
}
