import { useRef, useState } from "react";
import { useVirtualizer } from "@tanstack/react-virtual";
import {
  ArrowDown,
  ArrowUp,
  FolderOpen,
  Heart,
  Info,
  ListPlus,
  MoreHorizontal,
  Play,
  Trash2,
  Volume2,
} from "lucide-react";
import { CoverArt } from "@/components/CoverArt";
import { formatAudioBadge, formatDurationMs, formatError } from "@/lib/format";
import { revealInFileManager } from "@/lib/ipc";
import { useLibraryStore } from "@/stores/libraryStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { SortField, Track } from "@/types/app";

interface TrackListProps {
  tracks: Track[];
  playlistId?: number | null;
  showSortHeader?: boolean;
}

export function TrackList({
  tracks,
  playlistId = null,
  showSortHeader = true,
}: TrackListProps) {
  const parentRef = useRef<HTMLDivElement>(null);
  const [ctxMenu, setCtxMenu] = useState<{
    x: number;
    y: number;
    track: Track;
    index: number;
  } | null>(null);

  const openFloatingMenu = (
    clientX: number,
    clientY: number,
    track: Track,
    index: number
  ) => {
    const menuWidth = 200;
    const menuHeight = 290;
    setCtxMenu({
      x: Math.max(8, Math.min(clientX, window.innerWidth - menuWidth - 8)),
      y: Math.max(8, Math.min(clientY, window.innerHeight - menuHeight - 8)),
      track,
      index,
    });
  };

  const setDetailTrack = useUiStore((s) => s.setDetailTrack);

  const currentTrackId = usePlayerStore((s) => s.currentTrack?.id ?? null);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTracks = usePlayerStore((s) => s.playTracks);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const playNextInQueue = usePlayerStore((s) => s.playNextInQueue);
  const appendToQueue = usePlayerStore((s) => s.appendToQueue);
  const syncTrackFavorite = usePlayerStore((s) => s._syncTrackFavorite);

  const sortField = useLibraryStore((s) => s.sortField);
  const sortOrder = useLibraryStore((s) => s.sortOrder);
  const setSort = useLibraryStore((s) => s.setSort);
  const playlists = useLibraryStore((s) => s.playlists);
  const toggleTrackFavorite = useLibraryStore((s) => s.toggleTrackFavorite);
  const addTrackToExistingPlaylist = useLibraryStore(
    (s) => s.addTrackToExistingPlaylist
  );
  const removeTrackFromExistingPlaylist = useLibraryStore(
    (s) => s.removeTrackFromExistingPlaylist
  );

  const virtualizer = useVirtualizer({
    count: tracks.length,
    getScrollElement: () => parentRef.current,
    estimateSize: () => 56,
    overscan: 12,
  });

  const handleToggleFavorite = async (track: Track) => {
    await toggleTrackFavorite(track.id);
    syncTrackFavorite(track.id, !track.isFavorite);
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortOrder === "asc" ? (
      <ArrowUp className="inline h-3 w-3 text-rose-400" />
    ) : (
      <ArrowDown className="inline h-3 w-3 text-rose-400" />
    );
  };

  return (
    <div
      className="flex min-h-0 flex-1 flex-col"
      onClick={() => {
        if (ctxMenu !== null) setCtxMenu(null);
      }}
    >
      {showSortHeader && (
        <div className="grid grid-cols-[40px_minmax(200px,2.2fr)_minmax(130px,1.2fr)_minmax(130px,1.2fr)_90px_76px] items-center gap-3 border-b border-white/[0.06] px-4 py-2 text-[11px] font-medium tracking-wider text-zinc-500 uppercase select-none">
          <div className="text-center">#</div>
          <button
            type="button"
            onClick={() => setSort("title")}
            className="flex items-center gap-1 text-left hover:text-zinc-200"
          >
            <span>标题</span>
            {renderSortIcon("title")}
          </button>
          <button
            type="button"
            onClick={() => setSort("artist")}
            className="flex items-center gap-1 text-left hover:text-zinc-200"
          >
            <span>歌手</span>
            {renderSortIcon("artist")}
          </button>
          <button
            type="button"
            onClick={() => setSort("album")}
            className="flex items-center gap-1 text-left hover:text-zinc-200"
          >
            <span>专辑</span>
            {renderSortIcon("album")}
          </button>
          <div className="text-right">格式</div>
          <button
            type="button"
            onClick={() => setSort("durationMs")}
            className="flex items-center justify-end gap-1 hover:text-zinc-200"
          >
            <span>时长</span>
            {renderSortIcon("durationMs")}
          </button>
        </div>
      )}

      <div ref={parentRef} className="min-h-0 flex-1 overflow-y-auto px-2 py-1">
        <div
          style={{
            height: `${virtualizer.getTotalSize()}px`,
            width: "100%",
            position: "relative",
          }}
        >
          {virtualizer.getVirtualItems().map((virtualRow) => {
            const track = tracks[virtualRow.index];
            if (!track) return null;
            const isCurrent = currentTrackId === track.id;
            const badge = formatAudioBadge(
              track.format,
              track.sampleRate,
              track.bitrateKbps
            );

            return (
              <div
                key={track.id}
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  width: "100%",
                  height: `${virtualRow.size}px`,
                  transform: `translateY(${virtualRow.start}px)`,
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openFloatingMenu(e.clientX, e.clientY, track, virtualRow.index);
                }}
                onDoubleClick={() => {
                  if (isCurrent) {
                    void togglePlay();
                  } else {
                    void playTracks(tracks, virtualRow.index);
                  }
                }}
                className={`group grid grid-cols-[40px_minmax(200px,2.2fr)_minmax(130px,1.2fr)_minmax(130px,1.2fr)_90px_76px] items-center gap-3 rounded-xl px-2 text-sm transition-colors select-none ${
                  isCurrent
                    ? "bg-rose-500/12 text-rose-300"
                    : "text-zinc-200 hover:bg-white/[0.05]"
                }`}
              >
                {/* Index / Play button */}
                <div className="flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => {
                      if (isCurrent) {
                        void togglePlay();
                      } else {
                        void playTracks(tracks, virtualRow.index);
                      }
                    }}
                    className="flex h-7 w-7 items-center justify-center rounded-full text-xs text-zinc-400 hover:text-white"
                  >
                    {isCurrent && isPlaying ? (
                      <Volume2 className="h-3.5 w-3.5 text-rose-400" />
                    ) : (
                      <>
                        <span className="tabular-nums group-hover:hidden">
                          {virtualRow.index + 1}
                        </span>
                        <Play className="hidden h-3.5 w-3.5 fill-current text-white group-hover:block" />
                      </>
                    )}
                  </button>
                </div>

                {/* Cover + Title */}
                <div className="flex min-w-0 items-center gap-3">
                  <CoverArt
                    coverPath={track.coverPath}
                    alt={track.title}
                    className="h-9 w-9 rounded-lg"
                  />
                  <div className="min-w-0">
                    <div
                      className={`truncate text-[13px] font-medium ${
                        isCurrent ? "text-rose-400" : "text-zinc-100"
                      }`}
                    >
                      {track.title}
                    </div>
                  </div>
                </div>

                {/* Artist */}
                <div className="truncate text-xs text-zinc-400">
                  {track.artist}
                </div>

                {/* Album */}
                <div className="truncate text-xs text-zinc-400">
                  {track.album}
                </div>

                {/* Format badge */}
                <div className="flex justify-end">
                  {badge && (
                    <span className="rounded bg-white/[0.06] px-1.5 py-0.5 text-[10px] font-medium text-zinc-400">
                      {badge}
                    </span>
                  )}
                </div>

                {/* Actions + Duration */}
                <div className="relative flex items-center justify-end gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      void handleToggleFavorite(track);
                    }}
                    title={track.isFavorite ? "取消喜欢" : "我喜欢"}
                    className={`rounded p-1 transition-colors ${
                      track.isFavorite
                        ? "text-rose-400"
                        : "text-zinc-500 opacity-0 group-hover:opacity-100 hover:text-zinc-200"
                    }`}
                  >
                    <Heart
                      className={`h-3.5 w-3.5 ${
                        track.isFavorite ? "fill-current" : ""
                      }`}
                    />
                  </button>

                  <span className="w-9 text-right text-xs tabular-nums text-zinc-500 group-hover:hidden">
                    {formatDurationMs(track.durationMs)}
                  </span>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      const rect = e.currentTarget.getBoundingClientRect();
                      openFloatingMenu(
                        rect.right - 190,
                        rect.bottom + 6,
                        track,
                        virtualRow.index
                      );
                    }}
                    className="hidden rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white group-hover:block"
                    title="更多操作"
                  >
                    <MoreHorizontal className="h-4 w-4" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {ctxMenu && (
        <div
          style={{ left: ctxMenu.x, top: ctxMenu.y }}
          onClick={(e) => e.stopPropagation()}
          className="glass-bar fixed z-50 w-48 rounded-xl border border-white/12 p-1.5 text-xs text-zinc-200 shadow-2xl"
        >
          <button
            type="button"
            onClick={() => {
              void playTracks(tracks, ctxMenu.index);
              setCtxMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
          >
            <Play className="h-3.5 w-3.5" />
            <span>立即播放</span>
          </button>
          <button
            type="button"
            onClick={() => {
              playNextInQueue(ctxMenu.track);
              setCtxMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
          >
            <ListPlus className="h-3.5 w-3.5" />
            <span>下一首播放</span>
          </button>
          <button
            type="button"
            onClick={() => {
              appendToQueue(ctxMenu.track);
              setCtxMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
          >
            <ListPlus className="h-3.5 w-3.5" />
            <span>添加到播放队列</span>
          </button>
          <button
            type="button"
            onClick={() => {
              void handleToggleFavorite(ctxMenu.track);
              setCtxMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
          >
            <Heart
              className={`h-3.5 w-3.5 ${
                ctxMenu.track.isFavorite ? "fill-rose-400 text-rose-400" : ""
              }`}
            />
            <span>{ctxMenu.track.isFavorite ? "取消喜欢" : "添加到我喜欢"}</span>
          </button>
          <div className="my-1 border-t border-white/10" />
          <button
            type="button"
            onClick={() => {
              setDetailTrack(ctxMenu.track);
              setCtxMenu(null);
            }}
            className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
          >
            <Info className="h-3.5 w-3.5" />
            <span>查看曲目详情</span>
          </button>
          {!ctxMenu.track.isOnline && (
            <button
              type="button"
              onClick={() => {
                void revealInFileManager(ctxMenu.track.path).catch((err) => {
                  useToastStore
                    .getState()
                    .push(`无法定位文件：${formatError(err)}`, "error");
                });
                setCtxMenu(null);
              }}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>在 Finder 中显示</span>
            </button>
          )}
          {playlists.length > 0 && (
            <>
              <div className="my-1 border-t border-white/10" />
              <div className="px-2.5 py-1 text-[10px] text-zinc-500">
                添加到歌单
              </div>
              {playlists.map((pl) => (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => {
                    void addTrackToExistingPlaylist(pl.id, ctxMenu.track.id);
                    setCtxMenu(null);
                  }}
                  className="block w-full truncate rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                >
                  {pl.name}
                </button>
              ))}
            </>
          )}
          {playlistId !== null && (
            <>
              <div className="my-1 border-t border-white/10" />
              <button
                type="button"
                onClick={() => {
                  void removeTrackFromExistingPlaylist(
                    playlistId,
                    ctxMenu.track.id
                  );
                  setCtxMenu(null);
                }}
                className="flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-rose-400 hover:bg-rose-500/15"
              >
                <Trash2 className="h-3.5 w-3.5" />
                <span>从当前歌单移除</span>
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
