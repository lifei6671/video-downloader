//! Telegram documents and append-only original edits behind the existing backup contract.
use super::{
    delete_timing::IndexTiming,
    provider::*,
    telegram_replay::{self, Cursor, Event, Projection},
    telegram_transfer::{self, Envelope, Io, ReceiptCheck, Target, Transport},
    telegram_transfer_journal::{CoreJournal, Journal, SendState},
    telegram_transport::{ChannelSnapshot, GrammersTransport},
};
use crate::desktop_core::Core;
use anyhow::{bail, Context, Result};
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::{
    pin::Pin,
    sync::{Arc, Weak},
    task::{Context as TaskContext, Poll},
};
use tokio::{
    io::{AsyncRead, AsyncReadExt, AsyncWriteExt, ReadBuf},
    sync::{oneshot, watch},
};

#[path = "telegram_archive_segments.rs"]
pub(super) mod segments;
use segments::{Catalog, SegmentLink, SEGMENT_TARGET};

pub(super) fn discard_mismatched_map(
    core: &Core,
    scope: &Scope,
    error: &anyhow::Error,
) -> Result<bool> {
    if !matches!(
        error.to_string().as_str(),
        "TELEGRAM_MEDIA_CHANGED"
            | "TELEGRAM_MEDIA_MISSING"
            | "TELEGRAM_INDEX_CHANGED"
            | "BACKUP_RECORD_UNAVAILABLE"
            | "BACKUP_LIBRARY_MISMATCH"
            | "BACKUP_PUBLICATION_UNCONFIRMED"
            | "BACKUP_TOMBSTONE_REQUIRED"
    ) {
        return Ok(false);
    }
    core.backup_db(|db| Ok(db.execute(
        "DELETE FROM telegram_message_map WHERE space_id=?1 AND json_extract(target_json,'$.scope.library_id')=?2",
        rusqlite::params![scope.space_id,scope.library_id],
    )? != 0))
}

pub struct TelegramProvider {
    core: Weak<Core>,
    target: Target,
    capabilities: ProviderCapabilities,
}

/// One current channel projection; changing targets replaces rather than grows the cache.
#[derive(Clone)]
pub(crate) struct KnownProjection {
    target: Target,
    position: (i32, i64),
    projection: Arc<Projection>,
}
/// Resolve the remote identity within its space before reading local presentation metadata.
fn asset_presentation(
    db: &rusqlite::Connection,
    space: &str,
    remote: &str,
) -> Result<Option<(serde_json::Value, String)>> {
    let row: Option<(String, String)> = db
        .query_row(
            "SELECT a.metadata_json,a.original_filename FROM backup_space_assets b \
         JOIN media_assets a ON a.asset_id=b.local_asset_id \
         WHERE b.space_id=?1 AND b.remote_asset_id=?2",
            rusqlite::params![space, remote],
            |row| Ok((row.get(0)?, row.get(1)?)),
        )
        .optional()?;
    row.map(|(metadata, filename)| Ok((serde_json::from_str(&metadata)?, filename)))
        .transpose()
}

fn thumbnail_source(
    db: &rusqlite::Connection,
    space: &str,
    remote: &str,
    operation: &str,
) -> Result<Option<Vec<u8>>> {
    let payload = db.query_row(
        "SELECT COALESCE(c.capture_json,json_extract(o.payload_json,'$.capture')),c.operation_id IS NOT NULL
         FROM backup_operations o LEFT JOIN backup_operation_captures c USING(operation_id)
         WHERE o.operation_id=?1 AND o.space_id=?2 AND o.kind='upload'",
        rusqlite::params![operation,space], |row| Ok((row.get::<_,Option<String>>(0)?,row.get::<_,bool>(1)?)),
    ).optional()?;
    if let Some((Some(payload), separate)) = payload {
        let mut payload: serde_json::Value = serde_json::from_str(&payload)?;
        if payload["remote"] == remote {
            crate::cover_store::hydrate_capture(db, operation, &mut payload, separate)?;
            if payload["cover"].is_array() {
                return Ok(Some(serde_json::from_value(payload["cover"].take())?));
            }
        }
    }
    Ok(db.query_row("SELECT c.body FROM asset_covers c JOIN backup_space_assets b ON c.asset_id=b.local_asset_id WHERE b.space_id=?1 AND b.remote_asset_id=?2",rusqlite::params![space,remote],|row|row.get(0)).optional()?)
}

fn captured_album_reference(
    db: &rusqlite::Connection,
    target: &Target,
    source: &MediaSource,
) -> Result<Option<MediaRef>> {
    let row:Option<(String,Option<String>)>=db.query_row(
        "SELECT json_extract(o.payload_json,'$.video_receipt'),json_extract(COALESCE(c.capture_json,json_extract(o.payload_json,'$.capture')),'$.remote')
         FROM backup_operations o LEFT JOIN backup_operation_captures c USING(operation_id)
         WHERE o.operation_id=?1 AND o.space_id=?2 AND o.kind='upload' AND json_extract(o.payload_json,'$.video_receipt') IS NOT NULL",
        rusqlite::params![source.operation_id,target.scope.space_id],|r|Ok((r.get(0)?,r.get(1)?))).optional()?;
    let Some((raw, asset)) = row else {
        return Ok(None);
    };
    let receipt: UploadReceipt = serde_json::from_str(&raw)?;
    if !matches!(
        receipt.reference.location,
        MediaLocation::TelegramAlbum { .. }
    ) {
        return Ok(None);
    }
    anyhow::ensure!(
        asset.as_deref() == Some(&source.asset_id)
            && receipt.operation_id == source.operation_id
            && receipt.device_id == source.device_id,
        "TELEGRAM_OPERATION_MISMATCH"
    );
    target.message_id(&receipt.reference)?;
    Ok(Some(receipt.reference))
}

pub(super) fn for_upload(
    core: &Core,
    transport: &GrammersTransport,
    target: &Target,
    source: &MediaSource,
) -> Result<GrammersTransport> {
    if source.kind != "video" {
        return Ok(transport.clone());
    }
    let presentation =
        core.backup_db(|db| asset_presentation(db, &target.scope.space_id, &source.asset_id))?;
    let title = presentation
        .as_ref()
        .and_then(|(metadata, _)| metadata["title"].as_str());
    let filename = presentation
        .as_ref()
        .map(|(_, filename)| filename.as_str())
        .or_else(|| source.path.file_name().and_then(|name| name.to_str()));
    Ok(transport.with_heading(title, filename))
}

pub(super) fn upload_destination(
    journal: &impl Journal,
    target: &Target,
    source: &MediaSource,
    projected: Option<&MediaRef>,
) -> Result<Option<i32>> {
    if matches!(source.kind.as_str(), "video" | "album_file") {
        return Ok(None);
    }
    if let Some(entry) = journal.get(&source.operation_id, "video")? {
        if entry.target != *target
            || entry.envelope.asset_id != source.asset_id
            || entry.envelope.operation_id != source.operation_id
            || entry.envelope.device_id != source.device_id
            || entry.envelope.generation != source.recreate_revision
            || entry.envelope.kind != "video"
        {
            bail!("TELEGRAM_OPERATION_MISMATCH");
        }
        if entry.state != SendState::Confirmed {
            bail!("TELEGRAM_SEND_UNCONFIRMED");
        }
        let document = entry.document.context("TELEGRAM_SEND_EVIDENCE_INVALID")?;
        document.check(&entry.envelope)?;
        return Ok(Some(document.message_id));
    }
    projected
        .map(|reference| target.message_id(reference))
        .transpose()
}

fn prepare_generation(projected: &Projection, source: &mut MediaSource) -> Result<()> {
    let generation =
        if let Some(generation) = projected.operation_generations.get(&source.operation_id) {
            *generation
        } else {
            let generation = projected.last_deletions.get(&source.asset_id).copied();
            if let Some(current) = projected.assets.get(&source.asset_id) {
                if current.deleted {
                    if source.recreate_revision != Some(current.revision) {
                        bail!("BACKUP_ASSET_DELETED");
                    }
                } else if generation.is_some_and(|g| source.base_revision.is_none_or(|r| r < g)) {
                    bail!("BACKUP_REUPLOAD_STALE");
                }
            } else if source.recreate_revision.is_some() {
                bail!("BACKUP_REUPLOAD_STALE");
            }
            generation
        };
    source.recreate_revision = generation;
    Ok(())
}
#[derive(Clone, Debug, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct Library {
    #[serde(default, skip_serializing_if = "Option::is_none")]
    previous_segment: Option<SegmentLink>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    direct_delete: Option<Vec<u8>>,
    #[serde(default, skip_serializing_if = "Vec::is_empty")]
    archived_events: Vec<ArchivedEvent>,
    schema_version: u32,
    provider_type: ProviderType,
    mode: String,
    library_id: String,
    account_id: String,
    channel_id: String,
}
#[derive(Clone, Debug, PartialEq, Eq, Serialize, Deserialize)]
#[serde(deny_unknown_fields)]
pub(super) struct ArchivedEvent {
    pub revision: i64,
    pub body: Vec<u8>,
}

struct ArchivePlan {
    library: Library,
    previous: Vec<(super::telegram_transfer::RemoteDocument, Vec<u8>)>,
    messages: std::collections::BTreeMap<i32, Vec<super::telegram_transfer::RemoteDocument>>,
}

impl Library {
    fn validate(&self, target: &Target, envelope: &Envelope) -> Result<()> {
        uuid::Uuid::parse_str(&self.library_id).context("TELEGRAM_INDEX_INVALID")?;
        if self.schema_version != 2
            || self.provider_type != ProviderType::Telegram
            || self.mode != "single_writer"
            || self.account_id != target.account_id
            || self.channel_id != target.channel_id
            || target.scope.library_id != self.library_id
            || envelope.library_id != self.library_id
        {
            bail!("TELEGRAM_INDEX_INVALID");
        }
        if let Some(body) = &self.direct_delete {
            let event = Event::decode(target, body)?;
            if !event.change.delete
                || event.change.recreate
                || event.change.operation_id != envelope.operation_id
                || event.change.device_id != envelope.device_id
                || (envelope.kind == "library" && envelope.asset_id != self.library_id)
                || (envelope.kind == "asset_archive" && envelope.asset_id != event.change.asset_id)
            {
                bail!("TELEGRAM_INDEX_INVALID");
            }
        }
        Ok(())
    }
    fn merge_archive(&mut self, events: Vec<ArchivedEvent>) -> Result<()> {
        self.archived_events = merge_events(
            self.archived_events
                .iter()
                .chain(&events)
                .map(|event| (event.revision, event.body.clone()))
                .collect(),
        )?
        .into_iter()
        .map(|(revision, body)| ArchivedEvent { revision, body })
        .collect();
        Ok(())
    }

