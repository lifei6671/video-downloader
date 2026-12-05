import { invoke, Channel, convertFileSrc } from '@tauri-apps/api/core';
import { listen } from '@tauri-apps/api/event';
export type Status = 'parsing' | 'ready' | 'queued' | 'downloading' | 'completed' | 'failed' | 'canceled';
export type Resolver = 'auto' | 'yt-dlp' | 'dtk' | 'grammers' | 'weixin';
export type ProjectPage = 'source' | 'issues' | 'releases' | 'license' | 'credits' | 'credit-ytdlp' | 'credit-dtk' | 'credit-tauri' | 'credit-react' | 'credit-shadcn' | 'credit-lucide';
export interface UpdateCheck { current_version: string; latest_version: string; release_tag: string; has_update: boolean; release_notes: string; published_at: string | null; installer: { name: string; size: number } | null }
export interface UpdateDownload { id: string; revision: number; release: UpdateCheck; phase: 'preparing' | 'downloading' | 'verifying' | 'canceling' | 'completed' | 'canceled' | 'failed'; downloaded_bytes: number; total_bytes: number | null; filename: string | null; error: string | null }
export type ModelVariant = 'cpu' | 'cuda';
export interface RuntimeTool { id: 'ffmpeg' | 'javascript' | 'fun-asr-nano'; available: boolean; provider: string | null; version: string | null; path: string | null; source: 'system' | 'managed' | null; can_install: boolean; download_bytes?: number | null; variants?: ModelVariant[]; variant_download_bytes?: Partial<Record<ModelVariant, number>>; variant_model_bytes?: Partial<Record<ModelVariant, number>> }
export interface VideoTranscript { asset_id?: string | null; file_id?: string | null; task_id: string; operation_id: string; sequence: number; state: 'running' | 'completed' | 'no_speech' | 'failed' | 'canceled' | 'interrupted'; phase: string | null; backend?: 'cpu' | 'cuda' | null; completed_segments?: number | null; total_segments?: number | null; error_code: string | null; updated_at: number; has_result: boolean; source_changed: boolean; result: {timing?: import('./lib/library-api').TranscriptTiming | null; text: string; source: {path: string; size: number; mtime_ns: string}; model_revision: string; model_name?: string | null; pipeline_revision: string; backend?: 'cpu' | 'cuda' | null; completed_at: number} | null }
export interface RuntimeStatus { platform: string; directory: string; tools: RuntimeTool[] }
export interface RuntimeProgress { tool: RuntimeTool['id']; phase: 'downloading' | 'verifying' | 'installing'; downloaded_bytes: number; total_bytes: number }
export interface ImageMeta { width?: number | null; height?: number | null; quality_source: 'original' | 'high_definition'; preview_filename?: string; filename?: string; bytes?: number; sha256?: string; video?: { filename: string; bytes: number; sha256: string } }
export interface VideoFormat { requires_merge?: boolean; format_id: string; container: string; codec?: string | null; audio_codec?: string | null; width?: number | null; height?: number | null; filesize?: number | null; filesize_approx?: number | null; fps?: number | null; tbr?: number | null }
export type AuthorDownloadMode = 'full' | 'incremental';
export interface AuthorBatch { queued: number; skipped: number }
export interface AuthorScan {
  id: string;
  author_id: string | null;
  author_name: string | null;
  status: 'scanning' | 'completed' | 'partial';
  pages: number;
  videos: number;
  albums: number;
  skipped: number;
  error: string | null;
  batch: AuthorBatch | null;
  pause_reason: string | null;
  remaining: number;
  completed: number;
  failed: number;
  pending_downloads: number;
  already_local: number;
  resume_page: number | null;
}
export interface AuthorLink {
  author_id: string;
  canonical_url: string;
  scan: AuthorScan | null;
}
export interface AuthorProfile {
  id?: string | null;
  nickname?: string | null;
  handle?: string | null;
  bio?: string | null;
  kind: 'user' | 'channel';
  avatar_cached?: boolean;
  follower_count?: number | null;
  following_count?: number | null;
  likes_count?: number | null;
  age?: number | null;
  region?: string | null;
  ip_location?: string | null;
  profile_updated_at?: number;
}
export interface Video { output_preset?:OutputPreset; output_container?:string; output_audio?:boolean; author_scan_id?: string; author_profile?: AuthorProfile; cookie_warning?: string; formats?: VideoFormat[]; selected_format_id?: string | null; platform: string; video_id: string; canonical_url: string; title?: string; description?: string; author?: string; published_at?: number | null; published_date?: string; cover_url?: string; duration_ms?: number; width?: number | null; height?: number | null; filesize?: number | null; filesize_approx?: number | null; kind?: 'video' | 'image_album'; resolver?: Resolver; images?: ImageMeta[]; music?: { title?: string | null; author?: string | null } }
export type ResolvePhase = 'checking_link' | 'checking_cache' | 'starting_engine' | 'loading_configuration' | 'resolving_link' | 'connecting_account' | 'fetching_metadata' | 'selecting_formats' | 'loading_preview' | 'loading_author' | 'finalizing' | 'cache_hit' | 'completed';
export interface ResolveProgress { phase: ResolvePhase; steps: ResolvePhase[] }
export type OutputPreset = 'mp4_best'|'mp4_1080'|'mp4_720'|'webm_best'|'mkv_best'|'original'|'mp3'|'aac'|'flac';
export interface DownloadLog { at:number; kind:string; detail?:string }
export interface ClipboardLink { url:string; platform:string }
export interface Task { local_removed_images?:number[]; source_url?:string|null; source_resolver?:Resolver|null; output_preset?:OutputPreset; history?:DownloadLog[]; processing?:boolean; resolve_progress?: ResolveProgress | null; insertion_id?: number; asset_id?: string | null; total_bytes_estimate?: number | null; telegram_link?: string | null; eta_seconds?: number | null; merging?: boolean; id: string; revision: number; status: Status; video: Video | null; bytes: number; total_bytes: number | null; speed_bps: number | null; error: string | null; path: string | null; created_at: number; download_requested_at?: number | null; completed_at: number | null; canceling: boolean; file_missing: boolean; queue_order: number | null; download_requested: boolean; duplicate_confirmed?: boolean; cover_path: string | null; cover_error: string | null; files: ImageMeta[]; completed_items: number | null; total_items: number | null; cache_hit: boolean; cached_at: number | null; cover_cached: boolean }
export type AccountAuth = 'login' | 'manual';
export interface BrowserIdentity { user_agent: string; client_hints: Record<string, string>; environment?: { platform: string; language: string; timezone: string; screen_width: number; screen_height: number; hardware_concurrency: number | null; device_memory: number | null } }
export interface Profile { http_chunk_size?: number | null; bypass_proxy?: boolean; platform: string; user_agent: string; proxy: string | null; cookie_configured: boolean; login_configured?: boolean; account_auth?: AccountAuth | null; login_device?: BrowserIdentity }
export type ThemePreference = 'system' | 'light' | 'dark';
export interface GeneralPreferences { close_to_tray: boolean; auto_update: boolean; theme: ThemePreference }
export interface Settings { general?: GeneralPreferences; output_preset?:OutputPreset; clipboard_monitor?:boolean; download_directory: string; filename_template: string; max_downloads: number; profiles: Profile[] }
export interface FilenamePreview { path: string; segments: { text: string; variable: string | null }[] }
export type TelegramPurpose = 'download' | 'backup';
export interface BackupUpdate { telegram?: { account_id: string; channel_id: string } | null; create_library: boolean; cleanup_deleted_records: boolean; deleted_record_retention_days: number; display_name?: string; provider_type: 's3' | 'telegram'; profile: 'r2' | 's3' | 'telegram'; endpoint: string; bucket: string; prefix: string; region: string; path_style: boolean; enabled: boolean; credentials?: { access_key_id: string; secret_access_key: string } }
export interface BackupSettings extends Omit<BackupUpdate, 'credentials' | 'create_library'> { telegram_channel_title?: string | null; can_delete_owned_media?: boolean; space_id: string; library_id: string; credentials_configured: boolean; connection_pending?: boolean; last_error: string | null }
export interface DatabaseBackupStatus {
  enabled: boolean;
  generated_password: boolean;
  queued: boolean;
  interval_hours: number;
  next_attempt_at: number | null;
  last_success_at: number | null;
  last_message_link: string | null;
  last_error: string | null;
  last_canceled: boolean;
  last_speed_bps: number | null;
  progress: {
    phase: 'preparing' | 'encrypting' | 'uploading' | 'confirming' | 'finishing' | 'canceling';
    uploaded_bytes: number;
    total_bytes: number | null;
    speed_bps: number | null;
  } | null;
}
export interface DatabaseBackupSnapshot {
  id: string;
  created_at: number;
  bytes: number;
}
export interface BackupConflict { image: number[] | null; id: string; field: string; value: string; device_id: string; can_adopt: boolean }
export interface BackupLocalData { title: string; transcript: string | null; pending: boolean; remote_deleted: boolean; conflicts: BackupConflict[] }
export interface DeleteActivity { operation_id: string; companion: string | null; step: string }
export interface BackupOperation { operation_id: string; space_id: string; asset_id: string | null; kind: string; state: string; phase: string; payload: { completed_bytes?: number; transfer_started?: boolean; local_cleanup_done?: boolean; archive_next?: string; cleanup_dependency?: string; cleanup_error?: string; cleanup_blocked?: boolean }; attempt: number; last_error: string | null; next_retry_at?: number | null; created_at?: number | null; queue_order?: number | null }
export interface BackupOperationEvent { id:number; operation_id:string; at:number; kind:string; state:string; phase:string; error:string|null; snapshot:boolean }
export interface BackupLocation { space_id: string; profile: 'r2' | 's3' | 'telegram'; display_name: string; channel_title: string | null }
export interface BackupAsset { in_current_space?: boolean; backup_locations?: BackupLocation[]; asset_id: string; task_id: string | null; metadata: Partial<Video> & { album_files?: ImageMeta[] }; original_filename: string; content_sha256: string | null; content_bytes: number; asset_state: 'active' | 'deleted'; path: string | null; local_state: string; space_id: string; remote_state: string; has_cover: boolean; has_transcript: boolean; remote_revision: number; remote_deleted: boolean; has_pending_local_changes: boolean; conflict_count: number }
export interface AssetTranscript { asset_id: string; content_sha256: string | null; text: string; model_revision: string; model_name: string | null; pipeline_revision: string; completed_at: number }
export interface TelegramStorageStatus { configured: boolean; operation_id: string | null; phase: 'disconnected' | 'signed_out' | 'connecting' | 'qr' | 'password' | 'ready'; account: { id: string; name: string } | null; last_error: string | null; qr: boolean[][] | null; qr_expires_at: number | null }
export interface TelegramStorageChannel { id: string; title: string; can_post: boolean; can_delete: boolean }
export const api = {
  backupOperationEvents: (spaceId:string,assetId:string)=>invoke<BackupOperationEvent[]>('backup_operation_events',{spaceId,assetId}),
  libraryHidden: () => invoke<string[]>('library_hidden_records'),
  setLibraryHidden: (key: string, hidden: boolean) => invoke<void>('set_library_record_hidden', { key, hidden }),
  telegramStorageStatus: (purpose: TelegramPurpose = 'backup') => invoke<TelegramStorageStatus>('telegram_storage_status', { purpose }),
  telegramStorageResume: (purpose: TelegramPurpose = 'backup') => invoke<TelegramStorageStatus>('telegram_storage_resume', { purpose }),
  telegramStorageLoginQr: (purpose: TelegramPurpose = 'backup', otherAccount = false) => invoke<TelegramStorageStatus>('telegram_storage_login_qr', { purpose, otherAccount }),
  telegramStoragePassword: (operationId: string, password: string, purpose: TelegramPurpose = 'backup') => invoke<TelegramStorageStatus>('telegram_storage_password', { operationId, password, purpose }),
  telegramStorageCancel: (operationId: string, purpose: TelegramPurpose = 'backup') => invoke<TelegramStorageStatus>('telegram_storage_cancel', { operationId, purpose }),
  telegramStorageLogout: (operationId: string, purpose: TelegramPurpose = 'backup') => invoke<TelegramStorageStatus>('telegram_storage_logout', { operationId, purpose }),
  telegramStorageChannels: (operationId: string, purpose: TelegramPurpose = 'backup') => invoke<TelegramStorageChannel[]>('telegram_storage_channels', { operationId, purpose }),
  hideAsset: (assetId: string) => invoke<void>('hide_asset_history', { assetId }),
  releaseAsset: (assetId: string) => invoke<void>('release_local_video', { assetId }),
  deleteAsset: (spaceId: string, assetId: string) => invoke<string>('delete_asset_and_backup', { spaceId, assetId }),
  onBackupAssetDeleted: (callback: (operation: string) => void) =>
    listen<string>('backup_asset_deleted', event => callback(event.payload)),
  ensureAsset: (assetId: string) => invoke<string>('ensure_local_video', { assetId }),
  cancelAssetRestore: (assetId: string) => invoke<void>('cancel_asset_restore', { assetId }),
  assetPlaybackSource: async (assetId: string) => { const path = await invoke<string>('prepare_asset_playback', { assetId }); return { path, source: convertFileSrc(path) }; },
  playAsset: (assetId: string) => invoke<void>('play_asset', { assetId }),
  startAssetTranscription: (assetId: string, force = false) => invoke<VideoTranscript>('start_asset_transcription', { assetId, force }),
  copyAssetTranscript: (assetId: string) => invoke<void>('copy_asset_transcript', { assetId }),
  exportAssetTranscript: (assetId: string) => invoke<string | null>('export_asset_transcript', { assetId }),
  backupAssets: (spaceId: string, verifyLocal = true) => invoke<BackupAsset[]>('list_backup_assets', { spaceId, verifyLocal }),
  refreshBackupAssets: (spaceId: string) => invoke<{ imported: number; unchanged: number; rejected: string[] }>('refresh_backup_assets', { spaceId }),
  assetTranscript: (spaceId: string, assetId: string) => invoke<AssetTranscript | null>('get_asset_transcript', { spaceId, assetId }),
  assetCover: (spaceId: string, assetId: string) => invoke<ArrayBuffer>('get_asset_cover', { spaceId, assetId }),
  backupSpaces: () => invoke<BackupSettings[]>('list_backup_spaces'),
  backupSyncEnabled: () => invoke<boolean>('get_backup_sync_enabled'),
  setBackupSyncEnabled: (enabled: boolean) => invoke<boolean>('set_backup_sync_enabled', { enabled }),
  backupSpaceUsage: (spaceId: string) => invoke<{ assets: number; operations: number }>('get_backup_space_usage', { spaceId }),
  deleteBackupSpace: (spaceId: string, confirmed = false) => invoke<void>('delete_backup_space', { spaceId, confirmed }),
  renameBackupSpace: (spaceId: string, displayName: string) => invoke<BackupSettings>('rename_backup_space', { spaceId, displayName }),
  selectBackupSpace: (spaceId: string) => invoke<BackupSettings>('select_backup_space', { spaceId }),
  backupLocalData: (spaceId: string, assetId: string) => invoke<BackupLocalData>('get_backup_local_data', { spaceId, assetId }),
  backupConflict: (spaceId: string, assetId: string, conflictId: string) => invoke<BackupConflict>('get_backup_conflict', { spaceId, assetId, conflictId }),
  resolveBackupConflict: (spaceId: string, assetId: string, conflictId: string, adopt: boolean) => invoke<void>('resolve_backup_conflict', { spaceId, assetId, conflictId, adopt }),
  exportBackupLocalData: (spaceId: string, assetId: string) => invoke<string | null>('export_backup_local_data', { spaceId, assetId }),
  backupSettings: () => invoke<BackupSettings | null>('get_backup_settings'),
  saveBackupSettings: (config: BackupUpdate, activate: boolean) => invoke<BackupSettings>('save_backup_settings', { config: { ...config, activate } }),
  databaseBackupStatus: (spaceId: string) => invoke<DatabaseBackupStatus>('get_database_backup_status', { spaceId }),
  setDatabaseBackupEnabled: (spaceId: string, enabled: boolean, password?: string, generated = false) => invoke<DatabaseBackupStatus>('set_database_backup_enabled', { spaceId, enabled, password, generated }),
  setDatabaseBackupInterval: (spaceId: string, hours: number) => invoke<DatabaseBackupStatus>('set_database_backup_interval', { spaceId, hours }),
  copyDatabaseBackupPassword: (spaceId: string) => invoke<void>('copy_database_backup_password', { spaceId }),
  copyDatabaseBackupLink: (spaceId: string) => invoke<void>('copy_database_backup_link', { spaceId }),
  startDatabaseBackup: (spaceId: string) => invoke<DatabaseBackupStatus>('start_database_backup', { spaceId }),
  cancelDatabaseBackup: (spaceId: string) => invoke<DatabaseBackupStatus>('cancel_database_backup', { spaceId }),
  listDatabaseBackups: (spaceId: string, recoveryKey: string) => invoke<DatabaseBackupSnapshot[]>('list_database_backups', { spaceId, recoveryKey }),
  inspectTelegramDatabaseBackup: (binding: NonNullable<BackupSettings['telegram']>, messageLink: string, recoveryKey: string) => invoke<DatabaseBackupSnapshot>('inspect_telegram_database_backup', { binding, messageLink, recoveryKey }),
  restoreDatabaseBackup: (spaceId: string | null, snapshotId: string, recoveryKey: string, telegram?: NonNullable<BackupSettings['telegram']>) => invoke<void>('restore_database_backup', { spaceId: spaceId ?? '', snapshotId, recoveryKey, telegram }),
  backupCredentials: (spaceId: string) => invoke<{ access_key_id: string; secret_access_key: string }>('get_backup_credentials', { spaceId }),
  testBackupConnection: (config: BackupUpdate) => invoke<void>('test_backup_connection', { config: { ...config, activate: false } }),
  deleteActivity: () => invoke<DeleteActivity | null>('get_backup_delete_activity'),
  onDeleteActivity: (update: (value: DeleteActivity | null) => void) =>
    listen<DeleteActivity | null>('backup_delete_activity', event => update(event.payload)),
  backupOperations: (spaceId: string) => invoke<BackupOperation[]>('list_backup_operations', { spaceId }),
  retryBackup: (operationId: string) => invoke<void>('retry_backup_operation', { operationId }),
  startAssetBackup: (spaceId: string, assetId: string) => invoke<void>('start_asset_backup', { spaceId, assetId }),
  cancelBackup: (operationId: string) => invoke<void>('cancel_backup_operation', { operationId }),
  importLibraryVideo: () => invoke<{asset_id: string; file_id: string; already_present: boolean} | null>('import_library_video'),
  cancelLibraryImport: () => invoke<void>('cancel_library_import'),
  relinkLibraryFile: (assetId: string, fileId: string) => invoke<{asset_id: string; file_id: string; already_present: boolean} | null>('relink_library_file', {assetId, fileId}),
  libraryAssetTranscript: (assetId: string, fileId: string) => invoke<VideoTranscript | null>('get_library_asset_transcript', {assetId, fileId}),
  startLibraryAssetTranscription: (assetId: string, fileId: string, force = false) => invoke<VideoTranscript>('start_library_asset_transcription', {assetId, fileId, force}),
  cancelLibraryAssetTranscription: (fileId: string, operationId: string) => invoke<void>('cancel_library_asset_transcription', {fileId, operationId}),
  subscribeAssetTranscripts: (callback: (snapshot: VideoTranscript) => void) => listen<VideoTranscript>('asset_transcription_updated', event => callback(event.payload)),
  transcripts: () => invoke<VideoTranscript[]>('list_video_transcripts'),
  transcript: (taskId: string) => invoke<VideoTranscript | null>('get_video_transcript', {taskId}),
  startTranscription: (taskId: string, force = false) => invoke<VideoTranscript>('start_video_transcription', {taskId, force}),
  cancelTranscription: (taskId: string, operationId: string) => invoke<void>('cancel_video_transcription', {taskId, operationId}),
  copyTranscript: (taskId: string) => invoke<void>('copy_video_transcript', {taskId}),
  exportTranscript: (taskId: string) => invoke<string | null>('export_video_transcript', {taskId}),
  subscribeTranscripts: (callback: (snapshot: VideoTranscript) => void) => listen<VideoTranscript>('transcription_updated', event => callback(event.payload)),
  proxy: (platform: string) => invoke<string | null>('get_profile_proxy', { platform }),
  clipboardLink: () => invoke<{available:boolean;candidate?:ClipboardLink|null}>('read_clipboard_link'),
  downloadPreferences: (preset?:OutputPreset,clipboard?:boolean) => invoke<Settings>('set_download_preferences',{preset,clipboard}),
  readClipboardText: () => invoke<string>('read_clipboard_text'),
  openProjectPage: (page: ProjectPage, releaseTag?: string) => invoke<void>('open_project_page', { page, releaseTag }),
  openReleaseNoteLink: (url: string) => invoke<void>('plugin:opener|open_url', { url }),
  openSourceLink: (url: string) => invoke<void>('plugin:opener|open_url', { url }),
  loginPlatform: (platform: string) => invoke<Settings | null>('login_platform', { platform }),
  setPlatformAuth: (platform: string, mode: AccountAuth, cookie?: string) => invoke<Settings>('set_platform_auth', { platform, mode, cookie }),
  openYoutubeLogin: () => invoke<void>('plugin:opener|open_url', { url: 'https://www.youtube.com/signin' }),
  checkForUpdates: () => invoke<UpdateCheck>('check_for_updates'),
  availableUpdate: () => invoke<UpdateCheck | null>('get_available_update'),
  subscribeAvailableUpdate: (callback: (update: UpdateCheck) => void) => listen<UpdateCheck>('update_available', event => callback(event.payload)),
  launchAtStartup: () => invoke<boolean>('get_launch_at_startup'),
  setLaunchAtStartup: (enabled: boolean) => invoke<boolean>('set_launch_at_startup', { enabled }),
  generalPreferences: (preferences: Partial<GeneralPreferences>) => invoke<Settings>('set_general_preferences', { closeToTray: preferences.close_to_tray, autoUpdate: preferences.auto_update, theme: preferences.theme }),
  updateDownload: () => invoke<UpdateDownload | null>('get_update_download'),
  startUpdateDownload: (releaseTag: string) => invoke<UpdateDownload>('start_update_download', { releaseTag }),
  cancelUpdateDownload: (downloadId: string) => invoke<UpdateDownload>('cancel_update_download', { downloadId }),
  openUpdateInstaller: (downloadId: string) => invoke<void>('open_update_installer', { downloadId }),
  subscribeUpdateDownload: (callback: (status: UpdateDownload) => void) => listen<UpdateDownload>('update_download', event => callback(event.payload)),
  checkRuntimeDependencies: () => invoke<RuntimeStatus>('check_runtime_dependencies'),
  selectRuntimeDirectory: () => invoke<string | null>('select_runtime_directory'),
  installRuntimeDependency: (tool: RuntimeTool['id'], progress: (value: RuntimeProgress) => void, variant?: ModelVariant) => {
    const onProgress = new Channel<RuntimeProgress>();
    onProgress.onmessage = progress;
    return invoke<RuntimeStatus>('install_runtime_dependency', { tool, variant, onProgress });
  },
  cancelRuntimeDependency: () => invoke<void>('cancel_runtime_dependency'),
  cookie: (platform: string) => invoke<string>('get_profile_cookie', { platform }),
  image: (taskId: string, index: number) => invoke<number[]>('get_task_image', { taskId, index }),
  authorAvatar: (taskId: string) => invoke<number[]>('get_author_avatar', { taskId }),
  cover: (taskId: string) => invoke<number[]>('get_task_cover', { taskId }),
  saveCover: (taskId: string) => invoke<boolean>('save_task_cover', { taskId }),
  copyCover: (image: ImageData) => invoke<void>('copy_cover_image', { rgba: Array.from(image.data), width: image.width, height: image.height }),
  tasks: () => invoke<Task[]>('list_tasks'),
  settings: () => invoke<Settings>('get_settings'),
  resolve: (input: string, resolver: Resolver = 'auto', outputPreset?:OutputPreset, startDownload = false) => invoke<Task | AuthorLink>('resolve_download_link', { input, resolver, outputPreset, startDownload }),
  recoverAuthorScan: (scanId: string, reset: boolean) =>
    invoke<AuthorScan>('recover_author_scan', { scanId, reset }),
  authorScan: (scanId?: string) => invoke<AuthorScan | null>('get_author_scan', { scanId }),
  cancelAuthorScan: (scanId: string) => invoke<AuthorScan>('cancel_author_scan', { scanId }),
  discardAuthorScan: (scanId: string) => invoke<void>('discard_author_scan', { scanId }),
  confirmAuthorScan: (scanId: string, allowPartial: boolean, mode: AuthorDownloadMode, outputPreset?:OutputPreset) =>
    invoke<AuthorBatch>('confirm_author_scan', { scanId, allowPartial, mode, outputPreset }),
  resumeAuthorBatch: (scanId: string) => invoke<AuthorScan>('resume_author_batch', { scanId }),
  chooseFormat: (taskId: string, formatId: string) => invoke<Task>('choose_video_format', { taskId, formatId }),
  download: (taskId: string, confirmDuplicate = false, replaceTaskId?: string) => invoke<string>('start_download', { taskId, confirmDuplicate, replaceTaskId }),
  cancel: (taskId: string) => invoke<void>('cancel_task', { taskId }),
  discard: (taskId: string) => invoke<Task | null>('discard_download_task', { taskId }),
  albumMembers: (taskId: string) => invoke<number[]>('local_album_members', { taskId }),
  deleteAlbumImage: (taskId: string, index: number) => invoke<number[]>('delete_album_image', { taskId, index }),
  saveAlbumImage: (taskId: string, index: number) => invoke<boolean>('save_album_image', { taskId, index }),
  retry: (taskId: string) => invoke<Task>('retry_task', { taskId }),
  remove: (taskId: string) => invoke<void>('remove_history', { taskId }),
  clearHistory: (taskIds: string[], status: 'completed' | 'failed' | 'canceled', platform: string | null = null) => invoke<string[]>('clear_download_history', { taskIds, status, platform }),
  deleteFile: (taskId: string) => invoke<void>('delete_local_file', { taskId }),
  concurrency: (value: number) => invoke<Settings>('set_max_downloads', { value }),
  filenameTemplate: (template: string) => invoke<Settings>('set_filename_template', { template }),
  previewFilename: (template: string) => invoke<FilenamePreview>('preview_filename', { template }),
  directory: () => invoke<Settings>('select_download_directory'),
  reveal: (taskId: string) => invoke<void>('reveal_download', { taskId }),
  revealAsset: (assetId: string) => invoke<void>('reveal_asset', { assetId }),
  play: (taskId: string) => invoke<void>('play_download', { taskId }),
  playbackSource: async (taskId: string) => convertFileSrc(await invoke<string>('prepare_video_playback', { taskId })),
  albumVideoSource: async (taskId: string, imageIndex: number) => convertFileSrc(await invoke<string>('prepare_video_playback', { taskId, imageIndex })),
  save: (update: { http_chunk_size?: number | null; bypass_proxy?: boolean; platform: string; user_agent: string; cookie: string | null; proxy: string | null }) => invoke<Settings>('save_profile', { update }),
  subscribe: async (callback: (task: Task) => void, removed: (id: string, spaceId?: string) => void) => {
    const stopUpdates = await listen<Task>('task_updated', event => callback(event.payload));
    try {
      const stopRemovals = await listen<string | { id: string; space_id: string }>('task_removed', event => {
        const payload = event.payload;
        if (typeof payload === 'string') removed(payload);
        else removed(payload.id, payload.space_id);
      });
      return () => { stopUpdates(); stopRemovals(); };
    } catch (error) { stopUpdates(); throw error; }
  },
};
export function compareTaskInsertion(a: Task, b: Task): number {
  return (b.insertion_id ?? 0) - (a.insertion_id ?? 0) || b.created_at - a.created_at;
}

