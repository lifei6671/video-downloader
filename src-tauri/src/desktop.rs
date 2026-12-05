#![cfg_attr(target_os = "windows", windows_subsystem = "windows")]
use std::sync::{
    atomic::{AtomicBool, Ordering},
    Arc,
};
use tauri::{
    menu::{Menu, MenuItem},
    tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent},
    webview::PageLoadEvent,
    Emitter, Manager, State, WebviewWindowBuilder,
};
use tauri_plugin_autostart::ManagerExt;
use tauri_plugin_clipboard_manager::ClipboardExt;
use tauri_plugin_dialog::DialogExt;
use tauri_plugin_opener::OpenerExt;
use tokio::sync::watch;
use yingqu_core::{
    desktop_core::{Core, Status, Task, TaskEvent},
    runtime_dependencies::RuntimeStatus,
    settings::{ProfileUpdate, Settings},
    update_download::{DownloadStatus, UpdateDownloads},
    updates::{self, UpdateCheck},
};

type AppCore = Arc<Core>;
type TelegramStorageView = yingqu_core::backup::telegram_session::View;
mod platform_login;
mod douyin_page;

#[derive(Default)]
struct DesktopLifecycle {
    main_page_loaded: AtomicBool,
    startup_started: AtomicBool,
    exiting: AtomicBool,
    startup: watch::Sender<Option<Result<(), &'static str>>>,
}

impl DesktopLifecycle {
    async fn wait_for_startup(&self) -> Result<(), &'static str> {
        let mut startup = self.startup.subscribe();
        let finished = startup
            .wait_for(Option::is_some)
            .await
            .map_err(|_| "STARTUP_FAILED")?;
        (*finished).unwrap_or(Err("STARTUP_FAILED"))
    }
}

#[tauri::command]
fn telegram_storage_status(
    core: State<AppCore>,
    purpose: Option<yingqu_core::telegram_accounts::Purpose>,
) -> TelegramStorageView {
    core.telegram_accounts.status(purpose.unwrap_or_default())
}
#[tauri::command]
async fn telegram_storage_resume(
    core: State<'_, AppCore>,
    purpose: Option<yingqu_core::telegram_accounts::Purpose>,
) -> Result<TelegramStorageView, String> {
    core.telegram_accounts
        .resume(&core, purpose.unwrap_or_default())
        .await
        .map_err(|e| e.to_string())
}
#[tauri::command]
async fn telegram_storage_login_qr(
    core: State<'_, AppCore>,
    purpose: Option<yingqu_core::telegram_accounts::Purpose>,
    other_account: Option<bool>,
) -> Result<TelegramStorageView, String> {
    core.telegram_accounts
        .login(
            &core,
            purpose.unwrap_or_default(),
            if other_account.unwrap_or(false) {
                yingqu_core::telegram_accounts::LoginMode::OtherAccount
            } else {
                yingqu_core::telegram_accounts::LoginMode::Reuse
            },
        )
        .await
        .map_err(|e| e.to_string())
}
#[tauri::command]
async fn telegram_storage_password(
    core: State<'_, AppCore>,
    operation_id: String,
    password: String,
    purpose: Option<yingqu_core::telegram_accounts::Purpose>,
) -> Result<TelegramStorageView, String> {
    core.telegram_accounts
        .password(&core, purpose.unwrap_or_default(), &operation_id, password)
        .await
        .map_err(|e| e.to_string())
}
#[tauri::command]
async fn telegram_storage_cancel(
    core: State<'_, AppCore>,
    operation_id: String,
    purpose: Option<yingqu_core::telegram_accounts::Purpose>,
) -> Result<TelegramStorageView, String> {
    core.telegram_accounts
        .cancel(purpose.unwrap_or_default(), &operation_id)
        .await
        .map_err(|e| e.to_string())
}
#[tauri::command]
async fn telegram_storage_logout(
    core: State<'_, AppCore>,
    operation_id: String,
    purpose: Option<yingqu_core::telegram_accounts::Purpose>,
) -> Result<TelegramStorageView, String> {
    core.telegram_accounts
        .logout(&core, purpose.unwrap_or_default(), &operation_id)
        .await
        .map_err(|e| e.to_string())
}
#[tauri::command]
async fn telegram_storage_channels(
    core: State<'_, AppCore>,
    operation_id: String,
    purpose: Option<yingqu_core::telegram_accounts::Purpose>,
) -> Result<Vec<yingqu_core::backup::telegram_session::Channel>, String> {
    core.telegram_accounts
        .binding(purpose.unwrap_or_default())
        .session
        .channels(&operation_id)
        .await
        .map_err(|e| e.to_string())
}
#[tauri::command]
async fn get_mcp_connection(
    core: State<'_, AppCore>,
) -> Result<yingqu_core::mcp_connection::ConnectionInfo, String> {
    Ok(yingqu_core::mcp_connection::connection_info(core.mcp_service_status().await, core.mcp_write_enabled()))
}