    pub(super) fn append_archived_events(
        &self,
        target: &Target,
        message: i32,
        high: &mut i64,
        events: &mut Vec<(i64, Vec<u8>)>,
    ) -> Result<()> {
        self.append_archived_events_resolved(target, message, high, events, &[])
    }
    pub(super) fn append_archived_events_resolved(
        &self,
        target: &Target,
        message: i32,
        high: &mut i64,
        events: &mut Vec<(i64, Vec<u8>)>,
        documents: &[super::telegram_transfer::RemoteDocument],
    ) -> Result<()> {
        for archived in &self.archived_events {
            if archived.revision <= 0 || archived.revision >= (i64::from(message) << 32) {
                bail!("TELEGRAM_INDEX_INVALID");
            }
            Event::decode_with_documents(target, &archived.body, documents)?;
            // An archive-only channel no longer has a physical rich event to establish this range.
            *high = (*high).max(archived.revision);
            events.push((archived.revision, archived.body.clone()));
        }
        if let Some(body) = &self.direct_delete {
            // Only a newly authored tombstone takes its revision from this carrier.
            // When consolidated into a later archive it is copied with this fixed revision.
            let revision = (i64::from(message) << 32) | 1;
            let event = Event::decode(target, body)?;
            if message <= 0 || !event.change.delete || event.change.recreate {
                bail!("TELEGRAM_INDEX_INVALID");
            }
            *high = (*high).max(revision);
            events.push((revision, body.clone()));
        }
        Ok(())
    }
}

fn merge_events(events: Vec<(i64, Vec<u8>)>) -> Result<Vec<(i64, Vec<u8>)>> {
    let mut merged = std::collections::BTreeMap::new();
    for (revision, body) in events {
        if let Some(previous) = merged.insert(revision, body.clone()) {
            if previous != body {
                bail!("TELEGRAM_INDEX_CHANGED");
            }
        }
    }
    Ok(merged.into_iter().collect())
}

