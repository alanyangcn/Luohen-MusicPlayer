import { convertFileSrc, invoke } from "@tauri-apps/api/core";
import { LogicalSize } from "@tauri-apps/api/dpi";
import { listen, type UnlistenFn } from "@tauri-apps/api/event";
import { getCurrentWindow } from "@tauri-apps/api/window";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  AppInfo,
  CatalogPage,
  FolderRecord,
  LyricsPayload,
  OnlineSearchPage,
  Playlist,
  QqStatus,
  QqPlaylist,
  ScanProgressEvent,
  ScanSummary,
  Track,
} from "@/types/app";

export function isTauriRuntime(): boolean {
  return typeof window !== "undefined" && "__TAURI_INTERNALS__" in window;
}

export function toAssetUrl(filePath: string | null | undefined): string | null {
  if (!filePath) return null;
  if (filePath.startsWith("http://") || filePath.startsWith("https://")) {
    return filePath;
  }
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

export async function searchOnlineTracks(
  query: string,
  limit = 20,
  offset = 0
): Promise<OnlineSearchPage> {
  if (!isTauriRuntime()) return { items: [], hasMore: false, nextOffset: 0 };
  return invoke<OnlineSearchPage>("search_online_tracks", {
    query,
    limit,
    offset,
  });
}

export async function getTrendingOnlineTracks(
  limit = 20,
  offset = 0
): Promise<OnlineSearchPage> {
  if (!isTauriRuntime()) return { items: [], hasMore: false, nextOffset: 0 };
  return invoke<OnlineSearchPage>("get_trending_online_tracks", {
    limit,
    offset,
  });
}

export async function searchOnlineRadio(
  query?: string,
  category?: string,
  limit = 20,
  offset = 0
): Promise<OnlineSearchPage> {
  if (!isTauriRuntime()) return { items: [], hasMore: false, nextOffset: 0 };
  return invoke<OnlineSearchPage>("search_online_radio", {
    query: query ?? null,
    category: category ?? null,
    limit,
    offset,
  });
}

export async function searchItunesMusic(
  query: string,
  limit = 20,
  offset = 0
): Promise<OnlineSearchPage> {
  if (!isTauriRuntime()) return { items: [], hasMore: false, nextOffset: 0 };
  return invoke<OnlineSearchPage>("search_itunes_music", {
    query,
    limit,
    offset,
  });
}

export async function fetchTrackLyrics(params: {
  trackPath: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  isOnline: boolean;
}): Promise<LyricsPayload | null> {
  if (!isTauriRuntime()) return null;
  return invoke<LyricsPayload | null>("fetch_track_lyrics", params);
}

export async function downloadOnlineTrack(params: {
  streamUrl: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  coverUrl: string | null;
}): Promise<Track> {
  return invoke<Track>("download_online_track", params);
}

export async function revealInFileManager(path: string): Promise<void> {
  if (!isTauriRuntime()) return;
  await invoke<void>("reveal_in_file_manager", { path });
}

export async function setWindowAlwaysOnTop(alwaysOnTop: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  await getCurrentWindow().setAlwaysOnTop(alwaysOnTop);
}

export async function setMiniWindowMode(enabled: boolean): Promise<void> {
  if (!isTauriRuntime()) return;
  const win = getCurrentWindow();
  if (enabled) {
    await win.setMinSize(new LogicalSize(360, 152));
    await win.setSize(new LogicalSize(390, 160));
    await win.setAlwaysOnTop(true);
  } else {
    await win.setAlwaysOnTop(false);
    await win.setMinSize(new LogicalSize(960, 640));
    await win.setSize(new LogicalSize(1200, 780));
  }
}

export async function listenFileDrop(handlers: {
  onEnter?: () => void;
  onLeave?: () => void;
  onDrop: (paths: string[]) => void;
}): Promise<UnlistenFn> {
  if (!isTauriRuntime()) return () => {};
  return getCurrentWindow().onDragDropEvent((event) => {
    const type = event.payload.type;
    if (type === "enter" || type === "over") {
      handlers.onEnter?.();
    } else if (type === "leave") {
      handlers.onLeave?.();
    } else if (type === "drop") {
      handlers.onLeave?.();
      handlers.onDrop(event.payload.paths);
    }
  });
}

export function searchNetease(query: string, limit: number, offset: number) {
  return invoke<CatalogPage>("search_netease", { query, limit, offset });
}

export type NeteaseViewRequest =
  | { action: "library" | "reload" | "resize" | "close" }
  | { action: "song"; id: string };

export function updateNeteaseView(request: NeteaseViewRequest) {
  return invoke<void>("netease_view", { request });
}

export const qqMusic = {
  login: () => invoke<QqStatus>("qq_login"),
  status: () => invoke<QqStatus>("qq_status"),
  logout: () => invoke<void>("qq_logout"),
  playlists: () => invoke<QqPlaylist[]>("qq_playlists"),
  songs: (id: string, page: number) => invoke<CatalogPage>("qq_songs", { id, page }),
};
