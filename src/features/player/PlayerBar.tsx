import {
  Heart,
  ListMusic,
  Maximize2,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from "lucide-react";
import { CoverArt } from "@/components/CoverArt";
import { formatDurationSec } from "@/lib/format";
import { useLibraryStore } from "@/stores/libraryStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useUiStore } from "@/stores/uiStore";

export function PlayerBar() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const shuffle = usePlayerStore((s) => s.shuffle);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const prev = usePlayerStore((s) => s.prev);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const syncTrackFavorite = usePlayerStore((s) => s._syncTrackFavorite);

  const toggleTrackFavorite = useLibraryStore((s) => s.toggleTrackFavorite);
  const isQueueOpen = useUiStore((s) => s.isQueueOpen);
  const toggleQueue = useUiStore((s) => s.toggleQueue);
  const toggleImmersive = useUiStore((s) => s.toggleImmersive);

  const progressPct = duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <footer className="glass-bar flex h-20 shrink-0 items-center justify-between border-t border-white/[0.08] px-5 select-none">
      {/* Left: current track info */}
      <div className="flex w-72 min-w-0 items-center gap-3">
        <button
          type="button"
          onClick={() => {
            if (currentTrack) toggleImmersive();
          }}
          disabled={!currentTrack}
          className="group relative shrink-0 disabled:cursor-default"
          title={currentTrack ? "展开沉浸式歌词页" : undefined}
        >
          <CoverArt
            coverPath={currentTrack?.coverPath}
            alt={currentTrack?.title ?? "未在播放"}
            className="h-12 w-12 rounded-xl"
            iconClassName="h-5 w-5"
          />
          {currentTrack && (
            <div className="absolute inset-0 flex items-center justify-center rounded-xl bg-black/45 opacity-0 transition-opacity group-hover:opacity-100">
              <Maximize2 className="h-4 w-4 text-white" />
            </div>
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-medium text-zinc-100">
            {currentTrack ? currentTrack.title : "未在播放"}
          </div>
          <div className="truncate text-xs text-zinc-400">
            {currentTrack
              ? `${currentTrack.artist} · ${currentTrack.album}`
              : "选择一首本地音乐开始聆听"}
          </div>
        </div>

        {currentTrack && (
          <button
            type="button"
            onClick={() => {
              void toggleTrackFavorite(currentTrack.id).then(() => {
                syncTrackFavorite(currentTrack.id, !currentTrack.isFavorite);
              });
            }}
            className={`rounded-lg p-1.5 transition-colors ${
              currentTrack.isFavorite
                ? "text-rose-400"
                : "text-zinc-500 hover:text-zinc-200"
            }`}
            title={currentTrack.isFavorite ? "取消喜欢" : "我喜欢"}
          >
            <Heart
              className={`h-4 w-4 ${currentTrack.isFavorite ? "fill-current" : ""}`}
            />
          </button>
        )}
      </div>

      {/* Center: playback controls & timeline */}
      <div className="flex max-w-xl flex-1 flex-col items-center gap-1.5 px-6">
        <div className="flex items-center gap-4">
          <button
            type="button"
            onClick={toggleShuffle}
            aria-label="随机播放"
            title={shuffle ? "随机播放：开" : "随机播放：关"}
            className={`transition-colors ${
              shuffle ? "text-rose-400" : "text-zinc-500 hover:text-zinc-200"
            }`}
          >
            <Shuffle className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void prev()}
            aria-label="上一首"
            className="text-zinc-300 transition-colors hover:text-white"
          >
            <SkipBack className="h-4 w-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={() => void togglePlay()}
            aria-label={isPlaying ? "暂停" : "播放"}
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white text-zinc-950 shadow-md transition-transform hover:scale-105 active:scale-95"
          >
            {isPlaying ? (
              <Pause className="h-4 w-4 fill-current" />
            ) : (
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            )}
          </button>

          <button
            type="button"
            onClick={() => void next(true)}
            aria-label="下一首"
            className="text-zinc-300 transition-colors hover:text-white"
          >
            <SkipForward className="h-4 w-4 fill-current" />
          </button>

          <button
            type="button"
            onClick={cycleRepeatMode}
            aria-label="循环模式"
            title={
              repeatMode === "one"
                ? "单曲循环"
                : repeatMode === "all"
                  ? "列表循环"
                  : "顺序播放"
            }
            className={`transition-colors ${
              repeatMode !== "off"
                ? "text-rose-400"
                : "text-zinc-500 hover:text-zinc-200"
            }`}
          >
            {repeatMode === "one" ? (
              <Repeat1 className="h-3.5 w-3.5" />
            ) : (
              <Repeat className="h-3.5 w-3.5" />
            )}
          </button>
        </div>

        <div className="flex w-full items-center gap-2.5 text-[11px] tabular-nums text-zinc-400">
          <span className="w-9 text-right">{formatDurationSec(currentTime)}</span>
          <div className="relative flex flex-1 items-center">
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(currentTime, duration || 1)}
              disabled={!currentTrack}
              onChange={(e) => seek(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #fb7185 ${progressPct}%, rgba(255,255,255,0.14) ${progressPct}%)`,
              }}
              className="range-slider h-1 w-full cursor-pointer appearance-none rounded-full disabled:cursor-default"
            />
          </div>
          <span className="w-9">{formatDurationSec(duration)}</span>
        </div>
      </div>

      {/* Right: volume & queue toggle */}
      <div className="flex w-72 items-center justify-end gap-3">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={toggleMute}
            className="text-zinc-400 transition-colors hover:text-white"
            title={isMuted ? "取消静音" : "静音"}
          >
            {isMuted || volume === 0 ? (
              <VolumeX className="h-4 w-4" />
            ) : (
              <Volume2 className="h-4 w-4" />
            )}
          </button>
          <input
            type="range"
            min={0}
            max={1}
            step={0.01}
            value={isMuted ? 0 : volume}
            onChange={(e) => setVolume(Number(e.target.value))}
            style={{
              background: `linear-gradient(to right, #e4e4e7 ${(isMuted ? 0 : volume) * 100}%, rgba(255,255,255,0.15) ${(isMuted ? 0 : volume) * 100}%)`,
            }}
            className="range-slider h-1 w-24 cursor-pointer appearance-none rounded-full"
          />
        </div>

        <button
          type="button"
          onClick={toggleQueue}
          aria-label="播放队列"
          title="播放队列"
          className={`rounded-lg p-2 transition-colors ${
            isQueueOpen
              ? "bg-rose-500/20 text-rose-400"
              : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
          }`}
        >
          <ListMusic className="h-4 w-4" />
        </button>
      </div>
    </footer>
  );
}
