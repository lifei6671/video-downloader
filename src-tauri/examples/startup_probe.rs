//! Offline startup measurement. Only accepts an explicitly marked disposable profile.
use anyhow::{ensure, Context, Result};
use std::{path::PathBuf, time::Instant};
use yingqu_core::desktop_core::Core;

#[tokio::main]
async fn main() -> Result<()> {
    let root = PathBuf::from(
        std::env::args_os()
            .nth(1)
            .context("profile directory required")?,
    );
    ensure!(
        std::fs::read_to_string(root.join("startup-probe.txt"))? == "disposable startup profile\n",
        "unmarked profile"
    );
    let start = Instant::now();
    let core = Core::open(
        &root.join("yingqu.sqlite"),
        root.join("downloads"),
        "unused-offline-engine".into(),
        vec![],
        |_| {},
    )?;
    let opened = start.elapsed();
    let tasks = core.list();
    let settings = core.settings();
    let payload = serde_json::to_vec(&tasks)?;
    println!(
        "{}",
        serde_json::json!({"open_ms": opened.as_secs_f64()*1000.0, "ready_ms": start.elapsed().as_secs_f64()*1000.0, "tasks":tasks.len(), "payload_bytes":payload.len(), "profiles":settings.profiles.len()})
    );
    core.shutdown().await;
    Ok(())
}
