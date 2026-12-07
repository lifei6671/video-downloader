//! Idle reads, indexed pending work, and invalidation against real SQLite state.
use super::*;
use serde_json::json;
use sync_engine::PendingChanges;

#[tokio::test]
async fn known_asset_id_poll_uses_the_partial_index_and_excludes_unpublished_memberships() {
    let (f, _, _) = sync_fixture().await;
    f.core
        .backup_db(|db| {
            let ids = || -> Result<Vec<String>> {
                Ok(db
                    .prepare(sync_engine::KNOWN_ASSET_IDS_SQL)?
                    .query_map([&f.space.space_id], |row| row.get(0))?
                    .collect::<rusqlite::Result<Vec<_>>>()?)
            };
            assert!(
                ids()?.is_empty(),
                "unpublished membership is not a known remote record"
            );
            db.execute("UPDATE backup_space_assets SET version_json='{}'", [])?;
            assert_eq!(ids()?, vec![f.id.clone()]);
            let plan = db
                .prepare(&format!(
                    "EXPLAIN QUERY PLAN {}",
                    sync_engine::KNOWN_ASSET_IDS_SQL
                ))?
                .query_map([&f.space.space_id], |row| row.get::<_, String>(3))?
                .collect::<rusqlite::Result<Vec<_>>>()?;
            assert!(
                plan.iter().any(|line| line.contains("backup_known_assets")),
                "ID-only poll must use its small partial index: {plan:?}"
            );
            db.execute("UPDATE backup_space_assets SET version_json=NULL", [])?;
            assert!(ids()?.is_empty());
            Ok(())
        })
        .unwrap();
}

#[tokio::test]
async fn committed_batch_receipt_rechecks_remote_local_and_failed_imports() {
    let (f, provider, engine) = sync_fixture().await;
    engine
        .execute_upload(&claim(&engine, &f.core))
        .await
        .unwrap();
    let original = provider.read_asset(&f.id).await.unwrap().unwrap();
    engine
        .import_known_assets(std::slice::from_ref(&original))
        .unwrap();
    engine
        .import_known_assets(std::slice::from_ref(&original))
        .unwrap();
    f.core.backup_db(|db| {
        db.execute("UPDATE media_assets SET metadata_json=json_set(metadata_json,'$.title','other projection') WHERE asset_id=?", [&f.id])?;
        Ok(())
    }).unwrap();
    engine
        .import_known_assets(std::slice::from_ref(&original))
        .unwrap();
    assert_eq!(
        f.core.backup_asset(&f.id).unwrap().unwrap().metadata["title"],
        original.snapshot.fields["title"]
    );
    let mut newer = original.clone();
    newer.snapshot.revision += 1;
    newer.version.value = newer.snapshot.revision.to_string();
    newer
        .snapshot
        .fields
        .insert("title".into(), json!("new remote"));
    engine
        .import_known_assets(std::slice::from_ref(&newer))
        .unwrap();
    assert_eq!(
        f.core.backup_asset(&f.id).unwrap().unwrap().metadata["title"],
        "new remote"
    );
    let mut latest = newer.clone();
    latest.snapshot.revision += 1;
    latest.version.value = latest.snapshot.revision.to_string();
    latest
        .snapshot
        .fields
        .insert("title".into(), json!("latest remote"));
    assert!(engine
        .import_known_assets(&[latest.clone(), original])
        .is_err());
    assert_eq!(
        f.core.backup_asset(&f.id).unwrap().unwrap().metadata["title"],
        "new remote",
        "a failed batch rolls back"
    );
    engine
        .import_known_assets(std::slice::from_ref(&latest))
        .unwrap();
    assert_eq!(
        f.core.backup_asset(&f.id).unwrap().unwrap().metadata["title"],
        "latest remote",
        "failure must not publish an accepted-batch receipt"
    );
}

