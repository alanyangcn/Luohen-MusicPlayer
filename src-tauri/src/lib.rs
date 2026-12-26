pub mod commands;
pub mod db;
pub mod error;
pub mod metadata;
pub mod models;
pub mod online;
pub mod scanner;

use std::sync::Arc;

use tauri::menu::{Menu, MenuItem};
use tauri::tray::{MouseButton, MouseButtonState, TrayIconBuilder, TrayIconEvent};
use tauri::{Emitter, Manager, WindowEvent};

use crate::commands::AppState;
use crate::db::DbState;

fn setup_tray(app: &tauri::App) -> tauri::Result<()> {
    let show_item = MenuItem::with_id(app, "show", "显示主窗口", true, None::<&str>)?;
    let play_item = MenuItem::with_id(app, "toggle_play", "播放 / 暂停", true, None::<&str>)?;
    let prev_item = MenuItem::with_id(app, "prev", "上一首", true, None::<&str>)?;
    let next_item = MenuItem::with_id(app, "next", "下一首", true, None::<&str>)?;
    let quit_item = MenuItem::with_id(app, "quit", "退出 Luohen MusicPlayer", true, None::<&str>)?;

    let menu = Menu::with_items(
        app,
        &[&show_item, &play_item, &prev_item, &next_item, &quit_item],
    )?;

    let mut builder = TrayIconBuilder::new()
        .menu(&menu)
        .show_menu_on_left_click(false)
        .tooltip("Luohen MusicPlayer")
        .on_menu_event(|app, event| match event.id.as_ref() {
            "show" => {
                if let Some(window) = app.get_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
            "toggle_play" => {
                let _ = app.emit("tray://toggle-play", ());
            }
            "prev" => {
                let _ = app.emit("tray://prev", ());
            }
            "next" => {
                let _ = app.emit("tray://next", ());
            }
            "quit" => {
                app.exit(0);
            }
            _ => {}
        })
        .on_tray_icon_event(|tray, event| {
            if let TrayIconEvent::Click {
                button: MouseButton::Left,
                button_state: MouseButtonState::Up,
                ..
            } = event
            {
                let app = tray.app_handle();
                if let Some(window) = app.get_window("main") {
                    let _ = window.show();
                    let _ = window.set_focus();
                }
            }
        });

    if let Some(icon) = app.default_window_icon() {
        builder = builder.icon(icon.clone());
    }

    builder.build(app)?;
    Ok(())
}

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(tokio::sync::Mutex::new(online::qq::QqAccount::default()))
        .plugin(tauri_plugin_dialog::init())
        .setup(|app| {
            let app_data_dir = app
                .path()
                .app_data_dir()
                .map_err(|e| format!("Failed to resolve app data dir: {e}"))?;
            let app_cache_dir = app
                .path()
                .app_cache_dir()
                .map_err(|e| format!("Failed to resolve app cache dir: {e}"))?;

            let db_path = app_data_dir.join("library.db");
            let cover_cache_dir = app_cache_dir.join("covers");
            let lyrics_cache_dir = app_cache_dir.join("lyrics");
            let downloads_dir = app
                .path()
                .audio_dir()
                .unwrap_or_else(|_| app_data_dir.clone())
                .join("LuohenDownloads");
            std::fs::create_dir_all(&cover_cache_dir)?;
            std::fs::create_dir_all(&lyrics_cache_dir)?;

            let db = Arc::new(
                DbState::open(&db_path)
                    .map_err(|e| format!("Failed to open SQLite database: {e}"))?,
            );

            app.manage(AppState {
                db,
                cover_cache_dir,
                lyrics_cache_dir,
                downloads_dir,
            });

            #[cfg(desktop)]
            {
                let _ = setup_tray(app);
            }

            Ok(())
        })
        .on_window_event(|window, event| {
            if let WindowEvent::CloseRequested { api, .. } = event {
                let _ = window.hide();
                api.prevent_close();
            }
        })
        .invoke_handler({
            let local: fn(tauri::ipc::Invoke<tauri::Wry>) -> bool = tauri::generate_handler![
                commands::netease_view,
                commands::qq_login,
                commands::qq_status,
                commands::qq_logout,
                commands::qq_playlists,
                commands::qq_songs,
                commands::ping,
                commands::get_app_info,
                commands::add_music_folder,
                commands::remove_music_folder,
                commands::list_music_folders,
                commands::scan_library,
                commands::list_tracks,
                commands::toggle_favorite,
                commands::record_track_play,
                commands::get_track_lyrics,
                commands::list_playlists,
                commands::create_playlist,
                commands::rename_playlist,
                commands::delete_playlist,
                commands::get_playlist_tracks,
                commands::add_track_to_playlist,
                commands::remove_track_from_playlist,
                commands::search_netease,
                commands::search_online_tracks,
                commands::get_trending_online_tracks,
                commands::search_online_radio,
                commands::search_itunes_music,
                commands::fetch_track_lyrics,
                commands::download_online_track,
                commands::reveal_in_file_manager,
            ];
            move |invoke| {
                if invoke.message.webview().label() != "main" {
                    invoke.resolver.reject("untrusted webview");
                    return true;
                }
                local(invoke)
            }
        })
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
