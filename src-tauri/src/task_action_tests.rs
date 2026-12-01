use super::*;

#[tokio::test]
async fn discard_many_history_records_preserves_unrelated_tasks_and_reports_local_cost() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let mut seed = terminal(&app, "completed");
    let path = root.path().join("retained.mp4");
    std::fs::write(&path, b"keep local media").unwrap();
    seed.path = Some(path.clone());
    let mut retained = Vec::new();
    {
        let mut inner = app.inner.lock().unwrap();
        let tx = inner.db.transaction().unwrap();
        for index in 0..2000 {
            let mut task = seed.clone();
            task.id = format!("retained-{index}");
            persist(&tx, &task).unwrap();
            retained.push(task);
        }
        tx.commit().unwrap();
        inner.tasks.extend(retained);
    }
    let canceled: Vec<_> = (0..10).map(|_| terminal(&app, "canceled")).collect();
    let start = Instant::now();
    // Compare the old pair of presentation scans without using a timing threshold.
    // Filesystem and CI machine speeds vary; the behavior assertions remain deterministic.
    for _ in &canceled { let _ = app.list(); let _ = app.list(); }
    let old_scans = start.elapsed();
    let start = Instant::now();
    for task in &canceled {
        assert!(app.discard_download_task(&task.id).await.unwrap().is_none());
    }
    let removal = start.elapsed();
    eprintln!("isolated 2000-history / 10 canceled tasks: old presentation scans {old_scans:?}; targeted discard including database commits {removal:?}");
    assert_eq!(app.inner.lock().unwrap().tasks.len(), 2001);
    assert_eq!(std::fs::read(&path).unwrap(), b"keep local media");
    app.shutdown().await;
    drop(app);
    let app = core(root.path());
    assert_eq!(app.inner.lock().unwrap().tasks.len(), 2001);
    assert!(app.inner.lock().unwrap().tasks.iter().all(|task| task.status == Status::Completed));
    app.shutdown().await;
}

#[tokio::test]
async fn discard_replacement_retains_original_file_record_and_display_profile() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    app.set_filename_template("{link_id}".into()).unwrap();
    let first = enqueue(&app, "8951").await;
    release(root.path(), "8951");
    let original = wait(&app, &first.id, Status::Completed).await;
    let path = original.path.as_ref().unwrap();
    let body = std::fs::read(path).unwrap();
    assert_eq!(app.discard_download_task(&first.id).await.err().unwrap().to_string(), "INVALID_STATE");
    std::fs::remove_file(root.path().join("release-8951")).unwrap();
    std::fs::remove_file(root.path().join("started-8951")).unwrap();
    let preview = app.resolve("hold:8951".into()).unwrap();
    wait(&app, &preview.id, Status::Ready).await;
    app.submit_download(&preview.id, true, Some(&first.id)).unwrap();
    started(root.path(), "8951").await;
    let retained = app.discard_download_task(&first.id).await.unwrap().unwrap();
    assert_eq!(retained.status, Status::Completed);
    assert_eq!(retained.path.as_ref(), Some(path));
    assert_eq!(retained.asset_id, original.asset_id);
    assert!(!retained.file_missing);
    assert_eq!(std::fs::read(path).unwrap(), body);
    let displayed = app.list().into_iter().find(|task| task.id == retained.id).unwrap();
    assert_eq!(retained.video, displayed.video);
    assert_eq!(app.inner.lock().unwrap().tasks.len(), 1);
    app.shutdown().await;
}

#[tokio::test]
async fn discard_download_removes_ready_parsing_running_and_terminal_attempts() {
    for status in ["ready", "failed", "canceled"] {
        let root = tempfile::tempdir().unwrap();
        let app = core(root.path());
        let task = terminal(&app, status);
        assert!(app.discard_download_task(&task.id).await.unwrap().is_none());
        assert!(app.list().is_empty());
        app.shutdown().await;
        drop(app);
        let app = core(root.path());
        assert!(app.list().is_empty());
        app.shutdown().await;
    }
    for download in [false, true] {
        let root = tempfile::tempdir().unwrap();
        let app = core(root.path());
        let task = app.resolve("slow".into()).unwrap();
        if download {
            wait(&app, &task.id, Status::Ready).await;
            app.download(&task.id, false).unwrap();
        }
        tokio::time::timeout(Duration::from_secs(5), app.discard_download_task(&task.id)).await.unwrap().unwrap();
        assert!(app.list().is_empty());
        assert!(!app.inner.lock().unwrap().active.contains_key(&task.id));
        assert!(!app.inner.lock().unwrap().downloads.contains(&task.id));
        app.shutdown().await;
    }
}