#[tokio::test]
async fn diagnostic_writes_do_not_invalidate_the_display_snapshot() {
    let (f, _, _) = sync_fixture().await;
    let before = crate::backup::reconcile::display_revision(&f.core).unwrap();
    let mut run = crate::backup::pull_timing::Run::start(&f.core, &f.space.space_id, "timer");
    run.finish("ok");
    f.core.backup_db(|db| {
        db.execute("INSERT INTO backup_sync_checkpoints(space_id,last_success_at) VALUES(?1,unixepoch())
            ON CONFLICT(space_id) DO UPDATE SET last_success_at=excluded.last_success_at", [&f.space.space_id])?;
        Ok(())
    }).unwrap();
    assert_eq!(
        crate::backup::reconcile::display_revision(&f.core).unwrap(),
        before
    );
    f.core
        .backup_db(|db| {
            db.execute("UPDATE asset_local_files SET local_state='missing'", [])?;
            Ok(())
        })
        .unwrap();
    assert_ne!(
        crate::backup::reconcile::display_revision(&f.core).unwrap(),
        before
    );
}

#[tokio::test]
async fn batched_receipts_preserve_local_edits_and_recheck_duplicate_remote_ids() {
    let (f, provider, engine) = sync_fixture().await;
    engine
        .execute_upload(&claim(&engine, &f.core))
        .await
        .unwrap();
    let remote = provider.read_asset(&f.id).await.unwrap().unwrap();
    f.core
        .backup_db(|db| {
            let before = db.total_changes();
            sync_engine::import_assets(db, provider.scope(), std::slice::from_ref(&remote))?;
            assert_eq!(before, db.total_changes());
            sync_engine::mark_local(
                db,
                &f.id,
                std::collections::BTreeMap::from([("title".into(), json!("local edit"))]),
                false,
            )?;
            sync_engine::import_assets(db, provider.scope(), std::slice::from_ref(&remote))?;
            assert_eq!(
                repository::asset(db, &f.id)?.unwrap().metadata["title"],
                "local edit"
            );
            let mut newer = remote.clone();
            newer.snapshot.revision += 1;
            newer.version.value = newer.snapshot.revision.to_string();
            let tx = db.unchecked_transaction()?;
            let error = sync_engine::import_assets(&tx, provider.scope(), &[newer, remote.clone()])
                .unwrap_err();
            assert_eq!(error.to_string(), "BACKUP_RECORD_ROLLBACK");
            Ok(())
        })
        .unwrap();
}

#[tokio::test]
async fn idle_revision_is_stable_and_detects_committed_progress_and_asset_changes() {
    let (f, _, engine) = sync_fixture().await;
    engine.enqueue().unwrap();
    let revision = || crate::backup::reconcile::display_revision(&f.core).unwrap();
    let before = revision();
    for _ in 0..20 {
        assert_eq!(revision(), before);
    }
    f.core
        .backup_db(|db| {
            db.execute("UPDATE backup_operation_display SET progress_bytes=42", [])?;
            Ok(())
        })
        .unwrap();
    let progress = revision();
    assert_ne!(before, progress);
    f.core
        .backup_db(|db| {
            let tx = db.unchecked_transaction()?;
            tx.execute(
                "UPDATE media_assets SET metadata_json=json_set(metadata_json,'$.title','changed')",
                [],
            )?;
            assert_eq!(revision(), progress, "uncommitted state is not published");
            tx.commit()?;
            Ok(())
        })
        .unwrap();
    let asset = revision();
    assert_ne!(asset, progress);
    f.core
        .backup_db(|db| {
            db.execute(
                "UPDATE backup_operations SET next_retry_at=unixepoch()+60",
                [],
            )?;
            Ok(())
        })
        .unwrap();
    assert_ne!(
        revision(),
        asset,
        "retry-only updates must invalidate the displayed deadline"
    );
}

#[tokio::test]
async fn enqueue_keeps_every_pending_change_kind_and_skips_clean_memberships() {
    let (f, _, engine) = sync_fixture().await;
    let conflict =
        json!({"field":"title","value":"alternative","device_id":"other","operation_id":"edit"});
    let cases = [
        json!({}),
        serde_json::to_value(PendingChanges::default()).unwrap(),
        json!({"reference_bases":{"cover":{"kind":"missing"}},"recreate_revision":0}),
        json!({"recreate":true}),
        json!({"retained_conflicts":[conflict.clone()]}),
        json!({"choices":[{"conflict":conflict,"adopt":false,"revision":1}]}),
        json!({"fields":{"title":{"value":"edited","revision":1,"base":{"kind":"missing"}}}}),
        json!({"media":0}),
        json!({"cover":0}),
        json!({"transcript":0}),
    ];
    for pending in cases {
        let expected = !serde_json::from_value::<PendingChanges>(pending.clone())
            .unwrap()
            .is_empty();
        f.core
            .backup_db(|db| {
                db.execute("DELETE FROM backup_operations", [])?;
                db.execute(
                    "UPDATE backup_space_assets SET pending_json=?1",
                    [pending.to_string()],
                )?;
                Ok(())
            })
            .unwrap();
        engine.enqueue().unwrap();
        let operations = scheduler::operations(&f.core).unwrap();
        assert_eq!(operations.len(), usize::from(expected), "pending={pending}");
    }
    // A clean acknowledgement must also remove a membership from the partial index.
    f.core
        .backup_db(|db| {
            db.execute("DELETE FROM backup_operations", [])?;
            db.execute("UPDATE backup_space_assets SET pending_json='{}'", [])?;
            Ok(())
        })
        .unwrap();
    engine.enqueue().unwrap();
    assert!(scheduler::operations(&f.core).unwrap().is_empty());
}

#[tokio::test]
async fn queue_indexes_do_not_scan_terminal_history_for_due_work() {
    let (f, _, engine) = sync_fixture().await;
    f.core.backup_db(|db| {
        let tx = db.unchecked_transaction()?;
        for i in 0..2000 {
            tx.execute("INSERT INTO backup_operations(operation_id,space_id,kind,state,phase,payload_json)
                VALUES(?1,?2,'upload','completed','completed',?3)",
                params![format!("history-{i}"),f.space.space_id,json!({"receipt":"x".repeat(4096)}).to_string()])?;
        }
        tx.commit()?;
        Ok(())
    }).unwrap();
    engine.enqueue().unwrap();
    f.core.backup_db(|db| {
        let (id, _) = scheduler::next_upload_operation(db, &f.space.space_id)?.unwrap();
        db.execute("UPDATE backup_operations SET state='retry_wait',next_retry_at=unixepoch()+60 WHERE operation_id=?", [&id])?;
        assert!(scheduler::next_upload_operation(db, &f.space.space_id)?.is_none());
        db.execute("UPDATE backup_operations SET next_retry_at=unixepoch()-1 WHERE operation_id=?", [&id])?;
        assert_eq!(scheduler::next_upload_operation(db, &f.space.space_id)?.unwrap().0, id);
        Ok(())
    }).unwrap();
}
