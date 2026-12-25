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
