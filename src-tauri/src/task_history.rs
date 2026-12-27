//! Persist actual task transitions; never manufacture historical progress.
use crate::desktop_core::{Status, Task};
use anyhow::{Context, Result};
use rusqlite::{Connection, OptionalExtension};
use serde::{Deserialize, Serialize};

#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Entry {
    pub at: u64,
    pub kind: String,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub detail: Option<String>,
}

pub(crate) fn capture(db: &Connection, task: &mut Task) -> Result<()> {
    capture_with_diagnostic(db, task, None)
}

pub(crate) fn capture_with_diagnostic(
    db: &Connection,
    task: &mut Task,
    diagnostic: Option<&str>,
) -> Result<()> {
    let prior: Option<Task> = db
        .query_row(
            "SELECT snapshot FROM download_tasks WHERE id=?",
            [&task.id],
            |row| row.get::<_, String>(0),
        )
        .optional()
        .context("DATABASE_ERROR")?
        .map(|raw| serde_json::from_str(&raw))
        .transpose()
        .context("DATABASE_ERROR")?;
    if let Some(old) = &prior {
        task.history = old.history.clone();
    }
    let at = chrono::Utc::now().timestamp_millis().max(0) as u64;
    let waiting = |task: &Task| {
        task.status == Status::Parsing
            && task
                .resolve_progress
                .as_ref()
                .is_some_and(|p| p.phase == crate::resolve_progress::ResolvePhase::Waiting)
    };
    let is_waiting = waiting(task);
    let mut add = |kind: &str, detail: Option<String>| {
        task.history.push(Entry {
            at,
            kind: kind.into(),
            detail,
        });
    };
    if prior.is_none() {
        add("started", None);
    }
    if prior
        .as_ref()
        .is_none_or(|old| !old.history.iter().any(|entry| entry.kind == "link_added"))
    {
        if let Some(url) = task.source_url.as_deref().or_else(|| {
            task.video
                .as_ref()
                .and_then(|v| v["canonical_url"].as_str())
        }) {
            add("link_added", Some(url.into()));
        }
    }
    if prior
        .as_ref()
        .is_none_or(|old| old.status != task.status || waiting(old) != is_waiting)
    {
        let (kind, detail) = match task.status {
            Status::Parsing if is_waiting => ("waiting_parse", None),
            Status::Parsing => ("reading", None),
            Status::Ready => ("ready", None),
            Status::Queued => ("queued", None),
            Status::Downloading => ("downloading", None),
            Status::Completed => (
                "completed",
                task.path.as_ref().map(|p| p.to_string_lossy().into_owned()),
            ),
            Status::Failed => ("failed", task.error.clone()),
            Status::Canceled => ("canceled", None),
        };
        add(kind, detail);
    }
    if task.merging && prior.as_ref().is_none_or(|old| !old.merging) {
        add("merging", None);
    }
    if task.processing && prior.as_ref().is_none_or(|old| !old.processing) {
        add("processing", None);
    }
    if task.status == Status::Failed {
        if let Some(text) = diagnostic {
            add("raw_error", Some(text.to_owned()));
        }
    }
    if task.history.len() > 256 {
        task.history.drain(..task.history.len() - 256);
    }
    Ok(())
}
