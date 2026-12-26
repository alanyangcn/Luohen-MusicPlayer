use std::path::{Path, PathBuf};
use std::sync::Arc;

use tauri::{AppHandle, State};

use crate::db::DbState;
use crate::error::{AppError, AppResult};
use crate::metadata::{extract_track_metadata, read_lyrics_for_track};
use crate::models::{
    AppInfo, FolderRecord, LyricsPayload, OnlineSearchPage, Playlist, ScanSummary, Track,
};
use crate::online::{
    download_remote_audio_to_dir, fetch_lrclib_lyrics, get_audius_trending, search_audius_tracks,
    search_itunes_tracks, search_radio_stations,
};
use crate::scanner::run_library_scan;

pub struct AppState {
    pub db: Arc<DbState>,
    pub cover_cache_dir: PathBuf,
    pub lyrics_cache_dir: PathBuf,
    pub downloads_dir: PathBuf,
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
pub fn add_music_folder(path: String, state: State<'_, AppState>) -> AppResult<FolderRecord> {
    let dir = Path::new(&path);
    if !dir.is_dir() {
        return Err(AppError::InvalidInput("所选路径不是有效文件夹".into()));
    }
    state.db.add_folder(&path)
}

#[tauri::command]
pub fn remove_music_folder(folder_id: i64, state: State<'_, AppState>) -> AppResult<usize> {
    state.db.remove_folder(folder_id)
}

#[tauri::command]
pub fn list_music_folders(state: State<'_, AppState>) -> AppResult<Vec<FolderRecord>> {
    state.db.list_folders()
}

#[tauri::command]
pub async fn scan_library(app: AppHandle, state: State<'_, AppState>) -> AppResult<ScanSummary> {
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
pub fn get_playlist_tracks(playlist_id: i64, state: State<'_, AppState>) -> AppResult<Vec<Track>> {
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

#[tauri::command]
pub async fn search_online_tracks(
    query: String,
    limit: Option<u32>,
    offset: Option<u32>,
) -> AppResult<OnlineSearchPage> {
    search_audius_tracks(&query, limit.unwrap_or(20), offset.unwrap_or(0)).await
}

#[tauri::command]
pub async fn get_trending_online_tracks(
    limit: Option<u32>,
    offset: Option<u32>,
) -> AppResult<OnlineSearchPage> {
    get_audius_trending(limit.unwrap_or(20), offset.unwrap_or(0)).await
}

#[tauri::command]
pub async fn search_online_radio(
    query: Option<String>,
    category: Option<String>,
    limit: Option<u32>,
    offset: Option<u32>,
) -> AppResult<OnlineSearchPage> {
    search_radio_stations(
        query.as_deref(),
        category.as_deref(),
        limit.unwrap_or(20),
        offset.unwrap_or(0),
    )
    .await
}

#[tauri::command]
pub async fn search_itunes_music(
    query: String,
    limit: Option<u32>,
    offset: Option<u32>,
) -> AppResult<OnlineSearchPage> {
    search_itunes_tracks(&query, limit.unwrap_or(20), offset.unwrap_or(0)).await
}

#[tauri::command]
pub async fn fetch_track_lyrics(
    track_path: String,
    title: String,
    artist: String,
    album: String,
    duration_ms: i64,
    is_online: bool,
    state: State<'_, AppState>,
) -> AppResult<Option<LyricsPayload>> {
    if !is_online {
        if let Some(local) = read_lyrics_for_track(Path::new(&track_path)) {
            return Ok(Some(local));
        }
    }
    fetch_lrclib_lyrics(
        &title,
        &artist,
        &album,
        duration_ms,
        &state.lyrics_cache_dir,
    )
    .await
}

#[tauri::command]
pub async fn download_online_track(
    stream_url: String,
    title: String,
    artist: String,
    album: String,
    duration_ms: i64,
    cover_url: Option<String>,
    state: State<'_, AppState>,
) -> AppResult<Track> {
    let (file_path, cached_cover) = download_remote_audio_to_dir(
        &stream_url,
        &title,
        &artist,
        cover_url.as_deref(),
        &state.downloads_dir,
        &state.cover_cache_dir,
    )
    .await?;

    let folder_str = state.downloads_dir.to_string_lossy().to_string();
    let _ = state.db.add_folder(&folder_str);

    let mut meta = extract_track_metadata(&file_path, &state.cover_cache_dir);
    if !title.trim().is_empty() {
        meta.title = title.trim().to_string();
    }
    if !artist.trim().is_empty() {
        meta.artist = artist.trim().to_string();
        meta.album_artist = artist.trim().to_string();
    }
    if !album.trim().is_empty() {
        meta.album = album.trim().to_string();
    }
    if meta.duration_ms <= 0 && duration_ms > 0 {
        meta.duration_ms = duration_ms;
    }
    if meta.cover_path.is_none() {
        meta.cover_path = cached_cover;
    }

    state.db.upsert_track(&meta)?;
    let path_str = file_path.to_string_lossy().to_string();
    let tracks = state.db.list_tracks()?;
    tracks
        .into_iter()
        .find(|t| t.path == path_str)
        .ok_or_else(|| AppError::Internal("下载入库后未找到曲目记录".into()))
}

#[tauri::command]
pub fn reveal_in_file_manager(path: String) -> AppResult<()> {
    let target = Path::new(&path);
    if !target.exists() {
        return Err(AppError::NotFound("本地文件不存在或已被移动".into()));
    }
    #[cfg(target_os = "macos")]
    {
        std::process::Command::new("open")
            .args(["-R", &path])
            .spawn()?;
    }
    #[cfg(target_os = "windows")]
    {
        std::process::Command::new("explorer")
            .args([format!("/select,{path}")])
            .spawn()?;
    }
    #[cfg(target_os = "linux")]
    {
        if let Some(parent) = target.parent() {
            std::process::Command::new("xdg-open").arg(parent).spawn()?;
        }
    }
    Ok(())
}

#[tauri::command]
pub async fn search_netease(
    query: String,
    limit: u32,
    offset: u32,
) -> AppResult<crate::models::CatalogPage> {
    crate::online::netease::search(&query, limit, offset).await
}

#[tauri::command]
pub async fn netease_view(
    app: AppHandle,
    request: crate::online::netease_view::Action,
) -> AppResult<()> {
    crate::online::netease_view::update(app, request)
}

use crate::online::qq;

type QqState<'a> = State<'a, tokio::sync::Mutex<qq::QqAccount>>;

#[tauri::command]
pub async fn qq_login(state: QqState<'_>) -> AppResult<qq::Status> {
    state.lock().await.start()
}

#[tauri::command]
pub async fn qq_status(state: QqState<'_>) -> AppResult<qq::Status> {
    state.lock().await.status()
}

#[tauri::command]
pub async fn qq_logout(state: QqState<'_>) -> AppResult<()> {
    state.lock().await.clear();
    Ok(())
}

#[tauri::command]
pub async fn qq_playlists(state: QqState<'_>) -> AppResult<Vec<qq::Playlist>> {
    let client = state.lock().await.client()?;
    qq::playlists(client).await
}

#[tauri::command]
pub async fn qq_songs(
    state: QqState<'_>,
    id: String,
    page: u32,
) -> AppResult<crate::models::CatalogPage> {
    let client = state.lock().await.client()?;
    qq::songs(client, id, page).await
}