#[tokio::test]
async fn album_single_image_delete_preserves_other_members_history_and_cloud_manifest() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let task = app.resolve_with_resolver("album".into(), "dtk".into()).unwrap();
    wait(&app, &task.id, Status::Ready).await;
    app.download(&task.id, false).unwrap();
    let task = wait(&app, &task.id, Status::Completed).await;
    let path = task.path.as_ref().unwrap();
    let asset = task.asset_id.as_ref().unwrap();
    let original = serde_json::to_value(app.backup_asset(asset).unwrap()).unwrap();
    let image = app.image(&task.id, 1).unwrap();
    assert_eq!(app.export_album_image(&task.id, 1).unwrap().1, image);
    std::fs::write(path.join("user-note.txt"), b"keep").unwrap();
    assert!(app.delete_album_image(&task.id, 64).await.is_err());
    assert_eq!(app.local_album_members(&task.id).unwrap(), vec![0,1]);
    assert_eq!(app.delete_album_image(&task.id, 0).await.unwrap(), vec![1]);
    assert!(!path.join(&task.files[0].filename).exists());
    assert!(!path.join(&task.files[0].video.as_ref().unwrap().filename).exists());
    assert_eq!(app.image(&task.id, 1).unwrap(), image);
    assert!(!app.list()[0].file_missing);
    assert_eq!(serde_json::to_value(app.backup_asset(asset).unwrap()).unwrap(), original);
    app.shutdown().await;
    drop(app);
    let app = core(root.path());
    assert!(!app.list()[0].file_missing);
    assert_eq!(app.local_album_members(&task.id).unwrap(), vec![1]);
    assert!(app.delete_album_image(&task.id, 1).await.unwrap().is_empty());
    assert_eq!(app.list()[0].status, Status::Completed);
    assert_eq!(app.list()[0].files.len(), 2);
    assert_eq!(serde_json::to_value(app.backup_asset(asset).unwrap()).unwrap(), original);
    assert_eq!(std::fs::read(path.join("user-note.txt")).unwrap(), b"keep");
    assert!(app.local_album_members(asset).unwrap().is_empty());
    app.shutdown().await;
}

#[tokio::test]
async fn backup_step_events_preserve_transitions_errors_and_legacy_state_without_progress_spam() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    app.backup_db(|db| {
        db.execute("INSERT INTO backup_spaces(space_id,library_id,endpoint,bucket,prefix,enabled) VALUES('events','library','https://example.invalid','bucket','',0)",[])?;
        db.execute("INSERT INTO backup_operations(operation_id,space_id,kind,state,phase,payload_json) VALUES('events-op','events','upload','pending','queued','{}')",[])?;
        db.execute("UPDATE backup_operations SET state='running' WHERE operation_id='events-op'",[])?;
        db.execute("UPDATE backup_operations SET phase='captured' WHERE operation_id='events-op'",[])?;
        for progress in 1..10 {
            db.execute("UPDATE backup_operation_display SET progress_started=1,progress_bytes=? WHERE operation_id='events-op'",[progress])?;
        }
        db.execute("UPDATE backup_operations SET state='blocked',last_error='NETWORK_ERROR' WHERE operation_id='events-op'",[])?;
        let raw: Vec<(String,String,Option<String>)> = db.prepare("SELECT state,phase,error FROM backup_operation_events WHERE operation_id='events-op' ORDER BY id")?.query_map([],|row|Ok((row.get(0)?,row.get(1)?,row.get(2)?)))?.collect::<rusqlite::Result<_>>()?;
        assert_eq!(raw.len(),5);
        assert_eq!(raw[0].1,"queued");
        assert_eq!(raw[3].1,"transferring");
        assert_eq!(raw[4].2.as_deref(),Some("NETWORK_ERROR"));
        db.execute("UPDATE backup_operations SET state='pending',last_error=NULL WHERE operation_id='events-op'",[])?;
        assert_eq!(db.query_row("SELECT count(*) FROM backup_operation_events WHERE error='NETWORK_ERROR'",[],|row|row.get::<_,i64>(0))?,1);
        db.execute("UPDATE backup_operations SET state='running' WHERE operation_id='events-op'",[])?;
        for progress in 10..20 {
            db.execute("UPDATE backup_operation_display SET progress_started=1,progress_bytes=? WHERE operation_id='events-op'",[progress])?;
        }
        assert_eq!(db.query_row("SELECT count(*) FROM backup_operation_events WHERE phase='transferring' AND state='running'",[],|row|row.get::<_,i64>(0))?,2);
        db.execute("DELETE FROM backup_operation_events",[])?;
        db.execute_batch(include_str!("backup/operation-events.sql"))?;
        db.execute_batch(include_str!("backup/operation-events.sql"))?;
        assert_eq!(db.query_row("SELECT count(*) FROM backup_operation_events WHERE snapshot=1",[],|row|row.get::<_,i64>(0))?,1);
        db.execute("DELETE FROM backup_operations WHERE operation_id='events-op'",[])?;
        assert_eq!(db.query_row("SELECT count(*) FROM backup_operation_events",[],|row|row.get::<_,i64>(0))?,0);
        Ok(())
    }).unwrap();
    app.shutdown().await;
}

