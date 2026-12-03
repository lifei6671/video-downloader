//! Download intent captured before queueing; source identity stays independent.
use anyhow::{Context, Result};
use serde::{Deserialize, Serialize};
use serde_json::Value;

#[derive(Clone, Copy, Debug, Default, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
pub enum OutputPreset {
    Mp4Best,
    Mp4_1080,
    Mp4_720,
    WebmBest,
    MkvBest,
    #[default]
    Original,
    Mp3,
    Aac,
    Flac,
}
impl OutputPreset {
    pub fn is_original(&self) -> bool {
        *self == Self::Original
    }
    pub fn audio(self) -> bool {
        matches!(self, Self::Mp3 | Self::Aac | Self::Flac)
    }
    pub fn container(self) -> Option<&'static str> {
        Some(match self {
            Self::Original => return None,
            Self::Mp4Best | Self::Mp4_1080 | Self::Mp4_720 => "mp4",
            Self::WebmBest => "webm",
            Self::MkvBest => "mkv",
            Self::Mp3 => "mp3",
            Self::Aac => "aac",
            Self::Flac => "flac",
        })
    }
    pub fn ceiling(self) -> Option<u64> {
        match self {
            Self::Mp4_1080 => Some(1080),
            Self::Mp4_720 => Some(720),
            _ => None,
        }
    }
    pub(crate) fn accepts_video_codec(self, codec: &str) -> bool {
        let codec = codec.to_ascii_lowercase();
        match self {
            Self::Mp4Best | Self::Mp4_1080 | Self::Mp4_720 => {
                codec == "h264" || codec == "h.264" || codec.starts_with("avc")
            }
            Self::WebmBest => ["vp8", "vp9", "vp09", "av1", "av01"]
                .iter()
                .any(|prefix| codec.starts_with(prefix)),
            Self::MkvBest | Self::Original => true,
            _ => false,
        }
    }
    pub(crate) fn accepts_audio_codec(self, codec: &str) -> bool {
        let codec = codec.to_ascii_lowercase();
        match self {
            Self::Mp4Best | Self::Mp4_1080 | Self::Mp4_720 | Self::Aac => {
                codec == "aac" || codec.starts_with("mp4a")
            }
            Self::WebmBest => matches!(codec.as_str(), "opus" | "vorbis"),
            Self::Mp3 => codec == "mp3",
            Self::Flac => codec == "flac",
            Self::MkvBest | Self::Original => true,
        }
    }
    pub(crate) fn select(self, video: &Value) -> Option<String> {
        if video["kind"] == "image_album" || self.is_original() {
            return None;
        }
        let formats = video["formats"].as_array()?;
        let dimension = |f: &Value| {
            f["width"]
                .as_u64()
                .zip(f["height"].as_u64())
                .map_or(0, |(w, h)| w.min(h))
        };
        let within = |f: &Value| {
            self.ceiling()
                .is_none_or(|limit| dimension(f) > 0 && dimension(f) <= limit)
        };
        let has_within = formats.iter().any(within);
        let preferred = self
            .container()
            .filter(|_| !self.audio() && self != Self::MkvBest);
        formats
            .iter()
            .filter(|f| !has_within || within(f))
            .max_by_key(|f| {
                let size = dimension(f);
                let needs_resize = self.ceiling().is_some() && !has_within;
                // Resolution comes before encoding compatibility. If every source
                // exceeds the ceiling, take the closest larger source for resizing.
                let resolution = if self.audio() {
                    0
                } else if needs_resize {
                    u64::MAX - size
                } else {
                    size
                };
                (
                    // Video dimensions do not decide audio extraction suitability.
                    !self.audio() && size > 0,
                    resolution,
                    self != Self::MkvBest
                        && !self.audio()
                        && f["codec"]
                            .as_str()
                            .is_some_and(|codec| self.accepts_video_codec(codec)),
                    self != Self::MkvBest
                        && f["audio_codec"]
                            .as_str()
                            .is_some_and(|codec| self.accepts_audio_codec(codec)),
                    preferred.is_some_and(|ext| f["container"] == ext),
                    if self.audio() { size } else { 0 },
                    (f["fps"]
                        .as_f64()
                        .filter(|n| n.is_finite() && *n >= 0.0)
                        .unwrap_or(0.0)
                        * 1000.0) as u64,
                    (f["tbr"]
                        .as_f64()
                        .filter(|n| n.is_finite() && *n >= 0.0)
                        .unwrap_or(0.0)
                        * 1000.0) as u64,
                )
            })?["format_id"]
            .as_str()
            .map(str::to_owned)
    }
}

