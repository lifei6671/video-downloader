//! Persistent learning material. Download history is only one source of assets.
mod assets;
mod analysis;
mod comparison;
pub(crate) mod topics;
pub(crate) mod ideas;
mod ai_source;
pub use ai_source::AiSource;
pub use ideas::{LibraryIdea,IdeaSummary,IdeaDetail,IdeaInput,IdeaReference,IdeaReferenceKind,IdeaReferenceInput,IdeaReferenceView,WorkbenchIdeas,idea_summaries,library_idea,prepare_idea_reference,create_idea,edit_idea};
pub use topics::{ResearchTopic,ResearchTopicDetail,TopicMember,TopicMemberKind,TopicMemberInput,TopicInput,research_topics,research_topic,create_research_topic,edit_research_topic,add_topic_member,remove_topic_member,reorder_topic_members};
pub use comparison::{ComparisonPin, ComparisonSource, NoteComparison, NewComparison, ComparisonEdit, comparison_source, create_comparison, edit_comparison};
pub use analysis::{AnalysisInput, AnalysisContent, NoteAnalysis, NewAnalysis, Observation, ObservationInput, ObservationKind, ObservationEvidence, create_analysis, edit_analysis};
mod backup;
mod clips;
mod keyframes;
pub use keyframes::{
    delete_keyframe, keyframe_image, keyframes, sample_points, validate_frame_image, Keyframe,
    KeyframeData, MAX_FRAME_BYTES,
};
pub(crate) use keyframes::{store_frames, FrameBatch};
mod content_export;
mod documents;
mod local_import;
mod migration;
mod organization;
mod search;
mod timing;
mod transfer;
mod views;
mod workbench;
pub use clips::{clip_playback, clips, create_clip, delete_clip, Clip, ClipInput, ClipRange};
pub use timing::{TranscriptSegment, TranscriptTiming};

pub use assets::*;
pub use backup::*;
pub use content_export::*;
pub use documents::*;
pub(crate) use local_import::register_local;
pub(crate) use local_import::relink_local;
pub use local_import::*;
pub use migration::*;
pub use organization::*;
pub use search::*;
pub use transfer::{TransferCallback, TransferProgress};
pub use views::*;
pub use workbench::*;

use anyhow::{bail, Context, Result};
use rusqlite::{Connection, OptionalExtension};
use std::path::{Path, PathBuf};
use uuid::Uuid;

const VERSION: i64 = 11;

/// Standalone library stores use the same preparation and transactional schema
/// application as Core, while retaining their existing whole-database backup API.
pub fn initialize(db: &mut Connection, db_path: &Path) -> Result<Option<PathBuf>> {
    db.execute_batch("PRAGMA foreign_keys=ON;").context("DATABASE_ERROR")?;
    let prepared = prepare_schema(db, db_path, false)?;
    let backup = prepared.backup.clone();
    let tx = db.transaction().context("DATABASE_ERROR")?;
    apply_schema(&tx, prepared)?;
    tx.commit().context("DATABASE_ERROR")?;
    Ok(backup)
}

pub(crate) struct PreparedSchema {
    version: Option<i64>,
    adopt_unversioned: bool,
    backup: Option<PathBuf>,
}

fn schema_version(db: &Connection) -> Result<Option<i64>> {
    let exists: bool = db.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='library_schema')", [], |row| row.get(0))?;
    if !exists { return Ok(None); }
    Ok(Some(db.query_row("SELECT version FROM library_schema WHERE id=1", [], |row| row.get(0)).optional()?.context("LIBRARY_SCHEMA_UNSUPPORTED")?))
}

/// Snapshot/check only: Core calls this before any schema/settings writes, then
/// applies the prepared library migration in its existing shared schema transaction.
pub(crate) fn prepare_schema(db: &Connection, db_path: &Path, already_backed_up: bool) -> Result<PreparedSchema> {
    anyhow::ensure!(db.is_autocommit(), "LIBRARY_SCHEMA_REQUIRES_AUTOCOMMIT");
    let version = schema_version(db)?;
    if version.is_some_and(|version| !(1..=VERSION).contains(&version)) { bail!("LIBRARY_SCHEMA_UNSUPPORTED"); }
    let adopt_unversioned = if version.is_none() { unversioned_layout(db)? } else { false };
    let has_tables: bool = db.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%')", [], |row| row.get(0))?;
    let backup = if version != Some(VERSION) && has_tables && !already_backed_up {
        Some(backup_database(db, db_path)?)
    } else { None };
    Ok(PreparedSchema { version, adopt_unversioned, backup })
}