#[tauri::command]
async fn set_mcp_write_enabled(core: State<'_, AppCore>, enabled: bool) -> Result<yingqu_core::mcp_connection::ConnectionInfo, String> {
    core.set_mcp_write_enabled(enabled).await.map_err(error)?;
    get_mcp_connection(core).await
}
#[tauri::command]
async fn set_mcp_service_enabled(
    core: State<'_, AppCore>,
    enabled: bool,
) -> Result<yingqu_core::mcp_connection::ConnectionInfo, String> {
    core.inner().set_mcp_service_enabled(enabled).await.map_err(error)?;
    get_mcp_connection(core).await
}
#[tauri::command]
async fn copy_mcp_connection_url(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
) -> Result<(), String> {
    let info = get_mcp_connection(core).await?;
    app.clipboard().write_text(info.url().map_err(error)?).map_err(|_| "CLIPBOARD_WRITE_FAILED".into())
}
mod library_commands;
mod library_transfer_commands;
#[tauri::command]
async fn import_library_video(app: tauri::AppHandle, core: State<'_, AppCore>) -> Result<Option<yingqu_core::library::ImportedVideo>, String> {
    let (tx,rx)=tokio::sync::oneshot::channel();
    app.dialog().file().set_title("导入视频").add_filter("视频文件", &["mp4","mov","mkv","webm"]).pick_file(move |file| { let _=tx.send(file); });
    let Some(file)=rx.await.map_err(|_|"IO_ERROR")? else { return Ok(None); };
    let path=file.into_path().map_err(|_|"IO_ERROR")?;
    core.import_local_video(path).await.map(Some).map_err(error)
}
#[tauri::command]
async fn cancel_library_import(core: State<'_, AppCore>) -> Result<(), String> {
    core.cancel_local_import().await;
    Ok(())
}
#[tauri::command]
async fn relink_library_file(app: tauri::AppHandle,core:State<'_,AppCore>,asset_id:String,file_id:String)->Result<Option<yingqu_core::library::ImportedVideo>,String> {
    let (tx,rx)=tokio::sync::oneshot::channel();
    app.dialog().file().set_title("重新关联视频").add_filter("视频文件", &["mp4","mov","mkv","webm"]).pick_file(move |file| {let _=tx.send(file);});
    let Some(file)=rx.await.map_err(|_|"IO_ERROR")? else {return Ok(None);};
    core.relink_local_video(asset_id,file_id,file.into_path().map_err(|_|"IO_ERROR")?).await.map(Some).map_err(error)
}
#[tauri::command(async)]
fn get_library_asset_transcript(core: State<AppCore>, asset_id: String, file_id: String) -> Result<Option<yingqu_core::desktop_core::transcription::Snapshot>,String> {
    core.file_transcript(&asset_id,&file_id).map_err(error)
}
#[tauri::command]
async fn start_library_asset_transcription(core: State<'_, AppCore>, asset_id: String, file_id: String, force: Option<bool>) -> Result<yingqu_core::desktop_core::transcription::Snapshot,String> {
    core.start_asset_transcription(&asset_id,&file_id,force.unwrap_or(false)).map_err(error)
}
#[tauri::command]
async fn cancel_library_asset_transcription(core: State<'_, AppCore>, file_id: String, operation_id: String) -> Result<(),String> {
    core.cancel_file_transcription(&file_id,&operation_id).await.map_err(error)
}
fn error(error: anyhow::Error) -> String {
    error
        .to_string()
        .split(':')
        .next()
        .unwrap_or("IO_ERROR")
        .into()
}
#[tauri::command]
fn library_hidden_records(core: State<AppCore>) -> Result<Vec<String>, String> {
    core.library_hidden_records().map_err(error)
}
#[tauri::command]
fn set_library_record_hidden(core: State<AppCore>, key: String, hidden: bool) -> Result<(), String> {
    core.set_library_record_hidden(&key, hidden).map_err(error)
}
#[tauri::command]
fn hide_asset_history(core: State<AppCore>, asset_id: String) -> Result<(), String> {
    yingqu_core::backup::lifecycle::hide_history(&core, &asset_id).map_err(error)
}
#[tauri::command]
async fn release_local_video(core: State<'_, AppCore>, asset_id: String) -> Result<(), String> {
    yingqu_core::backup::lifecycle::release(&core, &asset_id)
        .await
        .map_err(error)
}
#[tauri::command]
async fn delete_asset_and_backup(
    core: State<'_, AppCore>,
    space_id: String,
    asset_id: String,
) -> Result<String, String> {
    yingqu_core::backup::sync_delete::delete(&core, &space_id, &asset_id)
        .await
        .map_err(error)
}
#[tauri::command]
async fn ensure_local_video(core: State<'_, AppCore>, asset_id: String) -> Result<String, String> {
    core.ensure_local_video(&asset_id)
        .await
        .map(|p| p.to_string_lossy().into_owned())
        .map_err(error)
}
#[tauri::command]
fn cancel_asset_restore(core: State<AppCore>, asset_id: String) -> Result<(), String> {
    core.cancel_asset_restore(&asset_id).map_err(error)
}
#[tauri::command]
async fn prepare_asset_playback(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
    asset_id: String,
) -> Result<String, String> {
    let path = core.ensure_local_video(&asset_id).await.map_err(error)?;
    app.asset_protocol_scope()
        .allow_file(&path)
        .map_err(|_| "PLAYBACK_SOURCE_FAILED".to_string())?;
    Ok(path.to_string_lossy().into_owned())
}
#[tauri::command]
async fn play_asset(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
    asset_id: String,
) -> Result<(), String> {
    let path = core.ensure_local_video(&asset_id).await.map_err(error)?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|_| "PLAYBACK_OPEN_FAILED".into())
}
#[tauri::command]
async fn start_asset_transcription(
    core: State<'_, AppCore>,
    asset_id: String,
    force: Option<bool>,
) -> Result<yingqu_core::desktop_core::transcription::Snapshot, String> {
    core.ensure_local_video(&asset_id).await.map_err(error)?;
    core.start_transcription(&asset_id, force.unwrap_or(false))
        .map_err(error)
}
#[tauri::command]
fn copy_asset_transcript(
    app: tauri::AppHandle,
    core: State<AppCore>,
    asset_id: String,
) -> Result<(), String> {
    let value = core
        .asset_transcript(&asset_id)
        .map_err(error)?
        .ok_or("TRANSCRIPTION_NOT_FOUND")?;
    app.clipboard()
        .write_text(value.text)
        .map_err(|_| "CLIPBOARD_ERROR".into())
}
#[tauri::command]
async fn export_asset_transcript(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
    asset_id: String,
) -> Result<Option<String>, String> {
    let text = core
        .asset_transcript(&asset_id)
        .map_err(error)?
        .ok_or("TRANSCRIPTION_NOT_FOUND")?;
    let source = core
        .backup_asset(&asset_id)
        .map_err(error)?
        .and_then(|a| a.path);
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_title("导出视频文案")
        .set_file_name("video-transcript.txt")
        .add_filter("文本文件", &["txt"])
        .save_file(move |file| {
            let _ = tx.send(file);
        });
    let Some(file) = rx.await.map_err(|_| "IO_ERROR")? else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|_| "IO_ERROR")?;
    yingqu_core::desktop_core::transcription::export_legacy_text(&text.text, source.as_deref(), &path)
        .map_err(error)?;
    Ok(Some(path.to_string_lossy().into_owned()))
}
#[tauri::command]
async fn list_backup_assets(
    core: State<'_, AppCore>,
    space_id: String,
    verify_local: Option<bool>,
) -> Result<Vec<yingqu_core::backup::reconcile::DisplayEntry>, String> {
    let core = core.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        yingqu_core::backup::reconcile::list_for_display_cached(
            &core,
            &space_id,
            verify_local.unwrap_or(true),
        )
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(error)
}
#[tauri::command]
async fn refresh_backup_assets(
    core: State<'_, AppCore>,
    space_id: String,
) -> Result<yingqu_core::backup::reconcile::Refresh, String> {
    let provider = yingqu_core::backup::spaces::provider(&core, &space_id).map_err(error)?;
    let engine = yingqu_core::backup::sync_engine::SyncEngine::new(core.inner().clone(), provider);
    let imported = engine.refresh().await.map_err(error)?;
    Ok(yingqu_core::backup::reconcile::Refresh {
        imported,
        unchanged: 0,
        rejected: vec![],
    })
}
#[tauri::command]
async fn get_asset_transcript(
    core: State<'_, AppCore>,
    space_id: String,
    asset_id: String,
) -> Result<Option<yingqu_core::backup::model::AssetTranscript>, String> {
    if let Some(value) =
        yingqu_core::backup::sync_read::cached_transcript(&core, &space_id, &asset_id)
            .map_err(error)?
    {
        return Ok(Some(value));
    }
    let provider = yingqu_core::backup::spaces::provider(&core, &space_id).map_err(error)?;
    yingqu_core::backup::sync_read::transcript(&core, provider.as_ref(), &asset_id)
        .await
        .map_err(error)
}
#[tauri::command]
async fn get_asset_cover(
    core: State<'_, AppCore>,
    space_id: String,
    asset_id: String,
) -> Result<tauri::ipc::Response, String> {
    if let Some(body) =
        yingqu_core::backup::sync_read::cached_cover(&core, &space_id, &asset_id).map_err(error)?
    {
        return Ok(tauri::ipc::Response::new(body));
    }
    let provider = yingqu_core::backup::spaces::provider(&core, &space_id).map_err(error)?;
    yingqu_core::backup::sync_read::cover(&core, provider.as_ref(), &asset_id)
        .await
        .map(tauri::ipc::Response::new)
        .map_err(error)
}
#[tauri::command]
fn get_backup_settings(
    core: State<AppCore>,
) -> Result<Option<yingqu_core::backup::spaces::View>, String> {
    yingqu_core::backup::spaces::get(&core).map_err(error)
}
#[tauri::command]
async fn save_backup_settings(
    core: State<'_, AppCore>,
    config: yingqu_core::backup::spaces::Update,
) -> Result<yingqu_core::backup::spaces::View, String> {
    yingqu_core::backup::spaces::save(&core, config)
        .await
        .map_err(error)
}

#[tauri::command]
fn get_database_backup_status(
    core: State<AppCore>,
    space_id: String,
) -> Result<yingqu_core::backup::database::Status, String> {
    yingqu_core::backup::database::status(&core, &space_id).map_err(error)
}

#[tauri::command]
async fn set_database_backup_enabled(
    core: State<'_, AppCore>,
    space_id: String,
    enabled: bool,
    password: Option<String>,
    generated: bool,
) -> Result<yingqu_core::backup::database::Status, String> {
    yingqu_core::backup::database::set_enabled(
        &core,
        &space_id,
        enabled,
        password.map(zeroize::Zeroizing::new),
        generated,
    )
    .await
    .map_err(error)
}

#[tauri::command]
fn copy_database_backup_password(
    app: tauri::AppHandle,
    core: State<AppCore>,
    space_id: String,
) -> Result<(), String> {
    let password = yingqu_core::backup::database::generated_recovery_password(&core, &space_id)
        .map_err(error)?;
    app.clipboard()
        .write_text(password.as_str())
        .map_err(|_| "IO_ERROR".into())
}

#[tauri::command]
fn start_database_backup(
    core: State<AppCore>,
    space_id: String,
) -> Result<yingqu_core::backup::database::Status, String> {
    yingqu_core::backup::database::request_backup(&core, &space_id).map_err(error)
}

#[tauri::command]
fn cancel_database_backup(
    core: State<AppCore>,
    space_id: String,
) -> Result<yingqu_core::backup::database::Status, String> {
    yingqu_core::backup::database::cancel_backup(&core, &space_id).map_err(error)
}

#[tauri::command]
fn set_database_backup_interval(
    core: State<AppCore>,
    space_id: String,
    hours: u32,
) -> Result<yingqu_core::backup::database::Status, String> {
    yingqu_core::backup::database::set_interval(&core, &space_id, hours).map_err(error)
}

#[tauri::command]
fn copy_database_backup_link(
    app: tauri::AppHandle,
    core: State<AppCore>,
    space_id: String,
) -> Result<(), String> {
    let link = yingqu_core::backup::database::status(&core, &space_id)
        .map_err(error)?
        .last_message_link
        .ok_or("DATABASE_BACKUP_LINK_UNAVAILABLE")?;
    app.clipboard()
        .write_text(link)
        .map_err(|_| "IO_ERROR".into())
}