pub(crate) fn init(db: &rusqlite::Connection) -> Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS download_preferences(id INTEGER PRIMARY KEY CHECK(id=1),preset TEXT NOT NULL,clipboard INTEGER NOT NULL CHECK(clipboard IN(0,1))); ").context("DATABASE_ERROR")?;
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn fractional_bitrate_and_frame_rate_keep_quality_order() {
        let video = json!({"formats":[{"format_id":"high","container":"mp4","width":1920,"height":1080,"fps":29.97,"tbr":5000.5},{"format_id":"low","container":"mp4","width":1920,"height":1080,"fps":29.97,"tbr":1000.5}]});
        assert_eq!(
            OutputPreset::Mp4Best.select(&video).as_deref(),
            Some("high")
        );
        let mut video = video;
        video["formats"][1]["fps"] = 30.01.into();
        assert_eq!(OutputPreset::Mp4Best.select(&video).as_deref(), Some("low"));
    }
    #[test]
    fn ceiling_respects_portrait_unknown_sizes_and_smallest_larger_source() {
        let video = json!({"formats":[{"format_id":"unknown","container":"mp4"},{"format_id":"large","container":"mp4","width":2160,"height":3840},{"format_id":"near","container":"webm","width":1080,"height":1920}]});
        assert_eq!(
            OutputPreset::Mp4_720.select(&video).as_deref(),
            Some("near")
        );
        assert_eq!(
            OutputPreset::Mp4_1080.select(&video).as_deref(),
            Some("near")
        );
        assert_eq!(
            OutputPreset::Mp4Best.select(&video).as_deref(),
            Some("large")
        );
        assert!(OutputPreset::Mp3
            .select(&json!({"kind":"image_album","formats":video["formats"]}))
            .is_none());
        for (preset, id) in [
            (OutputPreset::Mp4Best, "mp4_best"),
            (OutputPreset::Mp4_1080, "mp4_1080"),
            (OutputPreset::Mp4_720, "mp4_720"),
            (OutputPreset::MkvBest, "mkv_best"),
        ] {
            assert_eq!(serde_json::to_value(preset).unwrap(), id);
        }
    }
    #[test]
    fn resolution_precedes_container_without_changing_ceiling_or_original() {
        let video = json!({"formats":[{"format_id":"4k","container":"webm","width":3840,"height":2160},{"format_id":"1080","container":"mp4","width":1920,"height":1080},{"format_id":"720","container":"mp4","width":1280,"height":720}]});
        assert_eq!(OutputPreset::Mp4Best.select(&video).as_deref(), Some("4k"));
        assert_eq!(OutputPreset::Mp4_720.select(&video).as_deref(), Some("720"));
        assert_eq!(OutputPreset::WebmBest.select(&video).as_deref(), Some("4k"));
        assert_eq!(OutputPreset::Original.select(&video), None);
        assert!(serde_json::from_str::<OutputPreset>("\"invalid\"").is_err());
    }
    #[test]
    fn mp4_prefers_compatibility_only_at_the_highest_resolution() {
        let mut video = json!({"formats":[
            {"format_id":"hevc","container":"mp4","codec":"h265","audio_codec":"aac","width":2160,"height":3840,"fps":60,"tbr":9000},
            {"format_id":"h264-opus","container":"mp4","codec":"h264","audio_codec":"opus","width":2160,"height":3840},
            {"format_id":"h264-aac","container":"mp4","codec":"h264","audio_codec":"aac","width":1080,"height":1920}
        ]});
        assert_eq!(
            OutputPreset::Mp4Best.select(&video).as_deref(),
            Some("h264-opus")
        );
        assert_eq!(
            OutputPreset::MkvBest.select(&video).as_deref(),
            Some("hevc")
        );
        assert_eq!(OutputPreset::Original.select(&video), None);
        assert_eq!(video["formats"].as_array().unwrap().len(), 3);
        video["formats"].as_array_mut().unwrap().remove(1);
        assert_eq!(
            OutputPreset::Mp4Best.select(&video).as_deref(),
            Some("hevc")
        );
        video["formats"][1]["width"] = 2160.into();
        video["formats"][1]["height"] = 3840.into();
        assert_eq!(
            OutputPreset::Mp4Best.select(&video).as_deref(),
            Some("h264-aac")
        );
    }

    #[test]
    fn reported_douyin_1440p_hevc_is_not_replaced_by_1080p_avc() {
        let video = json!({"kind":"video","formats":[
            {"format_id":"1440p-hevc","container":"mp4","codec":"h265","audio_codec":"aac","width":1440,"height":2560,"fps":30,"tbr":999,"filesize":753932},
            {"format_id":"1080p-avc","container":"mp4","codec":"h264","audio_codec":"aac","width":1080,"height":1920,"fps":null,"tbr":1160,"filesize":875314},
            {"format_id":"720p-avc","container":"mp4","codec":"h264","audio_codec":"aac","width":720,"height":1280,"tbr":891}
        ]});
        for preset in [
            OutputPreset::Mp4Best,
            OutputPreset::WebmBest,
            OutputPreset::MkvBest,
        ] {
            assert_eq!(preset.select(&video).as_deref(), Some("1440p-hevc"));
        }
        assert_eq!(
            OutputPreset::Mp4_1080.select(&video).as_deref(),
            Some("1080p-avc")
        );
        assert_eq!(
            OutputPreset::Mp4_720.select(&video).as_deref(),
            Some("720p-avc")
        );
        assert_eq!(OutputPreset::Original.select(&video), None);
    }
    #[test]
    fn compatibility_never_bypasses_ceiling_and_nearest_larger_source_still_wins() {
        let mut video = json!({"formats":[
            {"format_id":"h264-4k","container":"mp4","codec":"h264","audio_codec":"aac","width":2160,"height":3840},
            {"format_id":"hevc-1080","container":"mp4","codec":"h265","audio_codec":"aac","width":1080,"height":1920}
        ]});
        assert_eq!(
            OutputPreset::Mp4_1080.select(&video).as_deref(),
            Some("hevc-1080")
        );
        assert_eq!(
            OutputPreset::Mp4_720.select(&video).as_deref(),
            Some("hevc-1080")
        );
        video["formats"].as_array_mut().unwrap().push(json!({
            "format_id":"h264-576","container":"mp4","codec":"h264","audio_codec":"aac","width":576,"height":1024
        }));
        assert_eq!(
            OutputPreset::Mp4_1080.select(&video).as_deref(),
            Some("hevc-1080")
        );
        assert_eq!(
            OutputPreset::Mp4_720.select(&video).as_deref(),
            Some("h264-576")
        );
    }
    #[test]
    fn webm_prioritizes_resolution_and_audio_presets_match_their_own_codecs() {
        let video = json!({"formats":[
            {"format_id":"mp4","container":"mp4","codec":"h264","audio_codec":"aac","width":2160,"height":3840},
            {"format_id":"webm","container":"webm","codec":"vp09.00.51.08","audio_codec":"opus","width":1080,"height":1920},
            {"format_id":"flac","container":"mp4","codec":"h264","audio_codec":"flac","width":720,"height":1280},
            {"format_id":"mp3","container":"mp4","codec":"h264","audio_codec":"mp3","width":720,"height":1280}
        ]});
        assert_eq!(
            OutputPreset::WebmBest.select(&video).as_deref(),
            Some("mp4")
        );
        assert_eq!(OutputPreset::Aac.select(&video).as_deref(), Some("mp4"));
        assert_eq!(OutputPreset::Flac.select(&video).as_deref(), Some("flac"));
        assert_eq!(OutputPreset::Mp3.select(&video).as_deref(), Some("mp3"));
        assert!(OutputPreset::Mp4Best.accepts_video_codec("avc1.640028"));
        assert!(OutputPreset::Mp4Best.accepts_audio_codec("mp4a.40.2"));
    }

    #[test]
    fn legacy_cached_h264_without_fps_beats_hevc_that_would_need_reencoding() {
        // Same public source attributes as the reported 6.2MB HEVC / 8.6MB AVC
        // clip. The missing AVC fps previously let HEVC win and grow to 27.2MB.
        let video = json!({"formats":[
            {"format_id":"hevc","container":"mp4","codec":"h265","width":1080,"height":1920,"fps":30,"tbr":3982,"filesize":6156350},
            {"format_id":"avc","container":"mp4","codec":"h264","width":1080,"height":1920,"fps":null,"tbr":5574,"filesize":8616965},
            {"format_id":"avc-small","container":"mp4","codec":"h264","width":720,"height":1280,"fps":30,"tbr":3613,"filesize":5586112}
        ]});
        for preset in [OutputPreset::Mp4Best, OutputPreset::Mp4_1080] {
            assert_eq!(preset.select(&video).as_deref(), Some("avc"));
        }
        assert_eq!(
            OutputPreset::Mp4_720.select(&video).as_deref(),
            Some("avc-small")
        );
        assert_eq!(OutputPreset::Original.select(&video), None);
    }

    #[test]
    fn audio_matching_does_not_depend_on_video_dimensions() {
        for (preset, codec, other) in [
            (OutputPreset::Mp3, "mp3", "aac"),
            (OutputPreset::Aac, "aac", "opus"),
            (OutputPreset::Flac, "flac", "aac"),
        ] {
            let video = json!({"formats":[
                {"format_id":"unknown-size-match","container":"mp4","codec":"h264","audio_codec":codec},
                {"format_id":"known-size-other","container":"mp4","codec":"h264","audio_codec":other,"width":2160,"height":3840}
            ]});
            assert_eq!(preset.select(&video).as_deref(), Some("unknown-size-match"));
        }
    }
}