impl TelegramProvider {
    pub(super) fn target(&self) -> &Target {
        &self.target
    }
    pub(super) fn new(
        core: &Arc<Core>,
        target: Target,
        capabilities: ProviderCapabilities,
    ) -> Self {
        Self {
            core: Arc::downgrade(core),
            target,
            capabilities,
        }
    }
    pub(super) async fn request<T>(
        &self,
        kind: &'static str,
        control: Option<Arc<TransferControl>>,
        work: impl for<'a> FnOnce(&'a Core, &'a GrammersTransport, &'a Io) -> ProviderFuture<'a, T>,
    ) -> Result<T> {
        let core = self.core.upgrade().context("CANCELED")?;
        self.request_with_cancel(kind, control, core.backup_cancellation(), work).await
    }
    pub(super) async fn request_with_cancel<T>(
        &self,
        kind: &'static str,
        control: Option<Arc<TransferControl>>,
        mut cancel: watch::Receiver<bool>,
        work: impl for<'a> FnOnce(&'a Core, &'a GrammersTransport, &'a Io) -> ProviderFuture<'a, T>,
    ) -> Result<T> {
        let core = self.core.upgrade().context("CANCELED")?;
        let binding = core
            .telegram_accounts
            .binding(crate::telegram_accounts::Purpose::Backup);
        let view = {
            let _ready = super::delete_timing::setup_span("session_ready");
            tokio::select! {
                _ = cancel.wait_for(|value| *value) => bail!("CANCELED"),
                result = binding.session.ready_for_backup(binding.namespace) => result?,
            }
        };
        if !matches!(view.phase, super::telegram_session::Phase::Ready) {
            bail!("TELEGRAM_AUTH_REQUIRED");
        }
        let id = view.operation_id.context("TELEGRAM_AUTH_REQUIRED")?;
        if view.account.as_ref().map(|a| a.id.as_str()) != Some(&self.target.account_id) {
            bail!("TELEGRAM_ACCOUNT_MISMATCH");
        }
        binding
            .session
            .with_transport(
                &core,
                &id,
                self.target.clone(),
                cancel,
                (kind, control),
                work,
            )
            .await
    }
    pub(super) fn caps(transport: &GrammersTransport) -> ProviderCapabilities {
        ProviderCapabilities {
            change_coordination: ChangeCoordination::EventReplay,
            incremental_discovery: false,
            range_read: false,
            resumable_upload: false,
            max_single_media_bytes: transport.max_bytes(),
            can_delete_owned_media: transport.can_delete(),
        }
    }
    pub(super) fn descriptor_library_id(
        probe: &Target,
        envelope: &Envelope,
        body: &[u8],
    ) -> Result<String> {
        let library: Library = serde_json::from_slice(body).context("TELEGRAM_INDEX_INVALID")?;
        // A new device knows the account/channel but does not yet know its remote library ID.
        let mut target = probe.clone();
        target.scope.library_id.clone_from(&envelope.library_id);
        library.validate(&target, envelope)?;
        Ok(library.library_id)
    }

    /// Read-only discovery does not publish a descriptor or exercise deletion rights.
    pub(super) async fn discover(
        target: &Target,
        transport: &GrammersTransport,
        io: &Io,
    ) -> Result<Option<String>> {
        let (_, documents) = transport.indexes(io).await?;
        let mut library = None;
        let mut event_library = None;
        for index in documents {
            let document = &index.document;
            let envelope: Envelope =
                serde_json::from_str(&document.caption).context("TELEGRAM_INDEX_INVALID")?;
            if !matches!(envelope.kind.as_str(), "library" | "event" | "asset_archive") {
                continue;
            }
            let id = if envelope.kind == "library" {
                let body = transport.index_body(&index, io).await?;
                Self::descriptor_library_id(target, &envelope, &body)?
            } else {
                if event_library.as_ref().is_some_and(|old| old != &envelope.library_id) {
                    bail!("BACKUP_LIBRARY_MISMATCH");
                }
                event_library = Some(envelope.library_id);
                continue;
            };
            if library.as_ref().is_some_and(|old| old != &id) {
                bail!("BACKUP_LIBRARY_MISMATCH");
            }
            library = Some(id);
        }
        if let Some(event_id) = &event_library {
            let expected = super::library::target_id(&["telegram", &target.account_id, &target.channel_id]);
            if event_id != library.as_ref().unwrap_or(&expected) {
                bail!("BACKUP_LIBRARY_MISMATCH");
            }
        }
        Ok(library.or(event_library))
    }
    async fn projection(&self, kind: &'static str, previous: Option<Cursor>) -> Result<Projection> {
        let target = self.target.clone();
        self.request(kind, None, move |core, transport, io| {
            Box::pin(async move {
                let work = Box::pin(Self::project(
                    core,
                    &target,
                    transport,
                    io,
                    previous.as_ref(),
                ));
                if kind == "read_asset" {
                    super::delete_timing::read_asset_snapshot(work).await
                } else {
                    work.await
                }
            })
        })
        .await
    }
    async fn project(
        core: &Core,
        target: &Target,
        transport: &GrammersTransport,
        io: &Io,
        previous: Option<&Cursor>,
    ) -> Result<Projection> {
        transport
            .with_mapped_snapshot(core, target, io, |snapshot| {
                Self::project_snapshot(core, target, io, previous, &snapshot)
            })
            .await
    }
    pub(super) fn project_snapshot(
        core: &Core,
        target: &Target,
        io: &Io,
        previous: Option<&Cursor>,
        snapshot: &ChannelSnapshot,
    ) -> Result<Projection> {
        let mut high = snapshot.high;
        let catalog = Catalog::read(target, snapshot, io)?;
        let mut events = vec![];
        for segment in catalog.segments.into_values() {
            for record in segment.records {
                high = high.max(record.0);
                events.push(record);
            }
        }
        for index in &snapshot.indexes {
            io.check()?;
            let document = &index.document;
            let envelope: Envelope =
                serde_json::from_str(&document.caption).context("TELEGRAM_INDEX_INVALID")?;
            if envelope.library_id != target.scope.library_id {
                bail!("BACKUP_LIBRARY_MISMATCH");
            }
            if envelope.kind == "asset_archive" {
                let archive = Self::asset_archive_records(target, index, &snapshot.media)?;
                for (revision, body) in archive {
                    high = high.max(revision);
                    events.push((revision, body));
                }
            }
            if envelope.kind == "event" {
                let id = index.revision;
                let body = index.verified_body()?;
                let event = Event::decode_with_documents(target, body, &snapshot.media)?;
                if event.change.operation_id != envelope.operation_id
                    || event.change.asset_id != envelope.asset_id
                    || event.change.device_id != envelope.device_id
                {
                    bail!("TELEGRAM_INDEX_INVALID");
                }
                events.push((id, body.to_vec()));
            }
        }
        let projected = telegram_replay::replay_decoded(
            target,
            high,
            merge_events(events)?,
            previous,
            |body| Event::decode_with_documents(target, body, &snapshot.media),
        )?;
        Self::observe(core, &target.scope.space_id, &projected.cursor)?;
        Ok(projected)
    }
    pub(super) fn observe(core: &Core, space: &str, cursor: &Cursor) -> Result<()> {
        use rusqlite::OptionalExtension;
        core.backup_db(|db| {
            let tx=db.unchecked_transaction()?;
            let old:Option<String>=tx.query_row("SELECT cursor_json FROM telegram_observed_prefix WHERE space_id=?",[space],|r|r.get(0)).optional()?;
            if let Some(old)=&old {cursor.covers(&serde_json::from_str(old)?)?;}
            let raw = serde_json::to_string(cursor)?;
            if old.as_ref() != Some(&raw) {
                tx.execute("INSERT INTO telegram_observed_prefix VALUES(?1,?2) ON CONFLICT(space_id) DO UPDATE SET cursor_json=excluded.cursor_json",rusqlite::params![space,raw])?;
            }
            tx.commit()?;Ok(())
        })
    }
    fn cursor(&self, checkpoint: Option<Checkpoint>) -> Result<Option<Cursor>> {
        checkpoint
            .map(|c| {
                self.scope().check(&c.scope)?;
                Ok(serde_json::from_str(&c.value)?)
            })
            .transpose()
    }
    fn saved_cursor(&self) -> Result<Option<Cursor>> {
        use rusqlite::OptionalExtension;
        let core = self.core.upgrade().context("CANCELED")?;
        let raw: Option<String> = core.backup_db(|db| {
            Ok(db
                .query_row(
                    "SELECT checkpoint_json FROM backup_sync_checkpoints WHERE space_id=?",
                    [&self.target.scope.space_id],
                    |r| r.get(0),
                )
                .optional()?
                .flatten())
        })?;
        self.cursor(raw.map(|v| serde_json::from_str(&v)).transpose()?)
    }
    pub(super) fn direct_archive_body(
        io: &Io,
        target: &Target,
        asset: &str,
        snapshot: &ChannelSnapshot,
        tombstone: Vec<u8>,
    ) -> Result<Vec<u8>> {
        let mut plan = Self::collect_archive(io, target, &[(asset, u64::MAX)], snapshot)?;
        plan.library.direct_delete = Some(tombstone);
        plan.encode(target, SEGMENT_TARGET)
    }

    fn asset_archive_records(
        target: &Target,
        index: &super::telegram_transport::IndexDocument,
        media: &[super::telegram_transfer::RemoteDocument],
    ) -> Result<Vec<(i64, Vec<u8>)>> {
        let envelope: Envelope = serde_json::from_str(&index.document.caption)?;
        let archive: Library = serde_json::from_slice(index.verified_body()?)?;
        archive.validate(target, &envelope)?;
        anyhow::ensure!(archive.previous_segment.is_none() && archive.direct_delete.is_some(), "TELEGRAM_INDEX_INVALID");
        let mut records = Vec::new();
        archive.append_archived_events_resolved(target, index.document.message_id, &mut 0, &mut records, media)?;
        for (_, body) in &records {
            let event = Event::decode_with_documents(target, body, media)?;
            anyhow::ensure!(event.change.asset_id == envelope.asset_id, "TELEGRAM_INDEX_INVALID");
        }
        Ok(records)
    }

    fn asset_archive_body(target: &Target, asset: &str, tombstone: Vec<u8>, snapshot: &ChannelSnapshot) -> Result<Vec<u8>> {
        let mut archived_events = Vec::new();
        for index in &snapshot.indexes {
            let envelope: Envelope = serde_json::from_str(&index.document.caption)?;
            if envelope.kind == "event" && envelope.asset_id == asset {
                archived_events.push(ArchivedEvent { revision: index.revision, body: index.verified_body()?.to_vec() });
            }
        }
        Ok(serde_json::to_vec(&Library {
            previous_segment: None, direct_delete: Some(tombstone), archived_events,
            schema_version: 2, provider_type: ProviderType::Telegram, mode: "single_writer".into(),
            library_id: target.scope.library_id.clone(), account_id: target.account_id.clone(),
            channel_id: target.channel_id.clone(),
        })?)
    }

    // The complete library can change while a rejected upload is waiting to retry.
    // Only Prepared proves no remote send is outstanding. Never change an uncertain send identity.
    pub(super) fn prepare_archive_retry(
        core: &Core,
        target: &Target,
        change: &AssetChange,
        body: &[u8],
    ) -> Result<()> {
        core.backup_db(|db| {
            let Some(entry) =
                super::telegram_transfer_journal::get(db, &change.operation_id, "library")?
            else {
                return Ok(());
            };
            let envelope = &entry.envelope;
            if entry.target != *target
                || envelope.asset_id != target.scope.library_id
                || envelope.device_id != change.device_id
                || envelope.operation_id != change.operation_id
                || envelope.library_id != target.scope.library_id
                || envelope.kind != "library"
            {
                bail!("TELEGRAM_OPERATION_MISMATCH");
            }
            if envelope.sha256 == format!("{:x}", Sha256::digest(body)) {
                return Ok(());
            }
            match entry.state {
                SendState::Prepared if entry.document.is_none() => {
                    db.execute(
                        "DELETE FROM telegram_media_sends WHERE operation_id=? AND kind='library'",
                        [&change.operation_id],
                    )?;
                    Ok(())
                }
                SendState::Sending => bail!("TELEGRAM_SEND_UNCONFIRMED"),
                _ => bail!("TELEGRAM_OPERATION_MISMATCH"),
            }
        })
    }

    pub(super) fn publication_exists(
        journal: &impl Journal,
        target: &Target,
        change: &AssetChange,
        body: &[u8],
        projected: &Projection,
        snapshot: &ChannelSnapshot,
    ) -> Result<bool> {
        let Some(hash) = projected.operations.get(&change.operation_id) else {
            return Ok(false);
        };
        if hash != &format!("{:x}", Sha256::digest(body)) {
            bail!("TELEGRAM_OPERATION_MISMATCH");
        }
        if change.delete {
            Self::recover_archive_receipt(journal, target, &change.operation_id, snapshot)?;
        }
        Ok(true)
    }

    // A complete replay may find the archive even when sending it returned a connection error.
    fn recover_archive_receipt(
        journal: &impl Journal,
        target: &Target,
        operation: &str,
        snapshot: &ChannelSnapshot,
    ) -> Result<()> {
        let entry = match journal.get(operation, "asset_archive")? {
            Some(entry) => Some(entry),
            None => journal.get(operation, "library")?,
        };
        let Some(mut entry) = entry else {
            return Ok(());
        };
        if entry.target != *target {
            bail!("BACKUP_SCOPE_MISMATCH");
        }
        if entry.state != SendState::Sending {
            return Ok(());
        }
        let caption = entry.envelope.caption()?;
        for index in &snapshot.indexes {
            if index.document.caption == caption {
                index.document.check(&entry.envelope)?;
                if format!("{:x}", Sha256::digest(index.verified_body()?)) != entry.envelope.sha256
                {
                    bail!("TELEGRAM_MEDIA_CHANGED");
                }
                entry.document = Some(index.document.clone());
                entry.state = SendState::Confirmed;
                entry.last_error = None;
                return journal.save(&entry);
            }
        }
        // A later consolidated archive can already carry this operation at its original revision.
        Ok(())
    }

    fn collect_archive(
        io: &Io,
        target: &Target,
        deletions: &[(&str, u64)],
        snapshot: &ChannelSnapshot,
    ) -> Result<ArchivePlan> {
        let catalog = Catalog::read(target, snapshot, io)?;
        let parent = catalog.segments.last_key_value().and_then(|(_, head)| head.parent.clone());
        let mut archive = vec![];
        let mut libraries = vec![];
        let mut sealed = std::collections::BTreeMap::new();
        for (id, segment) in catalog.segments {
            if catalog.sealed.contains(&id) {
                for (revision, body) in segment.records {
                    if sealed
                        .insert(revision, body.clone())
                        .is_some_and(|old| old != body)
                    {
                        bail!("TELEGRAM_INDEX_CHANGED");
                    }
                }
            } else {
                archive.extend(
                    segment
                        .records
                        .into_iter()
                        .map(|(revision, body)| ArchivedEvent { revision, body }),
                );
                libraries.push((segment.doc.clone(), segment.body.to_vec()));
            }
        }
        let mut messages =
            std::collections::BTreeMap::<i32, Vec<super::telegram_transfer::RemoteDocument>>::new();
        for index in &snapshot.indexes {
            io.check()?;
            let envelope: Envelope =
                serde_json::from_str(&index.document.caption).context("TELEGRAM_INDEX_INVALID")?;
            if envelope.kind != "event" || envelope.library_id != target.scope.library_id {
                continue;
            }
            let Some(&(asset, last_revision)) = deletions
                .iter()
                .find(|(asset, _)| *asset == envelope.asset_id)
            else {
                continue;
            };
            let revision = u64::try_from(index.revision).context("TELEGRAM_INDEX_INVALID")?;
            if revision > last_revision {
                bail!("BACKUP_REUPLOAD_STALE");
            }
            let body = index.verified_body()?;
            let event = Event::decode(target, body)?;
            if event.change.asset_id != asset
                || event.change.operation_id != envelope.operation_id
                || event.change.device_id != envelope.device_id
            {
                bail!("TELEGRAM_INDEX_INVALID");
            }
            archive.push(ArchivedEvent {
                revision: index.revision,
                body: body.to_vec(),
            });
            messages
                .entry(index.document.message_id)
                .or_default()
                .push(index.document.clone());
        }
        let mut library = Library {
            previous_segment: parent,
            direct_delete: None,
            archived_events: vec![],
            schema_version: 2,
            provider_type: ProviderType::Telegram,
            mode: "single_writer".into(),
            library_id: target.scope.library_id.clone(),
            account_id: target.account_id.clone(),
            channel_id: target.channel_id.clone(),
        };
        for event in &archive {
            if sealed
                .get(&event.revision)
                .is_some_and(|body| body != &event.body)
            {
                bail!("TELEGRAM_INDEX_CHANGED");
            }
        }
        archive.retain(|event| !sealed.contains_key(&event.revision));
        library.merge_archive(archive)?;
        Ok(ArchivePlan {
            library,
            previous: libraries,
            messages,
        })
    }

    #[allow(clippy::too_many_arguments)]
    async fn archive_deleted_events(
        core: &Core,
        transport: &GrammersTransport,
        io: &Io,
        target: &Target,
        operation: &str,
        deletions: &[(&str, u64)],
        snapshot: ChannelSnapshot,
        timing: IndexTiming<'_>,
    ) -> Result<
        Option<(
            Vec<(i32, Vec<super::telegram_transfer::RemoteDocument>)>,
            ChannelSnapshot,
        )>,
    > {
        let mut plan = Self::collect_archive(io, target, deletions, &snapshot)?;
        // Compare resolved event revisions: a direct-delete carrier has different wire bytes
        // from the same history frozen in the next archive.
        let mut existing = None;
        if let Some((doc, bytes)) = plan.previous.last() {
            let candidate: Library = serde_json::from_slice(bytes)?;
            let mut records = Vec::new();
            candidate.append_archived_events(target, doc.message_id, &mut 0, &mut records)?;
            if records.iter().map(|(r, b)| (*r, b)).eq(plan
                .library
                .archived_events
                .iter()
                .map(|e| (e.revision, &e.body)))
            {
                existing = Some((doc.clone(), bytes.clone()));
            }
        }
        let (confirmed, body, snapshot) = if let Some((doc, bytes)) = existing {
            (doc, bytes, snapshot)
        } else {
            // Legacy tombstones and interrupted consolidations can still need a replacement archive.
            let body = plan.encode(target, SEGMENT_TARGET)?;
            let mut identity: [u8; 16] = Sha256::digest(&body)[..16].try_into()?;
            identity[6] = (identity[6] & 0x0f) | 0x80;
            identity[8] = (identity[8] & 0x3f) | 0x80;
            Self::send_index(
                core,
                transport,
                io,
                target,
                "library",
                &target.scope.library_id,
                &uuid::Uuid::from_bytes(identity).to_string(),
                &core.telegram_storage_device_id()?,
                body.clone(),
                timing,
                ReceiptCheck::ReadBack,
            )
            .await?;
            let snapshot = timing
                .refresh(transport.mapped_snapshot(core, target, io))
                .await?;
            let current = Self::project_snapshot(core, target, io, None, &snapshot)?;
            if !deletions.iter().all(|&(id, rev)| {
                current
                    .assets
                    .get(id)
                    .is_some_and(|s| s.deleted && s.revision == rev)
            }) {
                bail!("BACKUP_REUPLOAD_STALE");
            }
            let mut confirmed = None;
            for index in &snapshot.indexes {
                let envelope: Envelope = serde_json::from_str(&index.document.caption)?;
                if envelope.kind == "library"
                    && envelope.library_id == target.scope.library_id
                    && envelope.sha256 == format!("{:x}", Sha256::digest(&body))
                    && transport.index_body(index, io).await? == body
                {
                    confirmed = Some(index.document.clone());
                    break;
                }
            }
            (
                confirmed.context("BACKUP_PUBLICATION_UNCONFIRMED")?,
                body,
                snapshot,
            )
        };
        timing
            .run(
                "confirm",
                super::telegram_transport::confirm_archive(
                    transport, target, &confirmed, &body, io,
                ),
            )
            .await?;
        let catalog = Catalog::read(target, &snapshot, io)?;
        if catalog.head().doc != &confirmed {
            bail!("BACKUP_PUBLICATION_UNCONFIRMED");
        }
        // A paired or retried deletion may still own original media in an already sealed segment.
        for id in &catalog.sealed {
            let segment = &catalog.segments[id];
            if segment
                .records
                .iter()
                .any(|(r, _)| deletions.iter().any(|(_, revision)| *revision == *r as u64))
            {
                timing
                    .run(
                        "confirm",
                        super::telegram_transport::confirm_archive(
                            transport,
                            target,
                            segment.doc,
                            segment.body,
                            io,
                        ),
                    )
                    .await?;
            }
        }
        timing
            .run("replay", async {
                catalog.confirm_deletions(target, deletions)
            })
            .await?;
        if let &[(_, revision)] = deletions {
            if core.backup_db(|db| {
                super::sync_delete::park_confirmed_archive(
                    db,
                    &target.scope.space_id,
                    operation,
                    revision,
                )
            })? {
                return Ok(None);
            }
        }
        // The confirmed chain replaces these standalone carriers. Check and remove them
        // in the same physical-message batches as the archived asset's rich messages.
        for (old, _) in plan.previous {
            if catalog.superseded(old.message_id) {
                plan.messages.entry(old.message_id).or_default().push(old);
            }
        }
        Ok(Some((plan.messages.into_iter().collect(), snapshot)))
    }

    #[allow(clippy::too_many_arguments)]
    pub(super) async fn send_index(
        core: &Core,
        transport: &GrammersTransport,
        io: &Io,
        target: &Target,
        kind: &str,
        asset: &str,
        operation: &str,
        device: &str,
        body: Vec<u8>,
        timing: IndexTiming<'_>,
        check: ReceiptCheck,
    ) -> Result<()> {
        if body.len() > 16 * 1024 * 1024 {
            bail!("BACKUP_METADATA_TOO_LARGE");
        }
        let mut file = tempfile::NamedTempFile::new()?;
        use std::io::Write;
        file.write_all(&body)?;
        file.flush()?;
        let source = MediaSource {
            video: None,
            base_revision: None,
            recreate_revision: None,
            asset_id: asset.into(),
            kind: kind.into(),
            path: file.path().to_owned(),
            bytes: body.len() as u64,
            sha256: format!("{:x}", Sha256::digest(&body)),
            container: "json".into(),
            operation_id: operation.into(),
            device_id: device.into(),
            control: None,
        };
        telegram_transfer::upload_with_timing(
            transport,
            &CoreJournal(core),
            target,
            source,
            io,
            timing,
            check,
        )
        .await?;
        Ok(())
    }
}
impl BackupProvider for TelegramProvider {
    fn scope(&self) -> &Scope {
        &self.target.scope
    }
    fn capabilities(&self) -> ProviderCapabilities {
        self.capabilities.clone()
    }
    fn open_library(&self, _create: bool) -> ProviderFuture<'_, LibraryDescriptor> {
        let target = self.target.clone();
        Box::pin(async move {
            self.request("open_library", None, move |_, transport, io| {
                Box::pin(async move {
                    match Self::discover(&target, transport, io).await? {
                        Some(id) if id == target.scope.library_id => {}
                        Some(_) => bail!("BACKUP_LIBRARY_MISMATCH"),
                        None if target.scope.library_id == super::library::target_id(&[
                            "telegram", &target.account_id, &target.channel_id,
                        ]) => {}
                        None => bail!("BACKUP_LIBRARY_NOT_FOUND"),
                    }
                    Ok(LibraryDescriptor {
                        library_id: target.scope.library_id,
                        protocol: 2,
                    })
                })
            })
            .await
        })
    }
    fn pull_changes(&self, checkpoint: Option<Checkpoint>) -> ProviderFuture<'_, ChangeBatch> {
        Box::pin(async move {
            let projected = self
                .projection("pull_changes", self.cursor(checkpoint)?)
                .await?;
            Ok(ChangeBatch {
                assets: projected
                    .assets
                    .into_values()
                    .map(|s| telegram_replay::remote(self.scope(), s))
                    .collect(),
                checkpoint: OpaqueState {
                    scope: self.scope().clone(),
                    value: serde_json::to_string(&projected.cursor)?,
                },
                complete: true,
            })
        })
    }
    fn read_asset(&self, asset: &str) -> ProviderFuture<'_, Option<RemoteAsset>> {
        let asset = asset.to_owned();
        Box::pin(async move {
            Ok(self
                .projection("read_asset", self.saved_cursor()?)
                .await?
                .assets
                .remove(&asset)
                .map(|s| telegram_replay::remote(self.scope(), s)))
        })
    }
    fn read_assets(&self, ids: Vec<String>) -> ProviderFuture<'_, Vec<RemoteAsset>> {
        Box::pin(async move {
            if ids.is_empty() { return Ok(Vec::new()); }
            let target = self.target.clone();
            let previous = self.saved_cursor()?;
            let projection = self
                .request("read_asset", None, move |core, transport, io| {
                    Box::pin(async move {
                        let known = core
                            .telegram_known_projection
                            .lock()
                            .expect("known Telegram projection lock poisoned")
                            .clone()
                            .filter(|cached| cached.target == target);
                        transport
                            .with_known_snapshot(
                                core,
                                &target,
                                io,
                                known.as_ref().map(|cached| cached.position),
                                |snapshot, position| {
                                    let projection = if let Some(snapshot) = snapshot {
                                        Arc::new(Self::project_snapshot(
                                            core,
                                            &target,
                                            io,
                                            previous.as_ref(),
                                            &snapshot,
                                        )?)
                                    } else {
                                        let cached = known.context("TELEGRAM_INDEX_INVALID")?;
                                        if let Some(previous) = previous.as_ref() {
                                            cached.projection.cursor.covers(previous)?;
                                        }
                                        Self::observe(
                                            core,
                                            &target.scope.space_id,
                                            &cached.projection.cursor,
                                        )?;
                                        cached.projection
                                    };
                                    *core
                                        .telegram_known_projection
                                        .lock()
                                        .expect("known Telegram projection lock poisoned") =
                                        Some(KnownProjection {
                                            target: target.clone(),
                                            position,
                                            projection: projection.clone(),
                                        });
                                    Ok(projection)
                                },
                            )
                            .await
                    })
                })
                .await?;
            Ok(ids
                .into_iter()
                .filter_map(|id| projection.assets.get(&id).cloned())
                .map(|asset| telegram_replay::remote(self.scope(), asset))
                .collect())
        })
    }
    fn publish_change(
        &self,
        change: AssetChange,
        _base: Option<VersionToken>,
    ) -> ProviderFuture<'_, PublishReceipt> {
        Box::pin(async move {
            let target = self.target.clone();
            let previous = self.saved_cursor()?;
            let body = Event::encode(&target, &change)?;
            let request = if change.delete {
                "publish_delete"
            } else {
                "publish_change"
            };
            self.request(request, None, move |core, transport, io| {
                Box::pin(async move {
                    if change.delete && !transport.can_delete() {
                        bail!("BACKUP_DELETE_UNSUPPORTED");
                    }
                    let timing = if change.delete {
                        IndexTiming::new(core, &change.operation_id, "publish")
                    } else {
                        IndexTiming::default()
                    };
                    // Keep nested SDK futures off the debug poll stack (Windows threads use 2 MiB).
                    let snapshot = timing
                        .run(
                            "locate",
                            Box::pin(transport.mapped_snapshot(core, &target, io)),
                        )
                        .await?;
                    // An upgraded writer must finish a previously reserved rich tombstone with its original send identity.
                    let legacy_delete = change.delete
                        && CoreJournal(core)
                            .get(&change.operation_id, "event")?
                            .is_some();
                    let legacy_archive = change.delete && CoreJournal(core)
                        .get(&change.operation_id, "library")?.is_some();
                    let mut projected =
                        Self::project_snapshot(core, &target, io, previous.as_ref(), &snapshot)?;
                    if !Self::publication_exists(
                        &CoreJournal(core),
                        &target,
                        &change,
                        &body,
                        &projected,
                        &snapshot,
                    )? {
                        if change.delete
                            && projected
                                .assets
                                .get(&change.asset_id)
                                .is_some_and(|s| s.deleted)
                        {
                            return Ok(PublishReceipt::Converged {
                                asset: Box::new(telegram_replay::remote(
                                    &target.scope,
                                    projected
                                        .assets
                                        .remove(&change.asset_id)
                                        .expect("checked tombstone"),
                                )),
                            });
                        }
                        telegram_replay::validate_incarnation(
                            &change,
                            projected.assets.get(&change.asset_id),
                            projected.last_deletions.get(&change.asset_id).copied(),
                        )?;
                        if change.delete && !legacy_delete {
                            let (kind, archive_asset, archive) = if legacy_archive {
                                let archive = Self::direct_archive_body(io, &target, &change.asset_id, &snapshot, body)?;
                                Self::prepare_archive_retry(core, &target, &change, &archive)?;
                                ("library", &target.scope.library_id, archive)
                            } else {
                                ("asset_archive", &change.asset_id, Self::asset_archive_body(&target, &change.asset_id, body, &snapshot)?)
                            };
                            Box::pin(Self::send_index(
                                core,
                                transport,
                                io,
                                &target,
                                kind,
                                archive_asset,
                                &change.operation_id,
                                &change.device_id,
                                archive,
                                timing,
                                if legacy_archive { ReceiptCheck::FreshDeleteArchive } else { ReceiptCheck::ReadBack },
                            ))
                            .await?;
                        } else {
                            let merged = super::sync_engine::merge(
                                &change,
                                projected.assets.get(&change.asset_id),
                            )?;
                            let mut fields = projected
                                .assets
                                .get(&change.asset_id)
                                .map(|asset| asset.fields.clone())
                                .unwrap_or_default();
                            fields.extend(merged.fields);
                            for reference in change
                                .media
                                .iter()
                                .chain(match &change.cover {
                                    ReferenceChange::Set(r) => Some(r),
                                    _ => None,
                                })
                                .chain(match &change.transcript {
                                    ReferenceChange::Set(r) => Some(r),
                                    _ => None,
                                })
                                .flat_map(|r| r.documents())
                            {
                                let doc = io
                                    .run(transport.inspect_reference(&target, reference))
                                    .await?;
                                let envelope =
                                    super::telegram_lifecycle::metadata(&target, reference, &doc)?;
                                if envelope.asset_id != change.asset_id
                                    || envelope.generation
                                        != projected.last_deletions.get(&change.asset_id).copied()
                                {
                                    bail!("BACKUP_REUPLOAD_STALE");
                                }
                            }
                            let destination = if change.delete {
                                None
                            } else {
                                change
                                    .media
                                    .as_ref()
                                    .or_else(|| {
                                        projected
                                            .assets
                                            .get(&change.asset_id)
                                            .filter(|s| !s.deleted)
                                            .and_then(|s| s.media.as_ref())
                                    })
                                    .map(|r| target.message_id(r))
                                    .transpose()?
                            };
                            let destination = transport.for_message(destination).with_heading(
                                fields.get("title").and_then(serde_json::Value::as_str),
                                fields
                                    .get("original_filename")
                                    .and_then(serde_json::Value::as_str),
                            );
                            let destination = if legacy_delete
                                && !snapshot.has_operation(&change.operation_id)?
                            {
                                destination.for_new_delete(&change.operation_id)
                            } else {
                                destination
                            };
                            Box::pin(Self::send_index(
                                core,
                                &destination,
                                io,
                                &target,
                                "event",
                                &change.asset_id,
                                &change.operation_id,
                                &change.device_id,
                                body,
                                timing,
                                ReceiptCheck::ReadBack,
                            ))
                            .await?;
                        }
                        let refresh = timing.refresh(Box::pin(Self::project(
                            core,
                            &target,
                            transport,
                            io,
                            Some(&projected.cursor),
                        )));
                        projected = if legacy_archive {
                            super::telegram_transport::capture_publish_refresh(
                                &target,
                                &change.operation_id,
                                refresh,
                            )
                            .await?
                        } else {
                            refresh.await?
                        };
                    }
                    if !projected.operations.contains_key(&change.operation_id) {
                        return Ok(PublishReceipt::Accepted {
                            operation_id: change.operation_id,
                        });
                    }
                    let snapshot = projected
                        .assets
                        .remove(&change.asset_id)
                        .context("TELEGRAM_INDEX_INVALID")?;
                    Ok(PublishReceipt::Converged {
                        asset: Box::new(telegram_replay::remote(&target.scope, snapshot)),
                    })
                })
            })
            .await
        })
    }
    fn upload_album(
        &self,
        source: MediaSource,
        files: Vec<crate::files::AlbumFile>,
        resume: Option<ResumeState>,
    ) -> ProviderFuture<'_, UploadReceipt> {
        Box::pin(async move {
            if let Some(resume) = resume {
                self.scope().check(&resume.scope)?;
            }
            let target = self.target.clone();
            self.request(
                "upload_album",
                source.control.clone(),
                move |core, transport, io| {
                    Box::pin(async move {
                        let projected = Self::project(core, &target, transport, io, None).await?;
                        let mut source = source;
                        prepare_generation(&projected, &mut source)?;
                        let presentation = core.backup_db(|db| {
                            asset_presentation(db, &target.scope.space_id, &source.asset_id)
                        })?;
                        let title = presentation
                            .as_ref()
                            .and_then(|(metadata, _)| metadata["title"].as_str());
                        super::telegram_album::upload(
                            core,
                            &transport
                                .for_message(None)
                                .with_heading(title, Some(&source.asset_id)),
                            &CoreJournal(core),
                            &target,
                            source,
                            files,
                            io,
                        )
                        .await
                    })
                },
            )
            .await
        })
    }
    fn upload_media(
        &self,
        source: MediaSource,
        resume: Option<ResumeState>,
    ) -> ProviderFuture<'_, UploadReceipt> {
        Box::pin(async move {
            if let Some(resume) = resume {
                self.scope().check(&resume.scope)?;
            }
            let target = self.target.clone();
            self.request(
                "upload_media",
                source.control.clone(),
                move |core, transport, io| {
                    Box::pin(async move {
                        let projected = Self::project(core, &target, transport, io, None).await?;
                        let mut source = source;
                        prepare_generation(&projected, &mut source)?;
                        let captured =
                            core.backup_db(|db| captured_album_reference(db, &target, &source))?;
                        let destination = upload_destination(
                            &CoreJournal(core),
                            &target,
                            &source,
                            captured.as_ref().or_else(|| {
                                projected
                                    .assets
                                    .get(&source.asset_id)
                                    .filter(|s| !s.deleted)
                                    .and_then(|s| s.media.as_ref())
                            }),
                        )?;
                        let mut destination = for_upload(
                            core,
                            &transport.for_message(destination),
                            &target,
                            &source,
                        )?;
                        telegram_transfer::prepare_video(core, &mut source, io).await?;
                        if source.kind == "video"
                            && CoreJournal(core)
                                .get(&source.operation_id, &source.kind)?
                                .is_none_or(|entry| entry.state == SendState::Prepared)
                        {
                            if let Some(body) = core.backup_db(|db| {
                                thumbnail_source(
                                    db,
                                    &target.scope.space_id,
                                    &source.asset_id,
                                    &source.operation_id,
                                )
                            })? {
                                let thumbnail = io
                                    .run(async {
                                        tokio::task::spawn_blocking(move || {
                                            crate::telegram_cover::thumbnail(&body)
                                        })
                                        .await
                                        .context("COVER_UNAVAILABLE")?
                                    })
                                    .await?;
                                destination = destination.with_thumbnail(thumbnail);
                            }
                        }
                        telegram_transfer::upload(
                            &destination,
                            &CoreJournal(core),
                            &target,
                            source,
                            io,
                        )
                        .await
                    })
                },
            )
            .await
        })
    }
    fn cancel_upload(&self, resume: ResumeState, operation_id: &str) -> ProviderFuture<'_, ()> {
        let operation = operation_id.to_owned();
        let target = self.target.clone();
        Box::pin(async move {
            self.scope().check(&resume.scope)?;
            let value: serde_json::Value = serde_json::from_str(&resume.value)?;
            if value["operation_id"] != operation {
                bail!("BACKUP_UPLOAD_NOT_OWNED");
            }
            let kind = value["kind"]
                .as_str()
                .context("BACKUP_INVALID_RESUME_STATE")?
                .to_owned();
            self.request("cancel_upload", None, move |core, transport, io| {
                Box::pin(async move {
                    let journal = CoreJournal(core);
                    if kind == "album" {
                        let files: Vec<crate::files::AlbumFile> = serde_json::from_value(value["files"].clone())?;
                        super::album::validate_manifest(&files)?;
                        let projected = Self::project(core, &target, transport, io, None).await?;
                        if projected.operations.contains_key(&operation) { return Ok(()); }
                        for (name, _, _) in super::album::entries(&files) {
                            let child = super::telegram_album::member_operation(&operation, name);
                            if let Some(entry) = journal.get(&child, "album_file")? {
                                anyhow::ensure!(entry.target == target && value["asset_id"] == entry.envelope.asset_id
                                    && value["device_id"] == entry.envelope.device_id, "BACKUP_UPLOAD_NOT_OWNED");
                                super::telegram_lifecycle::cancel(transport, &target, &entry, &projected, io).await?;
                            }
                        }
                        return Ok(());
                    }
                    let Some(entry) = journal.get(&operation, &kind)? else {
                        return Ok(());
                    };
                    if entry.target != target
                        || value["asset_id"] != entry.envelope.asset_id
                        || value["device_id"] != entry.envelope.device_id
                    {
                        bail!("BACKUP_UPLOAD_NOT_OWNED");
                    }
                    let projected = Self::project(core, &target, transport, io, None).await?;
                    if projected.operations.contains_key(&operation) {
                        return Ok(());
                    }
                    super::telegram_lifecycle::cancel(transport, &target, &entry, &projected, io)
                        .await
                })
            })
            .await
        })
    }
    fn media_read_timeout(&self) -> std::time::Duration {
        crate::telegram_transfer_engine::FILE_IO_TIMEOUT
    }
    fn download_media(&self, reference: MediaRef, offset: u64) -> ProviderFuture<'_, MediaStream> {
        Box::pin(async move {
            self.target.message_id(&reference)?;
            anyhow::ensure!(offset <= reference.bytes, "BACKUP_INVALID_RANGE");
            let provider = Self {
                core: self.core.clone(),
                target: self.target.clone(),
                capabilities: self.capabilities.clone(),
            };
            let target = self.target.clone();
            let bytes = reference.bytes;
            let (cancel, rx) = watch::channel(false);
            let (reader, mut writer) = tokio::io::duplex(65536);
            let (done, completion) = oneshot::channel();
            let task = tokio::spawn(async move {
                let mut stop = rx;
                let kind = if bytes <= 16 * 1024 * 1024 {
                    "download_small_media"
                } else {
                    "download_media"
                };
                let request = provider.request(kind, None, move |_, transport, io| {
                    Box::pin(async move {
                        let mut source = io
                            .run(transport.media_reader(&target, &reference, offset))
                            .await?;
                        let mut buffer = vec![0; 65536];
                        let mut remaining = bytes - offset;
                        loop {
                            let count = io
                                .run_file(async { Ok(source.read(&mut buffer).await?) })
                                .await?;
                            if count == 0 {
                                break;
                            }
                            remaining = remaining
                                .checked_sub(count as u64)
                                .context("BACKUP_SIZE_MISMATCH")?;
                            io.run(async { Ok(writer.write_all(&buffer[..count]).await?) })
                                .await?;
                        }
                        if remaining != 0 {
                            bail!("BACKUP_SIZE_MISMATCH");
                        }
                        Ok(())
                    })
                });
                let result = tokio::select! { biased;
                    _ = stop.wait_for(|v| *v) => Err(anyhow::anyhow!("TELEGRAM_TRANSFER_CANCELED")),
                    result = request => result,
                };
                let _ = done.send(result);
            });
            Ok(MediaStream {
                bytes,
                offset,
                reader: Box::new(StreamReader {
                    reader,
                    completion,
                    cancel,
                    _task: task,
                    finished: false,
                }),
            })
        })
    }
    fn verify_media(&self, reference: MediaRef) -> ProviderFuture<'_, ()> {
        let target = self.target.clone();
        Box::pin(async move {
            self.request("verify_media", None, move |_, transport, io| {
                Box::pin(async move {
                    super::telegram_lifecycle::verify(transport, &target, &reference, io).await
                })
            })
            .await
        })
    }
    fn delete_media(&self, reference: MediaRef, operation_id: &str) -> ProviderFuture<'_, ()> {
        let operation = operation_id.to_owned();
        let target = self.target.clone();
        Box::pin(async move {
            reference.validate_scope(&target.scope)?;
            if matches!(reference.location, MediaLocation::TelegramAlbum {..}) {
                for member in reference.documents() { self.delete_media(member.clone(), &operation).await?; }
                return Ok(());
            }
            uuid::Uuid::parse_str(&operation).context("BACKUP_INVALID_OPERATION")?;
            target.message_id(&reference)?;
            self.request("delete_media", None, move |core, transport, io| {
                Box::pin(async move {
                    let doc = match io
                        .run(transport.inspect_reference(&target, &reference))
                        .await
                    {
                        Err(e) if e.to_string() == "TELEGRAM_MEDIA_MISSING" => return Ok(()),
                        other => other?,
                    };
                    let envelope = super::telegram_lifecycle::metadata(&target, &reference, &doc)?;
                    let projected = Self::project(core, &target, transport, io, None).await?;
                    if super::telegram_lifecycle::in_use(&target, &projected, doc.message_id) {
                        bail!("BACKUP_MEDIA_IN_USE");
                    }
                    let deletion = projected
                        .assets
                        .get(&envelope.asset_id)
                        .filter(|s| s.deleted)
                        .context("BACKUP_TOMBSTONE_REQUIRED")?
                        .revision;
                    if super::telegram_lifecycle::candidate(
                        &target,
                        &envelope.asset_id,
                        deletion,
                        &doc,
                        Some(&reference),
                    )?
                    .is_none()
                    {
                        bail!("BACKUP_REUPLOAD_STALE");
                    }
                    super::telegram_lifecycle::remove(transport, &target, &reference, io).await
                })
            })
            .await
        })
    }
    fn reconcile_deleted_asset(
        &self,
        asset_id: &str,
        operation_id: &str,
    ) -> ProviderFuture<'_, DeleteCleanup> {
        let asset = asset_id.to_owned();
        let operation = operation_id.to_owned();
        let target = self.target.clone();
        Box::pin(async move {
            uuid::Uuid::parse_str(&asset).context("BACKUP_INVALID_RECORD")?;
            uuid::Uuid::parse_str(&operation).context("BACKUP_INVALID_OPERATION")?;
            self.request("remote_cleanup", None, move |core, transport, io| {
                Box::pin(async move {
                    let snapshot=super::delete_timing::timed_refresh(core,&operation,"locate_messages",Box::pin(transport.mapped_snapshot(core,&target,io))).await?;
                    let projected=super::delete_timing::timed(core,&operation,"read_index",async {Self::project_snapshot(core,&target,io,None,&snapshot)}).await?;
                    let deletion=projected.assets.get(&asset).filter(|s|s.deleted).context("BACKUP_TOMBSTONE_REQUIRED")?.revision;
                    let parked = core.backup_db(|db| super::sync_delete::parked_archive(db, &target.scope.space_id, &operation))?;
                    let parked = parked.filter(|p| projected.assets.get(&p.asset).is_some_and(|s| s.deleted && i64::try_from(s.revision).ok() == Some(p.revision)));
                    let mut deletions = vec![(asset.as_str(),deletion)];
                    if let Some(peer) = &parked {
                        deletions.push((&peer.asset,u64::try_from(peer.revision)?));
                    }
                    let standalone = snapshot.indexes.iter().find(|index|
                        ((i64::from(index.document.message_id) << 32) | 1) as u64 == deletion
                        && serde_json::from_str::<Envelope>(&index.document.caption).is_ok_and(|e| e.kind=="asset_archive" && e.asset_id==asset));
                    let (archived, snapshot) = if let Some(index) = standalone {
                        let records = Self::asset_archive_records(&target,index,&snapshot.media)?;
                        let mut owned = std::collections::BTreeMap::<i32,Vec<_>>::new();
                        for event in &snapshot.indexes {
                            let envelope: Envelope = serde_json::from_str(&event.document.caption)?;
                            if envelope.kind == "event" && envelope.asset_id == asset {
                                let body = event.verified_body()?;
                                anyhow::ensure!(records.iter().any(|(revision, bytes)| *revision==event.revision && bytes==body),
                                    "BACKUP_PUBLICATION_UNCONFIRMED");
                                owned.entry(event.document.message_id).or_default().push(event.document.clone());
                            }
                        }
                        super::telegram_transport::confirm_archive(transport,&target,&index.document,index.verified_body()?,io).await?;
                        deletions.truncate(1);
                        (owned.into_iter().collect(), snapshot)
                    } else {
                        let archive = super::delete_timing::timed(core,&operation,"archive",Box::pin(Self::archive_deleted_events(core,transport,io,&target,&operation,&deletions,snapshot,IndexTiming::new(core,&operation,"archive")))).await?;
                        let Some(archive) = archive else { return Ok(DeleteCleanup::ArchiveReady) };
                        archive
                    };
                    let media=snapshot.media.clone();
                    let fresh=super::delete_timing::timed(core,&operation,"prepare_cleanup",async {Self::project_snapshot(core,&target,io,Some(&projected.cursor),&snapshot)}).await?;
                    if !fresh.assets.get(&asset).is_some_and(|s|s.deleted&&s.revision==deletion) {bail!("BACKUP_REUPLOAD_STALE");}
                    let parked = parked.as_ref().filter(|_| deletions.len() > 1);
                    let remove = super::delete_timing::timed_setup(core,&operation,"remove_messages",Box::pin(super::telegram_lifecycle::reconcile_deleted_messages(transport,&target,&deletions,io,&fresh,media,archived)));
                    let messages = super::delete_timing::with_companion(parked.map(|p| p.operation.as_str()),remove).await?;
                    eprintln!("telegram_delete operation={} messages={messages}",operation);
                    let final_state=super::delete_timing::timed_refresh(core,&operation,"verify",Box::pin(Self::project(core,&target,transport,io,Some(&fresh.cursor)))).await?;
                    if !deletions.iter().all(|&(id,rev)| final_state.assets.get(id).is_some_and(|s|s.deleted && s.revision==rev)) {
                        bail!("BACKUP_REUPLOAD_STALE");
                    }
                    if let Some(peer) = parked {
                        let messages = i64::try_from(messages)?;
                        core.backup_db(|db| {
                            let tx = db.unchecked_transaction()?;
                            tx.execute("UPDATE backup_operations SET phase='local_cleanup',payload_json=json_set(payload_json,'$.cleanup_batch',?2,'$.cleanup_messages',?3)
                                WHERE operation_id=?1 AND state='pending' AND phase='archive_ready' AND json_extract(payload_json,'$.archive_next')=?2",
                                rusqlite::params![peer.operation,operation,messages])?;
                            tx.execute("UPDATE backup_operations SET payload_json=json_set(payload_json,'$.cleanup_batch',?1,'$.cleanup_messages',?2) WHERE operation_id=?1",
                                rusqlite::params![operation,messages])?;
                            tx.commit()?; Ok(())
                        })?;
                    }
                    Ok(DeleteCleanup::Complete)
                })
            })
            .await
        })
    }
}
struct StreamReader {
    reader: tokio::io::DuplexStream,
    completion: oneshot::Receiver<Result<()>>,
    cancel: watch::Sender<bool>,
    _task: tokio::task::JoinHandle<()>,
    finished: bool,
}
impl Drop for StreamReader {
    fn drop(&mut self) {
        self.cancel.send_replace(true);
    }
}
impl AsyncRead for StreamReader {
    fn poll_read(
        mut self: Pin<&mut Self>,
        cx: &mut TaskContext<'_>,
        buffer: &mut ReadBuf<'_>,
    ) -> Poll<std::io::Result<()>> {
        use std::future::Future;
        if self.finished || buffer.remaining() == 0 {
            return Poll::Ready(Ok(()));
        }
        let before = buffer.filled().len();
        match Pin::new(&mut self.reader).poll_read(cx, buffer) {
            Poll::Ready(Ok(())) if buffer.filled().len() == before => {
                match Pin::new(&mut self.completion).poll(cx) {
                    Poll::Pending => Poll::Pending,
                    Poll::Ready(result) => {
                        self.finished = true;
                        Poll::Ready(match result {
                            Ok(Ok(())) => Ok(()),
                            Ok(Err(error)) => Err(std::io::Error::other(error)),
                            Err(_) => Err(std::io::Error::other("TELEGRAM_TRANSFER_IO")),
                        })
                    }
                }
            }
            other => other,
        }
    }
}