#[tauri::command]
async fn list_database_backups(
    core: State<'_, AppCore>,
    space_id: String,
    recovery_key: String,
) -> Result<Vec<yingqu_core::backup::database::Snapshot>, String> {
    yingqu_core::backup::database::list(&core, &space_id, zeroize::Zeroizing::new(recovery_key))
        .await
        .map_err(error)
}

#[tauri::command]
async fn inspect_telegram_database_backup(
    core: State<'_, AppCore>,
    binding: yingqu_core::backup::spaces::TelegramConfig,
    message_link: String,
    recovery_key: String,
) -> Result<yingqu_core::backup::database::Snapshot, String> {
    yingqu_core::backup::database::inspect_telegram_snapshot(
        &core,
        binding,
        &message_link,
        zeroize::Zeroizing::new(recovery_key),
    )
    .await
    .map_err(error)
}

#[tauri::command]
async fn restore_database_backup(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
    space_id: String,
    snapshot_id: String,
    recovery_key: String,
    telegram: Option<yingqu_core::backup::spaces::TelegramConfig>,
) -> Result<(), String> {
    yingqu_core::backup::database::stage_restore(
        &core,
        &space_id,
        &snapshot_id,
        zeroize::Zeroizing::new(recovery_key),
        telegram,
    )
    .await
    .map_err(error)?;
    request_exit(&app);
    Ok(())
}
#[tauri::command]
async fn test_backup_connection(
    core: State<'_, AppCore>,
    config: yingqu_core::backup::spaces::Update,
) -> Result<(), String> {
    yingqu_core::backup::spaces::test_draft(&core, config)
        .await
        .map_err(error)
}
#[tauri::command]
fn get_backup_credentials(
    core: State<AppCore>,
    space_id: String,
) -> Result<yingqu_core::backup::settings::Credentials, String> {
    yingqu_core::backup::settings::credentials(
        &core,
        &space_id,
        &yingqu_core::backup::settings::SystemVault,
    )
    .map_err(error)
}
#[tauri::command]
fn get_backup_delete_activity(
    core: State<AppCore>,
) -> Option<yingqu_core::desktop_core::DeleteActivity> {
    core.current_delete_activity()
}
#[tauri::command]
async fn list_backup_operations(
    core: State<'_, AppCore>,
    space_id: Option<String>,
) -> Result<Vec<yingqu_core::backup::scheduler::Operation>, String> {
    let core = core.inner().clone();
    tauri::async_runtime::spawn_blocking(move || {
        yingqu_core::backup::scheduler::operations_for_display(&core, space_id.as_deref())
    })
    .await
    .map_err(|e| e.to_string())?
    .map_err(error)
}
#[tauri::command]
fn retry_backup_operation(core: State<AppCore>, operation_id: String) -> Result<(), String> {
    yingqu_core::backup::scheduler::retry(&core, &operation_id).map_err(error)
}
#[tauri::command]
fn backup_operation_events(core: State<AppCore>, space_id: String, asset_id: String) -> Result<Vec<yingqu_core::backup::scheduler::OperationEvent>, String> {
    yingqu_core::backup::scheduler::operation_events(&core, &space_id, &asset_id).map_err(error)
}
#[tauri::command]
fn start_asset_backup(
    core: State<AppCore>,
    space_id: String,
    asset_id: String,
) -> Result<(), String> {
    yingqu_core::backup::sync_engine::request_upload(core.inner(), &space_id, &asset_id)
        .map_err(error)
}
#[tauri::command]
fn list_backup_spaces(
    core: State<AppCore>,
) -> Result<Vec<yingqu_core::backup::spaces::View>, String> {
    yingqu_core::backup::spaces::list(&core).map_err(error)
}
#[tauri::command]
fn get_backup_sync_enabled(core: State<AppCore>) -> Result<bool, String> {
    yingqu_core::backup::spaces::enabled(&core).map_err(error)
}
#[tauri::command]
async fn set_backup_sync_enabled(core: State<'_, AppCore>, enabled: bool) -> Result<bool, String> {
    yingqu_core::backup::spaces::set_enabled(core.inner(), enabled)
        .await
        .map_err(error)
}
#[tauri::command]
fn get_backup_space_usage(
    core: State<AppCore>,
    space_id: String,
) -> Result<yingqu_core::backup::spaces::Usage, String> {
    yingqu_core::backup::spaces::usage(&core, &space_id).map_err(error)
}
#[tauri::command]
async fn delete_backup_space(
    core: State<'_, AppCore>,
    space_id: String,
    confirmed: bool,
) -> Result<(), String> {
    yingqu_core::backup::spaces::remove(core.inner(), &space_id, confirmed)
        .await
        .map_err(error)
}
#[tauri::command]
fn rename_backup_space(
    core: State<AppCore>,
    space_id: String,
    display_name: String,
) -> Result<yingqu_core::backup::spaces::View, String> {
    yingqu_core::backup::spaces::rename(&core, &space_id, &display_name).map_err(error)
}
#[tauri::command]
async fn select_backup_space(
    core: State<'_, AppCore>,
    space_id: String,
) -> Result<yingqu_core::backup::spaces::View, String> {
    yingqu_core::backup::spaces::select(core.inner(), &space_id)
        .await
        .map_err(error)
}
#[tauri::command]
fn get_backup_local_data(
    core: State<AppCore>,
    space_id: String,
    asset_id: String,
) -> Result<yingqu_core::backup::conflicts::LocalData, String> {
    yingqu_core::backup::conflicts::local_data(&core, &space_id, &asset_id).map_err(error)
}
#[tauri::command]
async fn get_backup_conflict(
    core: State<'_, AppCore>,
    space_id: String,
    asset_id: String,
    conflict_id: String,
) -> Result<yingqu_core::backup::conflicts::VersionView, String> {
    let provider = yingqu_core::backup::spaces::provider(&core, &space_id).map_err(error)?;
    yingqu_core::backup::conflicts::detail(&core, provider.as_ref(), &asset_id, &conflict_id)
        .await
        .map_err(error)
}
#[tauri::command]
async fn resolve_backup_conflict(
    core: State<'_, AppCore>,
    space_id: String,
    asset_id: String,
    conflict_id: String,
    adopt: bool,
) -> Result<(), String> {
    let provider = yingqu_core::backup::spaces::provider(&core, &space_id).map_err(error)?;
    yingqu_core::backup::conflicts::resolve(
        core.inner(),
        provider.as_ref(),
        &asset_id,
        &conflict_id,
        adopt,
    )
    .await
    .map_err(error)
}
#[tauri::command]
async fn export_backup_local_data(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
    space_id: String,
    asset_id: String,
) -> Result<Option<String>, String> {
    let value =
        yingqu_core::backup::conflicts::export_data(&core, &space_id, &asset_id).map_err(error)?;
    let body = serde_json::to_vec_pretty(&value).map_err(|e| error(e.into()))?;
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_title("导出本机待处理数据")
        .set_file_name(format!("{asset_id}-local.json"))
        .add_filter("JSON", &["json"])
        .save_file(move |file| {
            let _ = tx.send(file);
        });
    let Some(file) = rx.await.map_err(|_| "IO_ERROR")? else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|_| "IO_ERROR")?;
    tokio::fs::write(&path, body)
        .await
        .map_err(|e| error(e.into()))?;
    Ok(Some(path.to_string_lossy().into_owned()))
}
#[tauri::command]
fn cancel_backup_operation(core: State<AppCore>, operation_id: String) -> Result<(), String> {
    yingqu_core::backup::scheduler::cancel(&core, &operation_id).map_err(error)
}
#[tauri::command]
async fn list_tasks(core: State<'_, AppCore>) -> Result<Vec<Task>, &'static str> {
    let core = core.inner().clone();
    tauri::async_runtime::spawn_blocking(move || core.list())
        .await
        .map_err(|_| "DATABASE_ERROR")
}
#[tauri::command]
fn list_video_transcripts(
    core: State<AppCore>,
) -> Result<Vec<yingqu_core::desktop_core::transcription::Snapshot>, String> {
    core.transcripts().map_err(error)
}
#[tauri::command]
fn get_video_transcript(
    core: State<AppCore>,
    task_id: String,
) -> Result<Option<yingqu_core::desktop_core::transcription::Snapshot>, String> {
    core.transcript(&task_id).map_err(error)
}
#[tauri::command]
async fn start_video_transcription(
    core: State<'_, AppCore>,
    task_id: String,
    force: Option<bool>,
) -> Result<yingqu_core::desktop_core::transcription::Snapshot, String> {
    core.start_transcription(&task_id, force.unwrap_or(false))
        .map_err(error)
}
#[tauri::command]
async fn cancel_video_transcription(
    core: State<'_, AppCore>,
    task_id: String,
    operation_id: String,
) -> Result<(), String> {
    core.cancel_transcription(&task_id, &operation_id)
        .await
        .map_err(error)
}
#[tauri::command]
fn copy_video_transcript(
    app: tauri::AppHandle,
    core: State<AppCore>,
    task_id: String,
) -> Result<(), String> {
    let result = core.transcript_text(&task_id).map_err(error)?;
    app.clipboard()
        .write_text(result.text)
        .map_err(|_| "CLIPBOARD_WRITE_FAILED".into())
}
#[tauri::command]
async fn export_video_transcript(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
    task_id: String,
) -> Result<Option<String>, String> {
    let result = core.transcript_text(&task_id).map_err(error)?;
    let directory = result
        .source
        .path
        .parent()
        .filter(|p| p.is_dir())
        .map(|p| p.to_path_buf())
        .unwrap_or(core.settings().download_directory);
    let filename = result
        .source
        .path
        .file_stem()
        .ok_or("IO_ERROR")?
        .to_string_lossy()
        .into_owned()
        + ".txt";
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_title("导出视频文案")
        .set_directory(directory)
        .set_file_name(filename)
        .add_filter("文本文件", &["txt"])
        .save_file(move |file| {
            let _ = tx.send(file);
        });
    let Some(file) = rx.await.map_err(|_| "IO_ERROR")? else {
        return Ok(None);
    };
    let path = file.into_path().map_err(|_| "IO_ERROR")?;
    yingqu_core::desktop_core::transcription::export_txt(&result, &path).map_err(error)?;
    Ok(Some(path.to_string_lossy().into_owned()))
}
#[tauri::command]
async fn get_settings(app: tauri::AppHandle) -> Result<Settings, &'static str> {
    app.state::<DesktopLifecycle>().wait_for_startup().await?;
    let core = app.state::<AppCore>().inner().clone();
    tauri::async_runtime::spawn_blocking(move || core.settings())
        .await
        .map_err(|_| "DATABASE_ERROR")
}
#[tauri::command]
async fn get_launch_at_startup(app: tauri::AppHandle) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        app.autolaunch().is_enabled().map_err(|error| {
            eprintln!("Unable to read autostart: {error}");
            "AUTOSTART_READ_FAILED".to_string()
        })
    })
    .await
    .map_err(|_| "AUTOSTART_READ_FAILED".to_string())?
}
#[tauri::command]
async fn set_launch_at_startup(app: tauri::AppHandle, enabled: bool) -> Result<bool, String> {
    tauri::async_runtime::spawn_blocking(move || {
        let manager = app.autolaunch();
        (if enabled {
            manager.enable()
        } else {
            manager.disable()
        })
        .map_err(|error| {
            eprintln!("Unable to change autostart: {error}");
            "AUTOSTART_SAVE_FAILED".to_string()
        })?;
        manager
            .is_enabled()
            .map_err(|_| "AUTOSTART_READ_FAILED".to_string())
    })
    .await
    .map_err(|_| "AUTOSTART_SAVE_FAILED".to_string())?
}
#[tauri::command]
fn set_general_preferences(
    app: tauri::AppHandle,
    core: State<AppCore>,
    downloads: State<Arc<UpdateDownloads>>,
    close_to_tray: Option<bool>,
    auto_update: Option<bool>,
    theme: Option<yingqu_core::settings::ThemePreference>,
) -> Result<Settings, String> {
    let settings = core
        .set_general_preferences(close_to_tray, auto_update, theme)
        .map_err(error)?;
    downloads.set_automatic(settings.general.auto_update);
    apply_native_theme(&app, settings.general.theme);
    Ok(settings)
}

