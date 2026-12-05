use super::{cleanup_staging, now, Core, TaskEvent};
use crate::python_bridge::PythonBridge;
use anyhow::{bail, Context, Result};
use rusqlite::{params, Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::{
    io::Write,
    path::{Path, PathBuf},
    sync::Arc,
    time::UNIX_EPOCH,
};
use tokio::sync::watch;
use uuid::Uuid;

const MAX_TEXT: u64 = 16 * 1024 * 1024;
const MODEL: &str = "46e849502a867080d66d351b8dfb1018b607e509";

#[derive(Clone, Debug, Serialize, Deserialize, PartialEq, Eq)]
pub struct Source {
    pub path: PathBuf,
    pub size: u64,
    pub mtime_ns: String,
}
impl Source {
    pub(crate) fn read(path: &Path) -> Result<Self> {
        let path = path.canonicalize().context("FILE_MISSING")?;
        let metadata = path.metadata().context("FILE_MISSING")?;
        if !metadata.is_file() {
            bail!("FILE_MISSING");
        }
        Ok(Self {
            path,
            size: metadata.len(),
            mtime_ns: metadata
                .modified()?
                .duration_since(UNIX_EPOCH)?
                .as_nanos()
                .to_string(),
        })
    }
}
#[derive(Clone, Serialize, Deserialize)]
pub struct TranscriptResult {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub timing: Option<crate::library::TranscriptTiming>,
    pub text: String,
    pub source: Source,
    pub model_revision: String,
    #[serde(default)]
    pub model_name: Option<String>,
    pub pipeline_revision: String,
    #[serde(default)]
    pub backend: Option<String>,
    pub completed_at: u64,
}
#[derive(Clone, Serialize, Deserialize)]
pub struct Snapshot {
    pub task_id: String,
    #[serde(default)]
    pub asset_id: Option<String>,
    #[serde(default)]
    pub file_id: Option<String>,
    pub operation_id: String,
    pub sequence: u64,
    pub state: String,
    pub phase: Option<String>,
    #[serde(default)]
    pub backend: Option<String>,
    #[serde(default)]
    pub completed_segments: Option<u64>,
    #[serde(default)]
    pub total_segments: Option<u64>,
    pub error_code: Option<String>,
    pub updated_at: u64,
    pub result: Option<TranscriptResult>,
    pub has_result: bool,
    pub source_changed: bool,
}
impl Snapshot {
    pub fn summary(&self) -> Self {
        let mut value = self.clone();
        value.result = None;
        value
    }
}
pub(super) struct ActiveTranscription {
    pub snapshot: Snapshot,
    pub cancel: watch::Sender<bool>,
    pub done: watch::Receiver<bool>,
    pub source: Source,
}
impl ActiveTranscription {
    pub fn uses_task(&self, task: &super::Task) -> bool {
        self.snapshot.task_id == task.id
            || task.path.as_ref().is_some_and(|path| {
                same_file::is_same_file(path, &self.source.path).unwrap_or(false)
            })
    }
}
pub(super) fn load(db: &Connection, id: &str) -> Result<Option<Snapshot>> {
    let value: Option<String> = db
        .query_row(
            "SELECT snapshot FROM video_transcripts WHERE task_id=?",
            [id],
            |r| r.get(0),
        )
        .optional()
        .context("DATABASE_ERROR")?;
    value
        .map(|text| serde_json::from_str(&text).context("DATABASE_ERROR"))
        .transpose()
}
fn store(db: &Connection, value: &Snapshot) -> Result<()> {
    persist_snapshot(db, value, false)
}
fn persist_snapshot(db: &Connection, value: &Snapshot, new_result: bool) -> Result<()> {
    let tx = db.unchecked_transaction().context("DATABASE_ERROR")?;
    if let Some(file_id) = &value.file_id {
        let asset_id = value.asset_id.as_deref().context("ASSET_NOT_FOUND")?;
        if new_result {
            if let Some(result) = &value.result {
                crate::library::save_recognized(&tx, asset_id, Some(file_id), result)?;
            }
        }
        let mut stored = value.summary();
        stored.task_id.clear();
        stored.source_changed = false;
        tx.execute("INSERT INTO asset_transcriptions(file_id,snapshot) VALUES(?1,?2) ON CONFLICT(file_id) DO UPDATE SET snapshot=excluded.snapshot", params![file_id,serde_json::to_string(&stored)?]).context("DATABASE_ERROR")?;
    }
    // Task and cloud callers retain their existing query/rebind/synchronization representation.
    // File-only imports have no legacy identity and remain local learning material.
    if !value.task_id.is_empty() {
        tx.execute("INSERT INTO video_transcripts VALUES(?1,?2) ON CONFLICT(task_id) DO UPDATE SET snapshot=excluded.snapshot", params![value.task_id, serde_json::to_string(value)?]).context("DATABASE_ERROR")?;
        if new_result
            && tx.query_row(
                "SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE name='media_assets')",
                [],
                |r| r.get::<_, bool>(0),
            )?
        {
            crate::backup::repository::preserve_transcript(&tx, value)?;
        }
    }
    tx.commit().context("DATABASE_ERROR")?;
    Ok(())
}
pub(super) fn init(db: &Connection) -> Result<()> {
    db.execute_batch("CREATE TABLE IF NOT EXISTS video_transcripts(task_id TEXT PRIMARY KEY,snapshot TEXT NOT NULL);")?;
    Ok(())
}

pub(super) fn recover(db: &Connection) -> Result<()> {
    // Earlier learning-library builds moved task text out of the legacy table.
    // Restore only missing task aliases so cloud history registration and the
    // existing task API continue to see their saved text after this upgrade.
    let links = {
        let mut query = db.prepare("SELECT l.task_id,l.file_id FROM asset_task_links l JOIN asset_transcriptions a ON a.file_id=l.file_id LEFT JOIN video_transcripts v ON v.task_id=l.task_id WHERE v.task_id IS NULL")?;
        let rows = query.query_map([], |row| Ok((row.get::<_, String>(0)?, row.get::<_, String>(1)?)))?.collect::<rusqlite::Result<Vec<_>>>()?;
        rows
    };
    for (task_id, file_id) in links {
        if let Some(mut value) = load_file(db, &file_id)? {
            value.task_id = task_id;
            store(db, &value)?;
        }
    }
    let mut query = db.prepare("SELECT task_id FROM video_transcripts")?;
    let ids = query
        .query_map([], |r| r.get::<_, String>(0))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    for id in ids {
        if let Some(mut value) = load(db, &id)? {
            if value.state == "running" {
                value.state = "interrupted".into();
                value.phase = None;
                value.completed_segments = None;
                value.total_segments = None;
                value.error_code = Some("TRANSCRIPTION_INTERRUPTED".into());
                value.sequence += 1;
                store(db, &value)?;
            }
        }
    }
    recover_files(db)?;
    Ok(())
}

pub(crate) fn rebind_asset_source(
    db: &Connection,
    id: &str,
    hash: &str,
    source: &serde_json::Value,
) -> Result<Vec<Snapshot>> {
    let text: Option<String> = db
        .query_row(
            "SELECT text FROM asset_transcripts WHERE asset_id=?1 AND content_sha256=?2",
            params![id, hash],
            |r| r.get(0),
        )
        .optional()?;
    let Some(text) = text else {
        return Ok(Vec::new());
    };
    let mut q=db.prepare("SELECT snapshot FROM video_transcripts WHERE task_id=?1 OR task_id IN (SELECT task_id FROM media_assets WHERE asset_id=?1)")?;
    let rows = q
        .query_map([id], |r| r.get::<_, String>(0))?
        .collect::<rusqlite::Result<Vec<_>>>()?;
    drop(q);
    let source: Source = serde_json::from_value(source.clone())?;
    let mut updated = Vec::new();
    for row in rows {
        let mut snapshot: Snapshot = serde_json::from_str(&row)?;
        if let Some(result) = snapshot.result.as_mut().filter(|r| r.text == text) {
            result.source = source.clone();
            snapshot.source_changed = false;
            snapshot.sequence += 1;
            db.execute(
                "UPDATE video_transcripts SET snapshot=?2 WHERE task_id=?1",
                params![snapshot.task_id, serde_json::to_string(&snapshot)?],
            )?;
            updated.push(snapshot);
        }
    }
    if !updated.is_empty() {
        db.execute(
            "UPDATE asset_transcripts SET source_json=?2 WHERE asset_id=?1",
            params![id, serde_json::to_string(&source)?],
        )?;
    }
    Ok(updated)
}

fn asset_exists(db: &Connection, id: &str) -> Result<bool> {
    Ok(db.query_row(
        "SELECT EXISTS(SELECT 1 FROM media_assets WHERE asset_id=?)",
        [id],
        |r| r.get(0),
    )?)
}
impl Core {
    pub fn transcripts(&self) -> Result<Vec<Snapshot>> {
        let inner = self.inner.lock().unwrap();
        let mut query = inner
            .db
            .prepare("SELECT task_id FROM video_transcripts")
            .context("DATABASE_ERROR")?;
        let ids = query
            .query_map([], |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        ids.iter()
            .map(|id| {
                let value = inner
                    .transcription
                    .as_ref()
                    .filter(|a| a.snapshot.task_id == *id)
                    .map(|a| a.snapshot.clone())
                    .or_else(|| inner.transcription_unsaved.get(id).cloned());
                Ok(value
                    .or(load(&inner.db, id)?)
                    .context("DATABASE_ERROR")?
                    .summary())
            })
            .collect()
    }
    pub fn transcript(&self, id: &str) -> Result<Option<Snapshot>> {
        let inner = self.inner.lock().unwrap();
        if !inner.tasks.iter().any(|t| t.id == id) && !asset_exists(&inner.db, id)? {
            bail!("TASK_NOT_FOUND");
        }
        let mut value = inner
            .transcription
            .as_ref()
            .filter(|a| a.snapshot.task_id == id)
            .map(|a| a.snapshot.clone())
            .or_else(|| inner.transcription_unsaved.get(id).cloned())
            .or(load(&inner.db, id)?);
        if let Some(value) = &mut value {
            value.source_changed = value
                .result
                .as_ref()
                .is_some_and(|r| Source::read(&r.source.path).ok().as_ref() != Some(&r.source));
        }
        Ok(value)
    }
    pub fn start_transcription(self: &Arc<Self>, id: &str, force: bool) -> Result<Snapshot> {
        let path = if self.list().iter().any(|t| t.id == id) {
            self.playback_path(id)?
        } else {
            self.backup_asset(id)?
                .and_then(|a| a.path)
                .context("FILE_MISSING")?
        };
        let learning_file = {
            let inner = self.inner.lock().unwrap();
            inner.db.query_row("SELECT asset_id,file_id FROM asset_task_links WHERE task_id=?1 AND file_id IS NOT NULL", [id], |row| Ok((row.get::<_,String>(0)?,row.get::<_,String>(1)?))).optional()?
        };
        if let Some((asset, file)) = learning_file {
            return self
                .start_file_transcription(&asset, &file, Some(id), force, false)
                .map(|mut snapshot| {
                    snapshot.task_id = id.into();
                    snapshot
                });
        }
        let source = Source::read(&path)?;
        let mut inner = self.inner.lock().unwrap();
        if inner.closing {
            bail!("INVALID_STATE");
        }
        if inner.dependency_cancel.is_some() {
            bail!("DEPENDENCY_BUSY");
        }
        if let Some(active) = &inner.transcription {
            if active.snapshot.task_id == id {
                return Ok(active.snapshot.summary());
            }
            bail!("TRANSCRIPTION_BUSY");
        }
        if !inner
            .tasks
            .iter()
            .any(|t| t.id == id && t.path.as_ref() == Some(&path))
            && !asset_exists(&inner.db, id)?
        {
            bail!("TASK_NOT_FOUND");
        }
        let old = inner
            .transcription_unsaved
            .get(id)
            .cloned()
            .or(load(&inner.db, id)?);
        if !force
            && old
                .as_ref()
                .and_then(|s| s.result.as_ref())
                .is_some_and(|r| r.source == source)
        {
            return Ok(old.unwrap().summary());
        }
        let result = old.as_ref().and_then(|v| v.result.clone());
        let snapshot = Snapshot {
            task_id: id.into(),
            asset_id: None,
            file_id: None,
            operation_id: Uuid::new_v4().to_string(),
            sequence: old.map_or(1, |v| v.sequence + 1),
            state: "running".into(),
            phase: Some("extracting_audio".into()),
            backend: None,
            completed_segments: None,
            total_segments: None,
            error_code: None,
            updated_at: now(),
            has_result: result.is_some(),
            result,
            source_changed: false,
        };
        store(&inner.db, &snapshot)?;
        inner.transcription_unsaved.remove(id);
        let (cancel, mut cancellation) = watch::channel(false);
        let (done, finished) = watch::channel(false);
        inner.transcription = Some(ActiveTranscription {
            snapshot: snapshot.clone(),
            cancel,
            done: finished,
            source: source.clone(),
        });
        (self.emit)(TaskEvent::Transcription(Box::new(snapshot.summary())));
        let core = self.clone();
        let task_id = id.to_owned();
        let operation = snapshot.operation_id.clone();
        inner.workers.retain(|w| !w.is_finished());
        inner.workers.push(tokio::spawn(async move {
            let stage_id = format!("asr-{operation}");
            let outcome: Result<(String, bool, String, crate::library::TranscriptTiming)> = async {
                let stage = tempfile::Builder::new()
                    .prefix(&format!("yingqu-{stage_id}-"))
                    .tempdir()
                    .context("IO_ERROR")?;
                core.inner
                    .lock()
                    .unwrap()
                    .db
                    .execute(
                        "INSERT INTO task_staging VALUES(?1,?2)",
                        params![stage_id, stage.path().to_string_lossy()],
                    )
                    .context("DATABASE_ERROR")?;
                let progress_core = core.clone();
                let progress_op = operation.clone();
                let result = PythonBridge::operation_cancellable(
                    &core.program,
                    &core.args,
                    &operation,
                    "transcribe_video",
                    core.runtime_params(json!({"source":source.path,"staging_dir":stage.path()})),
                    move |event| {
                        let mut inner = progress_core.inner.lock().unwrap();
                        if let Some(active) = inner
                            .transcription
                            .as_mut()
                            .filter(|a| a.snapshot.operation_id == progress_op)
                        {
                            active.snapshot.phase = event["phase"].as_str().map(str::to_owned);
                            active.snapshot.backend = event["backend"].as_str().map(str::to_owned);
                            active.snapshot.completed_segments =
                                event["completed_segments"].as_u64();
                            active.snapshot.total_segments = event["total_segments"].as_u64();
                            active.snapshot.sequence += 1;
                            (progress_core.emit)(TaskEvent::Transcription(Box::new(
                                active.snapshot.summary(),
                            )));
                        }
                    },
                    async {
                        let _ = cancellation.wait_for(|v| *v).await;
                    },
                )
                .await;
                let result = result.and_then(|v| {
                    if v["filename"] != "transcript.txt" {
                        bail!("INVALID_ENGINE_RESULT");
                    }
                    let file = stage.path().join("transcript.txt");
                    let metadata =
                        std::fs::symlink_metadata(&file).context("INVALID_ENGINE_RESULT")?;
                    if !metadata.is_file()
                        || metadata.file_type().is_symlink()
                        || metadata.len() > MAX_TEXT
                        || v["bytes"].as_u64() != Some(metadata.len())
                    {
                        bail!("INVALID_ENGINE_RESULT");
                    }
                    let text = std::fs::read_to_string(file).context("INVALID_ENGINE_RESULT")?;
                    if text.trim().is_empty()
                        != (v["no_speech"].as_bool().context("INVALID_ENGINE_RESULT")?)
                    {
                        bail!("INVALID_ENGINE_RESULT");
                    }
                    if Source::read(&source.path).ok().as_ref() != Some(&source) {
                        bail!("TRANSCRIPTION_SOURCE_CHANGED");
                    }
                    let backend = v["backend"]
                        .as_str()
                        .filter(|b| matches!(*b, "cpu" | "cuda"))
                        .context("INVALID_ENGINE_RESULT")?;
                    let mut timing = crate::library::TranscriptTiming::artifact(
                        stage.path(),
                        &v["timing"],
                        &text,
                    )?;
                    timing.operation_id = Some(operation.clone());
                    Ok((text, v["no_speech"] == true, backend.to_owned(), timing))
                });
                // Bridge has reaped descendants before any staging is removed.
                let cleanup =
                    cleanup_staging(&core.inner.lock().unwrap().db, &stage_id, stage.path());
                cleanup?;
                result
            }
            .await;
            let mut inner = core.inner.lock().unwrap();
            if let Some(active) = inner
                .transcription
                .as_mut()
                .filter(|a| a.snapshot.operation_id == operation)
            {
                let mut value = active.snapshot.clone();
                let previous_result = value.result.clone();
                value.phase = None;
                value.sequence += 1;
                value.updated_at = now();
                value.completed_segments = None;
                value.total_segments = None;
                match outcome {
                    Ok((text, empty, backend, timing)) => {
                        value.state = if empty { "no_speech" } else { "completed" }.into();
                        value.backend = Some(backend.clone());
                        if !empty {
                            let (model_revision, pipeline_revision) = if backend == "cuda" {
                                (
                                    "ce72677f84900f0dc57f498ace253bfb3c9155b6",
                                    "fun-asr-nano-audiocpp-50749561-media-zero-v2",
                                )
                            } else {
                                (MODEL, "fun-asr-nano-cpu-fbbfe018-media-zero-v2")
                            };
                            value.result = Some(TranscriptResult {
                                timing: Some(timing),
                                text,
                                source,
                                model_revision: model_revision.into(),
                                model_name: Some("Fun-ASR-Nano".into()),
                                pipeline_revision: pipeline_revision.into(),
                                backend: Some(backend),
                                completed_at: now(),
                            });
                        }
                    }
                    Err(error) => {
                        value.state = if error.to_string() == "CANCELED" {
                            "canceled"
                        } else {
                            "failed"
                        }
                        .into();
                        value.error_code = Some(if error.to_string() == "TIMEOUT" {
                            "TRANSCRIPTION_TIMEOUT".into()
                        } else {
                            error.to_string()
                        });
                    }
                }
                value.has_result = value.result.is_some();
                if inner.tasks.iter().any(|t| t.id == task_id)
                    || asset_exists(&inner.db, &task_id).unwrap_or(false)
                {
                    if persist_snapshot(&inner.db, &value, value.state == "completed").is_err() {
                        value.state = "failed".into();
                        value.error_code = Some("DATABASE_ERROR".into());
                        // A recognized result is not saved until SQLite commits. Keep
                        // this failure queryable without losing the prior saved text.
                        value.result = previous_result;
                        value.has_result = value.result.is_some();
                        inner
                            .transcription_unsaved
                            .insert(task_id.clone(), value.clone());
                    }
                    (core.emit)(TaskEvent::Transcription(Box::new(value.summary())));
                }
                inner.transcription = None;
                core.wake_backup();
            }
            let _ = done.send(true);
        }));
        Ok(snapshot.summary())
    }
    pub async fn cancel_transcription(&self, id: &str, operation: &str) -> Result<()> {
        let done = {
            let inner = self.inner.lock().unwrap();
            match inner.transcription.as_ref() {
                Some(active)
                    if active.snapshot.task_id == id
                        && active.snapshot.operation_id == operation =>
                {
                    let _ = active.cancel.send(true);
                    Some(active.done.clone())
                }
                _ => None,
            }
        };
        if let Some(mut done) = done {
            let _ = done.wait_for(|v| *v).await;
        }
        Ok(())
    }
    pub async fn remove_after_transcription(&self, id: &str, delete: bool) -> Result<()> {
        let operation = {
            let inner = self.inner.lock().unwrap();
            let task = inner
                .tasks
                .iter()
                .find(|task| task.id == id)
                .context("TASK_NOT_FOUND")?;
            inner
                .transcription
                .as_ref()
                .filter(|active| active.uses_task(task))
                .map(|active| {
                    (
                        active.snapshot.file_id.clone(),
                        active.snapshot.task_id.clone(),
                        active.snapshot.operation_id.clone(),
                    )
                })
        };
        if let Some((file_id, task_id, operation)) = operation {
            if let Some(file_id) = file_id {
                self.cancel_file_transcription(&file_id, &operation).await?;
            } else {
                self.cancel_transcription(&task_id, &operation).await?;
            }
        }
        if delete {
            self.delete_local_file(id)
        } else {
            self.remove_history(id)
        }
    }
    pub fn transcript_text(&self, id: &str) -> Result<TranscriptResult> {
        self.transcript(id)?
            .and_then(|v| v.result)
            .context("TRANSCRIPTION_NOT_FOUND")
    }
}

fn load_file(db: &Connection, file_id: &str) -> Result<Option<Snapshot>> {
    let mut value = load_summary(db, file_id)?;
    if let Some(value) = &mut value {
        value.result = crate::library::latest_recognition(db, file_id)?;
        value.has_result = value.result.is_some();
    }
    Ok(value)
}
fn load_summary(db: &Connection, file_id: &str) -> Result<Option<Snapshot>> {
    let value: Option<String> = db
        .query_row(
            "SELECT snapshot FROM asset_transcriptions WHERE file_id=?1",
            [file_id],
            |r| r.get(0),
        )
        .optional()
        .context("DATABASE_ERROR")?;
    value
        .map(|text| {
            let mut value: Snapshot = serde_json::from_str(&text).context("DATABASE_ERROR")?;
            value.result = None;
            Ok(value)
        })
        .transpose()
}
fn emit_snapshot(core: &Core, value: &Snapshot) {
    (core.emit)(TaskEvent::AssetTranscription(Box::new(value.summary())));
    if !value.task_id.is_empty() {
        (core.emit)(TaskEvent::Transcription(Box::new(value.summary())));
    }
}
fn recover_files(db: &Connection) -> Result<()> {
    let ids = {
        let mut query = db.prepare("SELECT file_id FROM asset_transcriptions")?;
        let rows = query
            .query_map([], |r| r.get::<_, String>(0))?
            .collect::<rusqlite::Result<Vec<_>>>()?;
        rows
    };
    for id in ids {
        if let Some(mut value) = load_file(db, &id)? {
            if value.state == "running" {
                value.state = "interrupted".into();
                value.phase = None;
                value.completed_segments = None;
                value.total_segments = None;
                value.error_code = Some("TRANSCRIPTION_INTERRUPTED".into());
                value.sequence += 1;
                store(db, &value)?;
            }
        }
    }
    Ok(())
}

impl Core {
    pub fn file_transcript(&self, asset_id: &str, file_id: &str) -> Result<Option<Snapshot>> {
        let inner = self.inner.lock().unwrap();
        let file = crate::library::asset_file(&inner.db, asset_id, file_id)?;
        let mut value = inner
            .transcription
            .as_ref()
            .filter(|a| a.snapshot.file_id.as_deref() == Some(file_id))
            .map(|a| a.snapshot.clone())
            .or_else(|| inner.transcription_unsaved.get(file_id).cloned())
            .or(load_file(&inner.db, file_id)?);
        if let Some(value) = &mut value {
            value.source_changed = value
                .result
                .as_ref()
                .is_some_and(|r| Source::read(&file.path).ok().as_ref() != Some(&r.source));
        }
        Ok(value)
    }
    pub fn start_asset_transcription(
        self: &Arc<Self>,
        asset_id: &str,
        file_id: &str,
        force: bool,
    ) -> Result<Snapshot> {
        self.start_file_transcription(asset_id, file_id, None, force, false)
    }
    pub(super) fn start_mcp_asset_transcription(
        self: &Arc<Self>,
        asset_id: &str,
        file_id: &str,
        force: bool,
    ) -> Result<Snapshot> {
        self.start_file_transcription(asset_id, file_id, None, force, true)
    }
    fn start_file_transcription(
        self: &Arc<Self>,
        asset_id: &str,
        file_id: &str,
        legacy_id: Option<&str>,
        force: bool,
        require_mcp_write: bool,
    ) -> Result<Snapshot> {
        let mut inner = self.inner.lock().unwrap();
        if inner.closing {
            bail!("INVALID_STATE");
        }
        if require_mcp_write {
            if !inner.mcp_write_enabled {
                bail!("WRITE_DISABLED");
            }
            crate::mcp_read::require_collected(&inner.db, asset_id)?;
        }
        let file = crate::library::asset_file(&inner.db, asset_id, file_id)?;
        let source = Source::read(&file.path)?;
        if inner.dependency_cancel.is_some() {
            bail!("DEPENDENCY_BUSY");
        }
        if let Some(active) = &inner.transcription {
            if active.snapshot.file_id.as_deref() == Some(file_id) {
                return Ok(active.snapshot.summary());
            }
            bail!("TRANSCRIPTION_BUSY");
        }
        let old = inner
            .transcription_unsaved
            .get(file_id)
            .cloned()
            .or(load_file(&inner.db, file_id)?);
        if !force
            && old
                .as_ref()
                .and_then(|s| s.result.as_ref())
                .is_some_and(|r| r.source == source)
        {
            return Ok(old.unwrap().summary());
        }
        let result = old.as_ref().and_then(|v| v.result.clone());
        let task_id = match legacy_id {
            Some(id)=>id.to_owned(),
            None=>inner.db.query_row("SELECT task_id FROM asset_task_links WHERE file_id=?1 ORDER BY task_id LIMIT 1", [file_id], |r|r.get::<_,String>(0)).optional()?.unwrap_or_default(),
        };
        let snapshot = Snapshot {
            task_id,
            asset_id: Some(asset_id.into()),
            file_id: Some(file_id.into()),
            operation_id: Uuid::new_v4().to_string(),
            sequence: old.map_or(1, |v| v.sequence + 1),
            state: "running".into(),
            phase: Some("extracting_audio".into()),
            backend: None,
            completed_segments: None,
            total_segments: None,
            error_code: None,
            updated_at: now(),
            has_result: result.is_some(),
            result,
            source_changed: false,
        };
        store(&inner.db, &snapshot)?;
        inner.transcription_unsaved.remove(file_id);
        inner.transcription_unsaved.remove(&snapshot.task_id);
        let (cancel, mut cancellation) = watch::channel(false);
        let (done, finished) = watch::channel(false);
        inner.transcription = Some(ActiveTranscription {
            snapshot: snapshot.clone(),
            cancel,
            done: finished,
            source: source.clone(),
        });
        emit_snapshot(self, &snapshot);
        let core = self.clone();
        let file_id = file_id.to_owned();
        let operation = snapshot.operation_id.clone();
        inner.workers.retain(|w| !w.is_finished());
        inner.workers.push(tokio::spawn(async move {
            let stage_id = format!("asr-{operation}");
            let outcome: Result<(String, bool, String, crate::library::TranscriptTiming)> = async {
                let stage = tempfile::Builder::new()
                    .prefix(&format!("yingqu-{stage_id}-"))
                    .tempdir()
                    .context("IO_ERROR")?;
                core.inner
                    .lock()
                    .unwrap()
                    .db
                    .execute(
                        "INSERT INTO task_staging VALUES(?1,?2)",
                        params![stage_id, stage.path().to_string_lossy()],
                    )
                    .context("DATABASE_ERROR")?;
                let progress_core = core.clone();
                let progress_op = operation.clone();
                let result = PythonBridge::operation_cancellable(
                    &core.program,
                    &core.args,
                    &operation,
                    "transcribe_video",
                    core.runtime_params(json!({"source":source.path,"staging_dir":stage.path()})),
                    move |event| {
                        let mut inner = progress_core.inner.lock().unwrap();
                        if let Some(active) = inner
                            .transcription
                            .as_mut()
                            .filter(|a| a.snapshot.operation_id == progress_op)
                        {
                            active.snapshot.phase = event["phase"].as_str().map(str::to_owned);
                            active.snapshot.backend = event["backend"].as_str().map(str::to_owned);
                            active.snapshot.completed_segments =
                                event["completed_segments"].as_u64();
                            active.snapshot.total_segments = event["total_segments"].as_u64();
                            active.snapshot.sequence += 1;
                            emit_snapshot(&progress_core, &active.snapshot);
                        }
                    },
                    async {
                        let _ = cancellation.wait_for(|v| *v).await;
                    },
                )
                .await;
                let result = result.and_then(|v| {
                    if v["filename"] != "transcript.txt" {
                        bail!("INVALID_ENGINE_RESULT");
                    }
                    let file = stage.path().join("transcript.txt");
                    let metadata =
                        std::fs::symlink_metadata(&file).context("INVALID_ENGINE_RESULT")?;
                    if !metadata.is_file()
                        || metadata.file_type().is_symlink()
                        || metadata.len() > MAX_TEXT
                        || v["bytes"].as_u64() != Some(metadata.len())
                    {
                        bail!("INVALID_ENGINE_RESULT");
                    }
                    let text = std::fs::read_to_string(file).context("INVALID_ENGINE_RESULT")?;
                    if text.trim().is_empty()
                        != (v["no_speech"].as_bool().context("INVALID_ENGINE_RESULT")?)
                    {
                        bail!("INVALID_ENGINE_RESULT");
                    }
                    if Source::read(&source.path).ok().as_ref() != Some(&source) {
                        bail!("TRANSCRIPTION_SOURCE_CHANGED");
                    }
                    let backend = v["backend"]
                        .as_str()
                        .filter(|b| matches!(*b, "cpu" | "cuda"))
                        .context("INVALID_ENGINE_RESULT")?;
                    let mut timing = crate::library::TranscriptTiming::artifact(
                        stage.path(),
                        &v["timing"],
                        &text,
                    )?;
                    timing.operation_id = Some(operation.clone());
                    Ok((text, v["no_speech"] == true, backend.to_owned(), timing))
                });
                // Bridge has reaped descendants before any staging is removed.
                let cleanup =
                    cleanup_staging(&core.inner.lock().unwrap().db, &stage_id, stage.path());
                cleanup?;
                result
            }
            .await;
            let mut inner = core.inner.lock().unwrap();
            if let Some(active) = inner
                .transcription
                .as_mut()
                .filter(|a| a.snapshot.operation_id == operation)
            {
                let mut value = active.snapshot.clone();
                let previous_result = value.result.clone();
                value.phase = None;
                value.sequence += 1;
                value.updated_at = now();
                value.completed_segments = None;
                value.total_segments = None;
                match outcome {
                    Ok((text, empty, backend, timing)) => {
                        value.state = if empty { "no_speech" } else { "completed" }.into();
                        value.backend = Some(backend.clone());
                        if !empty {
                            let (model_revision, pipeline_revision) = if backend == "cuda" {
                                (
                                    "ce72677f84900f0dc57f498ace253bfb3c9155b6",
                                    "fun-asr-nano-audiocpp-50749561-media-zero-v2",
                                )
                            } else {
                                (MODEL, "fun-asr-nano-cpu-fbbfe018-media-zero-v2")
                            };
                            value.result = Some(TranscriptResult {
                                timing: Some(timing),
                                text,
                                source,
                                model_revision: model_revision.into(),
                                model_name: Some("Fun-ASR-Nano".into()),
                                pipeline_revision: pipeline_revision.into(),
                                backend: Some(backend),
                                completed_at: now(),
                            });
                        }
                    }
                    Err(error) => {
                        value.state = if error.to_string() == "CANCELED" {
                            "canceled"
                        } else {
                            "failed"
                        }
                        .into();
                        value.error_code = Some(if error.to_string() == "TIMEOUT" {
                            "TRANSCRIPTION_TIMEOUT".into()
                        } else {
                            error.to_string()
                        });
                    }
                }
                value.has_result = value.result.is_some();
                {
                    if persist_snapshot(&inner.db, &value, value.state == "completed").is_err() {
                        value.state = "failed".into();
                        value.error_code = Some("DATABASE_ERROR".into());
                        // A recognized result is not saved until SQLite commits. Keep
                        // this failure queryable without losing the prior saved text.
                        value.result = previous_result;
                        value.has_result = value.result.is_some();
                        inner
                            .transcription_unsaved
                            .insert(file_id.clone(), value.clone());
                        if !value.task_id.is_empty() {
                            inner
                                .transcription_unsaved
                                .insert(value.task_id.clone(), value.clone());
                        }
                    }
                    emit_snapshot(&core, &value);
                    if value.state == "completed" {
                        (core.emit)(TaskEvent::LibraryChanged(
                            super::library_api::LibraryChange {
                                scope: super::library_api::LibraryScope::Documents,
                                asset_ids: vec![value.asset_id.clone().unwrap()],
                            },
                        ));
                    }
                }
                inner.transcription = None;
                core.wake_backup();
            }
            let _ = done.send(true);
        }));
        Ok(snapshot.summary())
    }
    pub async fn cancel_file_transcription(&self, file_id: &str, operation: &str) -> Result<()> {
        let done = {
            let inner = self.inner.lock().unwrap();
            inner
                .transcription
                .as_ref()
                .filter(|active| {
                    active.snapshot.file_id.as_deref() == Some(file_id)
                        && active.snapshot.operation_id == operation
                })
                .map(|active| {
                    let _ = active.cancel.send(true);
                    active.done.clone()
                })
        };
        if let Some(mut done) = done {
            let _ = done.wait_for(|v| *v).await;
        }
        Ok(())
    }
}

pub fn export_txt(result: &TranscriptResult, target: &Path) -> Result<()> {
    export_text(
        &result.text,
        target,
        std::slice::from_ref(&result.source.path),
    )
}

pub(crate) fn export_text(text: &str, target: &Path, protected_sources: &[PathBuf]) -> Result<()> {
    let text = if cfg!(windows) { text.replace('\n', "\r\n") } else { text.to_owned() };
    let mut bytes = Vec::with_capacity(3 + text.len());
    bytes.extend_from_slice(b"\xef\xbb\xbf"); bytes.extend_from_slice(text.as_bytes());
    export_bytes(&bytes, target, protected_sources)
}

pub(crate) fn export_bytes(
    bytes: &[u8],
    target: &Path,
    protected_sources: &[PathBuf],
) -> Result<()> {
    let resolved_target = target
        .parent()
        .context("IO_ERROR")?
        .canonicalize()
        .context("IO_ERROR")?
        .join(target.file_name().context("IO_ERROR")?);
    for source in protected_sources {
        let same_path = if cfg!(windows) {
            resolved_target
                .to_string_lossy()
                .eq_ignore_ascii_case(&source.to_string_lossy())
        } else {
            resolved_target == *source
        };
        if same_path
            || (target.exists()
                && source.exists()
                && same_file::is_same_file(source, target).context("IO_ERROR")?)
        {
            bail!("TRANSCRIPTION_EXPORT_SOURCE");
        }
    }
    let parent = target.parent().context("IO_ERROR")?;
    let mut stage = tempfile::NamedTempFile::new_in(parent).context("IO_ERROR")?;
    stage.write_all(bytes).context("IO_ERROR")?;
    stage.as_file().sync_all().context("IO_ERROR")?;
    stage
        .persist(target)
        .map_err(|_| anyhow::anyhow!("IO_ERROR"))?;
    Ok(())
}

pub fn export_legacy_text(text: &str, source: Option<&Path>, target: &Path) -> Result<()> {
    let sources = source
        .map(Path::to_path_buf)
        .into_iter()
        .collect::<Vec<_>>();
    export_text(text, target, &sources)
}

#[cfg(test)]
mod merge_integration_tests {
    use super::*;

    fn open(root: &Path) -> Arc<Core> {
        Core::open(
            &root.join("merge.sqlite"),
            root.join("downloads"),
            "unused".into(),
            Vec::new(),
            |_| {},
        )
        .unwrap()
    }

    fn completed(core: &Core, root: &Path) -> (super::super::Task, String, String) {
        let path = root.join("video.mp4");
        std::fs::write(&path, b"1234").unwrap();
        let task: super::super::Task = serde_json::from_value(json!({
            "id":"merge-task","revision":1,"status":"completed",
            "video":{"platform":"douyin","video_id":"1234567890","kind":"video","resolver":"yt-dlp","title":"Synthetic","canonical_url":"https://www.douyin.com/video/1234567890"},
            "bytes":4,"total_bytes":4,"speed_bps":null,"error":null,"path":path,
            "created_at":1,"completed_at":2,"canceling":false,"download_requested":true
        })).unwrap();
        let mut inner = core.inner.lock().unwrap();
        super::super::publish(&mut inner, task, &*core.emit).unwrap();
        let task = inner.tasks[0].clone();
        let (asset, file) = inner
            .db
            .query_row(
                "SELECT asset_id,file_id FROM asset_task_links WHERE task_id=?1",
                [&task.id],
                |row| Ok((row.get(0)?, row.get(1)?)),
            )
            .unwrap();
        (task, asset, file)
    }

    fn snapshot(task: &super::super::Task, asset: &str, file: &str, text: &str) -> Snapshot {
        serde_json::from_value(json!({
            "task_id":task.id,"asset_id":asset,"file_id":file,
            "operation_id":"merge-operation","sequence":1,"state":"completed","phase":null,
            "error_code":null,"updated_at":3,"has_result":true,"source_changed":false,
            "result":{"text":text,"source":Source::read(task.path.as_ref().unwrap()).unwrap(),
                "model_revision":"synthetic","pipeline_revision":"synthetic","completed_at":3}
        }))
        .unwrap()
    }

    #[test]
    fn merge_transcript_task_learning_and_cloud_survive_restart_and_history_removal() {
        let root = tempfile::tempdir().unwrap();
        let core = open(root.path());
        let (task, asset, file) = completed(&core, root.path());
        let mut value = snapshot(&task, &asset, &file, "retained text");
        {
            let inner = core.inner.lock().unwrap();
            persist_snapshot(&inner.db, &value, true).unwrap();
            assert_eq!(
                crate::backup::repository::transcript(&inner.db, task.asset_id.as_ref().unwrap())
                    .unwrap()
                    .unwrap()
                    .text,
                "retained text"
            );
            value.state = "running".into();
            store(&inner.db, &value).unwrap();
            // A released learning-library build had already moved this text
            // out of the task table. The merged startup must recreate its alias.
            inner.db.execute("DELETE FROM video_transcripts WHERE task_id=?1", [&task.id]).unwrap();
        }
        drop(core);
        let core = open(root.path());
        let legacy = core.transcript(&task.id).unwrap().unwrap();
        assert_eq!(legacy.state, "interrupted");
        assert_eq!(legacy.result.unwrap().text, "retained text");
        let learning = core.file_transcript(&asset, &file).unwrap().unwrap();
        assert_eq!(learning.state, "interrupted");
        assert_eq!(learning.result.unwrap().text, "retained text");
        assert_eq!(core.start_transcription(&task.id, false).unwrap().task_id, task.id);
        core.remove_history(&task.id).unwrap();
        assert!(task.path.as_ref().unwrap().is_file());
        assert_eq!(
            core.file_transcript(&asset, &file)
                .unwrap()
                .unwrap()
                .result
                .unwrap()
                .text,
            "retained text"
        );
        // A cloud-only asset retains the original task-less transcription API.
        value.task_id = task.asset_id.unwrap();
        value.asset_id = None;
        value.file_id = None;
        value.state = "completed".into();
        persist_snapshot(&core.inner.lock().unwrap().db, &value, true).unwrap();
        assert_eq!(
            core.transcript(&value.task_id)
                .unwrap()
                .unwrap()
                .result
                .unwrap()
                .text,
            "retained text"
        );
    }

    #[test]
    fn merge_transcript_learning_failure_rolls_back_task_and_cloud_result() {
        let root = tempfile::tempdir().unwrap();
        let core = open(root.path());
        let (task, asset, file) = completed(&core, root.path());
        let old = snapshot(&task, &asset, &file, "saved text");
        let inner = core.inner.lock().unwrap();
        persist_snapshot(&inner.db, &old, true).unwrap();
        inner.db.execute_batch("CREATE TRIGGER reject_learning_state BEFORE UPDATE ON asset_transcriptions BEGIN SELECT RAISE(FAIL,'synthetic write failure'); END;").unwrap();
        let new = snapshot(&task, &asset, &file, "unsaved text");
        assert!(persist_snapshot(&inner.db, &new, true).is_err());
        assert_eq!(
            load(&inner.db, &task.id)
                .unwrap()
                .unwrap()
                .result
                .unwrap()
                .text,
            "saved text"
        );
        assert_eq!(
            crate::library::latest_recognition(&inner.db, &file)
                .unwrap()
                .unwrap()
                .text,
            "saved text"
        );
        assert_eq!(
            crate::backup::repository::transcript(&inner.db, task.asset_id.as_ref().unwrap())
                .unwrap()
                .unwrap()
                .text,
            "saved text"
        );
        assert_eq!(
            inner
                .db
                .query_row(
                    "SELECT count(*) FROM asset_documents WHERE asset_id=?1",
                    [&asset],
                    |row| row.get::<_, i64>(0)
                )
                .unwrap(),
            1
        );
    }

    #[test]
    fn merge_upgrade_snapshots_legacy_database_before_library_and_cloud_schemas() {
        let root = tempfile::tempdir().unwrap();
        let path = root.path().join("merge.sqlite");
        let source = root.path().join("legacy.mp4");
        std::fs::write(&source, b"1234").unwrap();
        let mut task: super::super::Task = serde_json::from_value(json!({
            "id":"legacy-task","revision":7,"status":"completed",
            "video":{"platform":"douyin","video_id":"1234567890","kind":"video","resolver":"yt-dlp","canonical_url":"https://www.douyin.com/video/1234567890"},
            "bytes":4,"total_bytes":4,"speed_bps":null,"error":null,"path":source,
            "created_at":1,"completed_at":2,"canceling":false
        })).unwrap();
        let mut value = snapshot(&task, "unused", "unused", "legacy text");
        value.asset_id = None;
        value.file_id = None;
        {
            let db = Connection::open(&path).unwrap();
            db.execute_batch("PRAGMA user_version=42; CREATE TABLE download_tasks(id TEXT PRIMARY KEY,snapshot TEXT NOT NULL); CREATE TABLE video_transcripts(task_id TEXT PRIMARY KEY,snapshot TEXT NOT NULL); CREATE TABLE preserved_setting(value TEXT); INSERT INTO preserved_setting VALUES('synthetic setting');").unwrap();
            db.execute("INSERT INTO download_tasks(rowid,id,snapshot) VALUES(37,?1,?2)", params![task.id,serde_json::to_string(&task).unwrap()]).unwrap();
            db.execute("INSERT INTO video_transcripts VALUES(?1,?2)", params![task.id,serde_json::to_string(&value).unwrap()]).unwrap();
        }
        let core = open(root.path());
        task = core.list().into_iter().find(|item| item.id==task.id).unwrap();
        assert_eq!(task.insertion_id, 37);
        assert_eq!(core.transcript(&task.id).unwrap().unwrap().result.unwrap().text, "legacy text");
        let inner = core.inner.lock().unwrap();
        assert_eq!(inner.db.query_row("PRAGMA user_version", [], |row|row.get::<_,i64>(0)).unwrap(), 42);
        assert_eq!(inner.db.query_row("SELECT version FROM library_schema", [], |row|row.get::<_,i64>(0)).unwrap(), 11);
        assert_eq!(inner.db.query_row("SELECT version FROM backup_schema", [], |row|row.get::<_,i64>(0)).unwrap(), 1);
        let backup = std::fs::read_dir(root.path()).unwrap().map(|entry|entry.unwrap().path()).find(|path|path.file_name().unwrap().to_string_lossy().contains(".before-backup-v0-")).unwrap();
        let old = Connection::open(backup).unwrap();
        assert_eq!(old.query_row("SELECT rowid FROM download_tasks", [], |row|row.get::<_,i64>(0)).unwrap(), 37);
        assert_eq!(old.query_row("SELECT value FROM preserved_setting", [], |row|row.get::<_,String>(0)).unwrap(), "synthetic setting");
        assert_eq!(old.query_row("SELECT count(*) FROM sqlite_master WHERE name IN ('library_schema','backup_schema')", [], |row|row.get::<_,i64>(0)).unwrap(), 0);
    }

    #[test]
    fn merge_redownload_rebinds_existing_learning_task_to_committed_file() {
        let root = tempfile::tempdir().unwrap();
        let core = open(root.path());
        let (mut task, asset, old_file) = completed(&core, root.path());
        let committed = root.path().join("redownload.mp4");
        std::fs::write(&committed, b"5678").unwrap();
        task.path = Some(committed.canonicalize().unwrap());
        task.revision += 1;
        task.completed_at = Some(4);
        let mut inner = core.inner.lock().unwrap();
        super::super::publish(&mut inner, task.clone(), &*core.emit).unwrap();
        let (current_asset, current_file): (String, String) = inner.db.query_row(
            "SELECT asset_id,file_id FROM asset_task_links WHERE task_id=?1", [&task.id],
            |row| Ok((row.get(0)?, row.get(1)?)),
        ).unwrap();
        assert_eq!(current_asset, asset);
        assert_ne!(current_file, old_file);
        assert_eq!(crate::library::asset_file(&inner.db, &asset, &current_file).unwrap().path, task.path.unwrap());
        assert!(crate::library::asset_file(&inner.db, &asset, &old_file).is_ok());
        assert_eq!(inner.tasks.len(), 1);
    }

    #[test]
    fn merge_real_cover_registration_and_portable_restore_preserve_cloud_namespace() {
        use crate::cover_store::{self, Owner};
        let mut encoded = std::io::Cursor::new(Vec::new());
        image::DynamicImage::new_rgb8(1, 1).write_to(&mut encoded, image::ImageFormat::Png).unwrap();
        let body = encoded.into_inner();
        let root = tempfile::tempdir().unwrap();
        let core = open(root.path());
        let (mut task, asset, _) = completed(&core, root.path());
        let cover = root.path().join("cover.png");
        std::fs::write(&cover, &body).unwrap();
        task.cover_path = Some(cover);
        task.revision += 1;
        {
            let mut inner = core.inner.lock().unwrap();
            // The same UUID in another owner namespace must remain independent.
            cover_store::put(&inner.db, Owner::Asset, &asset, b"synthetic cloud cover").unwrap();
            super::super::publish(&mut inner, task, &*core.emit).unwrap();
            assert!(inner.tasks[0].error.is_none());
            assert_eq!(crate::library::asset_cover(&inner.db, &asset).unwrap(), body);
            assert_eq!(cover_store::read(&inner.db, Owner::Asset, &asset).unwrap().unwrap(), b"synthetic cloud cover");
            let package = root.path().join("portable");
            crate::library::write_backup(crate::library::capture_backup(&inner.db, false).unwrap(), &package, &mut |_| Ok(())).unwrap();
            let destination = root.path().join("destination");
            std::fs::create_dir(&destination).unwrap();
            let restored = open(&destination);
            let prepared = crate::library::prepare_restore(&package, &destination.join("media"), &mut |_| Ok(())).unwrap();
            crate::library::commit_restore(&mut restored.inner.lock().unwrap().db, prepared).unwrap();
            assert_eq!(restored.library_cover(&asset).unwrap(), body);
            inner.db.execute("DELETE FROM library_assets WHERE id=?1", [&asset]).unwrap();
            assert!(cover_store::read(&inner.db, Owner::Library, &asset).unwrap().is_none());
            assert_eq!(cover_store::read(&inner.db, Owner::Asset, &asset).unwrap().unwrap(), b"synthetic cloud cover");
        }
    }

    fn replace_same_path(task: &super::super::Task) -> Source {
        let path = task.path.as_ref().unwrap();
        let modified = path.metadata().unwrap().modified().unwrap() + std::time::Duration::from_secs(2);
        std::fs::write(path, b"new media").unwrap();
        std::fs::File::options().write(true).open(path).unwrap()
            .set_times(std::fs::FileTimes::new().set_modified(modified)).unwrap();
        Source::read(path).unwrap()
    }

    #[test]
    fn merge_same_path_commit_refreshes_file_without_rewriting_historical_sources() {
        let root = tempfile::tempdir().unwrap();
        let core = open(root.path());
        let (mut task, asset, file) = completed(&core, root.path());
        let old = snapshot(&task, &asset, &file, "old recognized text");
        let old_source = old.result.as_ref().unwrap().source.clone();
        let old_source_json = serde_json::to_string(&old_source).unwrap();
        let frame: crate::library::KeyframeData = serde_json::from_value(json!({
            "id":"old-frame","asset_id":asset,"file_id":file,"clip_id":null,"batch_id":"old-batch",
            "sample_start_ms":0,"sample_end_ms":null,"sample_index":0,"sample_count":1,
            "requested_ms":0,"pts":0,"time_base_num":1,"time_base_den":1000,
            "width":1,"height":1,"black":false,"created_at":3
        })).unwrap();
        frame.validate().unwrap();
        let mut inner = core.inner.lock().unwrap();
        persist_snapshot(&inner.db, &old, true).unwrap();
        inner.db.execute("INSERT INTO asset_keyframes(id,asset_id,file_id,clip_id,metadata,source_json,body) VALUES(?1,?2,?3,NULL,?4,?5,?6)",
            params![frame.id,asset,file,serde_json::to_string(&frame).unwrap(),old_source_json,b"synthetic historical image".as_slice()]).unwrap();
        let changed = replace_same_path(&task);
        assert_ne!(changed.mtime_ns, old_source.mtime_ns);
        // External replacement is still flagged after ordinary metadata publish
        // and startup-style backfill; neither is a new download commit.
        task.revision += 1;
        super::super::publish(&mut inner, task.clone(), &*core.emit).unwrap();
        let tasks = inner.tasks.clone();
        crate::library::backfill(&mut inner.db, &tasks).unwrap();
        let stale = crate::library::asset_file(&inner.db, &asset, &file).unwrap();
        assert!(stale.changed);
        assert_eq!(stale.mtime_ns.as_deref(), Some(old_source.mtime_ns.as_str()));
        task.bytes = changed.size;
        task.total_bytes = Some(changed.size);
        task.video.as_mut().unwrap()["duration_ms"] = json!(2000);
        task.video.as_mut().unwrap()["width"] = json!(160);
        task.video.as_mut().unwrap()["height"] = json!(90);
        task.completed_at = Some(4);
        let tx = inner.db.transaction().unwrap();
        super::super::persist_published(&tx, &mut task, None).unwrap();
        tx.commit().unwrap();
        super::super::emit_committed(&mut inner, task.clone(), &*core.emit);
        assert!(inner.tasks[0].error.is_none());
        let current = crate::library::asset_file(&inner.db, &asset, &file).unwrap();
        assert!(!current.changed);
        assert_eq!(current.id, file);
        assert_eq!(current.size, changed.size);
        assert_eq!(current.mtime_ns.as_deref(), Some(changed.mtime_ns.as_str()));
        assert_eq!((current.duration_ms,current.width,current.height), (Some(2000),Some(160),Some(90)));
        let stored_source: String = inner.db.query_row("SELECT source_json FROM asset_documents WHERE asset_id=?1 AND kind='recognized'", [&asset], |row|row.get(0)).unwrap();
        assert_eq!(stored_source, old_source_json);
        let frame_source: String = inner.db.query_row("SELECT source_json FROM asset_keyframes WHERE id=?1", [&frame.id], |row|row.get(0)).unwrap();
        assert_eq!(frame_source, old_source_json);
        assert!(crate::library::keyframes(&inner.db, &asset).unwrap()[0].source_changed);
        drop(inner);
        assert!(core.file_transcript(&asset, &file).unwrap().unwrap().source_changed);
    }

    #[test]
    fn merge_same_path_commit_intent_recovery_refreshes_once_and_keeps_external_change_detection() {
        let root = tempfile::tempdir().unwrap();
        let core = open(root.path());
        let (mut task, asset, file) = completed(&core, root.path());
        let changed = replace_same_path(&task);
        task.status = super::super::Status::Downloading;
        task.bytes = 0;
        task.total_bytes = Some(changed.size);
        {
            let inner = core.inner.lock().unwrap();
            super::super::persist(&inner.db, &task).unwrap();
            inner.db.execute("INSERT INTO commit_intents(task_id,source,target,size) VALUES(?1,?2,?3,?4)",
                params![task.id,root.path().join("committed-source-is-gone").to_string_lossy(),task.path.as_ref().unwrap().to_string_lossy(),i64::try_from(changed.size).unwrap()]).unwrap();
        }
        drop(core);
        let core = open(root.path());
        assert_eq!(core.list()[0].status, super::super::Status::Completed);
        {
            let inner = core.inner.lock().unwrap();
            let current = crate::library::asset_file(&inner.db, &asset, &file).unwrap();
            assert!(!current.changed);
            assert_eq!(current.size, changed.size);
            assert_eq!(current.mtime_ns.as_deref(), Some(changed.mtime_ns.as_str()));
        }
        std::fs::write(task.path.as_ref().unwrap(), b"external replacement after recovery").unwrap();
        drop(core);
        let core = open(root.path());
        let inner = core.inner.lock().unwrap();
        let external = crate::library::asset_file(&inner.db, &asset, &file).unwrap();
        assert!(external.changed);
        assert_eq!(external.size, changed.size);
        assert_eq!(external.mtime_ns.as_deref(), Some(changed.mtime_ns.as_str()));
    }

    #[tokio::test]
    async fn merge_transcript_cloud_delete_cancels_learning_file_before_releasing_source() {
        let root = tempfile::tempdir().unwrap();
        let core = open(root.path());
        let (task, asset, file) = completed(&core, root.path());
        let mut value = snapshot(&task, &asset, &file, "saved text");
        value.task_id.clear();
        let (cancel, mut cancellation) = watch::channel(false);
        let (done, finished) = watch::channel(false);
        core.inner.lock().unwrap().transcription = Some(ActiveTranscription {
            source: value.result.as_ref().unwrap().source.clone(),
            snapshot: value,
            cancel,
            done: finished,
        });
        let acknowledged = tokio::spawn(async move {
            cancellation.wait_for(|value| *value).await.unwrap();
            done.send(true).unwrap();
        });
        tokio::time::timeout(
            std::time::Duration::from_secs(2),
            core.cancel_asset_transcription(task.asset_id.as_ref().unwrap()),
        )
        .await
        .unwrap()
        .unwrap();
        acknowledged.await.unwrap();
        core.inner.lock().unwrap().transcription = None;
        assert!(task.path.as_ref().unwrap().is_file());
    }
}
