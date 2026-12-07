use super::*;

#[tokio::test]
async fn single_task_snapshot_matches_list_and_refreshes_missing_files() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let task = app.resolve("valid".into()).unwrap();
    wait(&app, &task.id, Status::Ready).await;
    let path = root.path().join("owned.mp4");
    std::fs::write(&path, b"fixture").unwrap();
    {
        let mut inner = app.inner.lock().unwrap();
        let target = inner.tasks.iter_mut().find(|t| t.id == task.id).unwrap();
        target.path = Some(path.clone());
        target.status = Status::Completed;
    }
    let listed = app.list().into_iter().find(|t| t.id == task.id).unwrap();
    assert_eq!(
        serde_json::to_value(app.task(&task.id).unwrap()).unwrap(),
        serde_json::to_value(listed).unwrap()
    );
    assert!(!app.task(&task.id).unwrap().file_missing);
    std::fs::remove_file(path).unwrap();
    assert!(app.task(&task.id).unwrap().file_missing);
    assert_eq!(
        app.task("missing").err().unwrap().to_string(),
        "TASK_NOT_FOUND"
    );
    app.shutdown().await;
}

#[tokio::test]
async fn transcript_summaries_exclude_body_and_preserve_memory_precedence() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let task = app.resolve("valid".into()).unwrap();
    wait(&app, &task.id, Status::Ready).await;
    let path = root.path().join("speech.mp4");
    std::fs::write(&path, b"fixture").unwrap();
    let source = transcription::Source::read(&path).unwrap();
    let snapshot: transcription::Snapshot = serde_json::from_value(json!({
        "task_id":task.id,"operation_id":"speech","sequence":1,"state":"completed",
        "phase":null,"error_code":null,"updated_at":1,"has_result":true,"source_changed":false,
        "result":{"text":"long text".repeat(131072),"source":source,"model_revision":"probe","pipeline_revision":"probe","completed_at":1}
    })).unwrap();
    let expected = snapshot.summary();
    {
        let inner = app.inner.lock().unwrap();
        inner
            .db
            .execute(
                "INSERT INTO video_transcripts VALUES(?1,?2)",
                params![task.id, serde_json::to_string(&snapshot).unwrap()],
            )
            .unwrap();
    }
    let summaries = app.transcripts().unwrap();
    assert_eq!(summaries.len(), 1);
    assert!(summaries[0].result.is_none());
    assert_eq!(
        serde_json::to_value(&summaries[0]).unwrap(),
        serde_json::to_value(expected).unwrap()
    );
    assert_eq!(
        app.transcript(&task.id)
            .unwrap()
            .unwrap()
            .result
            .unwrap()
            .text,
        snapshot.result.as_ref().unwrap().text
    );
    let mut pending = snapshot.clone();
    pending.sequence = 2;
    pending.state = "failed".into();
    {
        let mut inner = app.inner.lock().unwrap();
        inner
            .transcription_unsaved
            .insert(task.id.clone(), pending.clone());
        // Summary and in-memory detail reads do not decode a stale stored body.
        inner.db.execute("UPDATE video_transcripts SET snapshot=json_set(snapshot,'$.result.text',json('[1,2,3]'))",[]).unwrap();
    }
    assert_eq!(app.transcripts().unwrap()[0].sequence, 2);
    assert_eq!(app.transcript(&task.id).unwrap().unwrap().sequence, 2);
    {
        let mut inner = app.inner.lock().unwrap();
        pending.sequence = 3;
        inner.transcription = Some(transcription::ActiveTranscription {
            snapshot: pending,
            cancel: watch::channel(false).0,
            done: watch::channel(true).1,
        });
    }
    assert_eq!(app.transcripts().unwrap()[0].sequence, 3);
    std::fs::remove_file(path).unwrap();
    assert!(app.transcript(&task.id).unwrap().unwrap().source_changed);
    app.inner.lock().unwrap().transcription = None;
    app.shutdown().await;
}

#[tokio::test]
#[ignore = "manual isolated read performance measurement"]
async fn read_performance_probe() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let task = app.resolve("valid".into()).unwrap();
    let mut template = wait(&app, &task.id, Status::Ready).await;
    let path = root.path().join("history.mp4");
    std::fs::write(&path, b"fixture").unwrap();
    template.status = Status::Completed;
    template.path = Some(path);
    {
        let mut inner = app.inner.lock().unwrap();
        for i in 0..5000 {
            let mut history = template.clone();
            history.id = format!("history-{i}");
            inner.tasks.push(history);
        }
    }
    let mut export_ms = vec![];
    for _ in 0..20 {
        let at = Instant::now();
        assert!(!app.export_cover(&task.id).unwrap().1.is_empty());
        export_ms.push(at.elapsed().as_secs_f64() * 1000.0);
    }
    let snapshot = transcription::Snapshot {
        task_id: task.id.clone(),
        operation_id: "probe".into(),
        sequence: 1,
        state: "completed".into(),
        phase: None,
        backend: None,
        completed_segments: None,
        total_segments: None,
        error_code: None,
        updated_at: 1,
        has_result: true,
        source_changed: false,
        result: Some(transcription::TranscriptResult {
            text: "x".repeat(8 * 1024 * 1024),
            source: transcription::Source {
                path: root.path().join("missing.mp4"),
                size: 1,
                mtime_ns: "1".into(),
            },
            model_revision: "probe".into(),
            model_name: None,
            pipeline_revision: "probe".into(),
            backend: None,
            completed_at: 1,
        }),
    };
    let at = Instant::now();
    for _ in 0..100 {
        assert!(std::hint::black_box(snapshot.summary()).result.is_none());
    }
    let summary_ms = at.elapsed().as_secs_f64() * 1000.0;
    export_ms.sort_by(f64::total_cmp);
    eprintln!("read_performance tasks=5001 export_median_ms={:.3} summary_100_ms={:.3} transcript_bytes=8388608", export_ms[10], summary_ms);
    app.shutdown().await;
}
