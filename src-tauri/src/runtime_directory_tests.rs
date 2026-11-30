use super::*;

#[tokio::test]
async fn runtime_directory_selection_creates_suffix_retains_old_roots_and_survives_restart() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let original = app.runtime_directories().directory;
    std::fs::create_dir_all(&original).unwrap();
    std::fs::write(original.join("existing-model"), b"keep original").unwrap();
    let first = root.path().join("用户选择的根目录");
    let second = root.path().join("another root");
    std::fs::create_dir(&first).unwrap();
    std::fs::create_dir(&second).unwrap();
    let identifier = "me.disign.yingqu.ui-preview";
    let first_target = app.set_runtime_directory(&first, identifier).unwrap();
    assert_eq!(
        first_target,
        first
            .canonicalize()
            .unwrap()
            .join(identifier)
            .join("runtime")
    );
    assert!(first_target.is_dir());
    let second_target = app.set_runtime_directory(&second, identifier).unwrap();
    assert_eq!(
        app.runtime_directories().roots(),
        vec![
            second_target.clone(),
            first_target.clone(),
            original.clone()
        ]
    );
    let status = app.dependencies(None, |_| {}).await.unwrap();
    assert_eq!(status["directory"], json!(second_target));
    assert_eq!(
        status["fallback_directories"],
        json!([first_target, original])
    );
    assert_eq!(
        std::fs::read(original.join("existing-model")).unwrap(),
        b"keep original"
    );
    app.shutdown().await;
    drop(app);
    let app = core(root.path());
    assert_eq!(app.runtime_directories().directory, second_target);
    assert_eq!(app.runtime_directories().fallbacks.len(), 2);
    assert_eq!(app.runtime_params(json!({"input":"keep"}))["input"], "keep");
    app.shutdown().await;
}

#[tokio::test]
async fn runtime_directory_selection_failure_or_active_dependency_keeps_saved_location() {
    let root = tempfile::tempdir().unwrap();
    let app = core(root.path());
    let original = app.runtime_directories().directory;
    let (cancel, _receiver) = watch::channel(false);
    app.inner.lock().unwrap().dependency_cancel = Some(cancel);
    assert_eq!(
        app.set_runtime_directory(root.path(), "test.app")
            .unwrap_err()
            .to_string(),
        "DEPENDENCY_BUSY"
    );
    assert!(!root.path().join("test.app").exists());
    app.inner.lock().unwrap().dependency_cancel = None;
    assert!(app
        .set_runtime_directory(root.path(), "../invalid")
        .is_err());
    std::fs::write(root.path().join("not-a-directory"), b"keep").unwrap();
    assert!(app
        .set_runtime_directory(&root.path().join("not-a-directory"), "test.app")
        .is_err());
    app.inner.lock().unwrap().db.execute_batch("CREATE TRIGGER reject_runtime_directory BEFORE INSERT ON runtime_directory_preferences BEGIN SELECT RAISE(ABORT,'fixture failure'); END;").unwrap();
    assert_eq!(
        app.set_runtime_directory(root.path(), "test.app")
            .unwrap_err()
            .to_string(),
        "DATABASE_ERROR"
    );
    assert_eq!(app.runtime_directories().directory, original);
    app.shutdown().await;
    drop(app);
    let app = core(root.path());
    assert_eq!(app.runtime_directories().directory, original);
    app.shutdown().await;
}
