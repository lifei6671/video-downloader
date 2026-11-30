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
                // Match the requested ceiling first, then container and quality. If
                // every source exceeds the ceiling, select the closest larger one.
                (
                    size > 0,
                    if has_within || self.ceiling().is_none() {
                        size
                    } else {
                        u64::MAX - size
                    },
                    preferred.is_some_and(|ext| f["container"] == ext),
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
    fn matches_container_and_ceiling_without_changing_legacy_selection() {
        let video = json!({"formats":[{"format_id":"4k","container":"webm","width":3840,"height":2160},{"format_id":"1080","container":"mp4","width":1920,"height":1080},{"format_id":"720","container":"mp4","width":1280,"height":720}]});
        assert_eq!(OutputPreset::Mp4Best.select(&video).as_deref(), Some("4k"));
        assert_eq!(OutputPreset::Mp4_720.select(&video).as_deref(), Some("720"));
        assert_eq!(OutputPreset::WebmBest.select(&video).as_deref(), Some("4k"));
        assert_eq!(OutputPreset::Original.select(&video), None);
        assert!(serde_json::from_str::<OutputPreset>("\"invalid\"").is_err());
    }
}
