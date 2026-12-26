import { useMemo } from "react";
import {
  FolderPlus,
  Music,
  Play,
  RefreshCw,
  Search,
  X,
} from "lucide-react";
import { DiscoverView } from "@/features/discover/DiscoverView";
import { AlbumsView } from "@/features/library/AlbumsView";
import { ArtistsView } from "@/features/library/ArtistsView";
import { TrackList } from "@/features/library/TrackList";
import { PlaylistView } from "@/features/playlist/PlaylistView";
import { SettingsView } from "@/features/settings/SettingsView";
import { useLibraryStore } from "@/stores/libraryStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useUiStore } from "@/stores/uiStore";
import type { AppInfo, NavSection } from "@/types/app";

interface MainViewProps {
  appInfo: AppInfo | null;
  ipcStatus: "checking" | "connected" | "error";
  ipcError: string | null;
}

const SECTION_META: Record<
  Exclude<NavSection, "playlist">,
  { title: string; subtitle: string }
> = {
  discover: {
    title: "在线发现",
    subtitle: "查看 QQ 音乐歌单、浏览网易云榜单、试听音乐与收听全球电台",
  },
  songs: { title: "全部歌曲", subtitle: "本地无损与高解析音乐曲库" },
  albums: { title: "专辑", subtitle: "按专辑封面浏览你的音乐收藏" },
  artists: { title: "歌手", subtitle: "按音乐人快速检索曲目" },
  recent: { title: "最近播放", subtitle: "回顾你近期聆听的旋律" },
  favorites: { title: "我喜欢的", subtitle: "珍藏的红心曲目" },
  settings: { title: "设置", subtitle: "曲库目录、均衡器、主题与快捷键" },
};

