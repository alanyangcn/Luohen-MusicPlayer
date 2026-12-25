import { create } from "zustand";
import { formatError } from "@/lib/format";
import {
  addMusicFolder,
  addTrackToPlaylist,
  createPlaylist,
  deletePlaylist,
  getPlaylistTracks,
  listMusicFolders,
  listPlaylists,
  listTracks,
  pickMusicFolder,
  recordTrackPlay,
  removeMusicFolder,
  removeTrackFromPlaylist,
  renamePlaylist,
  scanLibrary,
  toggleFavorite,
} from "@/lib/ipc";
import { useToastStore } from "@/stores/toastStore";
import type {
  FolderRecord,
  Playlist,
  ScanProgressEvent,
  SortField,
  SortOrder,
  Track,
} from "@/types/app";

interface LibraryState {
  folders: FolderRecord[];
  tracks: Track[];
  playlists: Playlist[];
  playlistTracks: Record<number, Track[]>;
  isLoading: boolean;
  isScanning: boolean;
  scanProgress: ScanProgressEvent | null;
  sortField: SortField;
  sortOrder: SortOrder;

  setScanProgress: (progress: ScanProgressEvent | null) => void;
  setSort: (field: SortField) => void;
  loadLibrary: () => Promise<void>;
  importFolderAndScan: () => Promise<void>;
  rescanAll: () => Promise<void>;
  removeFolder: (folderId: number) => Promise<void>;
  toggleTrackFavorite: (trackId: number) => Promise<void>;
  markTrackPlayed: (trackId: number) => Promise<void>;

  createNewPlaylist: (name: string) => Promise<Playlist | null>;
  renameExistingPlaylist: (id: number, name: string) => Promise<void>;
  deleteExistingPlaylist: (id: number) => Promise<void>;
  loadPlaylistTracks: (playlistId: number) => Promise<void>;
  addTrackToExistingPlaylist: (
    playlistId: number,
    trackId: number
  ) => Promise<void>;
  removeTrackFromExistingPlaylist: (
    playlistId: number,
    trackId: number
  ) => Promise<void>;
}