#[tokio::test]
async fn scoped_history_clear_preserves_other_categories_and_unselected_records() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let completed = terminal(&app, "completed");
    let failed = terminal(&app, "failed");
    let canceled = terminal(&app, "canceled");
    let another = terminal(&app, "canceled");
    let active = terminal(&app, "downloading");
    let file = root.path().join("retained.mp4");
    std::fs::write(&file, b"keep media").unwrap();
    let mut saved = canceled.clone();
    saved.path = Some(file.clone());
    saved.video = Some(json!({"platform":"douyin","video_id":"123","canonical_url":"https://www.douyin.com/video/123","kind":"video"}));
    publish(&mut app.inner.lock().unwrap(), saved, &*app.emit).unwrap();
    let selected = vec![completed.id.clone(), failed.id.clone(), canceled.id.clone(), active.id.clone()];
    assert!(app.clear_history_selected(None, Status::Canceled, &[]).unwrap().is_empty());
    assert_eq!(app.clear_history_selected(None, Status::Downloading, &selected).unwrap_err().to_string(), "CONFIG_INVALID");
    assert!(app.clear_history_selected(Some("youtube"), Status::Canceled, &selected).unwrap().is_empty());
    assert_eq!(app.clear_history_selected(Some("douyin"), Status::Canceled, &selected).unwrap(), vec![canceled.id]);
    let expected: HashSet<_> = [completed.id, failed.id, another.id, active.id].into_iter().collect();
    assert_eq!(app.list().iter().map(|task|task.id.clone()).collect::<HashSet<_>>(), expected);
    assert_eq!(std::fs::read(&file).unwrap(), b"keep media");
    app.shutdown().await;
    drop(app);
    let reopened = core(root.path());
    assert_eq!(reopened.list().iter().map(|task|task.id.clone()).collect::<HashSet<_>>(), expected);
    assert_eq!(std::fs::read(&file).unwrap(), b"keep media");
    reopened.shutdown().await;
}
use crate::desktop_core::task_actions::Action;

#[tokio::test]
async fn library_removal_persists_without_touching_downloads_files_or_backup() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let mut task = terminal(&app, "completed");
    let path = root.path().join("keep.mp4");
    std::fs::write(&path, b"keep video").unwrap();
    task.path = Some(path.clone());
    task.video = Some(
        json!({"platform":"douyin","video_id":"123","canonical_url":"https://www.douyin.com/video/123","kind":"video"}),
    );
    publish(&mut app.inner.lock().unwrap(), task.clone(), &*app.emit).unwrap();
    let task = app.list().into_iter().find(|t| t.id == task.id).unwrap();
    let asset_id = task.asset_id.clone().unwrap();
    let before_task = serde_json::to_value(&task).unwrap();
    let before_asset = serde_json::to_value(app.backup_asset(&asset_id).unwrap()).unwrap();
    for key in [format!("task:{}", task.id), format!("asset:{asset_id}")] {
        app.set_library_record_hidden(&key, true).unwrap();
        app.set_library_record_hidden(&key, true).unwrap();
    }
    assert_eq!(app.library_hidden_records().unwrap().len(), 2);
    assert_eq!(serde_json::to_value(&app.list()[0]).unwrap(), before_task);
    assert_eq!(
        serde_json::to_value(app.backup_asset(&asset_id).unwrap()).unwrap(),
        before_asset
    );
    assert_eq!(std::fs::read(&path).unwrap(), b"keep video");
    app.shutdown().await;
    drop(app);
    let app = core(root.path());
    assert_eq!(app.library_hidden_records().unwrap().len(), 2);
    assert_eq!(app.list()[0].status, Status::Completed);
    assert_eq!(std::fs::read(&path).unwrap(), b"keep video");
    app.set_library_record_hidden(&format!("task:{}", task.id), false)
        .unwrap();
    assert_eq!(
        app.library_hidden_records().unwrap(),
        vec![format!("asset:{asset_id}")]
    );
    app.shutdown().await;
}

