//! Persisted controls for the current provider queue.
use crate::desktop_core::Core;
use anyhow::{bail, Result};
use rusqlite::OptionalExtension;
use serde::{Deserialize, Serialize};
use serde_json::Value;

fn telegram_wait(reason: &str) -> Option<u32> {
    reason
        .strip_prefix("TELEGRAM_FLOOD_WAIT:")
        .or_else(|| reason.strip_prefix("TELEGRAM_COOLDOWN_WAIT:"))?
        .parse()
        .ok()
}

pub(super) fn defer_telegram_wait(
    db: &rusqlite::Connection,
    operation: &str,
    reason: &str,
) -> Result<bool> {
    let Some(seconds) = telegram_wait(reason) else {
        return Ok(false);
    };
    // Both waits are scheduling, not a failed attempt. Only the rejected request
    // owns a flood error; siblings waiting on the account deadline stay neutral.
    // Keep send identities and resume evidence intact.
    db.execute(
        "UPDATE backup_operations SET state='retry_wait',last_error=?2,
        attempt=max(0,attempt-1),next_retry_at=unixepoch()+?3
        WHERE operation_id=?1 AND state='running'",
        rusqlite::params![
            operation,
            (!reason.starts_with("TELEGRAM_COOLDOWN_WAIT:")).then_some(reason),
            seconds.max(1)
        ],
    )?;
    Ok(true)
}