fn apply_native_theme(app: &tauri::AppHandle, theme: yingqu_core::settings::ThemePreference) {
    use yingqu_core::settings::ThemePreference;
    app.set_theme(match theme {
        ThemePreference::System => None,
        ThemePreference::Light => Some(tauri::Theme::Light),
        ThemePreference::Dark => Some(tauri::Theme::Dark),
    });
}
#[tauri::command]
fn get_available_update(downloads: State<Arc<UpdateDownloads>>) -> Option<UpdateCheck> {
    downloads.available()
}
#[tauri::command]
fn read_clipboard_text(app: tauri::AppHandle) -> Result<String, String> {
    app.clipboard()
        .read_text()
        .map_err(|_| "CLIPBOARD_READ_FAILED".into())
}
fn clipboard_image(
    rgba: Vec<u8>,
    width: u32,
    height: u32,
) -> Result<tauri::image::Image<'static>, String> {
    if width == 0
        || height == 0
        || (width as usize)
            .checked_mul(height as usize)
            .and_then(|pixels| pixels.checked_mul(4))
            != Some(rgba.len())
    {
        return Err("INVALID_MEDIA_CONTENT".into());
    }
    Ok(tauri::image::Image::new_owned(rgba, width, height))
}

#[cfg(test)]
mod clipboard_image_tests {
    use super::clipboard_image;

    #[test]
    fn rgba_pixels_dimensions_and_transparency_are_preserved() {
        let pixels = vec![255, 0, 0, 255, 0, 100, 200, 128];
        let image = clipboard_image(pixels.clone(), 2, 1).unwrap();
        assert_eq!(image.width(), 2);
        assert_eq!(image.height(), 1);
        assert_eq!(image.rgba(), pixels);
    }

