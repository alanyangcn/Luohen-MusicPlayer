export interface AppInfo {
  name: string;
  version: string;
  platform: string;
  arch: string;
  rustBackendReady: boolean;
}

export interface FolderRecord {
  id: number;
  path: string;
  addedAt: number;
}

export interface Track {
  id: number;
  path: string;
  title: string;
  artist: string;
  album: string;
  albumArtist: string;
  trackNumber: number | null;
  year: number | null;
  durationMs: number;
  bitrateKbps: number | null;
  sampleRate: number | null;
  format: string;
  fileSize: number;
  modifiedMs: number;
  coverPath: string | null;
  isFavorite: boolean;
  playCount: number;
  lastPlayedAt: number | null;
  addedAt: number;
  isOnline?: boolean;
  isLive?: boolean;
  source?: string;
}

export interface OnlineTrack {
  id: string;
  title: string;
  artist: string;
  album: string;
  durationMs: number;
  coverUrl: string | null;
  streamUrl: string;
  genre: string;
  playCount: number;
  format: string;
  source: string;
  isLive: boolean;
}

export interface OnlineSearchPage {
  items: OnlineTrack[];
  hasMore: boolean;
  nextOffset: number;
}

export interface Playlist {
  id: number;
  name: string;
  trackCount: number;
  createdAt: number;
  updatedAt: number;
}

export interface ScanProgressEvent {
  scanned: number;
  total: number;
  added: number;
  updated: number;
  skipped: number;
  removed: number;
  currentFile: string;
  done: boolean;
}

export interface ScanSummary {
  totalFiles: number;
  added: number;
  updated: number;
  skipped: number;
  removed: number;
}

export interface LyricsPayload {
  source: string;
  rawText: string;
}

export type NavSection =
  | "discover"
  | "songs"
  | "albums"
  | "artists"
  | "recent"
  | "favorites"
  | "playlist"
  | "settings";

export type SortField = "addedAt" | "title" | "artist" | "album" | "durationMs";
export type SortOrder = "asc" | "desc";
export type RepeatMode = "off" | "all" | "one";
export type ThemeMode = "dark" | "light";

export type CatalogSong = Pick<OnlineTrack, "id" | "title" | "artist" | "album" | "durationMs" | "coverUrl">;
export type CatalogPage = Omit<OnlineSearchPage, "items"> & { items: CatalogSong[] };

export interface QqStatus {
  phase: "idle" | "connecting" | "waiting" | "scanned" | "expired" | "refused" | "failed" | "signedIn";
  image: string | null;
}

export interface QqPlaylist {
  id: string;
  title: string;
  count: number;
}