#[cfg(test)]
mod caption_tests {
    use super::*;
    #[test]
    fn album_caption_and_cover_reuse_captured_message_with_space_and_operation_isolation(
    ) -> Result<()> {
        let db = rusqlite::Connection::open_in_memory()?;
        db.execute_batch("CREATE TABLE backup_operations(operation_id TEXT,space_id TEXT,kind TEXT,payload_json TEXT);
            CREATE TABLE backup_operation_captures(operation_id TEXT PRIMARY KEY,capture_json TEXT NOT NULL)")?;
        let target = Target {
            scope: Scope {
                space_id: "space".into(),
                library_id: "library".into(),
                provider_type: ProviderType::Telegram,
                protocol: 2,
            },
            account_id: "1".into(),
            channel_id: "2".into(),
        };
        let member = MediaRef {
            scope: target.scope.clone(),
            location: MediaLocation::TelegramMessage {
                account_id: "1".into(),
                channel_id: "2".into(),
                message_id: 42,
                document_id: 7,
            },
            bytes: 3,
            sha256: "a".repeat(64),
            container: "webp".into(),
        };
        let reference = MediaRef {
            scope: target.scope.clone(),
            location: MediaLocation::TelegramAlbum {
                files: vec![AlbumMemberRef {
                    filename: "001.webp".into(),
                    reference: member,
                }],
            },
            bytes: 1024,
            sha256: "b".repeat(64),
            container: "album".into(),
        };
        let receipt = UploadReceipt {
            reference: reference.clone(),
            operation_id: "operation".into(),
            device_id: "device".into(),
        };
        db.execute(
            "INSERT INTO backup_operations VALUES('operation','space','upload',?1)",
            [
                serde_json::json!({"capture":{"remote":"asset"},"video_receipt":receipt})
                    .to_string(),
            ],
        )?;
        let mut source = MediaSource {
            video: None,
            base_revision: None,
            recreate_revision: None,
            asset_id: "asset".into(),
            kind: "cover".into(),
            path: "cover.jpg".into(),
            bytes: 3,
            sha256: "c".repeat(64),
            container: "jpg".into(),
            operation_id: "operation".into(),
            device_id: "device".into(),
            control: None,
        };
        struct EmptyJournal;
        impl Journal for EmptyJournal {
            fn reserve(
                &self,
                _: super::super::telegram_transfer_journal::Entry,
            ) -> Result<super::super::telegram_transfer_journal::Entry> {
                unreachable!()
            }
            fn save(&self, _: &super::super::telegram_transfer_journal::Entry) -> Result<()> {
                unreachable!()
            }
            fn cooldown(&self, _: &str) -> Result<i64> {
                unreachable!()
            }
            fn failure(&self, _: &str, _: &str) -> Result<()> {
                unreachable!()
            }
        }
        for kind in ["cover", "transcript"] {
            source.kind = kind.into();
            let captured = captured_album_reference(&db, &target, &source)?;
            assert_eq!(captured, Some(reference.clone()));
            assert_eq!(
                upload_destination(&EmptyJournal, &target, &source, captured.as_ref())?,
                Some(42)
            );
        }
        db.execute(
            "INSERT INTO backup_operation_captures VALUES('operation',?1)",
            [serde_json::json!({"remote":"asset"}).to_string()],
        )?;
        db.execute(
            "UPDATE backup_operations SET payload_json=json_remove(payload_json,'$.capture')",
            [],
        )?;
        assert_eq!(
            captured_album_reference(&db, &target, &source)?,
            Some(reference.clone())
        );
        assert_eq!(
            upload_destination(
                &EmptyJournal,
                &target,
                &source,
                captured_album_reference(&db, &target, &source)?.as_ref()
            )?,
            Some(42)
        );
        let mut other = target.clone();
        other.scope.space_id = "other-space".into();
        assert!(captured_album_reference(&db, &other, &source)?.is_none());
        for field in ["device", "asset"] {
            let mut foreign = source.clone();
            if field == "device" {
                foreign.device_id = "other".into();
            } else {
                foreign.asset_id = "other".into();
            }
            assert_eq!(
                captured_album_reference(&db, &target, &foreign)
                    .unwrap_err()
                    .to_string(),
                "TELEGRAM_OPERATION_MISMATCH"
            );
        }
        Ok(())
    }
    #[test]
    fn video_archive_never_copies_another_videos_events() -> Result<()> {
        use super::super::telegram_transport::IndexDocument;
        use super::super::telegram_transfer::RemoteDocument;
        let id = || uuid::Uuid::new_v4().to_string();
        let target = Target {
            scope: Scope { space_id: id(), library_id: id(), provider_type: ProviderType::Telegram, protocol: 2 },
            account_id: "1".into(), channel_id: "2".into(),
        };
        let first = id();
        let other = id();
        let change = |asset: &str| AssetChange {
            recreate:false, resolved_conflicts:vec![], asset_id:asset.into(), base:None,
            fields:Default::default(),field_bases:Default::default(),media:None,
            cover:ReferenceChange::Unchanged,transcript:ReferenceChange::Unchanged,
            delete:true,device_id:id(),operation_id:id(),conflicts:vec![],
        };
        let document = |kind: &str, change: &AssetChange, message_id: i32, body: Vec<u8>| -> Result<IndexDocument> {
            let envelope = Envelope {
                generation:None,yingqu_media:2,library_id:target.scope.library_id.clone(),
                asset_id:change.asset_id.clone(),operation_id:change.operation_id.clone(),
                device_id:change.device_id.clone(),kind:kind.into(),bytes:body.len() as u64,
                sha256:format!("{:x}", Sha256::digest(&body)),container:"json".into(),
            };
            let doc = RemoteDocument { message_id, document_id:i64::from(message_id), bytes:body.len() as u64, caption:envelope.caption()? };
            Ok(IndexDocument::fixture(i64::from(message_id), doc, body))
        };
        let a = change(&first);
        let b = change(&other);
        let snapshot = ChannelSnapshot {
            high:4, indexes:vec![document("event",&a,3,Event::encode(&target,&a)?)?,document("event",&b,4,Event::encode(&target,&b)?)?], media:vec![],
        };
        let tombstone = change(&first);
        let body = TelegramProvider::asset_archive_body(&target,&first,Event::encode(&target,&tombstone)?,&snapshot)?;
        let archive = document("asset_archive",&tombstone,5,body)?;
        let records = TelegramProvider::asset_archive_records(&target,&archive,&[])?;
        assert_eq!(records.iter().map(|entry| entry.0).collect::<Vec<_>>(), [3,(5_i64<<32)|1]);
        assert!(records.iter().all(|(_, body)| Event::decode(&target,body).unwrap().change.asset_id==first));
        Ok(())
    }
    #[test]
    fn thumbnail_uses_captured_original_cover_and_keeps_space_isolation() {
        let db = rusqlite::Connection::open_in_memory().unwrap();
        crate::cover_store::init(&db).unwrap();
        db.execute_batch("CREATE TABLE backup_operations(operation_id TEXT,space_id TEXT,kind TEXT,payload_json TEXT);
            CREATE TABLE backup_operation_captures(operation_id TEXT PRIMARY KEY,capture_json TEXT NOT NULL); CREATE TABLE asset_covers(asset_id TEXT,body BLOB); CREATE TABLE backup_space_assets(space_id TEXT,remote_asset_id TEXT,local_asset_id TEXT);").unwrap();
        let captured = vec![1u8, 2, 3];
        let current = vec![4u8, 5, 6];
        let other = vec![7u8, 8, 9];
        db.execute(
            "INSERT INTO backup_operations VALUES('operation','a','upload',?1)",
            [serde_json::json!({"capture":{"remote":"remote","cover":captured}}).to_string()],
        )
        .unwrap();
        for (space, local, body) in [("a", "local-a", &current), ("b", "local-b", &other)] {
            db.execute(
                "INSERT INTO backup_space_assets VALUES(?1,'remote',?2)",
                rusqlite::params![space, local],
            )
            .unwrap();
            db.execute(
                "INSERT INTO asset_covers VALUES(?1,?2)",
                rusqlite::params![local, body],
            )
            .unwrap();
        }
        assert_eq!(
            thumbnail_source(&db, "a", "remote", "operation").unwrap(),
            Some(captured.clone())
        );
        crate::cover_store::save_capture(
            &db, "operation", serde_json::json!({"remote":"remote","cover":captured}),
        )
        .unwrap();
        db.execute(
            "UPDATE backup_operations SET payload_json=json_remove(payload_json,'$.capture')",
            [],
        )
        .unwrap();
        assert_eq!(
            thumbnail_source(&db, "a", "remote", "operation").unwrap(),
            Some(captured.clone())
        );
        assert_eq!(
            thumbnail_source(&db, "a", "remote", "unknown").unwrap(),
            Some(current)
        );
        assert_eq!(
            thumbnail_source(&db, "b", "remote", "operation").unwrap(),
            Some(other)
        );
        assert!(thumbnail_source(&db, "a", "missing", "operation")
            .unwrap()
            .is_none());
        let saved: String = db
            .query_row("SELECT payload_json FROM backup_operations", [], |row| {
                row.get(0)
            })
            .unwrap();
        assert!(serde_json::from_str::<serde_json::Value>(&saved)
            .unwrap()
            .get("capture")
            .is_none());
    }
    #[test]
    fn single_scan_library_validation_rejects_wrong_identity_and_protocol() {
        let id = uuid::Uuid::new_v4().to_string();
        let target = Target {
            scope: Scope {
                space_id: id.clone(),
                library_id: id.clone(),
                provider_type: ProviderType::Telegram,
                protocol: 2,
            },
            account_id: "1".into(),
            channel_id: "2".into(),
        };
        let library = Library {
            previous_segment: None,
            direct_delete: None,
            archived_events: vec![],
            schema_version: 2,
            provider_type: ProviderType::Telegram,
            mode: "single_writer".into(),
            library_id: id.clone(),
            account_id: "1".into(),
            channel_id: "2".into(),
        };
        let envelope = Envelope {
            generation: None,
            yingqu_media: 2,
            library_id: id.clone(),
            asset_id: id.clone(),
            operation_id: id.clone(),
            device_id: id,
            kind: "library".into(),
            bytes: 1,
            sha256: "ab".repeat(32),
            container: "json".into(),
        };
        library.validate(&target, &envelope).unwrap();
        for (field, value) in [
            ("schema_version", serde_json::json!(3)),
            ("provider_type", serde_json::json!("s3")),
            ("mode", serde_json::json!("multi_writer")),
            ("account_id", serde_json::json!("other")),
            ("channel_id", serde_json::json!("other")),
            (
                "library_id",
                serde_json::json!(uuid::Uuid::new_v4().to_string()),
            ),
        ] {
            let mut changed = serde_json::to_value(&library).unwrap();
            changed[field] = value;
            assert!(
                serde_json::from_value::<Library>(changed)
                    .unwrap()
                    .validate(&target, &envelope)
                    .is_err(),
                "{field} must still be checked without a separate discovery scan"
            );
        }
    }
    #[test]
    fn library_consolidation_is_stable_across_partial_cleanup_and_keeps_other_assets() {
        let mut library = Library {
            previous_segment: None,
            direct_delete: None,
            archived_events: vec![],
            schema_version: 2,
            provider_type: ProviderType::Telegram,
            mode: "single_writer".into(),
            library_id: "library".into(),
            account_id: "1".into(),
            channel_id: "2".into(),
        };
        let old_asset = ArchivedEvent {
            revision: 10,
            body: b"other asset original bytes".to_vec(),
        };
        let edit = ArchivedEvent {
            revision: 20,
            body: b"deleted asset original edit".to_vec(),
        };
        let tombstone = ArchivedEvent {
            revision: 30,
            body: b"deleted asset tombstone".to_vec(),
        };
        library
            .merge_archive(vec![edit.clone(), old_asset.clone()])
            .unwrap();
        library
            .merge_archive(vec![tombstone.clone(), edit.clone()])
            .unwrap();
        let confirmed = serde_json::to_vec(&library).unwrap();
        // Partial cleanup must reuse the same content-addressed send identity.
        library.merge_archive(vec![tombstone]).unwrap();
        assert_eq!(serde_json::to_vec(&library).unwrap(), confirmed);
        assert_eq!(library.archived_events[0], old_asset);
        assert_eq!(library.archived_events[1], edit);
        assert_eq!(library.archived_events.len(), 3);
        let conflict = ArchivedEvent {
            revision: 20,
            body: b"changed edit".to_vec(),
        };
        assert!(library.merge_archive(vec![conflict]).is_err());
        assert_eq!(
            serde_json::to_vec(&library).unwrap(),
            confirmed,
            "a conflict must not erase the last confirmed archive"
        );
    }

    #[test]
    fn library_archive_preserves_exact_replay_after_original_event_messages_are_gone() {
        let target = Target {
            scope: Scope {
                space_id: uuid::Uuid::new_v4().to_string(),
                library_id: uuid::Uuid::new_v4().to_string(),
                provider_type: ProviderType::Telegram,
                protocol: 2,
            },
            account_id: "1".into(),
            channel_id: "2".into(),
        };
        let asset = uuid::Uuid::new_v4().to_string();
        let mut change = AssetChange {
            recreate: false,
            resolved_conflicts: vec![],
            asset_id: asset.clone(),
            base: None,
            fields: std::collections::BTreeMap::from([
                ("title".into(), serde_json::json!("原始标题")),
                ("original_filename".into(), serde_json::json!("video.mp4")),
            ]),
            field_bases: Default::default(),
            media: Some(MediaRef {
                scope: target.scope.clone(),
                location: MediaLocation::TelegramMessage {
                    account_id: "1".into(),
                    channel_id: "2".into(),
                    message_id: 10,
                    document_id: 100,
                },
                bytes: 24,
                sha256: "ab".repeat(32),
                container: "mp4".into(),
            }),
            cover: ReferenceChange::Unchanged,
            transcript: ReferenceChange::Unchanged,
            delete: false,
            device_id: uuid::Uuid::new_v4().to_string(),
            operation_id: uuid::Uuid::new_v4().to_string(),
            conflicts: vec![],
        };
        let original = ((10_i64 << 32) | 1, Event::encode(&target, &change).unwrap());
        let first =
            telegram_replay::replay(&target, 20_i64 << 32, vec![original.clone()], None).unwrap();
        change.base = Some(first.assets[&asset].clone());
        change.media = None;
        change.fields.clear();
        change.delete = true;
        change.operation_id = uuid::Uuid::new_v4().to_string();
        let tombstone = ((20_i64 << 32) | 1, Event::encode(&target, &change).unwrap());
        let before = telegram_replay::replay(
            &target,
            30_i64 << 32,
            vec![original.clone(), tombstone.clone()],
            Some(&first.cursor),
        )
        .unwrap();
        let archive = Library {
            previous_segment: None,
            direct_delete: None,
            archived_events: vec![
                ArchivedEvent {
                    revision: original.0,
                    body: original.1.clone(),
                },
                ArchivedEvent {
                    revision: tombstone.0,
                    body: tombstone.1,
                },
            ],
            schema_version: 2,
            provider_type: ProviderType::Telegram,
            mode: "single_writer".into(),
            library_id: target.scope.library_id.clone(),
            account_id: "1".into(),
            channel_id: "2".into(),
        };
        let saved: Library =
            serde_json::from_slice(&serde_json::to_vec(&archive).unwrap()).unwrap();
        let records = saved
            .archived_events
            .iter()
            .map(|event| (event.revision, event.body.clone()))
            .collect::<Vec<_>>();
        let mut with_live_copy = records.clone();
        with_live_copy.push(original);
        assert_eq!(
            merge_events(with_live_copy).unwrap().len(),
            2,
            "archive confirmation is safe while originals still exist"
        );
        let mut physical_high = 40;
        let mut archive_only = vec![];
        saved
            .append_archived_events(&target, 40, &mut physical_high, &mut archive_only)
            .unwrap();
        let restored = telegram_replay::replay(
            &target,
            physical_high,
            merge_events(archive_only).unwrap(),
            Some(&before.cursor),
        )
        .unwrap();
        assert!(restored.assets[&asset].deleted);
        assert_eq!(restored.cursor.evidence, before.cursor.evidence);
        assert_eq!(restored.operations, before.operations);
        let fresh = telegram_replay::replay(&target, 40_i64 << 32, records.clone(), None).unwrap();
        assert!(
            fresh.assets[&asset].deleted,
            "a fresh database must not revive the deleted video"
        );
        assert!(
            telegram_replay::replay(
                &target,
                40_i64 << 32,
                records[1..].to_vec(),
                Some(&before.cursor)
            )
            .is_err(),
            "a missing archived event remains an integrity failure"
        );
        let mut edited = records[0].1.clone();
        edited.push(b' ');
        assert!(
            merge_events(vec![records[0].clone(), (records[0].0, edited)]).is_err(),
            "conflicting live/archive evidence must not be silently replaced"
        );
        let mut legacy = serde_json::to_value(archive).unwrap();
        legacy.as_object_mut().unwrap().remove("archived_events");
        assert!(serde_json::from_value::<Library>(legacy)
            .unwrap()
            .archived_events
            .is_empty());
    }

    #[test]
    fn video_presentation_uses_the_assets_own_space_binding() {
        let db = rusqlite::Connection::open_in_memory().unwrap();
        db.execute_batch(r#"CREATE TABLE media_assets(asset_id TEXT,metadata_json TEXT,original_filename TEXT);
            CREATE TABLE backup_space_assets(space_id TEXT,remote_asset_id TEXT,local_asset_id TEXT);
            INSERT INTO media_assets VALUES('local-a','{"title":"抖音原始标题"}','原视频.mp4');
            INSERT INTO media_assets VALUES('local-b','{"title":"另一个空间"}','另一个视频.mov');
            INSERT INTO backup_space_assets VALUES('space-a','remote','local-a');
            INSERT INTO backup_space_assets VALUES('space-b','remote','local-b');"#).unwrap();
        let (metadata, filename) = asset_presentation(&db, "space-a", "remote")
            .unwrap()
            .unwrap();
        assert_eq!(metadata["title"], "抖音原始标题");
        assert_eq!(filename, "原视频.mp4");
        let (metadata, filename) = asset_presentation(&db, "space-b", "remote")
            .unwrap()
            .unwrap();
        assert_eq!(metadata["title"], "另一个空间");
        assert_eq!(filename, "另一个视频.mov");
        assert!(asset_presentation(&db, "unknown-space", "remote")
            .unwrap()
            .is_none());
        assert!(asset_presentation(&db, "space-a", "missing")
            .unwrap()
            .is_none());
    }
}
