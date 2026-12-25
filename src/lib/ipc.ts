import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  AppInfo,
  FolderRecord,
  LyricsPayload,
  Playlist,
  ScanProgressEvent,
  ScanSummary,
  Track,
} from "@/types/app";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function toAssetUrl(filePath: string | null | undefined): string | null {
  if (!filePath) return null;
  if (!isTauriRuntime()) return filePath;
  return convertFileSrc(filePath);
}

export async function pingBackend(): Promise<string> {
  if (!isTauriRuntime()) return "pong (web-preview)";
  return invoke<string>("ping");
}

export async function getAppInfo(): Promise<AppInfo> {
  if (!isTauriRuntime()) {
    return {
      name: "Luohen MusicPlayer",
      version: "0.1.0",
      platform: "web",
      arch: "browser",
      rustBackendReady: false,
    };
  }
  return invoke<AppInfo>("get_app_info");
}

export async function pickMusicFolder(): Promise<string | null> {
  if (!isTauriRuntime()) return null;
  const selected = await open({
    directory: true,
    multiple: false,
    title: "选择本地音乐文件夹",
  });
  return typeof selected === "string" ? selected : null;
}

export async function addMusicFolder(path: string): Promise<FolderRecord> {
  return invoke<FolderRecord>("add_music_folder", { path });
}

export async function removeMusicFolder(folderId: number): Promise<number> {
  return invoke<number>("remove_music_folder", { folderId });
}

export async function listMusicFolders(): Promise<FolderRecord[]> {
  if (!isTauriRuntime()) return [];
  return invoke<FolderRecord[]>("list_music_folders");
}

export async function scanLibrary(): Promise<ScanSummary> {
  return invoke<ScanSummary>("scan_library");
}

export async function listenScanProgress(
  handler: (event: ScanProgressEvent) => void
): Promise<UnlistenFn> {
  if (!isTauriRuntime()) {
    return () => {};
  }
  return listen<ScanProgressEvent>("library://scan-progress", (e) => {
    handler(e.payload);
  });
}

export async function listTracks(): Promise<Track[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Track[]>("list_tracks");
}

export async function toggleFavorite(trackId: number): Promise<boolean> {
  return invoke<boolean>("toggle_favorite", { trackId });
}

export async function recordTrackPlay(trackId: number): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("record_track_play", { trackId });
}

export async function getTrackLyrics(
  trackPath: string
): Promise<LyricsPayload | null> {
  if (!isTauriRuntime()) return null;
  return invoke<LyricsPayload | null>("get_track_lyrics", { trackPath });
}

export async function listPlaylists(): Promise<Playlist[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Playlist[]>("list_playlists");
}

export async function createPlaylist(name: string): Promise<Playlist> {
  return invoke<Playlist>("create_playlist", { name });
}

export async function renamePlaylist(
  playlistId: number,
  newName: string
): Promise<void> {
  await invoke<void>("rename_playlist", { playlistId, newName });
}

export async function deletePlaylist(playlistId: number): Promise<void> {
  await invoke<void>("delete_playlist", { playlistId });
}

export async function getPlaylistTracks(playlistId: number): Promise<Track[]> {
  if (!isTauriRuntime()) return [];
  return invoke<Track[]>("get_playlist_tracks", { playlistId });
}

export async function addTrackToPlaylist(
  playlistId: number,
  trackId: number
): Promise<void> {
  await invoke<void>("add_track_to_playlist", { playlistId, trackId });
}

export async function removeTrackFromPlaylist(
  playlistId: number,
  trackId: number
): Promise<void> {
  await invoke<void>("remove_track_from_playlist", { playlistId, trackId });
}
