use anyhow::{bail, Context, Result};
use rusqlite::{Connection, OptionalExtension};
use serde::{Deserialize, Serialize};
use std::{
    io::Write,
    path::{Path, PathBuf},
};

#[derive(Clone, Serialize, Deserialize)]
pub(crate) struct RuntimeDirectories {
    pub directory: PathBuf,
    pub fallbacks: Vec<PathBuf>,
}

impl RuntimeDirectories {
    pub fn init(db: &Connection) -> Result<()> {
        db.execute_batch("CREATE TABLE IF NOT EXISTS runtime_directory_preferences(id INTEGER PRIMARY KEY CHECK(id=1), configuration TEXT NOT NULL)")
            .context("DATABASE_ERROR")?;
        Ok(())
    }

    pub fn load(db: &Connection, default: PathBuf) -> Result<Self> {
        let saved: Option<String> = db
            .query_row(
                "SELECT configuration FROM runtime_directory_preferences WHERE id=1",
                [],
                |row| row.get(0),
            )
            .optional()
            .context("DATABASE_ERROR")?;
        let directories = match saved {
            Some(saved) => serde_json::from_str::<Self>(&saved).context("DATABASE_ERROR")?,
            None => Self {
                directory: default,
                fallbacks: vec![],
            },
        };
        if directories.roots().iter().any(|path| !path.is_absolute()) {
            bail!("DATABASE_ERROR");
        }
        Ok(directories)
    }

    pub fn select(&self, root: &Path, identifier: &str) -> Result<Self> {
        let root = root.canonicalize().context("IO_ERROR")?;
        if !root.is_dir()
            || identifier.is_empty()
            || identifier.contains(['/', '\\'])
            || matches!(identifier, "." | "..")
        {
            bail!("INVALID_INPUT");
        }
        let directory = root.join(identifier).join("runtime");
        std::fs::create_dir_all(&directory).context("IO_ERROR")?;
        tempfile::NamedTempFile::new_in(&directory)
            .context("IO_ERROR")?
            .close()
            .context("IO_ERROR")?;
        let fallbacks = self
            .roots()
            .into_iter()
            .filter(|path| path != &directory)
            .collect();
        Ok(Self {
            directory,
            fallbacks,
        })
    }

    pub fn save(&self, db: &Connection) -> Result<()> {
        db.execute("INSERT INTO runtime_directory_preferences(id,configuration) VALUES(1,?) ON CONFLICT(id) DO UPDATE SET configuration=excluded.configuration",
            [serde_json::to_string(self).context("IO_ERROR")?]).context("DATABASE_ERROR")?;
        Ok(())
    }

    pub fn roots(&self) -> Vec<PathBuf> {
        let mut roots = vec![self.directory.clone()];
        for path in &self.fallbacks {
            if !roots.contains(path) {
                roots.push(path.clone());
            }
        }
        roots
    }

    pub fn params(&self, mut params: serde_json::Value) -> serde_json::Value {
        params["runtime_directory"] = serde_json::json!(self.directory);
        params["runtime_fallback_directories"] = serde_json::json!(self.fallbacks);
        params
    }
}

/// Rust retains the pre-install state because killing a sidecar bypasses its
/// Python exception rollback. Called only for Core's validated dependency IDs.
pub(crate) struct InstallRollback {
    target: PathBuf,
    had_target: bool,
    selection: Option<PathBuf>,
    selection_before: Option<Vec<u8>>,
}

fn read_optional(path: &Path) -> Result<Option<Vec<u8>>> {
    match std::fs::read(path) {
        Ok(bytes) => Ok(Some(bytes)),
        Err(error) if error.kind() == std::io::ErrorKind::NotFound => Ok(None),
        Err(error) => Err(error).context("IO_ERROR"),
    }
}

impl InstallRollback {
    pub(crate) fn capture(root: &Path, tool: &str, variant: Option<&str>) -> Result<Self> {
        let target = root.join(if tool == "fun-asr-nano" && variant == Some("cuda") {
            "fun-asr-nano-cuda"
        } else {
            tool
        });
        let selection = (tool == "fun-asr-nano").then(|| root.join("fun-asr-nano-backend.json"));
        let selection_before = selection
            .as_deref()
            .map(read_optional)
            .transpose()?
            .flatten();
        Ok(Self {
            had_target: target.exists(),
            target,
            selection,
            selection_before,
        })
    }

    pub(crate) fn restore(&self, stage: &Path) -> Result<()> {
        let name = self.target.file_name().context("IO_ERROR")?;
        let backup = stage.join("previous").join(name);
        let rejected = stage.join("parent-rejected");
        if backup.exists()
            || (!self.had_target && !stage.join("prepared").exists() && self.target.exists())
        {
            std::fs::create_dir_all(&rejected).context("IO_ERROR")?;
            if self.target.exists() {
                std::fs::rename(&self.target, rejected.join(name)).context("IO_ERROR")?;
            }
            if backup.exists() {
                std::fs::rename(backup, &self.target).context("IO_ERROR")?;
            }
        }
        if let Some(selection) = &self.selection {
            if read_optional(selection)? != self.selection_before {
                if let Some(bytes) = &self.selection_before {
                    let mut restored =
                        tempfile::NamedTempFile::new_in(stage).context("IO_ERROR")?;
                    restored.write_all(bytes).context("IO_ERROR")?;
                    restored
                        .persist(selection)
                        .map_err(|_| anyhow::anyhow!("IO_ERROR"))?;
                } else {
                    std::fs::remove_file(selection).context("IO_ERROR")?;
                }
            }
        }
        Ok(())
    }
}

#[derive(Debug, Deserialize, Serialize)]
pub struct RuntimeStatus {
    pub platform: String,
    pub directory: String,
    pub tools: Vec<RuntimeTool>,
}

#[derive(Debug, Deserialize, Serialize)]
pub struct RuntimeTool {
    pub id: String,
    pub available: bool,
    pub provider: Option<String>,
    pub version: Option<String>,
    pub path: Option<String>,
    pub source: Option<String>,
    pub can_install: bool,
    #[serde(default)]
    pub download_bytes: Option<u64>,
    #[serde(default)]
    pub variants: Vec<String>,
    #[serde(default)]
    pub variant_download_bytes: std::collections::HashMap<String, u64>,
    #[serde(default)]
    pub variant_model_bytes: std::collections::HashMap<String, u64>,
}