#[tokio::test]
async fn library_removal_rejects_non_materials_and_keeps_database_failures_visible() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let failed = terminal(&app, "failed");
    for key in [
        "invalid".into(),
        "task:missing".into(),
        "asset:missing".into(),
        format!("task:{}", failed.id),
    ] {
        assert!(app.set_library_record_hidden(&key, true).is_err());
    }
    let task = terminal(&app, "completed");
    app.inner.lock().unwrap().db.execute_batch("CREATE TRIGGER reject_library_hide BEFORE INSERT ON library_hidden_records BEGIN SELECT RAISE(ABORT,'fixture database failure'); END;").unwrap();
    assert_eq!(
        app.set_library_record_hidden(&format!("task:{}", task.id), true)
            .unwrap_err()
            .to_string(),
        "DATABASE_ERROR"
    );
    assert!(app.library_hidden_records().unwrap().is_empty());
    assert_eq!(app.list().len(), 2);
    app.shutdown().await;
}

#[tokio::test]
async fn invalid_preview_history_is_removable_without_deleting_files() {
    for bulk in [false, true] {
        for video in [
            json!({"platform":"douyin","video_id":"ui-preview-6","canonical_url":"https://example.invalid/ui-preview/6","kind":"video","resolver":"yt-dlp"}),
            json!({"platform":"youtube","video_id":"ui-preview-1","canonical_url":"https://example.invalid/ui-preview/1","kind":"video","resolver":"yt-dlp"}),
            json!({"platform":"douyin","video_id":"123"}),
        ] {
            let root = tempfile::tempdir().unwrap();
            let app = core(root.path());
            let mut task = terminal(&app, "failed");
            let path = root.path().join("keep.mp4");
            std::fs::write(&path, b"keep video").unwrap();
            task.video = Some(video);
            task.error = Some("NETWORK_ERROR".into());
            task.path = Some(path.clone());
            publish(&mut app.inner.lock().unwrap(), task.clone(), &*app.emit).unwrap();
            app.shutdown().await;
            drop(app);
            let app = core(root.path());
            if bulk {
                assert_eq!(app.clear_history(None).unwrap(), vec![task.id.clone()]);
            } else {
                app.task_action(&task.id, Action::Remove).await.unwrap();
            }
            assert!(app.list().is_empty());
            assert_eq!(std::fs::read(&path).unwrap(), b"keep video");
            app.shutdown().await;
            drop(app);
            let reopened = core(root.path());
            assert!(reopened.list().is_empty());
            reopened.shutdown().await;
        }
    }
}

#[tokio::test]
async fn valid_cover_cleanup_database_failure_rolls_back_history_removal() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let mut task = terminal(&app, "failed");
    let video = json!({"platform":"douyin","video_id":"123","canonical_url":"https://www.douyin.com/video/123","kind":"video","resolver":"yt-dlp"});
    task.video = Some(video.clone());
    task.error = Some("NETWORK_ERROR".into());
    {
        let mut inner = app.inner.lock().unwrap();
        parse_cache::save(
            &mut inner.db,
            &video,
            vec![],
            Some(b"\xff\xd8\xffcover-fixture".to_vec()),
            1,
        )
        .unwrap();
        publish(&mut inner, task.clone(), &*app.emit).unwrap();
        inner.db.execute_batch("CREATE TRIGGER reject_cover_cleanup BEFORE DELETE ON cover_refs BEGIN SELECT RAISE(ABORT,'fixture database failure'); END;").unwrap();
    }
    let failed = app.task_action(&task.id, Action::Remove).await.err().unwrap();
    assert_eq!(failed.to_string(), "DATABASE_ERROR");
    assert!(app
        .list()
        .iter()
        .any(|t| t.id == task.id && t.status == Status::Failed));
    assert!(app.task_actions.lock().unwrap().is_empty());
    {
        let inner = app.inner.lock().unwrap();
        assert!(
            parse_cache::get(&inner.db, "douyin", "123", "yt-dlp")
                .unwrap()
                .unwrap()
                .has_cover
        );
        inner
            .db
            .execute_batch("DROP TRIGGER reject_cover_cleanup")
            .unwrap();
    }
    app.task_action(&task.id, Action::Remove).await.unwrap();
    assert!(app.list().is_empty());
    app.shutdown().await;
}

