//! Local output preparation using the existing bounded FFmpeg process owner.
use crate::{download_options::OutputPreset, local_media};
use anyhow::{bail, Context, Result};
use serde_json::Value;
use std::{
    ffi::OsString,
    path::{Path, PathBuf},
    time::Duration,
};
use tokio::sync::{watch, Semaphore, SemaphorePermit};

// Each encoder buffers many full-size frames. Serialize actual video encoding
// independently of the scheduler's reservations for staged output.
static VIDEO_TRANSCODE: Semaphore = Semaphore::const_new(1);

#[cfg(test)]
pub(crate) async fn hold_video_encoder() -> SemaphorePermit<'static> {
    VIDEO_TRANSCODE.acquire().await.unwrap()
}

async fn video_permit(
    encode: bool,
    cancel: &mut watch::Receiver<bool>,
) -> Result<Option<SemaphorePermit<'static>>> {
    if !encode {
        return Ok(None);
    }
    tokio::select! {
        biased;
        _ = cancel.wait_for(|v| *v) => bail!("CANCELED"),
        permit = VIDEO_TRANSCODE.acquire() => Ok(Some(permit?)),
    }
}

pub(crate) struct Tools {
    ffmpeg: PathBuf,
    ffprobe: PathBuf,
}
pub(crate) async fn tools(
    preset: OutputPreset,
    album: bool,
    runtime: &[PathBuf],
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
    let video_compatible = preset.accepts_video_codec(vcodec);
    let audio_compatible = acodec.is_none_or(|codec| preset.accepts_audio_codec(codec));
    let compatible = video_compatible && audio_compatible;
    if !preset.audio() && !resize && compatible && result["container"] == target {
        for field in ["width", "height", "duration_ms"] {
            result[field] = attrs[field].clone();
        }
        return Ok(result);
    }
    let encode_video = !preset.audio() && (resize || !video_compatible);
    let prepared = directory.join(format!("prepared.{target}"));
    let mut args: Vec<OsString> = [
        "-nostdin",
        "-v",
        "error",
        "-xerror",
        "-n",
        "-protocol_whitelist",
        "file",
    ]
    .into_iter()
    .map(Into::into)
    .collect();
    if encode_video {
        // Input thread options apply to the decoder, before -i.
        args.extend(["-threads:v", "2", "-filter_threads", "2"].map(Into::into));
    }
    args.push("-i".into());
    args.push(source.as_os_str().to_owned());
    if preset.audio() {
        args.extend(["-map", "0:a:0", "-vn"].map(Into::into));
        args.extend(
            if audio_compatible {
                vec!["-c:a", "copy"]
            } else {
                match preset {
                    OutputPreset::Mp3 => vec!["-c:a", "libmp3lame", "-q:a", "2"],
                    OutputPreset::Aac => vec!["-c:a", "aac", "-b:a", "192k"],
                    OutputPreset::Flac => vec!["-c:a", "flac"],
                    _ => unreachable!(),
                }
            }
            .into_iter()
            .map(Into::into),
        );
    } else {
        args.extend(["-map", "0:v:0", "-map", "0:a:0?"].map(Into::into));
        if !encode_video {
            args.extend(["-c:v", "copy"].map(Into::into));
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
                ]
                .map(Into::into),
            );
        } else {
            args.extend(
                [
                    "-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p",
                ]
                .map(Into::into),
            );
        }
        if encode_video {
            let cpus = std::thread::available_parallelism().map_or(1, usize::from);
            args.push("-threads:v".into());
            args.push((cpus / 3).clamp(1, 8).to_string().into());
        }
        if audio.is_some() {
            args.extend(
                [
                    "-c:a",
                    if audio_compatible {
                        "copy"
                    } else if target == "webm" {
                        "libopus"
                    } else {
                        "aac"
                    },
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
    let permit = video_permit(encode_video, &mut cancel).await?;
    let conversion = local_media::run(&tools.ffmpeg, &args, Duration::from_secs(1800), async {
        let _ = cancel.wait_for(|v| *v).await;
    })
    .await;
    drop(permit);
    conversion.map_err(|e| {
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
    async fn only_video_encodes_wait_and_waiters_can_cancel() {
        use futures_util::FutureExt;

        let (_active_tx, mut active) = watch::channel(false);
        let running = video_permit(true, &mut active).await.unwrap().unwrap();
        let (tx, mut waiting) = watch::channel(false);
        let mut next = std::pin::pin!(video_permit(true, &mut waiting));
        assert!(futures_util::poll!(&mut next).is_pending());
        let copy = video_permit(false, &mut active).now_or_never().unwrap();
        assert!(copy.unwrap().is_none());
        tx.send_replace(true);
        let canceled = next.now_or_never().unwrap().unwrap_err();
        assert_eq!(canceled.to_string(), "CANCELED");
        drop(running);
        let resumed = video_permit(true, &mut active).now_or_never().unwrap();
        assert!(resumed.unwrap().is_some());
    }

    async fn packet_hashes(tools: &Tools, path: &Path, stream: &str) -> Value {
        let mut args: Vec<OsString> = [
            "-v",
            "error",
            "-select_streams",
            stream,
            "-show_packets",
            "-show_data_hash",
            "sha256",
            "-show_entries",
            "packet=data_hash",
            "-of",
            "json",
        ]
        .map(Into::into)
        .into();
        args.push(path.as_os_str().into());
        let output = local_media::run(
            &tools.ffprobe,
            &args,
            Duration::from_secs(20),
            std::future::pending(),
        )
        .await
        .unwrap();
        let output: Value = serde_json::from_slice(&output).unwrap();
        assert!(!output["packets"].as_array().unwrap().is_empty());
        // Framing/edit-list side data can change between containers; the encoded
        // payload hashes must stay identical, in order, when a stream is copied.
        Value::Array(
            output["packets"]
                .as_array()
                .unwrap()
                .iter()
                .map(|packet| Value::from(packet["data_hash"].as_str().unwrap()))
                .collect(),
        )
    }

    #[tokio::test]
    #[ignore = "requires existing FFmpeg/FFprobe; run explicitly for stream-copy acceptance"]
    async fn compatible_streams_keep_encoded_packets_and_avoid_size_inflation() {
        let root = tempfile::tempdir().unwrap();
        let (_sender, cancel) = watch::channel(false);
        let tools = tools(OutputPreset::Mp4Best, false, &[root.path().to_owned()], cancel.clone())
            .await
            .unwrap()
            .unwrap();
        let cases = [
            ("libx264", "aac", "mp4", OutputPreset::Mp4Best, true, true),
            (
                "libx264",
                "libopus",
                "mkv",
                OutputPreset::Mp4Best,
                true,
                false,
            ),
            ("libx265", "aac", "mp4", OutputPreset::Mp4Best, false, true),
            (
                "libvpx-vp9",
                "aac",
                "mkv",
                OutputPreset::WebmBest,
                true,
                false,
            ),
            ("libx264", "aac", "mp4", OutputPreset::MkvBest, true, true),
            ("libx264", "aac", "mp4", OutputPreset::Aac, false, true),
            (
                "libx264",
                "libmp3lame",
                "mkv",
                OutputPreset::Mp3,
                false,
                true,
            ),
            ("libx264", "flac", "mkv", OutputPreset::Flac, false, true),
        ];
        for (index, (vcodec, acodec, container, preset, copy_video, copy_audio)) in
            cases.into_iter().enumerate()
        {
            let dir = root.path().join(index.to_string());
            std::fs::create_dir(&dir).unwrap();
            let source = dir.join(format!("video.{container}"));
            let mut args: Vec<OsString> = [
                "-nostdin",
                "-v",
                "error",
                "-f",
                "lavfi",
                "-i",
                "testsrc2=s=96x160:r=12:d=0.5",
                "-f",
                "lavfi",
                "-i",
                "sine=frequency=440:duration=0.5",
                "-c:v",
                vcodec,
                "-c:a",
                acodec,
                "-shortest",
            ]
            .map(Into::into)
            .into();
            if vcodec == "libx265" {
                args.extend(
                    ["-x265-params", "pools=1:frame-threads=1:log-level=error"].map(Into::into),
                );
            }
            args.push(source.as_os_str().into());
            local_media::run(
                &tools.ffmpeg,
                &args,
                Duration::from_secs(30),
                std::future::pending(),
            )
            .await
            .unwrap();
            let before = std::fs::read(&source).unwrap();
            let video_packets = packet_hashes(&tools, &source, "v:0").await;
            let audio_packets = packet_hashes(&tools, &source, "a:0").await;
            let result = prepare(preset, Some(&tools), json!({"filename":format!("video.{container}"),"container":container,"bytes":before.len(),"format_id":"source"}), &dir, cancel.clone()).await.unwrap();
            let output = dir.join(result["filename"].as_str().unwrap());
            assert_eq!(result["format_id"], "source");
            if index == 0 {
                assert_eq!(
                    std::fs::read(&output).unwrap(),
                    before,
                    "compatible MP4 must stay byte-identical"
                );
            }
            if copy_video {
                assert_eq!(
                    packet_hashes(&tools, &output, "v:0").await,
                    video_packets,
                    "video re-encoded for {preset:?}"
                );
            }
            if copy_audio {
                let probe_path = if preset == OutputPreset::Aac {
                    // Strip ADTS framing again before comparing the encoded AAC payload.
                    let normalized = dir.join("audio.m4a");
                    let args: Vec<OsString> = vec![
                        OsString::from("-nostdin"),
                        "-v".into(),
                        "error".into(),
                        "-i".into(),
                        output.as_os_str().into(),
                        "-c:a".into(),
                        "copy".into(),
                        normalized.as_os_str().into(),
                    ];
                    local_media::run(
                        &tools.ffmpeg,
                        &args,
                        Duration::from_secs(20),
                        std::future::pending(),
                    )
                    .await
                    .unwrap();
                    normalized
                } else {
                    output.clone()
                };
                assert_eq!(
                    packet_hashes(&tools, &probe_path, "a:0").await,
                    audio_packets,
                    "audio re-encoded for {preset:?}"
                );
            }
            let actual = local_media::streams(&output, &tools.ffprobe, std::future::pending())
                .await
                .unwrap();
            let streams = actual["streams"].as_array().unwrap();
            if preset == OutputPreset::Mp4Best {
                assert_eq!(
                    streams.iter().find(|s| s["codec_type"] == "video").unwrap()["codec_name"],
                    "h264"
                );
                assert_eq!(
                    streams.iter().find(|s| s["codec_type"] == "audio").unwrap()["codec_name"],
                    "aac"
                );
            }
            if preset.audio() {
                assert!(streams.iter().all(|s| s["codec_type"] == "audio"));
                assert!(result["width"].is_null() && result["height"].is_null());
            }
        }
    }
    #[tokio::test]
    #[ignore = "requires existing FFmpeg/FFprobe; run explicitly for output acceptance"]
    async fn real_output_presets_audio_validation_and_cancellation() {
        let root = tempfile::tempdir().unwrap();
        let (_sender, cancel) = watch::channel(false);
        let tools = tools(OutputPreset::Mp4Best, false, &[root.path().to_owned()], cancel.clone())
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
        tools(OutputPreset::Original, false, &[root.to_owned()], cancel.clone())
            .await
            .unwrap()
            .is_none()
            && tools(OutputPreset::Mp3, true, &[root.to_owned()], cancel)
                .await
                .unwrap()
                .is_none()
    }
}