function storedAuthorKey(video: Video | null) {
  const profile = video?.author_profile;
  return video && profile?.id && profile.profile_updated_at != null ? `${video.platform}:${profile.id}` : null;
}

export function mergeTasks(current: Task[], incoming: Task[], removed: ReadonlySet<string>): Task[] {
  const map = new Map(current.filter(t => !removed.has(t.id)).map(t => [t.id, t]));
  const authors = new Map<string, AuthorProfile>();
  const rememberAuthor = (task: Task, newerRevision = false) => {
    const key = storedAuthorKey(task.video);
    const profile = task.video?.author_profile;
    if (!key || !profile || profile.profile_updated_at == null) return;
    const previous = authors.get(key)?.profile_updated_at;
    if (previous == null || profile.profile_updated_at > previous
      || (profile.profile_updated_at === previous && newerRevision)) authors.set(key, profile);
  };
  for (const task of map.values()) rememberAuthor(task);
  for (const task of incoming) {
    if (removed.has(task.id)) continue;
    const existing = map.get(task.id);
    if (!existing || existing.revision <= task.revision) {
      map.set(task.id, task);
      // Equal-revision list snapshots can arrive after an event in the same second.
      rememberAuthor(task, existing != null && existing.revision < task.revision);
    }
  }
  // A single task event carries the shared profile for every work by that author.
  return Array.from(map.values(), task => {
    const key = storedAuthorKey(task.video);
    const profile = key ? authors.get(key) : undefined;
    return task.video && profile && profile !== task.video.author_profile
      ? { ...task, video: { ...task.video, author_profile: profile } }
      : task;
  }).sort(compareTaskInsertion);
}
const errors: Record<string, string> = {
  TELEGRAM_APP_NOT_CONFIGURED: '此构建尚未配置 Telegram 应用身份',
  TELEGRAM_RELOGIN_REQUIRED: '登录已失效，请重新扫码',
  TELEGRAM_QR_INVALID: '无法生成登录二维码，请重新扫码',
  TELEGRAM_QR_TIMEOUT: '扫码登录等待超过 5 分钟，连接已停止，请重新扫码',
  TELEGRAM_APP_INVALID: 'Telegram 应用身份无效，请检查构建配置',
  TELEGRAM_SESSION_STORAGE: '无法读写系统凭据中的 Telegram 会话，请检查凭据库权限后重试',
  TELEGRAM_SESSION_INVALID: 'Telegram 会话不完整，请检查系统凭据库',
  TELEGRAM_INVALID_PHONE: '请输入带国家代码的有效手机号',
  TELEGRAM_INVALID_CODE: '验证码无效，请重新输入',
  TELEGRAM_CODE_EXPIRED: '验证码已过期，请取消连接后重新发送',
  TELEGRAM_INVALID_PASSWORD: '两步验证密码错误，请重新输入',
  TELEGRAM_SIGN_UP_REQUIRED: '请先使用 Telegram 官方客户端注册账号',
  TELEGRAM_AUTH_REQUIRED: '请在系统设置 → 平台账号 → Telegram 中恢复登录或重新扫码',
  TELEGRAM_ACCOUNT_MISMATCH: '登录账号与已保存会话不符，请退出后重试',
  TELEGRAM_CHANNEL_FORBIDDEN: '无法访问频道，请检查频道成员与管理权限',
  TELEGRAM_CONNECTION_ERROR: 'Telegram 连接失败，请检查网络后重试',
  TELEGRAM_RPC_ERROR: 'Telegram 拒绝了本次请求，请稍后重试',
  TELEGRAM_TIMEOUT: 'Telegram 请求超时，连接已停止，请重试',
  TELEGRAM_CANCELED: 'Telegram 连接已取消',
  TELEGRAM_STALE_OPERATION: '此登录操作已结束，请刷新账号状态',
  TELEGRAM_INVALID_PHASE: '登录阶段已变化，请重新连接',
  TELEGRAM_NOT_CONNECTED: '请先连接 Telegram 存储账号',
  TELEGRAM_BUSY: 'Telegram 正在处理请求，请稍后重试',
  TELEGRAM_CLOSED: '应用正在退出，Telegram 连接已停止',
  TELEGRAM_INDEX_INVALID: 'Telegram 备份索引损坏，已停止同步',
  TELEGRAM_INDEX_CHANGED: 'Telegram 备份历史被修改或删除，已停止同步',
  TELEGRAM_OPERATION_MISMATCH: 'Telegram 操作记录不一致，已保留本机数据',
  TELEGRAM_SEND_UNCONFIRMED: 'Telegram 发送结果尚未确认，请重试',
  TELEGRAM_ALIAS_IDENTITY_MISMATCH: '链接对应的频道或消息已变化，请重新解析。',
  TELEGRAM_MEDIA_CHANGED: 'Telegram 文件信息已变化，请重新解析或核对备份记录',
  TELEGRAM_MEDIA_MISSING: 'Telegram 备份文件不存在，本机数据已保留',
  TELEGRAM_FILE_REFERENCE_EXPIRED: 'Telegram 文件引用已过期，请重新恢复',
  TELEGRAM_FILE_TOO_LARGE: '文件超过当前 Telegram 账号的上传限制',
  TELEGRAM_UPLOAD_PART_MISSING: 'Telegram 上传文件不完整，请重新上传',
  TELEGRAM_UPLOAD_PART_REJECTED: 'Telegram 未能保存上传数据，请重试',
  TELEGRAM_CDN_UNSUPPORTED: '当前版本暂不支持此 Telegram 文件的下载方式',
  TELEGRAM_LIMIT_UNAVAILABLE: '暂时无法读取 Telegram 上传限制，请重试',
  TELEGRAM_TRANSFER_CANCELED: 'Telegram 传输已取消',
  TELEGRAM_NETWORK_CHANGED: 'Telegram 正在切换网络',
  TELEGRAM_TRANSFER_TIMEOUT: 'Telegram 传输超时，请重试',
  TELEGRAM_RECONNECTING: '正在重连 Telegram，连接恢复后自动继续',
  TELEGRAM_TRANSFER_IO: 'Telegram 文件传输失败，请重试',
  LIBRARY_NOT_EMPTY: '知识库已有资料，请在空知识库中恢复',
  LIBRARY_BUSY: '请先结束下载、导入或文案提取，再恢复知识库',
  LIBRARY_TRANSFER_BUSY: '已有备份或恢复操作，请等待完成',
  LIBRARY_TRANSFER_NOT_FOUND: '该备份或恢复操作已不存在',
  LIBRARY_TRANSFER_COMMITTING: '正在完成保存，请等待结果',
  LIBRARY_TARGET_EXISTS: '目标目录已存在，请重新选择保存位置',
  LIBRARY_PACKAGE_VERSION: '备份包版本不受支持',
  LIBRARY_PACKAGE_INVALID: '备份包内容或引用无效',
  LIBRARY_PACKAGE_PATH: '备份包文件路径无效或指向包外',
  LIBRARY_PACKAGE_CHECKSUM: '备份包校验失败，文件可能已损坏',
  LIBRARY_PACKAGE_TOO_LARGE: '备份清单或封面超过支持的大小',
  LIBRARY_BACKUP_SOURCE_CHANGED: '视频在备份过程中发生变化，请重试',
  LIBRARY_RESTORE_CLEANUP_FAILED: '恢复失败且无法清理新建目录，请检查目录权限',
  WORKBENCH_TASK_REMOVED: '该任务已移除',
  NAMING_INVALID: '请使用相对路径，路径最多 4 段，不含空目录、反斜杠或上级目录',
  TRANSCRIPTION_BUSY: '已有视频正在提取文案，请完成或取消后再开始',
  TRANSCRIPTION_ENGINE_UNAVAILABLE: '语音转录程序不可用，请检查应用安装是否完整',
  LIBRARY_SAVE_FAILED: '视频已下载，知识资料保存失败，请保留下载记录并重新启动应用',
  LOCAL_VIDEO_INVALID: '无法读取有效视频，请选择 MP4、MOV、MKV 或 WebM 文件',
  LIBRARY_IMPORT_BUSY: '正在导入视频，请稍后再试',
  LIBRARY_SOURCE_CHANGED: '视频在导入期间发生变化，请重新导入',
  ASSET_NOT_FOUND: '视频资料不存在',
  FILE_NOT_FOUND: '视频文件记录不存在',
  FILE_ALREADY_LINKED: '该视频已关联到当前资料的其他文件版本',
  CATEGORY_NOT_FOUND: '分类不存在，请刷新后重试',
  CATEGORY_EXISTS: '同级分类中已存在此名称',
  CATEGORY_CYCLE: '不能将分类移动到自身或其子分类中',
  CATEGORY_HAS_CHILDREN: '请先移动或删除子分类',
  TAG_NOT_FOUND: '标签不存在，请刷新后重试',
  TAG_EXISTS: '已存在此名称的标签',
  DOCUMENT_NOT_FOUND: '文案版本不存在',
  DOCUMENT_CONFLICT: '文案已更新，请重新读取后再保存',
  NOTE_NOT_FOUND: '笔记不存在',
  IDEA_INVALID: '观点或草稿超出长度限制',
  IDEA_NOT_FOUND: '选题不存在',
  IDEA_REFERENCE_INVALID: '参考资料无效，请重新选择',
  IDEA_REFERENCE_EXISTS: '该资料已在参考列表中',
  IDEA_CONFLICT: '草稿已更新，请重新读取并保留当前内容',
  TOPIC_INVALID: '专题内容或成员顺序无效',
  TOPIC_NOT_FOUND: '专题不存在',
  TOPIC_REFERENCE_INVALID: '专题来源无效，请重新选择',
  TOPIC_MEMBER_NOT_FOUND: '专题成员不存在',
  TOPIC_MEMBER_EXISTS: '该资料已在专题中',
  TOPIC_CONFLICT: '专题已更新，请重新读取后再操作',
  COMPARISON_INVALID: '比较内容或来源无效',
  COMPARISON_SOURCE_CHANGED: '来源拆解已更新，请重新选择来源后保存',
  COMPARISON_REQUIRED: '请使用比较笔记编辑器',
  ANALYSIS_REQUIRED: '请使用拆解表单修改这篇笔记',
  ANALYSIS_INVALID: '请填写有效拆解内容，并检查引用时间范围',
  ANALYSIS_MODEL_REQUIRED: '记录 AI 结果时需要填写模型名称',
  ANALYSIS_REFERENCE_INVALID: '引用的片段或关键帧与原来源不一致',
  ANALYSIS_EVIDENCE_INVALID: '声音观察不能仅依据关键帧',
  NOTE_CONFLICT: '笔记已更新，请重新读取后再保存',
  KEYFRAME_NOT_FOUND: '关键帧不存在，请刷新后重试',
  KEYFRAME_BUSY: '已有关键帧提取正在运行',
  KEYFRAME_OPERATION_NOT_FOUND: '本次关键帧提取已不存在',
  KEYFRAME_SOURCE_CHANGED: '源文件已变化，请重新关联后再提取',
  KEYFRAME_RANGE_INVALID: '采样范围或数量无效，请重新选择',
  KEYFRAME_RANGE_UNAVAILABLE: '采样位置没有可用画面，请调整范围或减少采样数量',
  KEYFRAME_FAILED: '无法解码视频画面，请检查文件和 FFmpeg',
  KEYFRAME_INVALID_RESULT: '关键帧校验失败，本次结果未保存',
  CLIP_NOT_FOUND: '片段收藏不存在，请刷新后重试',
  CLIP_RANGE_INVALID: '结束时间必须晚于开始时间',
  CLIP_RANGE_UNAVAILABLE: '片段超出可播放范围',
  CLIP_REASON_TOO_LONG: '收藏理由不能超过 16 KiB',
  CLIP_SOURCE_CHANGED: '源文件已变化，无法按原范围播放',
  CLIP_SOURCE_MISMATCH: '引用文案与当前文件版本不一致',
  INVALID_CITATION: '引用与原文不匹配，请重新选择原文',
  COVER_UNAVAILABLE: '此视频暂无可用封面',
  TRANSCRIPTION_MODEL_UNAVAILABLE: '语音模型未安装或已损坏，请下载或修复模型',
  TRANSCRIPTION_NO_AUDIO: '视频没有可识别的音轨',
  TRANSCRIPTION_AUDIO_FAILED: '无法提取音频，请检查视频格式、文件完整性和磁盘空间',
  TRANSCRIPTION_FAILED: '语音识别失败，请重新提取；重复失败时可重新下载模型修复',
  TRANSCRIPTION_VAD_FAILED: '语音分段失败，请重试或重新下载模型修复',
  TRANSCRIPTION_CUDA_FAILED: 'CUDA 识别失败，请重试或在运行依赖中改用 CPU 版',
  TRANSCRIPTION_CUDA_UNAVAILABLE: 'CUDA 组件不可用，请在运行依赖中修复或改用 CPU 版',
  CUDA_DRIVER_UNAVAILABLE: '未检测到 NVIDIA CUDA 驱动，请安装驱动或选择 CPU 版',
  CUDA_DRIVER_TOO_OLD: 'NVIDIA 驱动需支持 CUDA 12.4 或更新版本，请更新驱动或选择 CPU 版',
  CUDA_UNSUPPORTED_GPU: '当前显卡不支持此 CUDA 版，请选择 CPU 版',
  CUDA_UNSUPPORTED_SYSTEM: '当前系统或架构不支持 CUDA 版，请选择 CPU 版',
  TRANSCRIPTION_TIMEOUT: '文案提取超时，请重试',
  TRANSCRIPTION_SOURCE_CHANGED: '处理期间视频文件发生变化，本次结果未保存',
  TRANSCRIPTION_OUTPUT_TOO_LARGE: '识别输出超过大小限制，本次结果未保存',
  TRANSCRIPTION_INTERRUPTED: '上次文案提取已中断，可重新提取',
  TRANSCRIPTION_NOT_FOUND: '尚无已保存的文案',
  TRANSCRIPTION_EXPORT_SOURCE: '不能将文案保存到原视频文件，请选择 TXT 文件',
  CLIPBOARD_WRITE_FAILED: '无法写入系统剪贴板，请重试',
  DEPENDENCY_BUSY: '依赖检测或下载正在进行，可取消后重新检测',
  DEPENDENCY_UNSUPPORTED_SYSTEM: '当前系统或架构暂不支持自动下载，请自行安装后重新检测',
  DEPENDENCY_NETWORK_ERROR: '依赖下载失败，请检查网络或系统代理后重试',
  DEPENDENCY_TIMEOUT: '依赖下载或验证超时，请稍后重试',
  DEPENDENCY_CHECKSUM_MISMATCH: '下载文件校验不一致，未安装，请重新下载',
  DEPENDENCY_INVALID_ARCHIVE: '下载的压缩包无效，未安装，请重新下载',
  DEPENDENCY_VALIDATION_FAILED: '依赖无法正常执行或版本不符，未确认安装成功',
  CANCELED: '操作已取消',
  OPEN_LINK_FAILED: '无法打开系统浏览器，请稍后重试',
  UPDATE_TIMEOUT: '获取更新信息超时，请检查网络后重试',
  UPDATE_NETWORK_ERROR: '无法连接更新服务，请检查网络或系统代理后重试',
  UPDATE_RATE_LIMITED: '更新服务请求过于频繁，请稍后重试',
  UPDATE_ACCESS_DENIED: '更新服务拒绝访问，请检查网络或系统代理，或查看发行版本',
  UPDATE_MANIFEST_UNAVAILABLE: '更新信息暂不可用，请查看发行版本',
  BACKUP_PROVIDER_NOT_IMPLEMENTED: '此备份提供商尚未实现',
  BACKUP_PROVIDER_UNAVAILABLE: '此备份提供商尚未实现',
  BACKUP_UNSUPPORTED_PROVIDER: '此备份提供商尚未实现',
  BACKUP_STORAGE_NOT_VALIDATED: '请保存配置以校验备份存储',
  DATABASE_BACKUP_DISABLED: '请先启用数据库备份',
  DATABASE_BACKUP_IN_PROGRESS: '已有数据库备份正在排队或执行',
  DATABASE_BACKUP_INVALID_INTERVAL: '请选择支持的备份频率',
  DATABASE_BACKUP_LINK_UNAVAILABLE: '本机没有最近备份的消息链接',
  DATABASE_BACKUP_KEY_MISSING: '本机缺少数据库备份凭据',
  DATABASE_BACKUP_PASSWORD_REQUIRED: '请先设置数据库恢复密码',
  DATABASE_BACKUP_INVALID_PASSWORD: '恢复密码须为 12 至 128 个字符，且不能全为空格',
  DATABASE_BACKUP_ALREADY_ENABLED: '此空间已开启数据库自动备份',
  DATABASE_BACKUP_PASSWORD_NOT_COPYABLE: '此空间未使用自动生成的备份密码',
  DATABASE_BACKUP_INVALID_MESSAGE_LINK: '请输入 Telegram 私有频道的快照消息链接',
  DATABASE_BACKUP_WRONG_CHANNEL: '快照消息不在所选频道内',
  DATABASE_BACKUP_INVALID_SNAPSHOT: '数据库快照无效、版本不兼容或与此备份空间不匹配',
  DATABASE_BACKUP_DECRYPT_FAILED: '无法解密备份，请检查恢复密码',
  DATABASE_BACKUP_FAILED: '数据库备份失败，请重试',
  DATABASE_BACKUP_TOO_LARGE: '数据库快照超过 4 GiB',
  DATABASE_RESTORE_FAILED: '无法准备数据库恢复，请重试',
  DATABASE_RESTORE_PENDING: '已有数据库等待恢复，请退出并重新打开映取',
  DATABASE_RESTORE_INTERRUPTED: '快照中的任务尚未完成，可手动重试',
  BACKUP_ATOMIC_WRITES_UNSUPPORTED: '此 S3 服务不支持原子条件写入，无法启用多设备同步',
  BACKUP_CONDITIONAL_WRITE_UNSUPPORTED: '此 S3 服务不支持原子条件写入，无法启用多设备同步',
  BACKUP_LOCAL_CHANGES_PENDING: '本机还有未同步变更，请等待确认后再处理冲突',
  BACKUP_CONFLICT_CHANGED: '此冲突已变化，请重新打开版本列表',
  BACKUP_PUBLICATION_UNCONFIRMED: '远端已接收，仍在等待同步确认',
  BACKUP_PROBE_CLEANUP_FAILED: '连接测试的临时对象尚未清理，将在后台重试',
  BACKUP_LOCAL_RELEASED: '本机副本已释放，恢复文件后可重试备份',
  BACKUP_LOCAL_CHANGED: '本机文件已被替换或修改，请检查后重试',
  BACKUP_UNSAFE_FILE: '本机路径不是普通文件，未执行删除',
  BACKUP_SPACE_DISABLED: '备份空间已停用',
  BACKUP_CLEANUP_PENDING: '远端对象尚未清理完成，请重试',
  BACKUP_REUPLOAD_STALE: '删除状态已更新，请重新上传',
  BACKUP_CONDITIONAL_DELETE_UNSUPPORTED: '该存储不支持按版本清理记录，已停止清理',
  BACKUP_INVALID_RETENTION_DAYS: '保留天数须为1到3650之间的整数',
  BACKUP_INVALID_DELETION_INDEX: '删除索引无法校验，清理已停止',
  BACKUP_CLEANUP_UNSUPPORTED: '该提供商暂不支持此删除或清理操作',
  BACKUP_DELETE_UNSUPPORTED: '当前账号没有清理备份文件的权限，请重新连接后重试',
  BACKUP_TOMBSTONE_REQUIRED: '尚未确认远端删除记录，清理已停止',
  BACKUP_MEDIA_IN_USE: '备份文件仍被其他资料引用，清理已停止',
  BACKUP_TIMEOUT: '连接备份存储超时，请检查网络后重试',
  BACKUP_BUSY: '备份存储正在连接，请稍后重试或先停用',
  BACKUP_NETWORK_ERROR: '无法连接远端存储，请检查网络后重试',
  BACKUP_ACCESS_DENIED: '远端存储拒绝访问，请检查凭据和 Bucket 权限',
  BACKUP_INVALID_ACCESS_KEY: 'Access Key ID 无效，请检查备份设置',
  BACKUP_INVALID_SPACE_NAME: '空间名称不能超过 64 个字符或包含控制字符',
  BACKUP_SIGNATURE_MISMATCH: '远端认证失败，请检查 Secret Access Key',
  BACKUP_LIBRARY_NOT_FOUND: '未找到备份库，请检查 Bucket 和前缀',
  BACKUP_LIBRARY_MISMATCH: '备份库身份不一致，请核对存储空间',
  BACKUP_WRITER_CHANGED: '主设备身份已变更，请停止写入并检查备份设置',
  BACKUP_READ_ONLY: '恢复设备仅允许读取远端备份',
  BACKUP_SPACE_INACTIVE: '此备份空间已停用',
  BACKUP_SYNC_DISABLED: '请先启用远端备份',
  BACKUP_SPACE_REFERENCED: '此配置仍有视频或任务引用，请确认后删除',
  BACKUP_CREDENTIALS_MISSING: '请填写备份访问凭据',
  BACKUP_CHECKSUM_MISMATCH: '远端内容校验失败，请重试或检查原备份',
  BACKUP_OBJECT_NOT_FOUND: '远端文件不存在，请刷新备份列表',
  BACKUP_ASSET_DELETED: '视频已从云端删除，无法恢复',
  BACKUP_RATE_LIMITED: '远端请求受限，将稍后重试',
  BACKUP_SERVICE_UNAVAILABLE: '远端服务暂时不可用，请稍后重试',
  BACKUP_INVALID_RECORD: '远端记录格式异常，无法导入',
  UPDATE_SERVICE_ERROR: '更新服务暂时不可用，请稍后重试',
  UPDATE_INVALID_RESPONSE: '更新信息格式异常，请稍后重试或查看发行版本',
  UPDATE_INVALID_VERSION: '无法识别当前应用版本，请查看发行版本',
  UPDATE_CHECK_REQUIRED: '请先检查更新，再下载安装包',
  UPDATE_DOWNLOAD_BUSY: '已有更新正在下载，请查看进度或取消后重试',
  UPDATE_DOWNLOAD_SHUTTING_DOWN: '软件正在退出，请重新启动后再下载更新',
  UPDATE_UNSUPPORTED_SYSTEM: '当前系统或架构暂无自动下载包，请前往发行页面',
  UPDATE_NO_INSTALLER: '此版本没有可验证的适用安装包，请前往发行页面',
  UPDATE_DOWNLOAD_NOT_FOUND: '更新下载已不存在，请重新检查更新',
  UPDATE_DOWNLOAD_FAILED: '安装包下载失败，请检查网络或系统代理后重试',
  UPDATE_DOWNLOAD_TIMEOUT: '安装包下载超时，请稍后重试',
  UPDATE_SIZE_MISMATCH: '安装包大小不完整，未保存，请重新下载',
  UPDATE_CHECKSUM_MISMATCH: '安装包校验失败，请重新下载',
  UPDATE_INSTALLER_NOT_READY: '安装包尚未准备好，请重新下载',
  UPDATE_NEWER_INSTALLER_CACHED: '本地已缓存更高版本安装包，请重新检查更新',
  UPDATE_INSTALLER_MISSING: '安装包已移动或删除，请重新下载',
  UPDATE_INSTALLER_OPEN_FAILED: '无法打开安装包，请稍后重试',
  INVALID_INPUT: '请粘贴支持平台的作品分享链接',
  UNSUPPORTED_PLATFORM: '请粘贴支持平台的作品分享链接',
  FFPROBE_UNAVAILABLE: '读取视频属性需要 FFprobe，请在系统设置的运行依赖中安装 FFmpeg。',
  VIDEO_METADATA_UNAVAILABLE: '无法读取视频时长和尺寸，请检查本地视频是否完整。',
  AUDIO_UNAVAILABLE: '该作品没有可用的声音轨道',
  MEDIA_CONVERSION_FAILED: '媒体格式处理失败，请检查 FFmpeg 是否支持所选格式',
  FFMPEG_UNAVAILABLE: '处理或校验视频需要 FFmpeg，请在系统设置的运行依赖中安装。',
  JS_RUNTIME_UNAVAILABLE: 'YouTube 解析需要 Node.js 22+ 或 Deno 2.3+，请在系统设置的运行依赖中检测并下载。',
  BROWSER_COOKIES_UNAVAILABLE: '请在平台账号设置中重新配置认证',
  MEDIA_MERGE_FAILED: 'FFmpeg 合并音视频失败，请检查本机 FFmpeg 和磁盘空间后重试。',
  FORMAT_UNAVAILABLE: '所选视频规格已不可用，请重新解析后选择；未自动降级。',
  UNSUPPORTED_CONTENT: '当前解析方式暂不支持此作品',
  DOUYIN_ALBUM_AUTH_REQUIRED: '匿名方式暂不支持此图集，请登录或设置 Cookie 后使用自动解析',
  CONFIG_INVALID: '配置格式有误，请检查 Cookie、代理或 User-Agent',
  NETWORK_ERROR: '网络连接失败，请检查网络或代理设置',
  ACCESS_DENIED: '平台拒绝访问，请检查 Cookie 或稍后重试',
  INVALID_AUTHOR_LINK: '请输入抖音用户主页链接或主页分享口令',
  AUTHOR_LOGIN_REQUIRED: '请在平台账号设置中登录抖音或更新抖音 Cookie',
  AUTHOR_API_LIMIT: '抖音暂时限制详情请求，批次已暂停',
  AUTHOR_CURSOR_INVALID: '抖音返回了无效或重复的翻页位置',
  AUTHOR_SCAN_LIMIT: '已达到本次扫描的处理上限',
  AUTHOR_SCAN_NOT_FOUND: '找不到这次作者扫描',
  AUTHOR_SCOPE_CHANGED: '抖音登录或网络配置已变更，请重新扫描',
  RISK_CONTROL: '平台暂时限制访问，可尝试重新登录、更新 Cookie 或稍后重试',
  NOT_FOUND: '当前视频无法访问',
  TIMEOUT: '请求超时，请检查网络后重新解析',
  BROWSER_UNAVAILABLE: '无法创建公开视频解析窗口，请重新启动应用后重试',
  BROWSER_PROXY_UNSUPPORTED: '公开视频解析需要无认证的 HTTP 或 SOCKS5 代理；也可登录抖音后使用现有代理下载',
  ENGINE_UNAVAILABLE: '下载引擎不可用，请检查引擎是否已打包',
  ENGINE_PROTOCOL_ERROR: '下载引擎返回异常，请重新启动应用',
  UPSTREAM_CHANGED: '平台响应已变化，暂时无法解析此作品',
  WEIXIN_LOGIN_REQUIRED: '请登录腾讯元宝后重试，或填写腾讯元宝网页 Cookie',
  WEIXIN_COOKIE_EXPIRED: '腾讯元宝登录已失效，请更新登录或 Cookie 后重试',
  PLATFORM_LOGIN_DEVICE_FAILED: '无法读取登录浏览器信息，请重新登录',
  PLATFORM_LOGIN_WINDOW_FAILED: '无法打开平台登录窗口，请重试',
  PLATFORM_LOGIN_REQUIRED: '此方式缺少已保存的登录信息，请先登录或填写 Cookie',
  PLATFORM_LOGIN_BUSY: '已有平台登录正在进行',
  PLATFORM_LOGIN_TIMEOUT: '平台登录超时，请重新打开登录窗口',
  PLATFORM_COOKIE_READ_FAILED: '无法读取平台登录状态，请重试',
  WEIXIN_VIDEO_UNAVAILABLE: '当前视频号作品不可访问',
  WEIXIN_RATE_LIMITED: '视频号解析请求过于频繁，请稍后重试',
  WEIXIN_UPSTREAM_CHANGED: '视频号接口响应已变化，暂时无法解析',
  WEIXIN_MEDIA_EXPIRED: '视频地址已失效，请重试下载',
  WEIXIN_MEDIA_PROTECTED: '当前视频受保护，无法保存为可播放文件',
  NETWORK_TARGET_REJECTED: '平台返回了不受支持的网络地址',
  CREDENTIAL_ERROR: '系统凭据存储不可用，配置未能读取或保存',
  AUTOSTART_READ_FAILED: '无法读取开机启动设置，请重试',
  AUTOSTART_SAVE_FAILED: '无法更改开机启动设置，请检查系统权限后重试',
  CREDENTIAL_CLEANUP_ERROR: '新配置已保存，但旧凭据清理失败',
  DATABASE_ERROR: '无法读写本地数据，请检查磁盘空间并重启应用',
  INTERRUPTED: '上次任务已中断，请重新解析并从头下载',
  IO_ERROR: '文件操作失败，请检查目录权限、文件占用和磁盘空间',
  BACKUP_INVALID_ALBUM: '图集备份内容无效或文件清单不匹配',
  INCOMPLETE_MEDIA: '作品文件不完整，请重新解析并下载',
  INVALID_MEDIA_CONTENT: '下载内容不是有效的媒体文件',
  INVALID_ENGINE_RESULT: '下载结果校验失败',
  TASK_BUSY: '任务仍在执行或清理，请稍后再试',
    TASK_ACTION_STALE: '任务已更新，请重新操作',
  REPARSE_REQUIRED: '请重新粘贴链接解析',
  INVALID_STATE: '当前任务状态不支持此操作',
  ALREADY_DOWNLOADED: '该规格已有下载任务或成功记录，请确认是否重新下载',
  REDOWNLOAD_SOURCE_CHANGED: '原下载文件已变更，无法安全替换',
  REDOWNLOAD_EXTRA_FILES: '原图集目录包含其他文件，已保留原下载',
  REDOWNLOAD_RESTORE_FAILED: '恢复原下载时发生错误，暂存文件已保留',
  FILE_MISSING: '文件已移动或删除',
  PLAYBACK_OPEN_FAILED: '无法启动系统默认播放器，请检查视频文件关联或播放器安装',
  PLAYBACK_SOURCE_FAILED: '无法读取本地视频，正在尝试系统播放器',
};
export const errorText = (error: unknown) => {
  if (/^TELEGRAM_COOLDOWN_WAIT:\d+$/.test(String(error))) return 'Telegram 请求等待中，请稍后重试';
  const wait = /^TELEGRAM_FLOOD_WAIT:(\d+)$/.exec(String(error));
  const rejected = /^DATABASE_BACKUP_TELEGRAM_REJECTED:(-?\d+):([A-Z_]+)$/.exec(String(error));
  if (rejected) return `Telegram 拒绝了数据库备份请求（${rejected[2]}，${rejected[1]}）`;
  return wait ? `Telegram 请求受限，请在 ${wait[1]} 秒后重试` : errors[String(error)] ?? '操作失败，请重试';
};