fn terminal(app: &Core, status: &str) -> Task {
    let task: Task = serde_json::from_value(json!({
        "id":Uuid::new_v4().to_string(),"revision":1,"status":status,"video":null,
        "bytes":0,"total_bytes":null,"speed_bps":null,"error":null,"path":null,
        "created_at":1,"completed_at":null,"canceling":false,"download_requested":true
    }))
    .unwrap();
    publish(&mut app.inner.lock().unwrap(), task.clone(), &*app.emit).unwrap();
    task
}

async fn pending(app: &Core, id: &str) {
    tokio::time::timeout(Duration::from_secs(2), async {
        while !app.task_actions.lock().unwrap().contains_key(id) {
            tokio::task::yield_now().await;
        }
    })
    .await
    .unwrap();
}

#[tokio::test]
async fn task_action_busy_removal_waits_coalesces_and_preserves_files() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let mut task = terminal(&app, "completed");
    let path = root.path().join("keep.mp4");
    std::fs::write(&path, b"keep source").unwrap();
    task.path = Some(path.clone());
    publish(&mut app.inner.lock().unwrap(), task.clone(), &*app.emit).unwrap();
    app.inner.lock().unwrap().downloads.insert(task.id.clone());
    let a = app.clone();
    let id = task.id.clone();
    let first = tokio::spawn(async move { a.task_action(&id, Action::Remove).await });
    pending(&app, &task.id).await;
    let a = app.clone();
    let id = task.id.clone();
    let second = tokio::spawn(async move { a.task_action(&id, Action::Remove).await });
    tokio::time::sleep(Duration::from_millis(30)).await;
    assert!(!first.is_finished() && !second.is_finished());
    assert_eq!(app.list().len(), 1);
    app.inner.lock().unwrap().downloads.remove(&task.id);
    assert!(first.await.unwrap().unwrap().is_none());
    assert!(second.await.unwrap().unwrap().is_none());
    assert!(app.list().is_empty());
    assert_eq!(std::fs::read(path).unwrap(), b"keep source");
    assert!(app.task_actions.lock().unwrap().is_empty());
    app.shutdown().await;
}

#[tokio::test]
async fn task_action_busy_cancel_and_shutdown_stop_without_mutation() {
    for (action, shutdown) in [
        (Action::Remove, false),
        (Action::Remove, true),
        (Action::Retry, false),
        (Action::Retry, true),
        (Action::Delete, false),
        (Action::Delete, true),
    ] {
        let root = tempfile::tempdir().unwrap();
        let app = core(root.path());
        let task = terminal(&app, "failed");
        app.inner.lock().unwrap().downloads.insert(task.id.clone());
        let a = app.clone();
        let id = task.id.clone();
        let work = tokio::spawn(async move { a.task_action(&id, action).await });
        pending(&app, &task.id).await;
        if shutdown {
            app.shutdown().await;
        } else {
            app.cancel(&task.id).await.unwrap();
        }
        let result = tokio::time::timeout(Duration::from_secs(1), work)
            .await
            .unwrap()
            .unwrap();
        assert_eq!(result.err().unwrap().to_string(), "CANCELED");
        app.inner.lock().unwrap().downloads.remove(&task.id);
        assert_eq!(app.list()[0].revision, task.revision);
        assert_eq!(app.list()[0].status, Status::Failed);
        assert!(app.task_actions.lock().unwrap().is_empty());
        app.shutdown().await;
    }
}

#[tokio::test]
async fn task_action_busy_stale_delete_cannot_delete_a_new_revision() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let mut task = terminal(&app, "completed");
    let path = root.path().join("new-generation.mp4");
    std::fs::write(&path, b"new generation").unwrap();
    task.path = Some(path.clone());
    publish(&mut app.inner.lock().unwrap(), task.clone(), &*app.emit).unwrap();
    app.inner.lock().unwrap().downloads.insert(task.id.clone());
    let a = app.clone();
    let id = task.id.clone();
    let work = tokio::spawn(async move { a.task_action(&id, Action::Delete).await });
    pending(&app, &task.id).await;
    task.revision += 1;
    {
        let mut inner = app.inner.lock().unwrap();
        publish(&mut inner, task.clone(), &*app.emit).unwrap();
        inner.downloads.remove(&task.id);
    }
    assert_eq!(
        work.await.unwrap().err().unwrap().to_string(),
        "TASK_ACTION_STALE"
    );
    assert!(path.exists());
    assert_eq!(app.list()[0].revision, task.revision);
    app.shutdown().await;
}