    #[test]
    fn invalid_dimensions_lengths_and_overflow_are_rejected() {
        for (pixels, width, height) in [
            (vec![], 0, 1),
            (vec![], 1, 0),
            (vec![0; 3], 1, 1),
            (vec![0; 5], 1, 1),
            (vec![], u32::MAX, u32::MAX),
        ] {
            assert_eq!(
                clipboard_image(pixels, width, height).unwrap_err(),
                "INVALID_MEDIA_CONTENT"
            );
        }
    }
}
#[tauri::command]
async fn copy_cover_image(
    app: tauri::AppHandle,
    rgba: Vec<u8>,
    width: u32,
    height: u32,
) -> Result<(), String> {
    let image = clipboard_image(rgba, width, height)?;
    app.clipboard()
        .write_image(&image)
        .map_err(|_| "CLIPBOARD_WRITE_FAILED".into())
}
#[tauri::command]
fn get_profile_cookie(core: State<AppCore>, platform: String) -> Result<String, String> {
    core.cookie(&platform).map_err(error)
}
#[tauri::command]
fn get_profile_proxy(core: State<AppCore>, platform: String) -> Result<Option<String>, String> {
    core.proxy(&platform).map_err(error)
}
#[tauri::command]
async fn get_task_cover(core: State<'_, AppCore>, task_id: String) -> Result<Vec<u8>, String> {
    let core = core.inner().clone();
    tauri::async_runtime::spawn_blocking(move || core.cover(&task_id).map_err(error))
        .await
        .map_err(|_| "IO_ERROR".to_string())?
}
#[tauri::command]
fn get_author_avatar(core: State<AppCore>, task_id: String) -> Result<Vec<u8>, String> {
    core.author_avatar(&task_id).map_err(error)
}
#[tauri::command]
async fn save_task_cover(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
    task_id: String,
) -> Result<bool, String> {
    let reader = core.inner().clone();
    let (filename, body) = tauri::async_runtime::spawn_blocking(move || {
        reader.export_cover(&task_id).map_err(error)
    })
    .await
    .map_err(|_| "IO_ERROR".to_string())??;
    let extension = filename.rsplit('.').next().unwrap();
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog()
        .file()
        .set_title("保存封面")
        .set_directory(core.settings().download_directory)
        .set_file_name(&filename)
        .add_filter("封面图片", &[extension])
        .save_file(move |file| {
            let _ = tx.send(file);
        });
    let Some(file) = rx.await.map_err(|_| "IO_ERROR")? else {
        return Ok(false);
    };
    let path = file.into_path().map_err(|_| "IO_ERROR")?;
    std::fs::write(path, body).map_err(|_| "IO_ERROR")?;
    Ok(true)
}
#[tauri::command]
async fn get_task_image(
    core: State<'_, AppCore>,
    task_id: String,
    index: usize,
) -> Result<Vec<u8>, String> {
    let core = core.inner().clone();
    tauri::async_runtime::spawn_blocking(move || core.image(&task_id, index).map_err(error))
        .await
        .map_err(|_| "IO_ERROR".to_string())?
}
#[tauri::command]
fn local_album_members(core: State<AppCore>, task_id: String) -> Result<Vec<usize>, String> {
    core.local_album_members(&task_id).map_err(error)
}
#[tauri::command]
async fn delete_album_image(core: State<'_, AppCore>, task_id: String, index: usize) -> Result<Vec<usize>, String> {
    core.delete_album_image(&task_id, index).await.map_err(error)
}
#[tauri::command]
async fn save_album_image(app: tauri::AppHandle, core: State<'_, AppCore>, task_id: String, index: usize) -> Result<bool, String> {
    let reader = core.inner().clone();
    let (filename, body) = tauri::async_runtime::spawn_blocking(move || {
        reader.export_album_image(&task_id, index).map_err(error)
    })
    .await
    .map_err(|_| "IO_ERROR".to_string())??;
    let extension = filename.rsplit('.').next().ok_or("INVALID_MEDIA_CONTENT")?;
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().set_title("图片另存为").set_file_name(&filename)
        .add_filter("图片", &[extension]).save_file(move |file| { let _ = tx.send(file); });
    let Some(file) = rx.await.map_err(|_| "IO_ERROR")? else { return Ok(false); };
    tokio::fs::write(file.into_path().map_err(|_| "IO_ERROR")?, body).await.map_err(|_| "IO_ERROR")?;
    Ok(true)
}
#[tauri::command]
async fn save_profile(core: State<'_, AppCore>, update: ProfileUpdate) -> Result<Settings, String> {
    core.save_profile_with_network(update).await.map_err(error)
}
#[tauri::command]
async fn set_max_downloads(core: State<'_, AppCore>, value: u8) -> Result<Settings, String> {
    core.set_max_downloads(value).map_err(error)
}
#[tauri::command]
fn set_filename_template(core: State<AppCore>, template: String) -> Result<Settings, String> {
    core.set_filename_template(template).map_err(error)
}
#[tauri::command]
fn preview_filename(template: String) -> Result<yingqu_core::naming::FilenamePreview, String> {
    yingqu_core::naming::preview(&template).map_err(error)
}
#[tauri::command]
async fn resolve_video(
    core: State<'_, AppCore>,
    input: String,
    resolver: Option<String>,
) -> Result<Task, String> {
    if input.trim().is_empty() || input.len() > 8192 {
        return Err("INVALID_INPUT".into());
    }
    if yingqu_core::clipboard_links::candidate(&input).is_none() {
        return Err("UNSUPPORTED_PLATFORM".into());
    }
    core.resolve_with_resolver(input, resolver.unwrap_or_else(|| "auto".into()))
        .map_err(error)
}
#[tauri::command]
async fn resolve_download_link(
    core: State<'_, AppCore>,
    input: String,
    resolver: Option<String>,
    output_preset: Option<yingqu_core::download_options::OutputPreset>,
    start_download: Option<bool>,
) -> Result<yingqu_core::desktop_core::douyin_author::DownloadLink, String> {
    let resolved = core
        .resolve_download_link(input, resolver.unwrap_or_else(|| "auto".into()))
        .await
        .map_err(error)?;
    match resolved {
        yingqu_core::desktop_core::douyin_author::DownloadLink::Work(task)
            if output_preset.is_some() || start_download == Some(true) =>
        {
            core.configure_download(
                &task.id,
                output_preset.unwrap_or(core.settings().output_preset),
                start_download.unwrap_or(false),
            )
            .map(|task| {
                yingqu_core::desktop_core::douyin_author::DownloadLink::Work(Box::new(task))
            })
            .map_err(error)
        }
        resolved => Ok(resolved),
    }
}
#[tauri::command]
fn set_download_preferences(
    core: State<AppCore>,
    preset: Option<yingqu_core::download_options::OutputPreset>,
    clipboard: Option<bool>,
) -> Result<Settings, String> {
    core.set_download_preferences(preset, clipboard)
        .map_err(error)
}
#[tauri::command]
fn read_clipboard_link(
    window: tauri::WebviewWindow,
    app: tauri::AppHandle,
) -> Result<serde_json::Value, String> {
    if window.label() != "main" {
        return Err("ACCESS_DENIED".into());
    }
    if !window.is_focused().unwrap_or(false) || !window.is_visible().unwrap_or(false) {
        return Ok(serde_json::json!({"available":false}));
    }
    let text = app.clipboard().read_text().map_err(|_| "IO_ERROR")?;
    Ok(
        serde_json::json!({"available":true,"candidate":yingqu_core::clipboard_links::candidate(&text)}),
    )
}
#[tauri::command]
async fn recover_author_scan(
    core: State<'_, AppCore>,
    scan_id: String,
    reset: bool,
) -> Result<yingqu_core::desktop_core::douyin_author::Scan, String> {
    core.recover_author_scan(&scan_id, reset).map_err(error)
}
#[tauri::command]
fn get_author_scan(
    core: State<AppCore>,
    scan_id: Option<String>,
) -> Result<Option<yingqu_core::desktop_core::douyin_author::Scan>, String> {
    match scan_id {
        Some(id) => core.author_scan(&id).map(Some),
        None => core.latest_author_scan(),
    }
    .map_err(error)
}
#[tauri::command]
async fn cancel_author_scan(
    core: State<'_, AppCore>,
    scan_id: String,
) -> Result<yingqu_core::desktop_core::douyin_author::Scan, String> {
    core.cancel_author_scan(&scan_id).await.map_err(error)
}
#[tauri::command]
fn discard_author_scan(core: State<AppCore>, scan_id: String) -> Result<(), String> {
    core.discard_author_scan(&scan_id).map_err(error)
}
#[tauri::command]
async fn confirm_author_scan(
    core: State<'_, AppCore>,
    scan_id: String,
    allow_partial: bool,
    mode: yingqu_core::desktop_core::douyin_author::DownloadMode,
    output_preset: Option<yingqu_core::download_options::OutputPreset>,
) -> Result<yingqu_core::desktop_core::douyin_author::Batch, String> {
    core.confirm_author_scan_output(
        &scan_id,
        allow_partial,
        mode,
        output_preset.unwrap_or_default(),
    )
    .map_err(error)
}
#[tauri::command]
async fn resume_author_batch(
    core: State<'_, AppCore>,
    scan_id: String,
) -> Result<yingqu_core::desktop_core::douyin_author::Scan, String> {
    core.resume_author_batch(&scan_id).map_err(error)
}
#[tauri::command]
fn choose_video_format(
    core: State<AppCore>,
    task_id: String,
    format_id: String,
) -> Result<Task, String> {
    core.choose_format(&task_id, &format_id).map_err(error)
}
#[tauri::command]
async fn start_download(
    core: State<'_, AppCore>,
    task_id: String,
    confirm_duplicate: Option<bool>,
    replace_task_id: Option<String>,
) -> Result<String, String> {
    core.submit_download(
        &task_id,
        confirm_duplicate.unwrap_or(false),
        replace_task_id.as_deref(),
    )
    .map_err(error)
}
#[tauri::command]
async fn retry_task(core: State<'_, AppCore>, task_id: String) -> Result<Task, String> {
    core.task_action(
        &task_id,
        yingqu_core::desktop_core::task_actions::Action::Retry,
    )
    .await
    .map_err(error)?
    .ok_or_else(|| "TASK_NOT_FOUND".to_owned())
}

#[tauri::command]
async fn remove_history(core: State<'_, AppCore>, task_id: String) -> Result<(), String> {
    core.task_action(
        &task_id,
        yingqu_core::desktop_core::task_actions::Action::Remove,
    )
    .await
    .map(|_| ())
    .map_err(error)
}

#[tauri::command]
fn clear_download_history(
    core: State<AppCore>,
    platform: Option<String>,
    status: yingqu_core::desktop_core::Status,
    task_ids: Vec<String>,
) -> Result<Vec<String>, String> {
    core.clear_history_selected(platform.as_deref(), status, &task_ids).map_err(error)
}
#[tauri::command]
async fn delete_local_file(core: State<'_, AppCore>, task_id: String) -> Result<(), String> {
    core.task_action(
        &task_id,
        yingqu_core::desktop_core::task_actions::Action::Delete,
    )
    .await
    .map(|_| ())
    .map_err(error)
}