fn unversioned_layout(db: &Connection) -> Result<bool> {
    let resources: Option<String> = db.query_row("SELECT type FROM sqlite_master WHERE name='asset_resources'", [], |row| row.get(0)).optional()?;
    let assets: bool = db.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE type='table' AND name='library_assets')", [], |row| row.get(0))?;
    let other_library_objects: bool = db.query_row("SELECT EXISTS(SELECT 1 FROM sqlite_master WHERE name IN ('asset_files','asset_task_links','library_categories','asset_categories','library_tags','asset_tags','asset_documents','asset_notes','asset_transcriptions','asset_visits','transcript_timings','transcript_segments','asset_clips','asset_keyframes','note_analyses','note_comparisons','research_topics','research_topic_members','library_ideas','idea_references'))", [], |row| row.get(0))?;
    anyhow::ensure!(!other_library_objects, "LIBRARY_SCHEMA_UNSUPPORTED");
    if !assets && resources.is_none() { return Ok(false); }
    anyhow::ensure!(assets, "LIBRARY_SCHEMA_UNSUPPORTED");
    let columns = |name: &str| -> Result<Vec<(String,String,i64,i64)>> {
        let mut statement = db.prepare(r#"SELECT name,type,"notnull",pk FROM pragma_table_info(?1) ORDER BY cid"#)?;
        let rows = statement.query_map([name], |row| Ok((row.get(0)?,row.get(1)?,row.get(2)?,row.get(3)?)))?.collect::<rusqlite::Result<Vec<_>>>()?;
        Ok(rows)
    };
    anyhow::ensure!(columns("library_assets")? == vec![("id".into(), "TEXT".into(), 0, 1)], "LIBRARY_SCHEMA_UNSUPPORTED");
    let resource_table = match resources.as_deref() {
        Some("table") => "asset_resources",
        // A published master already moved these covers into shared cover_refs.
        Some("view") => {
            let sql: String = db.query_row("SELECT sql FROM sqlite_master WHERE name='asset_resources'", [], |row| row.get(0))?;
            let sql = sql.split_whitespace().collect::<String>();
            anyhow::ensure!(sql == "CREATEVIEWasset_resourcesASSELECTasset_id,kind,bodyFROMlegacy_asset_resourcesUNIONALLSELECTr.owner_id,'cover',b.bodyFROMcover_refsrJOINcover_blobsbUSING(digest)WHEREr.owner='library'", "LIBRARY_SCHEMA_UNSUPPORTED");
            "legacy_asset_resources"
        }
        _ => bail!("LIBRARY_SCHEMA_UNSUPPORTED"),
    };
    anyhow::ensure!(columns(resource_table)? == vec![("asset_id".into(),"TEXT".into(),1,1),("kind".into(),"TEXT".into(),1,2),("body".into(),"BLOB".into(),1,0)], "LIBRARY_SCHEMA_UNSUPPORTED");
    let foreign_keys = {
        let mut statement = db.prepare(r#"SELECT "table","from","to",on_delete FROM pragma_foreign_key_list(?1)"#)?;
        let rows = statement.query_map([resource_table], |row| Ok((row.get::<_,String>(0)?,row.get::<_,String>(1)?,row.get::<_,String>(2)?,row.get::<_,String>(3)?)))?.collect::<rusqlite::Result<Vec<_>>>()?;
        rows
    };
    anyhow::ensure!(foreign_keys == vec![("library_assets".into(),"asset_id".into(),"id".into(),"CASCADE".into())], "LIBRARY_SCHEMA_UNSUPPORTED");
    Ok(true)
}

pub(crate) fn apply_schema(db: &Connection, prepared: PreparedSchema) -> Result<()> {
    anyhow::ensure!(!db.is_autocommit(), "LIBRARY_SCHEMA_REQUIRES_TRANSACTION");
    anyhow::ensure!(schema_version(db)? == prepared.version, "LIBRARY_SCHEMA_DATABASE_CHANGED");
    if prepared.version == Some(VERSION) { return Ok(()); }
    if prepared.version.is_none() {
        if prepared.adopt_unversioned {
            // Keep the table identity: published cover views/triggers/FKs already
            // reference these IDs. Zero timestamps mean unknown legacy times;
            // archived_at=0 keeps legacy cover-only entries uncollected.
            db.execute_batch("ALTER TABLE library_assets ADD COLUMN title TEXT NOT NULL DEFAULT '未命名素材';
                ALTER TABLE library_assets ADD COLUMN author TEXT;
                ALTER TABLE library_assets ADD COLUMN platform TEXT;
                ALTER TABLE library_assets ADD COLUMN video_id TEXT CHECK((platform IS NULL)=(video_id IS NULL));
                ALTER TABLE library_assets ADD COLUMN canonical_url TEXT;
                ALTER TABLE library_assets ADD COLUMN created_at INTEGER NOT NULL DEFAULT 0;
                ALTER TABLE library_assets ADD COLUMN updated_at INTEGER NOT NULL DEFAULT 0;
                ALTER TABLE library_assets ADD COLUMN archived_at INTEGER DEFAULT 0;
                CREATE UNIQUE INDEX library_assets_identity ON library_assets(platform,video_id);")?;
            let schema = include_str!("schema.sql")
                .replace("CREATE TABLE library_assets (", "CREATE TABLE IF NOT EXISTS library_assets (")
                .replace("CREATE TABLE asset_resources (", "CREATE TABLE IF NOT EXISTS asset_resources (");
            db.execute_batch(&schema).context("DATABASE_ERROR")?;
        } else {
            db.execute_batch(include_str!("schema.sql")).context("DATABASE_ERROR")?;
        }
    }
    let old = prepared.version.unwrap_or(1);
    for (version, sql) in [
        (2, include_str!("schema-v2.sql")), (3, include_str!("schema-v3.sql")),
        (4, include_str!("schema-v4.sql")), (5, include_str!("schema-v5.sql")),
        (6, include_str!("schema-v6.sql")), (7, include_str!("schema-v7.sql")),
        (8, include_str!("schema-v8.sql")), (9, include_str!("schema-v9.sql")),
        (10, include_str!("schema-v10.sql")), (11, include_str!("schema-v11.sql")),
    ] {
        if old < version { db.execute_batch(sql)?; }
    }
    Ok(())
}

fn backup_database(db: &Connection, db_path: &Path) -> Result<PathBuf> {
    let path = db_path.with_extension(format!("pre-library-v11-{}.sqlite3", Uuid::new_v4()));
    db.execute("VACUUM main INTO ?1", [path.to_str().context("IO_ERROR")?])
        .context("LIBRARY_BACKUP_FAILED")?;
    Ok(path)
}

fn now() -> u64 {
    std::time::SystemTime::now()
        .duration_since(std::time::UNIX_EPOCH)
        .expect("system clock before epoch")
        .as_secs()
}

fn sql_integer(value: u64) -> Result<i64> {
    i64::try_from(value).context("INVALID_INPUT")
}

fn unsigned(row: &rusqlite::Row<'_>, index: usize) -> rusqlite::Result<u64> {
    let value: i64 = row.get(index)?;
    u64::try_from(value).map_err(|_| rusqlite::Error::IntegralValueOutOfRange(index, value))
}

fn optional_unsigned(row: &rusqlite::Row<'_>, index: usize) -> rusqlite::Result<Option<u64>> {
    row.get::<_, Option<i64>>(index)?
        .map(|value| {
            u64::try_from(value).map_err(|_| rusqlite::Error::IntegralValueOutOfRange(index, value))
        })
        .transpose()
}

fn name(value: &str) -> Result<&str> {
    let value = value.trim();
    if value.is_empty() || value.chars().count() > 128 {
        bail!("INVALID_INPUT");
    }
    Ok(value)
}

fn require_asset(db: &Connection, id: &str) -> Result<()> {
    if !db.query_row(
        "SELECT EXISTS(SELECT 1 FROM library_assets WHERE id=?1)",
        [id],
        |r| r.get::<_, bool>(0),
    )? {
        bail!("ASSET_NOT_FOUND");
    }
    Ok(())
}

#[cfg(test)]
mod tests;
#[cfg(test)]
mod timing_tests;

#[cfg(test)]
mod clip_tests;

#[cfg(test)]
mod keyframe_tests;

#[cfg(test)]
mod analysis_tests;

#[cfg(test)]
mod comparison_tests;

#[cfg(test)]
mod topic_tests;

#[cfg(test)]
mod idea_tests;
