use std::collections::HashSet;
use std::path::{Path, PathBuf};
use std::sync::Arc;

use tauri::{AppHandle, Emitter};
use walkdir::WalkDir;

use crate::db::DbState;
use crate::error::AppResult;
use crate::metadata::{extract_track_metadata, file_mtime_and_size, is_supported_audio};
use crate::models::{ScanProgressEvent, ScanSummary};

pub const SCAN_PROGRESS_EVENT: &str = "library://scan-progress";

const IGNORED_DIRS: &[&str] = &[
    "node_modules",
    ".git",
    "venv",
    ".venv",
    "site-packages",
    "__pycache__",
    "target",
    ".cache",
];

fn is_ignored_dir(entry: &walkdir::DirEntry) -> bool {
    if !entry.file_type().is_dir() {
        return false;
    }
    entry
        .file_name()
        .to_str()
        .map(|name| {
            IGNORED_DIRS
                .iter()
                .any(|ignored| ignored.eq_ignore_ascii_case(name))
        })
        .unwrap_or(false)
}

pub fn run_library_scan(
    app: &AppHandle,
    db: &Arc<DbState>,
    cover_cache_dir: &Path,
) -> AppResult<ScanSummary> {
    let folders = db.list_folders()?;
    let existing_mtimes = db.get_existing_track_mtimes()?;

    let mut discovered_files: Vec<PathBuf> = Vec::new();
    for folder in &folders {
        let root = Path::new(&folder.path);
        if !root.exists() {
            continue;
        }
        for entry in WalkDir::new(root)
            .follow_links(true)
            .into_iter()
            .filter_entry(|e| !is_ignored_dir(e))
            .filter_map(Result::ok)
        {
            if entry.file_type().is_file() && is_supported_audio(entry.path()) {
                discovered_files.push(entry.into_path());
            }
        }
    }

    let total = discovered_files.len();
    let mut seen_paths: HashSet<String> = HashSet::with_capacity(total);
    let mut added = 0usize;
    let mut updated = 0usize;
    let mut skipped = 0usize;

    for (idx, file_path) in discovered_files.iter().enumerate() {
        let path_str = file_path.to_string_lossy().to_string();
        seen_paths.insert(path_str.clone());

        let (mtime, _) = file_mtime_and_size(file_path);
        if existing_mtimes.get(&path_str).copied() == Some(mtime) && mtime > 0 {
            skipped += 1;
        } else {
            let meta = extract_track_metadata(file_path, cover_cache_dir);
            if db.upsert_track(&meta)? {
                added += 1;
            } else {
                updated += 1;
            }
        }

        let scanned = idx + 1;
        if scanned == total || scanned % 8 == 0 || scanned == 1 {
            let file_name = file_path
                .file_name()
                .and_then(|n| n.to_str())
                .unwrap_or("")
                .to_string();
            let _ = app.emit(
                SCAN_PROGRESS_EVENT,
                ScanProgressEvent {
                    scanned,
                    total,
                    added,
                    updated,
                    skipped,
                    removed: 0,
                    current_file: file_name,
                    done: false,
                },
            );
        }
    }

    // Remove stale tracks no longer present on disk
    let stale_paths: Vec<String> = existing_mtimes
        .keys()
        .filter(|p| !seen_paths.contains(*p))
        .cloned()
        .collect();
    let removed = db.remove_tracks_by_paths(&stale_paths)?;

    let _ = app.emit(
        SCAN_PROGRESS_EVENT,
        ScanProgressEvent {
            scanned: total,
            total,
            added,
            updated,
            skipped,
            removed,
            current_file: String::new(),
            done: true,
        },
    );

    Ok(ScanSummary {
        total_files: total,
        added,
        updated,
        skipped,
        removed,
    })
}