#[tauri::command]
async fn cancel_task(core: State<'_, AppCore>, task_id: String) -> Result<(), String> {
    core.cancel(&task_id).await.map_err(error)
}
#[tauri::command]
async fn discard_download_task(core: State<'_, AppCore>, task_id: String) -> Result<Option<Task>, String> {
    core.discard_download_task(&task_id).await.map_err(error)
}
#[tauri::command]
async fn select_download_directory(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
) -> Result<Settings, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_folder(move |folder| {
        let _ = tx.send(folder);
    });
    if let Some(folder) = rx.await.map_err(|_| "IO_ERROR")? {
        core.set_directory(folder.into_path().map_err(|_| "IO_ERROR")?)
            .map_err(error)
    } else {
        Ok(core.settings())
    }
}
#[tauri::command]
fn reveal_download(
    app: tauri::AppHandle,
    core: State<AppCore>,
    task_id: String,
) -> Result<(), String> {
    let task = core
        .list()
        .into_iter()
        .find(|t| t.id == task_id && t.status == Status::Completed)
        .ok_or("TASK_NOT_FOUND")?;
    let path = task.path.filter(|p| p.exists()).ok_or("FILE_MISSING")?;
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|_| "IO_ERROR".into())
}
#[tauri::command]
fn reveal_asset(
    app: tauri::AppHandle,
    core: State<AppCore>,
    asset_id: String,
) -> Result<(), String> {
    let path = core.local_asset_path(&asset_id).map_err(error)?;
    app.opener()
        .reveal_item_in_dir(path)
        .map_err(|_| "IO_ERROR".into())
}
#[tauri::command]
fn prepare_video_playback(
    app: tauri::AppHandle,
    core: State<AppCore>,
    task_id: String,
    image_index: Option<usize>,
) -> Result<String, String> {
    let path = match image_index {
        Some(index) => core.album_video_path(&task_id, index),
        None => core.playback_path(&task_id),
    }
    .map_err(error)?;
    app.asset_protocol_scope()
        .allow_file(&path)
        .map_err(|_| "PLAYBACK_SOURCE_FAILED".to_string())?;
    Ok(path.to_string_lossy().into_owned())
}
#[tauri::command]
fn play_download(
    app: tauri::AppHandle,
    core: State<AppCore>,
    task_id: String,
) -> Result<(), String> {
    let path = core.playback_path(&task_id).map_err(error)?;
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|_| "PLAYBACK_OPEN_FAILED".into())
}
#[tauri::command]
fn open_project_page(
    app: tauri::AppHandle,
    page: String,
    release_tag: Option<String>,
) -> Result<(), String> {
    let url = match page.as_str() {
        "source" => "https://github.com/lifei6671/video-downloader",
        "issues" => "https://github.com/lifei6671/video-downloader/issues",
        "releases" => "https://github.com/lifei6671/video-downloader/releases",
        "license" => "https://github.com/lifei6671/video-downloader/blob/master/LICENSE",
        "credits" => "https://github.com/lifei6671/video-downloader/blob/master/vendor/UPSTREAM.md",
        "credit-ytdlp" => "https://github.com/yt-dlp/yt-dlp",
        "credit-dtk" => "https://github.com/Evil0ctal/Douyin_TikTok_Download_API",
        "credit-tauri" => "https://github.com/tauri-apps/tauri",
        "credit-react" => "https://github.com/react/react",
        "credit-shadcn" => "https://github.com/shadcn-ui/ui",
        "credit-lucide" => "https://github.com/lucide-icons/lucide",
        _ => return Err("INVALID_INPUT".into()),
    };
    let url = match release_tag {
        Some(tag) if page == "releases" => updates::release_url(&tag)?,
        Some(_) => return Err("INVALID_INPUT".into()),
        None => url.to_owned(),
    };
    app.opener()
        .open_url(url, None::<&str>)
        .map_err(|_| "OPEN_LINK_FAILED".into())
}
#[tauri::command]
async fn check_for_updates(
    downloads: State<'_, Arc<UpdateDownloads>>,
) -> Result<UpdateCheck, String> {
    downloads.check().await
}
#[tauri::command]
fn get_update_download(downloads: State<Arc<UpdateDownloads>>) -> Option<DownloadStatus> {
    downloads.status()
}
#[tauri::command]
async fn start_update_download(
    downloads: State<'_, Arc<UpdateDownloads>>,
    release_tag: String,
) -> Result<DownloadStatus, String> {
    downloads.inner().start(&release_tag)
}
#[tauri::command]
fn cancel_update_download(
    downloads: State<Arc<UpdateDownloads>>,
    download_id: String,
) -> Result<DownloadStatus, String> {
    downloads.cancel(&download_id)
}
#[tauri::command]
async fn open_update_installer(
    app: tauri::AppHandle,
    downloads: State<'_, Arc<UpdateDownloads>>,
    download_id: String,
) -> Result<(), String> {
    let path = downloads.installer_path(&download_id).await?;
    #[cfg(windows)]
    {
        if app
            .state::<DesktopLifecycle>()
            .exiting
            .load(Ordering::SeqCst)
        {
            return Err("UPDATE_DOWNLOAD_SHUTTING_DOWN".into());
        }
        launch_windows_installer(&path).map_err(|_| "UPDATE_INSTALLER_OPEN_FAILED")?;
        request_exit(&app);
        Ok(())
    }
    #[cfg(not(windows))]
    app.opener()
        .open_path(path.to_string_lossy(), None::<&str>)
        .map_err(|_| "UPDATE_INSTALLER_OPEN_FAILED".into())
}

#[cfg(windows)]
fn launch_windows_installer(path: &std::path::Path) -> std::io::Result<std::process::Child> {
    use std::{os::windows::process::CommandExt, process::Stdio};
    use windows_sys::Win32::System::Threading::{CREATE_NEW_PROCESS_GROUP, DETACHED_PROCESS};

    // The per-user NSIS installer is an executable, not a shell document. Avoid
    // ShellExecuteEx/COM on the async worker and let the installer outlive the app.
    std::process::Command::new(path)
        .creation_flags(CREATE_NEW_PROCESS_GROUP | DETACHED_PROCESS)
        .stdin(Stdio::null())
        .stdout(Stdio::null())
        .stderr(Stdio::null())
        .spawn()
}
#[tauri::command]
async fn check_runtime_dependencies(core: State<'_, AppCore>) -> Result<RuntimeStatus, String> {
    let result = core.dependencies(None, |_| {}).await.map_err(error)?;
    serde_json::from_value(result).map_err(|_| "ENGINE_PROTOCOL_ERROR".into())
}
#[tauri::command]
async fn select_runtime_directory(
    app: tauri::AppHandle,
    core: State<'_, AppCore>,
) -> Result<Option<String>, String> {
    let (tx, rx) = tokio::sync::oneshot::channel();
    app.dialog().file().pick_folder(move |folder| {
        let _ = tx.send(folder);
    });
    let Some(folder) = rx.await.map_err(|_| "IO_ERROR")? else {
        return Ok(None);
    };
    let root = folder.into_path().map_err(|_| "IO_ERROR")?;
    let directory = core
        .set_runtime_directory(&root, &app.config().identifier)
        .map_err(error)?;
    Ok(Some(directory.to_string_lossy().into_owned()))
}
#[tauri::command]
async fn install_runtime_dependency(
    core: State<'_, AppCore>,
    tool: String,
    variant: Option<String>,
    on_progress: tauri::ipc::Channel<serde_json::Value>,
) -> Result<RuntimeStatus, String> {
    let result = core
        .dependencies_variant(Some(tool), variant, move |value| {
            let _ = on_progress.send(value);
        })
        .await
        .map_err(error)?;
    serde_json::from_value(result).map_err(|_| "ENGINE_PROTOCOL_ERROR".into())
}
#[tauri::command]
fn cancel_runtime_dependency(core: State<AppCore>) -> Result<(), String> {
    core.cancel_dependency().map_err(error)
}
fn initialize_desktop(app: &tauri::AppHandle) -> anyhow::Result<(AppCore, Arc<UpdateDownloads>)> {
    let data = app.path().app_data_dir()?;
    // Preserve the existing database when adopting the new bundle identifier.
    let legacy = data.with_file_name("com.yingqu.desktop");
    if !data.exists() && legacy.join("yingqu.sqlite").is_file() {
        std::fs::rename(&legacy, &data)?;
    }
    std::fs::create_dir_all(&data)?;
    let update_handle = app.clone();
    let updates = UpdateDownloads::new(
        data.join("updates"),
        app.package_info().version.to_string(),
        move |status| {
            let _ = update_handle.emit("update_download", status);
        },
    );
    let downloads = app.path().download_dir()?.join("Yingqu");
    #[cfg(debug_assertions)]
    let engine_dir = std::path::Path::new(env!("CARGO_MANIFEST_DIR"))
        .parent()
        .unwrap()
        .join("python-engine/dist/video-engine");
    #[cfg(not(debug_assertions))]
    let engine_dir = app.path().resource_dir()?.join("video-engine");
    let engine = engine_dir.join(if cfg!(windows) {
        "video-engine.exe"
    } else {
        "video-engine"
    });
    let handle = app.clone();
    let core = Core::open(
        &data.join("yingqu.sqlite"),
        downloads,
        engine.to_string_lossy().into_owned(),
        vec![],
        move |event| match event {
            TaskEvent::DeleteActivity(activity) => {
                let _ = handle.emit("backup_delete_activity", activity);
            }
            TaskEvent::BackupAssetDeleted(operation) => {
                let _ = handle.emit("backup_asset_deleted", operation);
            }
            TaskEvent::Updated(task) => {
                let _ = handle.emit("task_updated", task);
            }
            TaskEvent::Removed(id) => {
                let _ = handle.emit("task_removed", id);
            }
            TaskEvent::RemovedFromSpace { id, space_id } => {
                let _ = handle.emit(
                    "task_removed",
                    serde_json::json!({ "id": id, "space_id": space_id }),
                );
            }
            TaskEvent::AssetTranscription(snapshot) => { let _ = handle.emit("asset_transcription_updated", snapshot); }
            TaskEvent::Keyframes(snapshot) => { let _ = handle.emit("library_keyframes_updated", snapshot); }
            TaskEvent::LibraryTransfer(snapshot) => { let _ = handle.emit("library_transfer_updated", snapshot); }
            TaskEvent::LibraryChanged(change) => { let _ = handle.emit("library_changed", change); }
            TaskEvent::Transcription(snapshot) => {
                let _ = handle.emit("transcription_updated", snapshot);
            }
        },
    )?;
    core.set_douyin_page_reader(douyin_page::reader(app.clone()));
    Ok((core, updates))
}