#[tokio::test]
async fn task_action_busy_retry_waits_for_other_parser_and_starts_once() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let task = app.resolve("valid".into()).unwrap();
    wait(&app, &task.id, Status::Ready).await;
    app.cancel(&task.id).await.unwrap();
    let blocker = terminal(&app, "parsing");
    let a = app.clone();
    let id = task.id.clone();
    let first = tokio::spawn(async move { a.task_action(&id, Action::Retry).await });
    pending(&app, &task.id).await;
    let a = app.clone();
    let id = task.id.clone();
    let second = tokio::spawn(async move { a.task_action(&id, Action::Retry).await });
    tokio::time::sleep(Duration::from_millis(30)).await;
    assert!(!first.is_finished() && !second.is_finished());
    let mut done = blocker;
    done.status = Status::Canceled;
    publish(&mut app.inner.lock().unwrap(), done, &*app.emit).unwrap();
    let first = first.await.unwrap().unwrap().unwrap();
    let second = second.await.unwrap().unwrap().unwrap();
    assert_eq!(
        (first.id.as_str(), first.revision),
        (second.id.as_str(), second.revision)
    );
    assert_eq!(app.list().len(), 2);
    app.shutdown().await;
}

#[tokio::test]
async fn task_action_busy_non_busy_errors_are_not_replayed() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let task = terminal(&app, "failed");
    assert_eq!(
        app.task_action(&task.id, Action::Retry)
            .await
            .err()
            .unwrap()
            .to_string(),
        "REPARSE_REQUIRED"
    );
    assert_eq!(app.list()[0].revision, task.revision);
    assert!(app.task_actions.lock().unwrap().is_empty());
    app.shutdown().await;
}

#[tokio::test]
async fn task_action_busy_dropped_owner_releases_followers_and_resources() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let task = terminal(&app, "completed");
    app.inner.lock().unwrap().downloads.insert(task.id.clone());
    let a = app.clone();
    let id = task.id.clone();
    let first = tokio::spawn(async move { a.task_action(&id, Action::Remove).await });
    pending(&app, &task.id).await;
    let a = app.clone();
    let id = task.id.clone();
    let follower = tokio::spawn(async move { a.task_action(&id, Action::Remove).await });
    tokio::time::sleep(Duration::from_millis(20)).await;
    first.abort();
    assert!(first.await.err().unwrap().is_cancelled());
    assert_eq!(
        follower.await.unwrap().err().unwrap().to_string(),
        "CANCELED"
    );
    assert!(app.task_actions.lock().unwrap().is_empty());
    assert_eq!(app.list().len(), 1);
    app.inner.lock().unwrap().downloads.remove(&task.id);
    assert!(app
        .task_action(&task.id, Action::Remove)
        .await
        .unwrap()
        .is_none());
    assert!(app.list().is_empty());
    app.shutdown().await;
}

#[tokio::test]
async fn task_action_busy_shutdown_closes_admission_before_resources_are_released() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let first_task = terminal(&app, "completed");
    let later_task = terminal(&app, "failed");
    app.inner
        .lock()
        .unwrap()
        .downloads
        .insert(first_task.id.clone());
    let a = app.clone();
    let id = first_task.id.clone();
    let first = tokio::spawn(async move { a.task_action(&id, Action::Remove).await });
    pending(&app, &first_task.id).await;
    // Pause at shutdown's admission boundary, before network/worker cleanup.
    app.close_task_action_admission();
    assert!(app.inner.lock().unwrap().closing);
    for action in [Action::Remove, Action::Retry, Action::Delete] {
        assert_eq!(
            app.task_action(&later_task.id, action)
                .await
                .err()
                .unwrap()
                .to_string(),
            "CANCELED"
        );
    }
    assert_eq!(first.await.unwrap().err().unwrap().to_string(), "CANCELED");
    app.inner.lock().unwrap().downloads.remove(&first_task.id);
    assert_eq!(app.list().len(), 2);
    assert!(app.task_actions.lock().unwrap().is_empty());
    app.shutdown().await;
}
