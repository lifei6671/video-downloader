//! Development-only real WebView probe: isolated settings, no user credentials.
use anyhow::{bail, Context, Result};
use serde_json::json;
use std::{path::PathBuf, sync::Arc, time::Duration};
use yingqu_core::desktop_core::{Core, Status};
mod douyin_page;

async fn run(app: tauri::AppHandle, input: String, output: PathBuf, cancel: bool) -> Result<()> {
    let state = tempfile::tempdir()?;
    let engine = PathBuf::from(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .join("python-engine/dist/video-engine")
        .join(if cfg!(windows) {
            "video-engine.exe"
        } else {
            "video-engine"
        });
    let core = Core::open(
        &state.path().join("tasks.sqlite"),
        output,
        engine.to_string_lossy().into_owned(),
        vec![],
        |_| {},
    )?;
    core.set_douyin_page_reader(douyin_page::reader(app));
    let result = async {
        let task = core.resolve_with_resolver(input, "auto".into())?;
        if cancel {
            tokio::time::sleep(Duration::from_secs(2)).await;
            core.cancel(&task.id).await?;
            println!("{}", json!({"status":"canceled"}));
            return Ok(());
        }
        let ready = wait(&core, &task.id, Status::Ready).await?;
        println!(
            "{}",
            json!({"status":"ready","video_id":ready.video.as_ref().unwrap()["video_id"],
            "format_count":ready.video.as_ref().unwrap()["formats"].as_array().map(Vec::len)})
        );
        core.download(&task.id, false)?;
        let completed = wait(&core, &task.id, Status::Completed).await?;
        println!(
            "{}",
            json!({"status":"completed","bytes":completed.bytes,
            "file_bytes":std::fs::metadata(completed.path.context("IO_ERROR")?)?.len()})
        );
        Ok(())
    }
    .await;
    core.shutdown().await;
    result
}

async fn wait(
    core: &Arc<Core>,
    id: &str,
    status: Status,
) -> Result<yingqu_core::desktop_core::Task> {
    tokio::time::timeout(Duration::from_secs(120), async {
        loop {
            let task = core
                .list()
                .into_iter()
                .find(|task| task.id == id)
                .context("TASK_NOT_FOUND")?;
            if task.status == status {
                return Ok(task);
            }
            if task.status == Status::Failed {
                bail!("{}", task.error.unwrap_or("IO_ERROR".into()));
            }
            tokio::time::sleep(Duration::from_millis(100)).await;
        }
    })
    .await
    .context("TIMEOUT")?
}

fn main() {
    let mut args = std::env::args().skip(1);
    let input = args.next().expect("public Douyin URL required");
    let output = PathBuf::from(args.next().expect("isolated output directory required"));
    assert!(output.is_absolute(), "absolute output directory required");
    let cancel = args.next().as_deref() == Some("--cancel");
    let mut context = tauri::generate_context!();
    context.config_mut().identifier = "me.disign.yingqu.public-probe".into();
    context.config_mut().app.windows.clear();
    tauri::Builder::default()
        .setup(move |app| {
            let handle = app.handle().clone();
            tauri::async_runtime::spawn(async move {
                let result = run(handle.clone(), input, output, cancel).await;
                let code = if let Err(error) = result {
                    eprintln!("Public probe failed: {error:#}");
                    1
                } else {
                    0
                };
                handle.exit(code);
            });
            Ok(())
        })
        .build(context)
        .expect("probe runtime")
        .run(|_, event| {
            if let tauri::RunEvent::ExitRequested {
                code: None, api, ..
            } = event
            {
                api.prevent_exit();
            }
        });
}