fn start_desktop(app: &tauri::AppHandle) {
    let lifecycle = app.state::<DesktopLifecycle>();
    if lifecycle.exiting.load(Ordering::SeqCst)
        || lifecycle.startup_started.swap(true, Ordering::SeqCst)
    {
        return;
    }
    let app = app.clone();
    tauri::async_runtime::spawn(async move {
        let worker = app.clone();
        let result = tauri::async_runtime::spawn_blocking(move || initialize_desktop(&worker))
            .await
            .map_err(anyhow::Error::from)
            .and_then(|opened| opened);
        let handle = app.clone();
        if let Err(error) = app.run_on_main_thread(move || {
            let lifecycle = handle.state::<DesktopLifecycle>();
            let status = match result {
                Ok((core, updates)) => {
                    apply_native_theme(&handle, core.settings().general.theme);
                    let focused = handle
                        .get_webview_window("main")
                        .is_some_and(|window| window.is_focused().unwrap_or(false));
                    core.set_backup_foreground(focused);
                    handle.manage(core.clone());
                    handle.manage(updates.clone());
                    if !lifecycle.exiting.load(Ordering::SeqCst) {
                        let update_handle = handle.clone();
                        let automatic = core.settings().general.auto_update;
                        tauri::async_runtime::spawn(async move {
                            updates.start_automatic(automatic, move |update| {
                                let _ = update_handle.emit("update_available", update);
                            });
                        });
                        let backup_core = core.clone();
                        tauri::async_runtime::spawn(async move {
                            backup_core.start_backup_service();
                        });
                        tauri::async_runtime::spawn(async move {
                            core.telegram_accounts.restore_saved().await;
                        });
                    }
                    Ok(())
                }
                Err(error) => {
                    eprintln!("Unable to initialize desktop: {error}");
                    Err("STARTUP_FAILED")
                }
            };
            lifecycle.startup.send_replace(Some(status));
        }) {
            eprintln!("Unable to complete desktop startup: {error}");
            app.state::<DesktopLifecycle>()
                .startup
                .send_replace(Some(Err("STARTUP_FAILED")));
        }
    });
}

fn show_main_window(app: &tauri::AppHandle) {
    let lifecycle = app.state::<DesktopLifecycle>();
    if !lifecycle.main_page_loaded.load(Ordering::SeqCst)
        || lifecycle.exiting.load(Ordering::SeqCst)
    {
        return;
    }
    if let Some(window) = app.get_webview_window("main") {
        if let Some(core) = app.try_state::<AppCore>() {
            core.set_backup_foreground(true);
        }
        if let Err(error) = window
            .show()
            .and_then(|_| window.unminimize())
            .and_then(|_| window.set_focus())
        {
            eprintln!("Unable to show main window: {error}");
        }
    }
}

fn request_exit(app: &tauri::AppHandle) {
    let lifecycle = app.state::<DesktopLifecycle>();
    if lifecycle.exiting.swap(true, Ordering::SeqCst) {
        return;
    }
    let startup_started = lifecycle.startup_started.load(Ordering::SeqCst);
    let handle = app.clone();
    tauri::async_runtime::spawn(async move {
        if startup_started {
            let _ = handle.state::<DesktopLifecycle>().wait_for_startup().await;
        }
        if let Some(updates) = handle.try_state::<Arc<UpdateDownloads>>() {
            updates.shutdown().await;
        }
        if let Some(core) = handle.try_state::<AppCore>() {
            core.shutdown().await;
        }
        handle.exit(0);
    });
}

fn main() {
    run(tauri::Builder::default(), context());
}

// Share one macro expansion with the isolated acceptance entry point. On macOS
// each expansion embeds an Info.plist symbol, so two expansions cannot link.
pub fn context() -> tauri::Context<tauri::Wry> {
    tauri::generate_context!()
}