export function MainView({ appInfo, ipcStatus, ipcError }: MainViewProps) {
  const activeSection = useUiStore((s) => s.activeSection);
  const activePlaylistId = useUiStore((s) => s.activePlaylistId);
  const searchQuery = useUiStore((s) => s.searchQuery);
  const setSearchQuery = useUiStore((s) => s.setSearchQuery);

  const tracks = useLibraryStore((s) => s.tracks);
  const isScanning = useLibraryStore((s) => s.isScanning);
  const scanProgress = useLibraryStore((s) => s.scanProgress);
  const sortField = useLibraryStore((s) => s.sortField);
  const sortOrder = useLibraryStore((s) => s.sortOrder);
  const importFolderAndScan = useLibraryStore((s) => s.importFolderAndScan);
  const rescanAll = useLibraryStore((s) => s.rescanAll);

  const playTracks = usePlayerStore((s) => s.playTracks);

  const libraryStats = useMemo(() => {
    const totalMs = tracks.reduce((acc, t) => acc + (t.durationMs || 0), 0);
    const totalHours = (totalMs / 3_600_000).toFixed(1);
    const losslessCount = tracks.filter((t) =>
      ["FLAC", "WAV", "ALAC", "AIFF", "AIF"].includes(t.format.toUpperCase())
    ).length;
    const losslessPct =
      tracks.length > 0 ? Math.round((losslessCount / tracks.length) * 100) : 0;
    return { totalHours, losslessCount, losslessPct };
  }, [tracks]);

  const filteredTracks = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let list = tracks;

    if (activeSection === "favorites") {
      list = list.filter((t) => t.isFavorite);
    } else if (activeSection === "recent") {
      list = list
        .filter((t) => t.lastPlayedAt !== null)
        .slice()
        .sort((a, b) => (b.lastPlayedAt ?? 0) - (a.lastPlayedAt ?? 0));
    }

    if (q) {
      list = list.filter(
        (t) =>
          t.title.toLowerCase().includes(q) ||
          t.artist.toLowerCase().includes(q) ||
          t.album.toLowerCase().includes(q)
      );
    }

    if (activeSection !== "recent") {
      const dir = sortOrder === "asc" ? 1 : -1;
      list = list.slice().sort((a, b) => {
        if (sortField === "addedAt") return (a.addedAt - b.addedAt) * dir;
        if (sortField === "durationMs")
          return (a.durationMs - b.durationMs) * dir;
        return a[sortField].localeCompare(b[sortField], "zh-CN") * dir;
      });
    }

    return list;
  }, [tracks, searchQuery, activeSection, sortField, sortOrder]);

  const meta =
    activeSection === "playlist"
      ? { title: "歌单", subtitle: "自建精选音乐集合" }
      : SECTION_META[activeSection];

  return (
    <main className="relative flex min-w-0 flex-1 flex-col overflow-hidden">
      {/* Top draggable toolbar */}
      <header
        data-tauri-drag-region
        className="flex h-14 shrink-0 items-center justify-between gap-4 border-b border-white/[0.06] px-6"
      >
        {activeSection !== "discover" && activeSection !== "settings" ? (
          <div className="relative w-72 max-w-full">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="搜索本地歌曲、歌手或专辑..."
              className="w-full rounded-full border border-white/[0.08] bg-white/[0.05] py-1.5 pr-8 pl-9 text-xs text-zinc-100 placeholder:text-zinc-500 transition-colors focus:border-rose-400/50 focus:bg-white/[0.08] focus:outline-none"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 text-zinc-500 hover:text-zinc-200"
              >
                <X className="h-3.5 w-3.5" />
              </button>
            )}
          </div>
        ) : (
          <div data-tauri-drag-region className="flex-1" />
        )}

        <div className="flex items-center gap-2.5">
          {isScanning && scanProgress && (
            <div className="flex items-center gap-2 rounded-full border border-rose-400/30 bg-rose-500/10 px-3 py-1 text-[11px] text-rose-300">
              <RefreshCw className="h-3 w-3 animate-spin" />
              <span>
                扫描中 {scanProgress.scanned}/{scanProgress.total}
              </span>
            </div>
          )}

          <div className="hidden items-center gap-1.5 rounded-full border border-white/[0.08] bg-white/[0.04] px-3 py-1 text-[11px] text-zinc-300 sm:flex">
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                ipcStatus === "connected"
                  ? "bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.8)]"
                  : ipcStatus === "error"
                    ? "bg-rose-400"
                    : "bg-amber-400 animate-pulse"
              }`}
            />
            {ipcStatus === "connected" && appInfo ? (
              <span>
                v{appInfo.version} · {tracks.length} 首
              </span>
            ) : ipcStatus === "error" ? (
              <span title={ipcError ?? undefined}>IPC 异常</span>
            ) : (
              <span>连接中...</span>
            )}
          </div>
        </div>
      </header>

      {/* Main body */}
      <div className="flex min-h-0 flex-1 flex-col px-7 pt-6 pb-2">
        {activeSection !== "playlist" && (
          <div className="mb-5 flex shrink-0 items-end justify-between gap-4">
            <div>
              <h1 className="text-2xl font-semibold tracking-tight text-white">
                {meta.title}
              </h1>
              <p className="mt-1 text-xs text-zinc-400">
                {activeSection === "songs" && tracks.length > 0
                  ? `${tracks.length} 首曲目 · 共 ${libraryStats.totalHours} 小时 · 无损占比 ${libraryStats.losslessPct}%（${libraryStats.losslessCount} 首）`
                  : meta.subtitle}
              </p>
            </div>

            {activeSection !== "settings" && activeSection !== "discover" && (
              <div className="flex items-center gap-2">
                {filteredTracks.length > 0 && (
                  <button
                    type="button"
                    onClick={() => void playTracks(filteredTracks, 0)}
                    className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-4 py-2 text-xs font-medium text-white shadow-lg shadow-rose-500/20 transition-all hover:bg-rose-400 active:scale-[0.98]"
                  >
                    <Play className="h-3.5 w-3.5 fill-current" />
                    <span>全部播放</span>
                  </button>
                )}

                <button
                  type="button"
                  disabled={isScanning}
                  onClick={() => void rescanAll()}
                  title="刷新曲库"
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-2 text-xs text-zinc-200 transition-colors hover:bg-white/10 disabled:opacity-50"
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${isScanning ? "animate-spin" : ""}`}
                  />
                  <span>刷新</span>
                </button>

                <button
                  type="button"
                  onClick={() => void importFolderAndScan()}
                  className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3.5 py-2 text-xs font-medium text-zinc-100 transition-colors hover:bg-white/12"
                >
                  <FolderPlus className="h-3.5 w-3.5" />
                  <span>添加文件夹</span>
                </button>
              </div>
            )}
          </div>
        )}

        {activeSection === "discover" ? (
          <DiscoverView />
        ) : activeSection === "settings" ? (
          <SettingsView />
        ) : activeSection === "playlist" && activePlaylistId !== null ? (
          <PlaylistView playlistId={activePlaylistId} />
        ) : tracks.length === 0 ? (
          <section className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-white/[0.07] bg-white/[0.025] p-10 text-center">
            <div className="mb-5 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-rose-500/25 via-fuchsia-500/20 to-indigo-500/25 ring-1 ring-white/10">
              <Music className="h-7 w-7 text-rose-400" />
            </div>
            <h2 className="text-base font-medium text-zinc-100">
              曲库还是空的
            </h2>
            <p className="mt-2 max-w-md text-xs leading-relaxed text-zinc-400">
              点击下方按钮选择存放本地音乐的文件夹，Rust 引擎将高速解析
              FLAC、MP3、M4A、WAV 等音频标签与专辑封面并写入本地 SQLite 曲库。
            </p>
            <button
              type="button"
              onClick={() => void importFolderAndScan()}
              className="mt-6 inline-flex items-center gap-2 rounded-full bg-rose-500 px-5 py-2.5 text-xs font-medium text-white shadow-lg shadow-rose-500/25 transition-all hover:bg-rose-400 active:scale-[0.98]"
            >
              <FolderPlus className="h-4 w-4" />
              <span>选择本地音乐文件夹</span>
            </button>
          </section>
        ) : filteredTracks.length === 0 ? (
          <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
            没有匹配的曲目
          </div>
        ) : activeSection === "albums" ? (
          <AlbumsView tracks={filteredTracks} />
        ) : activeSection === "artists" ? (
          <ArtistsView tracks={filteredTracks} />
        ) : (
          <TrackList tracks={filteredTracks} />
        )}
      </div>
    </main>
  );
}
