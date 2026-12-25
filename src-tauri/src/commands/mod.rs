use std::path::{Path, PathBuf};
use std::sync::Arc;

use tauri::{AppHandle, State};

use crate::db::DbState;
use crate::error::{AppError, AppResult};
use crate::metadata::read_lyrics_for_track;
use crate::models::{AppInfo, FolderRecord, LyricsPayload, Playlist, ScanSummary, Track};
use crate::scanner::run_library_scan;

pub struct AppState {
    pub db: Arc<DbState>,
    pub cover_cache_dir: PathBuf,
}

#[tauri::command]
pub fn ping() -> AppResult<String> {
    Ok("pong".to_string())
}

#[tauri::command]
pub fn get_app_info() -> AppResult<AppInfo> {
    Ok(AppInfo {
        name: "Luohen MusicPlayer".to_string(),
        version: env!("CARGO_PKG_VERSION").to_string(),
        platform: std::env::consts::OS.to_string(),
        arch: std::env::consts::ARCH.to_string(),
        rust_backend_ready: true,
    })
}

#[tauri::command]
pub fn add_music_folder(
    path: String,
    state: State<'_, AppState>,
) -> AppResult<FolderRecord> {
    let dir = Path::new(&path);
    if !dir.is_dir() {
        return Err(AppError::InvalidInput("所选路径不是有效文件夹".into()));
    }
    state.db.add_folder(&path)
}

#[tauri::command]
pub fn remove_music_folder(
    folder_id: i64,
    state: State<'_, AppState>,
) -> AppResult<usize> {
    state.db.remove_folder(folder_id)
}

#[tauri::command]
pub fn list_music_folders(state: State<'_, AppState>) -> AppResult<Vec<FolderRecord>> {
    state.db.list_folders()
}

#[tauri::command]
pub async fn scan_library(
    app: AppHandle,
    state: State<'_, AppState>,
) -> AppResult<ScanSummary> {
    let db = Arc::clone(&state.db);
    let cover_dir = state.cover_cache_dir.clone();
    tauri::async_runtime::spawn_blocking(move || run_library_scan(&app, &db, &cover_dir))
        .await
        .map_err(|e| AppError::Internal(format!("Scan task failed: {e}")))?
}

#[tauri::command]
pub fn list_tracks(state: State<'_, AppState>) -> AppResult<Vec<Track>> {
    state.db.list_tracks()
}

#[tauri::command]
pub fn toggle_favorite(track_id: i64, state: State<'_, AppState>) -> AppResult<bool> {
    state.db.toggle_favorite(track_id)
}

#[tauri::command]
pub fn record_track_play(track_id: i64, state: State<'_, AppState>) -> AppResult<()> {
    state.db.record_play(track_id)
}

#[tauri::command]
pub fn get_track_lyrics(track_path: String) -> AppResult<Option<LyricsPayload>> {
    Ok(read_lyrics_for_track(Path::new(&track_path)))
}

#[tauri::command]
pub fn list_playlists(state: State<'_, AppState>) -> AppResult<Vec<Playlist>> {
    state.db.list_playlists()
}

#[tauri::command]
pub fn create_playlist(name: String, state: State<'_, AppState>) -> AppResult<Playlist> {
    state.db.create_playlist(&name)
}

#[tauri::command]
pub fn rename_playlist(
    playlist_id: i64,
    new_name: String,
    state: State<'_, AppState>,
) -> AppResult<()> {
    state.db.rename_playlist(playlist_id, &new_name)
}

#[tauri::command]
pub fn delete_playlist(playlist_id: i64, state: State<'_, AppState>) -> AppResult<()> {
    state.db.delete_playlist(playlist_id)
}

#[tauri::command]
pub fn get_playlist_tracks(
    playlist_id: i64,
    state: State<'_, AppState>,
) -> AppResult<Vec<Track>> {
    state.db.get_playlist_tracks(playlist_id)
}

#[tauri::command]
pub fn add_track_to_playlist(
    playlist_id: i64,
    track_id: i64,
    state: State<'_, AppState>,
) -> AppResult<()> {
    state.db.add_track_to_playlist(playlist_id, track_id)
}

#[tauri::command]
pub fn remove_track_from_playlist(
    playlist_id: i64,
    track_id: i64,
    state: State<'_, AppState>,
) -> AppResult<()> {
    state.db.remove_track_from_playlist(playlist_id, track_id)
}