pub(crate) fn run(builder: tauri::Builder<tauri::Wry>, context: tauri::Context<tauri::Wry>) {
    builder
        .manage(AtomicBool::new(false))
        .manage(DesktopLifecycle::default())
        .manage(platform_login::Login::default())
        .plugin(tauri_plugin_single_instance::init(|app, _args, _cwd| {
            show_main_window(app);
        }))
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_autostart::Builder::new().build())
        .plugin(tauri_plugin_clipboard_manager::init())
        .plugin(tauri_plugin_opener::init())
        .on_page_load(|webview, page| {
            if webview.label() != "main"
                || page.event() != PageLoadEvent::Finished
                || page.url().scheme() == "about"
            {
                return;
            }
            let app = webview.app_handle();
            let lifecycle = app.state::<DesktopLifecycle>();
            if !lifecycle.exiting.load(Ordering::SeqCst)
                && !lifecycle.main_page_loaded.swap(true, Ordering::SeqCst)
            {
                show_main_window(app);
            }
        })
        .setup(|app| {
            let show = MenuItem::with_id(app, "show", "显示窗口", true, None::<&str>)?;
            let quit = MenuItem::with_id(app, "quit", "退出映取", true, None::<&str>)?;
            let menu = Menu::with_items(app, &[&show, &quit])?;
            TrayIconBuilder::with_id("main-tray")
                .icon(
                    app.default_window_icon()
                        .expect("App icon is configured")
                        .clone(),
                )
                .tooltip("映取")
                .menu(&menu)
                .show_menu_on_left_click(cfg!(target_os = "macos"))
                .on_menu_event(|app, event| match event.id.as_ref() {
                    "show" => show_main_window(app),
                    "quit" => request_exit(app),
                    _ => {}
                })
                .on_tray_icon_event(|tray, event| {
                    // macOS opens the status menu; Windows restores the window directly.
                    if cfg!(target_os = "macos") {
                        return;
                    }
                    if let TrayIconEvent::Click {
                        button: MouseButton::Left,
                        button_state: MouseButtonState::Up,
                        ..
                    } = event
                    {
                        show_main_window(tray.app_handle());
                    }
                })
                .build(app)?;
            // Open/recover the database while WebView initializes, rather than
            // serializing both stages behind the first page-load event.
            start_desktop(app.handle());
            // Keep the window hidden until the lightweight startup page has loaded.
            let main = app
                .config()
                .app
                .windows
                .iter()
                .find(|window| window.label == "main")
                .ok_or_else(|| anyhow::anyhow!("Main window configuration missing"))?;
            let window = WebviewWindowBuilder::from_config(app.handle(), main)?;
            #[cfg(target_os = "windows")]
            let window = window
                .decorations(false)
                .initialization_script("window.__YINGQU_CUSTOM_TITLEBAR__ = true; window.__YINGQU_PLATFORM__ = 'windows';");
            #[cfg(target_os = "macos")]
            let window = window
                .title_bar_style(tauri::TitleBarStyle::Overlay)
                .hidden_title(true)
                // Wry's vertical inset controls the native titlebar container height.
                .traffic_light_position(tauri::LogicalPosition::new(14.0, 22.0))
                .initialization_script("window.__YINGQU_CUSTOM_TITLEBAR__ = true; window.__YINGQU_PLATFORM__ = 'macos';");
            window.build()?;
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            telegram_storage_status,
            telegram_storage_resume,
            telegram_storage_login_qr,
            telegram_storage_password,
            telegram_storage_cancel,
            telegram_storage_logout,
            telegram_storage_channels,
            ensure_local_video,
            cancel_asset_restore,
            prepare_asset_playback,
            play_asset,
            start_asset_transcription,
            copy_asset_transcript,
            hide_asset_history,
            library_hidden_records,
            set_library_record_hidden,
            release_local_video,
            delete_asset_and_backup,
            export_asset_transcript,
            list_backup_assets,
            refresh_backup_assets,
            get_asset_transcript,
            get_asset_cover,
            get_backup_settings,
            get_backup_credentials,
            save_backup_settings,
            get_database_backup_status,
            set_database_backup_enabled,
            copy_database_backup_password,
            start_database_backup,
            cancel_database_backup,
            set_database_backup_interval,
            copy_database_backup_link,
            list_database_backups,
            inspect_telegram_database_backup,
            restore_database_backup,
            test_backup_connection,
            get_backup_delete_activity,
            list_backup_operations,
            start_asset_backup,
            retry_backup_operation,
            backup_operation_events,
            cancel_backup_operation,
            list_backup_spaces,
            get_backup_sync_enabled,
            set_backup_sync_enabled,
            get_backup_space_usage,
            delete_backup_space,
            rename_backup_space,
            select_backup_space,
            get_backup_local_data,
            get_backup_conflict,
            resolve_backup_conflict,
            export_backup_local_data,
            get_mcp_connection,
            set_mcp_service_enabled,
            set_mcp_write_enabled,
            copy_mcp_connection_url,
            library_commands::search_library_assets,
            library_commands::get_workbench,
            library_transfer_commands::get_library_backup_info,
            library_transfer_commands::get_library_transfer,
            library_transfer_commands::start_library_backup,
            library_transfer_commands::start_library_restore,
            library_transfer_commands::cancel_library_transfer,
            library_transfer_commands::export_library_content,
            library_commands::record_library_visit,
            library_commands::get_library_asset,
            library_commands::archive_library_asset,
            library_commands::get_task_collection_states,
            library_commands::set_task_collected,
            library_commands::list_library_categories,
            library_commands::create_library_category,
            library_commands::update_library_category,
            library_commands::delete_library_category,
            library_commands::set_library_categories,
            library_commands::list_library_tags,
            library_commands::create_library_tag,
            library_commands::rename_library_tag,
            library_commands::delete_library_tag,
            library_commands::set_library_tags,
            library_commands::list_library_documents,
            library_commands::list_library_keyframes,
            library_commands::get_library_keyframe_image,
            library_commands::delete_library_keyframe,
            library_commands::get_library_keyframe_operation,
            library_commands::start_library_keyframes,
            library_commands::cancel_library_keyframes,
            library_commands::list_library_clips,
            library_commands::create_library_clip,
            library_commands::delete_library_clip,
            library_commands::prepare_library_clip,
            library_commands::get_library_document,
            library_commands::save_library_document,
            library_commands::list_library_ideas,
            library_commands::get_library_idea,
            library_commands::prepare_library_idea_reference,
            library_commands::create_library_idea,
            library_commands::edit_library_idea,
            library_commands::list_library_topics,
            library_commands::get_library_topic,
            library_commands::create_library_topic,
            library_commands::edit_library_topic,
            library_commands::add_library_topic_member,
            library_commands::remove_library_topic_member,
            library_commands::reorder_library_topic_members,
            library_commands::list_library_notes,
            library_commands::get_library_note,
            library_commands::create_library_note,
            library_commands::get_library_comparison_source,
            library_commands::create_library_comparison,
            library_commands::edit_library_comparison,
            library_commands::create_library_analysis,
            library_commands::edit_library_analysis,
            library_commands::edit_library_note,
            library_commands::get_library_cover,
            library_commands::prepare_library_playback,
            library_commands::reveal_library_file,
            library_commands::open_library_file,
            library_commands::export_library_document,
            import_library_video,
            cancel_library_import,
            relink_library_file,
            get_library_asset_transcript,
            start_library_asset_transcription,
            cancel_library_asset_transcription,
            list_video_transcripts,
            get_video_transcript,
            start_video_transcription,
            cancel_video_transcription,
            copy_video_transcript,
            export_video_transcript,
            list_tasks,
            get_settings,
            get_launch_at_startup,
            set_launch_at_startup,
            set_general_preferences,
            get_available_update,
            read_clipboard_text,
            read_clipboard_link,
            set_download_preferences,
            copy_cover_image,
            get_profile_cookie,
            platform_login::login_platform,
            platform_login::set_platform_auth,
            get_profile_proxy,
            get_task_cover,
            get_author_avatar,
            save_task_cover,
            get_task_image,
            local_album_members,
            delete_album_image,
            save_album_image,
            save_profile,
            set_max_downloads,
            set_filename_template,
            preview_filename,
            resolve_video,
            recover_author_scan,
            resolve_download_link,
            get_author_scan,
            cancel_author_scan,
            discard_author_scan,
            confirm_author_scan,
            resume_author_batch,
            start_download,
            choose_video_format,
            cancel_task,
            discard_download_task,
            retry_task,
            remove_history,
            clear_download_history,
            delete_local_file,
            select_download_directory,
            reveal_download,
            reveal_asset,
            prepare_video_playback,
            play_download,
            open_project_page,
            check_for_updates,
            get_update_download,
            start_update_download,
            cancel_update_download,
            open_update_installer,
            check_runtime_dependencies,
            select_runtime_directory,
            install_runtime_dependency,
            cancel_runtime_dependency
        ])
        .build(context)
        .expect("无法启动映取")
        .run(|app, event| match event {
            tauri::RunEvent::WindowEvent {
                label,
                event: tauri::WindowEvent::CloseRequested { api, .. },
                ..
            } if label == "main" => {
                api.prevent_close();
                if app
                    .try_state::<AppCore>()
                    .is_some_and(|core| !core.settings().general.close_to_tray)
                {
                    request_exit(app);
                    return;
                }
                if let Some(core) = app.try_state::<AppCore>() {
                    core.set_backup_foreground(false);
                }
                if let Some(window) = app.get_webview_window("main") {
                    if let Err(error) = window.hide() {
                        eprintln!("Unable to hide main window: {error}");
                    }
                }
            }
            tauri::RunEvent::WindowEvent {
                label,
                event: tauri::WindowEvent::Focused(focused),
                ..
            } if label == "main" => {
                if let Some(core) = app.try_state::<AppCore>() {
                    core.set_backup_foreground(focused);
                }
            }
            tauri::RunEvent::ExitRequested { api, code, .. } if code.is_none() => {
                api.prevent_exit();
                request_exit(app);
            }
            // Cocoa's native Quit / Cmd-Q emits Exit without ExitRequested.
            // Finish the same cleanup before the native termination returns.
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Exit if !app.state::<AtomicBool>().swap(true, Ordering::SeqCst) => {
                tauri::async_runtime::block_on(async {
                    app.state::<Arc<UpdateDownloads>>().shutdown().await;
                    app.state::<AppCore>().shutdown().await;
                });
            }
            #[cfg(target_os = "macos")]
            tauri::RunEvent::Reopen { .. } => show_main_window(app),
            _ => {}
        });
}

#[cfg(all(test, windows))]
mod update_installer_tests {
    use super::launch_windows_installer;
    use std::time::{Duration, Instant};

    #[test]
    fn launches_executable_in_literal_unicode_path_without_blocking_or_exiting_host() {
        let directory = tempfile::Builder::new()
            .prefix("更新 安装包 & (test)-")
            .tempdir()
            .unwrap();
        let path = directory.path().join("安装包 & (test).exe");
        let system_root = std::env::var_os("SystemRoot").unwrap();
        std::fs::copy(
            std::path::Path::new(&system_root).join("System32/cmd.exe"),
            &path,
        )
        .unwrap();

        // With null stdin, this benign executable exits without user interaction.
        // No shell should interpret the spaces or metacharacters in its path.
        let mut child = launch_windows_installer(&path).unwrap();
        let deadline = Instant::now() + Duration::from_secs(5);
        loop {
            if let Some(status) = child.try_wait().unwrap() {
                assert!(status.success(), "fixture failed: {status}");
                break;
            }
            if Instant::now() >= deadline {
                let _ = child.kill();
                let _ = child.wait();
                panic!("fixture did not exit after receiving EOF");
            }
            std::thread::sleep(Duration::from_millis(20));
        }
    }

    #[test]
    fn missing_or_invalid_executables_report_launch_failure() {
        let directory = tempfile::tempdir().unwrap();
        let path = directory.path().join("installer.exe");
        assert!(launch_windows_installer(&path).is_err());
        std::fs::write(&path, b"not a Windows executable").unwrap();
        assert!(launch_windows_installer(&path).is_err());
    }
}