pub(super) fn recover_telegram_flood_waits(db: &rusqlite::Connection, space: &str) -> Result<()> {
    // Older versions exhausted the ordinary failure budget on server cooldowns.
    // Preserve their deadline and all publication evidence when returning to the queue.
    db.execute(
        "UPDATE backup_operations SET state='retry_wait',attempt=0
        WHERE space_id=?1 AND kind IN ('upload','delete') AND state='blocked'
        AND phase<>'superseded' AND last_error GLOB 'TELEGRAM_FLOOD_WAIT:[0-9]*'",
        [space],
    )?;
    db.execute("UPDATE backup_operations SET payload_json=json_set(payload_json,'$.cleanup_blocked',0,'$.cleanup_attempt',0)
        WHERE space_id=?1 AND kind='upload' AND phase<>'cancel_cleaned'
        AND state IN ('canceled','blocked')
        AND (state='canceled' OR (state='blocked' AND last_error='BACKUP_ASSET_DELETED'))
        AND json_extract(payload_json,'$.cleanup_blocked')=1
        AND json_extract(payload_json,'$.cleanup_error') GLOB 'TELEGRAM_FLOOD_WAIT:[0-9]*'", [space])?;
    db.execute("UPDATE backup_operations AS waiting SET state='retry_wait'
        WHERE space_id=?1 AND kind='upload' AND state='blocked' AND last_error='BACKUP_CLEANUP_PENDING'
        AND EXISTS(SELECT 1 FROM backup_operations cleanup
            WHERE cleanup.operation_id=json_extract(waiting.payload_json,'$.cleanup_dependency')
            AND cleanup.space_id=waiting.space_id AND cleanup.asset_id=waiting.asset_id
            AND cleanup.kind='upload' AND cleanup.phase<>'cancel_cleaned'
            AND (cleanup.state='canceled' OR (cleanup.state='blocked' AND cleanup.last_error='BACKUP_ASSET_DELETED'))
            AND json_extract(cleanup.payload_json,'$.cleanup_blocked')=0
            AND json_extract(cleanup.payload_json,'$.cleanup_error') GLOB 'TELEGRAM_FLOOD_WAIT:[0-9]*')", [space])?;
    Ok(())
}

/// Delayed retries and background verification leave the foreground available for discovery.
pub(super) fn foreground_delete_busy(db: &rusqlite::Connection, space: &str) -> Result<bool> {
    Ok(db.query_row(
        "SELECT EXISTS(SELECT 1 FROM backup_operations WHERE space_id=?1 AND kind='delete'
         AND COALESCE(json_extract(payload_json,'$.local_cleanup_done'),0)<>1
         AND (state='running' OR (state IN ('pending','retry_wait')
              AND (next_retry_at IS NULL OR next_retry_at<=unixepoch()))))",
        [space],
        |row| row.get(0),
    )?)
}

pub(super) fn upload_running(db: &rusqlite::Connection, space: &str) -> Result<bool> {
    Ok(db.query_row(
        "SELECT EXISTS(SELECT 1 FROM backup_operations WHERE space_id=?1 AND kind='upload' AND state='running')",
        [space], |row| row.get(0),
    )?)
}

/// Select due work without promoting delayed retries or completed local cleanup.
pub(super) fn next_sync_operation(
    db: &rusqlite::Connection,
    space: &str,
) -> Result<Option<(String, bool)>> {
    select_sync_operation(db, space, true)
}

pub(super) fn next_delete_operation(
    db: &rusqlite::Connection,
    space: &str,
) -> Result<Option<(String, bool)>> {
    Ok(db.query_row("SELECT operation_id,COALESCE(json_extract(payload_json,'$.local_cleanup_done'),0)<>1 FROM backup_operations WHERE space_id=?1 AND kind='delete' AND state IN ('pending','retry_wait') AND (next_retry_at IS NULL OR next_retry_at<=unixepoch()) ORDER BY COALESCE(json_extract(payload_json,'$.local_cleanup_done'),0), CASE WHEN EXISTS(SELECT 1 FROM backup_operations parked WHERE parked.space_id=?1 AND parked.phase='archive_ready' AND parked.state='pending' AND json_extract(parked.payload_json,'$.archive_next')=backup_operations.operation_id) THEN 0 ELSE 1 END,created_at,rowid LIMIT 1", [space], |r| Ok((r.get(0)?,r.get(1)?))).optional()?)
}

pub(super) fn next_upload_operation(
    db: &rusqlite::Connection,
    space: &str,
) -> Result<Option<(String, bool)>> {
    select_sync_operation(db, space, false)
}

fn select_sync_operation(
    db: &rusqlite::Connection,
    space: &str,
    include_deletes: bool,
) -> Result<Option<(String, bool)>> {
    let uploads_allowed = !foreground_delete_busy(db, space)?;
    Ok(db.query_row(
        "SELECT operation_id,kind='delete' AND COALESCE(json_extract(payload_json,'$.local_cleanup_done'),0)<>1 FROM backup_operations
         WHERE space_id=?1 AND kind IN ('upload','delete') AND state IN ('pending','retry_wait') AND (next_retry_at IS NULL OR next_retry_at<=unixepoch())
         AND (kind='upload' OR ?2) AND (kind<>'upload' OR ?3)
         AND (kind<>'upload' OR NOT EXISTS(SELECT 1 FROM backup_operations cleanup
             WHERE cleanup.space_id=backup_operations.space_id AND cleanup.asset_id=backup_operations.asset_id
             AND cleanup.kind='upload' AND cleanup.phase<>'cancel_cleaned'
             AND (cleanup.state='canceled' OR (cleanup.state='blocked' AND cleanup.last_error='BACKUP_ASSET_DELETED'))))
         ORDER BY CASE WHEN kind='delete' AND COALESCE(json_extract(payload_json,'$.local_cleanup_done'),0)<>1 THEN 0 WHEN kind='upload' THEN 1 ELSE 2 END,
         CASE WHEN EXISTS (SELECT 1 FROM backup_operations parked WHERE parked.space_id=backup_operations.space_id
             AND parked.phase='archive_ready' AND parked.state='pending'
             AND json_extract(parked.payload_json,'$.archive_next')=backup_operations.operation_id) THEN 0 ELSE 1 END,
         created_at,rowid LIMIT 1",
        rusqlite::params![space,include_deletes,uploads_allowed], |row| Ok((row.get(0)?,row.get(1)?)),
    ).optional()?)
}
#[derive(Clone, Debug, Serialize, Deserialize)]
pub struct Operation {
    pub operation_id: String,
    pub space_id: String,
    pub asset_id: Option<String>,
    pub kind: String,
    pub state: String,
    pub phase: String,
    pub payload: Value,
    pub attempt: i64,
    pub last_error: Option<String>,
    pub next_retry_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub created_at: Option<i64>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub queue_order: Option<i64>,
}

pub fn operations(core: &Core) -> Result<Vec<Operation>> {
    select_operations(core, "ORDER BY created_at DESC,rowid DESC", [])
}

#[derive(Serialize)]
pub struct OperationEvent {
    id: i64,
    operation_id: String,
    at: i64,
    kind: String,
    state: String,
    phase: String,
    error: Option<String>,
    snapshot: bool,
}

pub fn operation_events(core: &Core, space: &str, asset: &str) -> Result<Vec<OperationEvent>> {
    core.backup_display_db(|db| {
        let mut query = db.prepare("SELECT e.id,e.operation_id,e.at,o.kind,e.state,e.phase,e.error,e.snapshot
            FROM backup_operation_events e JOIN backup_operation_display o USING(operation_id)
            WHERE o.space_id=?1 AND o.asset_id=?2 ORDER BY e.id DESC LIMIT 200")?;
        let rows = query.query_map([space, asset], |row| Ok(OperationEvent {
            id:row.get(0)?, operation_id:row.get(1)?, at:row.get(2)?, kind:row.get(3)?,
            state:row.get(4)?, phase:row.get(5)?, error:row.get(6)?, snapshot:row.get(7)?,
        }))?;
        Ok(rows.collect::<rusqlite::Result<Vec<_>>>()?)
    })
}

/// UI state only. Keep captured media and recovery evidence in the worker payload.
pub fn operations_for_display(core: &Core, space: Option<&str>) -> Result<Vec<Operation>> {
    core.backup_display_db(|db| {
        let filter = if space.is_some() {
            " WHERE space_id=?1"
        } else {
            ""
        };
        let mut query = db.prepare(&format!(
            "SELECT operation_id,space_id,asset_id,kind,state,phase,
            summary_json,attempt,last_error,progress_bytes,progress_started,
            (SELECT next_retry_at FROM backup_operations WHERE operation_id=display.operation_id),created_at,sequence
            FROM backup_operation_display display{filter} ORDER BY created_at DESC,sequence DESC"
        ))?;
        let rows = query.query_map(rusqlite::params_from_iter(space), |row| {
            Ok((
                row.get(0)?,
                row.get(1)?,
                row.get(2)?,
                row.get(3)?,
                row.get(4)?,
                row.get(5)?,
                row.get::<_, String>(6)?,
                row.get(7)?,
                row.get(8)?,
                row.get::<_, Option<i64>>(9)?,
                row.get::<_, Option<bool>>(10)?,
                row.get(11)?,
                row.get::<_, Option<i64>>(12)?,
                row.get::<_, Option<i64>>(13)?,
            ))
        })?;
        rows.map(|row| {
            let (
                operation_id,
                space_id,
                asset_id,
                kind,
                state,
                phase,
                projection,
                attempt,
                last_error,
                bytes,
                started,
                next_retry_at,
                created_at,
                queue_order,
            ) = row?;
            let mut values: [Value; 7] = serde_json::from_str(&projection)?;
            if let Some(bytes) = bytes {
                values[0] = bytes.into();
            }
            if let Some(started) = started {
                values[1] = started.into();
            }
            let payload = [
                "completed_bytes",
                "transfer_started",
                "local_cleanup_done",
                "archive_next",
                "cleanup_dependency",
                "cleanup_error",
                "cleanup_blocked",
            ]
            .into_iter()
            .zip(values)
            .filter(|(_, value)| !value.is_null())
            .map(|(key, value)| (key.to_owned(), value))
            .collect();
            Ok(Operation {
                operation_id,
                space_id,
                asset_id,
                kind,
                state,
                phase,
                payload: Value::Object(payload),
                attempt,
                last_error,
                next_retry_at,
                created_at,
                queue_order,
            })
        })
        .collect()
    })
}

pub(super) fn active_restore(core: &Core, space: &str, asset: &str) -> Result<Option<Operation>> {
    Ok(select_operations(core, "WHERE space_id=?1 AND asset_id=?2 AND kind='restore' AND state NOT IN ('completed','canceled') ORDER BY created_at DESC,rowid DESC LIMIT 1", [space, asset])?.pop())
}

pub(super) fn transfer_progress(
    core: &Core,
    id: &str,
    bytes: Option<u64>,
    started: bool,
) -> Result<()> {
    core.backup_db(|db| {
        db.execute("UPDATE backup_operation_display SET progress_bytes=COALESCE(?2,progress_bytes),progress_started=CASE WHEN ?3 THEN 1 ELSE progress_started END
            WHERE operation_id=?1 AND ((?2 IS NOT NULL AND progress_bytes IS NOT ?2) OR (?3 AND progress_started IS NOT 1))",
            rusqlite::params![id,bytes.map(i64::try_from).transpose()?,started])?;
        Ok(())
    })
}

pub(super) fn operation(core: &Core, id: &str) -> Result<Operation> {
    let mut operation = select_operations(core, "WHERE operation_id=?1", [id])?
        .pop()
        .ok_or_else(|| anyhow::anyhow!("BACKUP_INVALID_OPERATION"))?;
    if operation.kind == "upload" {
        core.backup_db(|db| {
            let capture: Option<String> = db
                .query_row(
                    "SELECT capture_json FROM backup_operation_captures WHERE operation_id=?",
                    [id],
                    |r| r.get(0),
                )
                .optional()?;
            let separate = capture.is_some();
            if let Some(raw) = capture {
                operation.payload["capture"] = serde_json::from_str(&raw)?;
            }
            if let Some(capture) = operation.payload.get_mut("capture") {
                crate::cover_store::hydrate_capture(db, id, capture, separate)?;
            }
            Ok(())
        })?;
    }
    Ok(operation)
}

pub(super) fn uploads_to_clean(core: &Core, space: &str) -> Result<Vec<Operation>> {
    select_operations(
        core,
        "WHERE space_id=?1 AND kind='upload' AND phase<>'cancel_cleaned'
        AND state IN ('canceled','blocked')
        AND (state='canceled' OR (state='blocked' AND last_error='BACKUP_ASSET_DELETED'))
        AND COALESCE(json_extract(payload_json,'$.cleanup_blocked'),0)=0
        AND (next_retry_at IS NULL OR next_retry_at<=unixepoch())
        ORDER BY created_at DESC,rowid DESC",
        [space],
    )
}

pub(super) fn park_upload_cleanup_dependencies(core: &Core, space: &str) -> Result<()> {
    core.backup_db(|db| {
        db.execute("UPDATE backup_operations AS waiting SET state='retry_wait',last_error='BACKUP_CLEANUP_PENDING',
            payload_json=json_set(payload_json,'$.cleanup_dependency',(SELECT old.operation_id FROM backup_operations old
                WHERE old.space_id=waiting.space_id AND old.asset_id=waiting.asset_id AND old.kind='upload'
                AND old.phase<>'cancel_cleaned' AND (old.state='canceled' OR (old.state='blocked' AND old.last_error='BACKUP_ASSET_DELETED'))
                ORDER BY old.created_at DESC,old.rowid DESC LIMIT 1)),updated_at=unixepoch()
            WHERE waiting.space_id=?1 AND waiting.kind='upload' AND waiting.state='pending' AND waiting.last_error IS NULL
            AND EXISTS(SELECT 1 FROM media_assets a WHERE a.asset_id=waiting.asset_id AND a.asset_state='active')
            AND NOT EXISTS(SELECT 1 FROM backup_operations d WHERE d.space_id=waiting.space_id AND d.asset_id=waiting.asset_id
                AND d.kind='delete' AND d.state NOT IN ('completed','canceled'))
            AND EXISTS(SELECT 1 FROM backup_operations old WHERE old.space_id=waiting.space_id AND old.asset_id=waiting.asset_id
                AND old.kind='upload' AND old.phase<>'cancel_cleaned'
                AND (old.state='canceled' OR (old.state='blocked' AND old.last_error='BACKUP_ASSET_DELETED')))", [space])?;
        Ok(())
    })
}

pub(super) fn finish_upload_cleanup(core: &Core, id: &str) -> Result<()> {
    core.backup_db(|db| {
        let tx = db.unchecked_transaction()?;
        let changed = tx.execute("UPDATE backup_operations SET phase='cancel_cleaned',state=CASE WHEN phase='superseded' THEN 'completed' ELSE state END,
            last_error=CASE WHEN state='canceled' THEN NULL ELSE last_error END,next_retry_at=NULL,
            payload_json=json_remove(payload_json,'$.cleanup_blocked','$.cleanup_error','$.cleanup_attempt'),updated_at=unixepoch()
            WHERE operation_id=?1 AND (state='canceled' OR (state='blocked' AND last_error='BACKUP_ASSET_DELETED'))", [id])?;
        if changed == 0 { return Ok(()); }
        tx.execute("DELETE FROM backup_operation_captures WHERE operation_id=?1 AND EXISTS(SELECT 1 FROM backup_operations WHERE operation_id=?1 AND kind='upload' AND state='completed')", [id])?;
        tx.execute("UPDATE backup_operations SET state='pending',last_error=NULL,next_retry_at=NULL,
            payload_json=json_remove(payload_json,'$.cleanup_dependency'),updated_at=unixepoch()
            WHERE kind='upload' AND state IN ('retry_wait','blocked') AND json_extract(payload_json,'$.cleanup_dependency')=?1
            AND last_error IN ('BACKUP_CLEANUP_PENDING','TELEGRAM_SEND_UNCONFIRMED')
            AND EXISTS(SELECT 1 FROM media_assets a WHERE a.asset_id=backup_operations.asset_id AND a.asset_state='active')
            AND NOT EXISTS(SELECT 1 FROM backup_operations d WHERE d.space_id=backup_operations.space_id
                AND d.asset_id=backup_operations.asset_id AND d.kind='delete' AND d.state NOT IN ('completed','canceled'))", [id])?;
        tx.commit()?;
        Ok(())
    })
}

pub(super) fn defer_upload_cleanup(core: &Core, op: &Operation, reason: &str) -> Result<()> {
    if reason == "TELEGRAM_NETWORK_CHANGED" {
        return core.backup_db(|db| {
            db.execute("UPDATE backup_operations SET next_retry_at=unixepoch()+2 WHERE operation_id=?1
                AND phase<>'cancel_cleaned' AND (state='canceled' OR (state='blocked' AND last_error='BACKUP_ASSET_DELETED'))", [&op.operation_id])?;
            Ok(())
        });
    }
    let flood_wait = telegram_wait(reason);
    let attempt = op.payload["cleanup_attempt"]
        .as_u64()
        .unwrap_or(0)
        .saturating_add(u64::from(flood_wait.is_none()));
    let blocked = attempt >= 5
        || matches!(
            reason,
            "BACKUP_SCOPE_MISMATCH"
                | "BACKUP_UPLOAD_NOT_OWNED"
                | "TELEGRAM_AUTH_REQUIRED"
                | "TELEGRAM_ACCOUNT_MISMATCH"
                | "TELEGRAM_CHANNEL_FORBIDDEN"
                | "TELEGRAM_MEDIA_CHANGED"
                | "TELEGRAM_DUPLICATE_OPERATION"
                | "BACKUP_INVALID_RESUME_STATE"
        );
    let delay = flood_wait
        .map(|seconds| i64::from(seconds.max(1)))
        .unwrap_or_else(|| (30_i64 * 2_i64.pow(attempt.min(4) as u32)).min(300));
    core.backup_db(|db| {
        let tx = db.unchecked_transaction()?;
        let changed = tx.execute("UPDATE backup_operations SET payload_json=json_set(payload_json,'$.cleanup_attempt',?2,'$.cleanup_error',?3,'$.cleanup_blocked',?4),
            next_retry_at=unixepoch()+?5,updated_at=unixepoch()
            WHERE operation_id=?1 AND (state='canceled' OR (state='blocked' AND last_error='BACKUP_ASSET_DELETED'))",
            rusqlite::params![op.operation_id,i64::try_from(attempt)?,(!reason.starts_with("TELEGRAM_COOLDOWN_WAIT:")).then_some(reason),blocked,delay])?;
        if changed == 0 { return Ok(()); }
        tx.execute("UPDATE backup_operations SET state=?4,last_error=?5,next_retry_at=unixepoch()+?6,
            payload_json=json_set(payload_json,'$.cleanup_dependency',?1),updated_at=unixepoch()
            WHERE space_id=?2 AND asset_id=?3 AND kind='upload' AND operation_id<>?1
            AND state IN ('pending','retry_wait','blocked')
            AND ((state='pending' AND last_error IS NULL) OR (json_extract(payload_json,'$.cleanup_dependency')=?1
                AND last_error IN ('BACKUP_CLEANUP_PENDING','TELEGRAM_SEND_UNCONFIRMED')))
            AND NOT EXISTS(SELECT 1 FROM backup_operations d WHERE d.space_id=backup_operations.space_id
                AND d.asset_id=backup_operations.asset_id AND d.kind='delete' AND d.state NOT IN ('completed','canceled'))",
            rusqlite::params![op.operation_id,op.space_id,op.asset_id,if blocked {"blocked"} else {"retry_wait"},
                if reason=="TELEGRAM_SEND_UNCONFIRMED" {reason} else {"BACKUP_CLEANUP_PENDING"},delay])?;
        tx.commit()?;
        Ok(())
    })
}

pub(super) fn unfinished_restores(core: &Core, asset: &str) -> Result<Vec<Operation>> {
    select_operations(
        core,
        "WHERE asset_id=?1 AND kind='restore' AND state<>'completed'
        ORDER BY created_at DESC,rowid DESC",
        [asset],
    )
}

fn select_operations(
    core: &Core,
    clause: &str,
    params: impl rusqlite::Params,
) -> Result<Vec<Operation>> {
    core.backup_db(|db| {
        let mut q=db.prepare(&format!("SELECT operation_id,space_id,asset_id,kind,state,phase,payload_json,attempt,last_error,next_retry_at FROM backup_operations {clause}"))?;
        let rows=q.query_map(params,|r|Ok((r.get(0)?,r.get(1)?,r.get(2)?,r.get(3)?,r.get(4)?,r.get(5)?,r.get::<_,String>(6)?,r.get(7)?,r.get(8)?,r.get(9)?)))?;
        rows.map(|r|{let(operation_id,space_id,asset_id,kind,state,phase,payload,attempt,last_error,next_retry_at)=r?;Ok(Operation{operation_id,space_id,asset_id,kind,state,phase,payload:serde_json::from_str(&payload)?,attempt,last_error,next_retry_at,created_at:None,queue_order:None})}).collect()
    })
}

pub fn retry(core: &Core, id: &str) -> Result<()> {
    core.backup_db(|db| {
        let changed=db.execute("UPDATE backup_operations SET state='pending',next_retry_at=NULL,last_error=NULL,attempt=0 WHERE operation_id=? AND kind<>'restore' AND state IN ('blocked','retry_wait','canceled') AND (kind<>'upload' OR EXISTS(SELECT 1 FROM media_assets a WHERE a.asset_id=backup_operations.asset_id AND a.asset_state='active'))",[id])?;
        if changed!=1 {bail!("BACKUP_INVALID_OPERATION");}
        Ok(())
    })
}

pub fn cancel(core: &Core, id: &str) -> Result<()> {
    core.backup_db(|db| {
        let changed=db.execute("UPDATE backup_operations SET state='canceled',last_error=NULL WHERE operation_id=? AND kind='upload' AND state NOT IN ('completed','canceled')",[id])?;
        if changed!=1 {bail!("BACKUP_INVALID_OPERATION");}
        Ok(())
    })
}

#[cfg(test)]
mod display_tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn large_history_projection_benchmark_and_cancel_does_not_wait_for_reader() {
        let root = tempfile::tempdir().unwrap();
        let core = Core::open(
            &root.path().join("app.sqlite"),
            root.path().join("downloads"),
            "unused".into(),
            vec![],
            |_| {},
        )
        .unwrap();
        let payload =
            json!({"capture":{"cover":"x".repeat(128*1024)},"completed_bytes":0}).to_string();
        core.backup_db(|db| {
            db.execute(
                "INSERT INTO backup_spaces VALUES('space','library','','','','',0)",
                [],
            )?;
            Ok(())
        })
        .unwrap();
        let mut previous = 0;
        for count in [500, 2000, 5000] {
            core.backup_db(|db| {
                let tx = db.unchecked_transaction()?;
                for i in previous..count {
                    tx.execute("INSERT INTO backup_operations(operation_id,space_id,kind,state,phase,payload_json) VALUES(?1,'space','upload','completed','completed',?2)",rusqlite::params![i.to_string(),payload])?;
                }
                tx.commit()?; Ok(())
            }).unwrap();
            let start = std::time::Instant::now();
            core.backup_db(|db| {
                let mut q = db.prepare("SELECT json_extract(payload_json,'$.completed_bytes','$.transfer_started','$.local_cleanup_done','$.archive_next','$.cleanup_dependency','$.cleanup_error','$.cleanup_blocked') FROM backup_operations")?;
                let values = q.query_map([], |r| r.get::<_,String>(0))?.collect::<rusqlite::Result<Vec<_>>>()?;
                assert_eq!(values.len(),count); Ok(())
            }).unwrap();
            let old = start.elapsed();
            let start = std::time::Instant::now();
            assert_eq!(
                operations_for_display(&core, Some("space")).unwrap().len(),
                count
            );
            eprintln!("operation_history count={count} payload_bytes=131072 old_locked_json_ms={:.3} projection_ms={:.3}",old.as_secs_f64()*1000.0,start.elapsed().as_secs_f64()*1000.0);
            previous = count;
        }
        core.backup_db(|db| {
            db.execute(
                "UPDATE backup_operations SET state='running' WHERE operation_id='0'",
                [],
            )?;
            Ok(())
        })
        .unwrap();
        transfer_progress(&core, "0", Some(100), true).unwrap();
        let changed = core.backup_db(|db| Ok(db.total_changes())).unwrap();
        transfer_progress(&core, "0", Some(100), true).unwrap();
        assert_eq!(
            changed,
            core.backup_db(|db| Ok(db.total_changes())).unwrap()
        );
        assert_eq!(operation(&core, "0").unwrap().payload.to_string(), payload);
        let (locked_tx, locked_rx) = std::sync::mpsc::channel();
        let (release_tx, release_rx) = std::sync::mpsc::channel();
        let reader = core.clone();
        let worker = std::thread::spawn(move || {
            reader
                .backup_display_db(|db| {
                    db.query_row("SELECT count(*) FROM backup_operation_display", [], |r| {
                        r.get::<_, i64>(0)
                    })?;
                    locked_tx.send(()).unwrap();
                    release_rx.recv().unwrap();
                    Ok(())
                })
                .unwrap()
        });
        locked_rx.recv().unwrap();
        let (done_tx, done_rx) = std::sync::mpsc::channel();
        let cancel_core = core.clone();
        let cancel = std::thread::spawn(move || {
            done_tx.send(super::cancel(&cancel_core, "0")).unwrap();
        });
        let result = done_rx.recv_timeout(std::time::Duration::from_millis(500));
        release_tx.send(()).unwrap();
        worker.join().unwrap();
        cancel.join().unwrap();
        result
            .expect("cancel waited for the display reader")
            .unwrap();
    }

    #[test]
    fn display_retry_deadline_tracks_queue_without_changing_recovery_evidence() {
        let root = tempfile::tempdir().unwrap();
        let core = Core::open(
            &root.path().join("app.sqlite"),
            root.path().join("downloads"),
            "unused".into(),
            vec![],
            |_| {},
        )
        .unwrap();
        core.backup_db(|db| {
            db.execute("INSERT INTO backup_spaces VALUES('space','library','','','','',0)", [])?;
            db.execute("INSERT INTO backup_operations(operation_id,space_id,kind,state,phase,payload_json,last_error,next_retry_at,created_at,updated_at)
                VALUES('wait','space','upload','retry_wait','captured','{\"capture\":\"keep\"}','TELEGRAM_FLOOD_WAIT:120',unixepoch()+120,1795936500,1795936510)", [])?;
            Ok(())
        }).unwrap();
        let original = operation(&core, "wait").unwrap();
        let display = operations_for_display(&core, Some("space")).unwrap();
        assert_eq!(display[0].next_retry_at, original.next_retry_at);
        assert_eq!(display[0].created_at, Some(1795936500));
        assert_eq!(display[0].queue_order, Some(1));
        assert!(display[0].next_retry_at.unwrap() > super::super::telegram_transfer::now());
        // Updating only the deadline must reach the UI, including after it expires.
        for deadline in [Some(1_i64), None] {
            core.backup_db(|db| {
                db.execute(
                    "UPDATE backup_operations SET next_retry_at=?,updated_at=1795936520 WHERE operation_id='wait'",
                    [deadline],
                )?;
                Ok(())
            })
            .unwrap();
            let display = operations_for_display(&core, Some("space")).unwrap();
            assert_eq!(display[0].next_retry_at, deadline);
            assert_eq!(display[0].created_at, Some(1795936500));
            assert_eq!(display[0].queue_order, Some(1));
            let raw = operation(&core, "wait").unwrap();
            assert_eq!(raw.payload, original.payload);
            assert_eq!(raw.last_error, original.last_error);
        }
        cancel(&core, "wait").unwrap();
        let canceled = operations_for_display(&core, Some("space")).unwrap();
        assert_eq!(canceled[0].state, "canceled");
        assert_eq!(canceled[0].created_at, Some(1795936500));
        assert_eq!(canceled[0].queue_order, Some(1));
    }

    #[test]
    fn projection_backfill_and_updates_are_atomic_and_scoped() {
        let root = tempfile::tempdir().unwrap();
        let core = Core::open(
            &root.path().join("app.sqlite"),
            root.path().join("downloads"),
            "unused".into(),
            vec![],
            |_| {},
        )
        .unwrap();
        core.backup_db(|db| {
            db.execute_batch("DROP TRIGGER backup_display_insert; DROP TRIGGER backup_display_state; DROP TRIGGER backup_display_payload; DROP TRIGGER backup_display_delete; DROP TABLE backup_operation_display;
                INSERT INTO backup_spaces VALUES('a','a','','','','',0),('b','b','','','','',0);
                INSERT INTO backup_operations(operation_id,space_id,kind,state,phase,payload_json) VALUES('a','a','upload','blocked','captured','{\"capture\":\"keep\",\"completed_bytes\":12}'),('b','b','delete','completed','completed','{}');")?;
            let tx = db.unchecked_transaction()?;
            tx.execute_batch(include_str!("operation-display.sql"))?;
            tx.commit()?;
            Ok(())
        }).unwrap();
        let a = operations_for_display(&core, Some("a")).unwrap();
        assert_eq!(a.len(), 1);
        assert_eq!(a[0].payload["completed_bytes"], 12);
        assert_eq!(operation(&core, "a").unwrap().payload["capture"], "keep");
        core.backup_db(|db| {
            db.execute("UPDATE backup_operations SET state='canceled',payload_json=json_set(payload_json,'$.cleanup_error','NETWORK') WHERE operation_id='a'",[])?;
            Ok(())
        }).unwrap();
        let a = operations_for_display(&core, Some("a")).unwrap();
        assert_eq!(a[0].state, "canceled");
        assert_eq!(a[0].payload["cleanup_error"], "NETWORK");
        core.backup_db(|db| {
            db.execute("DELETE FROM backup_operations WHERE operation_id='a'", [])?;
            Ok(())
        })
        .unwrap();
        assert!(operations_for_display(&core, Some("a")).unwrap().is_empty());
    }

    #[test]
    fn display_projection_keeps_ui_state_and_leaves_recovery_payload_intact() {
        let root = tempfile::tempdir().unwrap();
        let core = Core::open(
            &root.path().join("app.sqlite"),
            root.path().join("downloads"),
            "unused".into(),
            vec![],
            |_| {},
        )
        .unwrap();
        let state = json!({"completed_bytes":0,"transfer_started":false,"local_cleanup_done":true,
            "archive_next":"peer","cleanup_dependency":"previous","cleanup_error":"TELEGRAM_SEND_UNCONFIRMED","cleanup_blocked":false});
        let mut payload = state.clone();
        payload["captured"] = json!({"cover":vec![255_u8;256*1024],"text":"worker recovery data"});
        core.backup_db(|db| {
            db.execute("INSERT INTO backup_spaces VALUES('space','library','','','','',0)", [])?;
            db.execute("INSERT INTO backup_operations(operation_id,space_id,kind,state,phase,payload_json,attempt,last_error,created_at)
                VALUES('old','space','upload','blocked','captured',?1,3,'BACKUP_NETWORK_ERROR',1),
                      ('new','space','delete','completed','completed','{}',0,NULL,1)", [payload.to_string()])?;
            Ok(())
        }).unwrap();
        let display = operations_for_display(&core, Some("space")).unwrap();
        assert_eq!(
            display
                .iter()
                .map(|op| op.operation_id.as_str())
                .collect::<Vec<_>>(),
            vec!["new", "old"]
        );
        assert_eq!(display[0].payload, json!({}));
        assert_eq!(display[1].payload, state);
        assert_eq!(display[1].attempt, 3);
        assert_eq!(
            display[1].last_error.as_deref(),
            Some("BACKUP_NETWORK_ERROR")
        );
        assert!(serde_json::to_vec(&display).unwrap().len() < 1024);
        assert_eq!(operation(&core, "old").unwrap().payload, payload);
    }
}