export const useLibraryStore = create<LibraryState>((set, get) => ({
  folders: [],
  tracks: [],
  playlists: [],
  playlistTracks: {},
  isLoading: false,
  isScanning: false,
  scanProgress: null,
  sortField: "addedAt",
  sortOrder: "desc",

  setScanProgress: (progress) => set({ scanProgress: progress }),

  setSort: (field) =>
    set((state) => ({
      sortField: field,
      sortOrder:
        state.sortField === field && state.sortOrder === "asc" ? "desc" : "asc",
    })),

  loadLibrary: async () => {
    set({ isLoading: true });
    try {
      const [folders, tracks, playlists] = await Promise.all([
        listMusicFolders(),
        listTracks(),
        listPlaylists(),
      ]);
      set({ folders, tracks, playlists });
    } catch (err) {
      useToastStore.getState().push(`加载曲库失败：${formatError(err)}`, "error");
    } finally {
      set({ isLoading: false });
    }
  },

  importFolderAndScan: async () => {
    try {
      const folderPath = await pickMusicFolder();
      if (!folderPath) return;
      await addMusicFolder(folderPath);
      const folders = await listMusicFolders();
      set({ folders });
      await get().rescanAll();
    } catch (err) {
      useToastStore.getState().push(`添加目录失败：${formatError(err)}`, "error");
    }
  },

  rescanAll: async () => {
    if (get().isScanning) return;
    set({ isScanning: true, scanProgress: null });
    try {
      const summary = await scanLibrary();
      const [tracks, playlists] = await Promise.all([
        listTracks(),
        listPlaylists(),
      ]);
      set({ tracks, playlists });
      useToastStore
        .getState()
        .push(
          `扫描完成：共 ${summary.totalFiles} 首（新增 ${summary.added}，更新 ${summary.updated}，跳过 ${summary.skipped}）`,
          "success"
        );
    } catch (err) {
      useToastStore.getState().push(`扫描失败：${formatError(err)}`, "error");
    } finally {
      set({ isScanning: false });
    }
  },

  removeFolder: async (folderId) => {
    try {
      await removeMusicFolder(folderId);
      const [folders, tracks, playlists] = await Promise.all([
        listMusicFolders(),
        listTracks(),
        listPlaylists(),
      ]);
      set({ folders, tracks, playlists });
      useToastStore.getState().push("已移除曲库文件夹", "info");
    } catch (err) {
      useToastStore.getState().push(`移除目录失败：${formatError(err)}`, "error");
    }
  },

  toggleTrackFavorite: async (trackId) => {
    try {
      const isFavorite = await toggleFavorite(trackId);
      set((state) => ({
        tracks: state.tracks.map((t) =>
          t.id === trackId ? { ...t, isFavorite } : t
        ),
        playlistTracks: Object.fromEntries(
          Object.entries(state.playlistTracks).map(([pid, list]) => [
            pid,
            list.map((t) => (t.id === trackId ? { ...t, isFavorite } : t)),
          ])
        ),
      }));
    } catch (err) {
      useToastStore.getState().push(`收藏操作失败：${formatError(err)}`, "error");
    }
  },

  markTrackPlayed: async (trackId) => {
    try {
      await recordTrackPlay(trackId);
      const now = Date.now();
      set((state) => ({
        tracks: state.tracks.map((t) =>
          t.id === trackId
            ? { ...t, playCount: t.playCount + 1, lastPlayedAt: now }
            : t
        ),
      }));
    } catch {
      // Non-critical telemetry
    }
  },

  createNewPlaylist: async (name) => {
    try {
      const created = await createPlaylist(name);
      const playlists = await listPlaylists();
      set({ playlists });
      useToastStore.getState().push(`已创建歌单「${created.name}」`, "success");
      return created;
    } catch (err) {
      useToastStore.getState().push(`创建歌单失败：${formatError(err)}`, "error");
      return null;
    }
  },

  renameExistingPlaylist: async (id, name) => {
    try {
      await renamePlaylist(id, name);
      const playlists = await listPlaylists();
      set({ playlists });
      useToastStore.getState().push("歌单已重命名", "success");
    } catch (err) {
      useToastStore.getState().push(`重命名失败：${formatError(err)}`, "error");
    }
  },

  deleteExistingPlaylist: async (id) => {
    try {
      await deletePlaylist(id);
      const playlists = await listPlaylists();
      set((state) => {
        const nextCache = { ...state.playlistTracks };
        delete nextCache[id];
        return { playlists, playlistTracks: nextCache };
      });
      useToastStore.getState().push("已删除歌单", "info");
    } catch (err) {
      useToastStore.getState().push(`删除歌单失败：${formatError(err)}`, "error");
    }
  },

  loadPlaylistTracks: async (playlistId) => {
    try {
      const list = await getPlaylistTracks(playlistId);
      set((state) => ({
        playlistTracks: { ...state.playlistTracks, [playlistId]: list },
      }));
    } catch (err) {
      useToastStore.getState().push(`读取歌单曲目失败：${formatError(err)}`, "error");
    }
  },

  addTrackToExistingPlaylist: async (playlistId, trackId) => {
    try {
      await addTrackToPlaylist(playlistId, trackId);
      const [playlists, list] = await Promise.all([
        listPlaylists(),
        getPlaylistTracks(playlistId),
      ]);
      set((state) => ({
        playlists,
        playlistTracks: { ...state.playlistTracks, [playlistId]: list },
      }));
      useToastStore.getState().push("已添加到歌单", "success");
    } catch (err) {
      useToastStore.getState().push(`添加失败：${formatError(err)}`, "error");
    }
  },

  removeTrackFromExistingPlaylist: async (playlistId, trackId) => {
    try {
      await removeTrackFromPlaylist(playlistId, trackId);
      const [playlists, list] = await Promise.all([
        listPlaylists(),
        getPlaylistTracks(playlistId),
      ]);
      set((state) => ({
        playlists,
        playlistTracks: { ...state.playlistTracks, [playlistId]: list },
      }));
      useToastStore.getState().push("已从歌单移除", "info");
    } catch (err) {
      useToastStore.getState().push(`移除失败：${formatError(err)}`, "error");
    }
  },
}));
