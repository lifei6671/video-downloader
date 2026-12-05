pub mod backup;
pub mod browser_identity;
pub mod douyin_browser;
mod cover_store;
pub mod desktop_core;
pub mod files;
mod local_media;
pub mod core_ipc;
pub mod library;
#[cfg(feature = "mcp")]
pub mod mcp_adapter;
#[cfg(feature = "mcp")]
pub mod mcp_http;
pub mod mcp_read;
pub mod mcp_write;
pub mod mcp_operations;
pub mod mcp_connection;
pub mod naming;
pub mod parse_cache;
pub mod python_bridge;
pub mod resolve_progress;
pub mod runtime_dependencies;
pub mod settings;
pub mod telegram_accounts;
mod telegram_cover;
pub mod telegram_download;
mod telegram_transfer_engine;
pub mod update_download;
pub mod updates;

mod telegram_reconnect;

pub mod download_options;
mod task_history;
mod media_output;
pub mod clipboard_links;
