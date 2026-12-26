import { useEffect, useMemo, useRef, useState } from "react";
import {
  Heart,
  Info,
  ListMusic,
  Maximize2,
  Minimize2,
  MoonStar,
  Pause,
  Pin,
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
import { setMiniWindowMode, setWindowAlwaysOnTop } from "@/lib/ipc";
import { findActiveLyricIndex } from "@/lib/lrcParser";
import { useLibraryStore } from "@/stores/libraryStore";
import { useLyricsStore } from "@/stores/lyricsStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";

const PLAYBACK_RATES = [0.75, 1, 1.25, 1.5, 2] as const;

export function PlayerBar() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const volume = usePlayerStore((s) => s.volume);
  const isMuted = usePlayerStore((s) => s.isMuted);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const playbackRate = usePlayerStore((s) => s.playbackRate);
  const sleepTimerEndAt = usePlayerStore((s) => s.sleepTimerEndAt);
  const sleepAfterCurrent = usePlayerStore((s) => s.sleepAfterCurrent);

  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const prev = usePlayerStore((s) => s.prev);
  const seek = usePlayerStore((s) => s.seek);
  const setVolume = usePlayerStore((s) => s.setVolume);
  const toggleMute = usePlayerStore((s) => s.toggleMute);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const setPlaybackRate = usePlayerStore((s) => s.setPlaybackRate);
  const setSleepTimer = usePlayerStore((s) => s.setSleepTimer);
  const setSleepAfterCurrent = usePlayerStore((s) => s.setSleepAfterCurrent);
  const clearSleepTimer = usePlayerStore((s) => s.clearSleepTimer);
  const syncTrackFavorite = usePlayerStore((s) => s._syncTrackFavorite);

  const toggleTrackFavorite = useLibraryStore((s) => s.toggleTrackFavorite);
  const lyrics = useLyricsStore((s) => s.lyrics);
  const lyricsLoading = useLyricsStore((s) => s.loading);
  const lyricOffset = useLyricsStore((s) => s.offsetSec);

  const isQueueOpen = useUiStore((s) => s.isQueueOpen);
  const toggleQueue = useUiStore((s) => s.toggleQueue);
  const toggleImmersive = useUiStore((s) => s.toggleImmersive);
  const showMiniLyrics = useUiStore((s) => s.showMiniLyrics);
  const toggleMiniLyrics = useUiStore((s) => s.toggleMiniLyrics);
  const setMiniMode = useUiStore((s) => s.setMiniMode);
  const alwaysOnTop = useUiStore((s) => s.alwaysOnTop);
  const setAlwaysOnTop = useUiStore((s) => s.setAlwaysOnTop);
  const setDetailTrack = useUiStore((s) => s.setDetailTrack);

  const [sleepMenuOpen, setSleepMenuOpen] = useState(false);
  const [remainMin, setRemainMin] = useState<number | null>(null);
  const sleepMenuRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!sleepMenuOpen) return;
    const onDocClick = (e: MouseEvent) => {
      if (
        sleepMenuRef.current &&
        !sleepMenuRef.current.contains(e.target as Node)
      ) {
        setSleepMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setSleepMenuOpen(false);
    };
    document.addEventListener("mousedown", onDocClick);
    window.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onDocClick);
      window.removeEventListener("keydown", onKey);
    };
  }, [sleepMenuOpen]);

  useEffect(() => {
    if (!sleepTimerEndAt) {
      setRemainMin(null);
      return;
    }
    const update = () => {
      const diff = sleepTimerEndAt - Date.now();
      setRemainMin(diff > 0 ? Math.ceil(diff / 60000) : 0);
    };
    update();
    const timer = window.setInterval(update, 10000);
    return () => window.clearInterval(timer);
  }, [sleepTimerEndAt]);

  const miniLyricDisplay = useMemo(() => {
    if (!showMiniLyrics || !currentTrack) return null;
    if (currentTrack.isLive) return "♪ LIVE 实时电台广播中";
    if (lyricsLoading) return "正在匹配歌词...";
    if (!lyrics || lyrics.lines.length === 0) {
      return "♪ 暂无歌词 · 点击打开沉浸播放页";
    }
    if (lyrics.synced) {
      const idx = findActiveLyricIndex(lyrics.lines, currentTime + lyricOffset);
      if (idx >= 0 && lyrics.lines[idx]?.text) {
        return lyrics.lines[idx].text;
      }
      const first = lyrics.lines.find((l) => l.text.trim().length > 0)?.text;
      return first ? `♪ ${first}` : "♪ 前奏中...";
    }
    const firstMeaningful =
      lyrics.lines.find((l) => /[\p{L}\p{N}]/u.test(l.text))?.text ??
      lyrics.lines[0]?.text;
    return firstMeaningful
      ? `♪ ${firstMeaningful}（点击查看完整歌词）`
      : "♪ 点击查看完整歌词";
  }, [
    showMiniLyrics,
    currentTrack,
    lyricsLoading,
    lyrics,
    currentTime,
    lyricOffset,
  ]);

  const cyclePlaybackRate = () => {
    const idx = PLAYBACK_RATES.indexOf(
      playbackRate as (typeof PLAYBACK_RATES)[number]
    );
    const nextRate = PLAYBACK_RATES[(idx + 1) % PLAYBACK_RATES.length] ?? 1;
    setPlaybackRate(nextRate);
  };

  const handleTogglePin = async () => {
    const nextVal = !alwaysOnTop;
    try {
      await setWindowAlwaysOnTop(nextVal);
      setAlwaysOnTop(nextVal);
      useToastStore
        .getState()
        .push(nextVal ? "已开启窗口置顶" : "已取消窗口置顶", "info");
    } catch {
      // ignore in web preview
    }
  };

  const handleEnterMiniMode = async () => {
    try {
      setMiniMode(true);
      setAlwaysOnTop(true);
      await setMiniWindowMode(true);
    } catch {
      setMiniMode(false);
    }
  };

  const progressPct =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="shrink-0 select-none">
      {/* Live single-line mini lyrics bar */}
      {miniLyricDisplay && (
        <button
          type="button"
          onClick={toggleImmersive}
          title="点击展开沉浸式歌词页"
          className="glass-panel flex h-7 w-full items-center justify-center border-t border-white/[0.06] px-6 text-xs font-medium text-rose-400 transition-colors hover:text-rose-300"
        >
          <span className="truncate">{miniLyricDisplay}</span>
        </button>
      )}

      <footer className="glass-bar flex h-20 items-center justify-between gap-3 border-t border-white/[0.08] px-4 lg:px-5">
        {/* Left: current track info */}
        <div className="flex w-52 shrink-0 items-center gap-3 lg:w-64">
          <button
            type="button"
            onClick={() => {
              if (currentTrack) toggleImmersive();
            }}
            disabled={!currentTrack}
            className={`group relative shrink-0 rounded-xl transition-all disabled:cursor-default ${
              isPlaying && currentTrack
                ? "ring-2 ring-rose-500/40 ring-offset-1 ring-offset-transparent"
                : ""
            }`}
            title={currentTrack ? "展开沉浸式歌词页 (L)" : undefined}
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
                : "选择一首音乐开始聆听"}
            </div>
          </div>

          {currentTrack && !currentTrack.isOnline && (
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
          {currentTrack?.isOnline && (
            <span className="shrink-0 rounded-full bg-rose-500/15 px-2 py-0.5 text-[10px] font-medium text-rose-300">
              {currentTrack.isLive
                ? "LIVE"
                : currentTrack.source === "itunes"
                  ? "30s"
                  : "在线"}
            </span>
          )}
        </div>

        {/* Center: playback controls & timeline */}
        <div className="flex min-w-[240px] max-w-xl flex-1 flex-col items-center gap-1.5 px-2 lg:px-5">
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

          {currentTrack?.isLive ? (
            <div className="flex h-4 w-full items-center justify-center gap-1.5 text-[11px] font-medium text-emerald-400">
              <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
              <span>LIVE 实时电台广播中</span>
            </div>
          ) : (
            <div className="flex w-full items-center gap-2.5 text-[11px] tabular-nums text-zinc-400">
              <span className="w-9 text-right">
                {formatDurationSec(currentTime)}
              </span>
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
          )}
        </div>

        {/* Right: mini lyrics, speed, sleep timer, details, mini mode, pin, volume & queue */}
        <div className="relative flex shrink-0 items-center justify-end gap-1">
          <button
            type="button"
            onClick={toggleMiniLyrics}
            title={showMiniLyrics ? "关闭迷你歌词条" : "开启迷你歌词条"}
            className={`rounded-lg px-1.5 py-1 text-[11px] font-semibold transition-colors ${
              showMiniLyrics
                ? "bg-rose-500/20 text-rose-400"
                : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
            }`}
          >
            词
          </button>

          <button
            type="button"
            onClick={cyclePlaybackRate}
            title="切换播放速度"
            className={`rounded-lg px-1.5 py-1 text-[11px] font-medium tabular-nums transition-colors ${
              playbackRate !== 1
                ? "bg-rose-500/20 text-rose-400"
                : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
            }`}
          >
            {playbackRate}x
          </button>

          <div ref={sleepMenuRef} className="relative">
            <button
              type="button"
              onClick={() => setSleepMenuOpen((v) => !v)}
              title="睡眠定时关闭"
              className={`flex items-center gap-0.5 rounded-lg p-1.5 transition-colors ${
                sleepTimerEndAt || sleepAfterCurrent
                  ? "bg-rose-500/20 text-rose-400"
                  : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
              }`}
            >
              <MoonStar className="h-3.5 w-3.5" />
              {remainMin !== null && (
                <span className="text-[10px] tabular-nums">{remainMin}m</span>
              )}
            </button>

            {sleepMenuOpen && (
              <div className="glass-bar absolute right-0 bottom-11 z-50 w-44 rounded-xl border border-white/12 p-1.5 text-xs text-zinc-200 shadow-2xl">
                <div className="px-2.5 py-1 text-[10px] font-medium text-zinc-500">
                  睡眠定时关闭
                </div>
                {[15, 30, 45, 60].map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => {
                      setSleepTimer(m);
                      setSleepMenuOpen(false);
                    }}
                    className="block w-full rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                  >
                    {m} 分钟后暂停
                  </button>
                ))}
                <button
                  type="button"
                  onClick={() => {
                    setSleepAfterCurrent(true);
                    setSleepMenuOpen(false);
                  }}
                  className="block w-full rounded-lg px-2.5 py-1.5 text-left hover:bg-white/10"
                >
                  播完当前歌曲后停止
                </button>
                {(sleepTimerEndAt || sleepAfterCurrent) && (
                  <>
                    <div className="my-1 border-t border-white/10" />
                    <button
                      type="button"
                      onClick={() => {
                        clearSleepTimer();
                        setSleepMenuOpen(false);
                      }}
                      className="block w-full rounded-lg px-2.5 py-1.5 text-left text-rose-400 hover:bg-rose-500/15"
                    >
                      取消定时
                    </button>
                  </>
                )}
              </div>
            )}
          </div>

          {currentTrack && (
            <button
              type="button"
              onClick={() => setDetailTrack(currentTrack)}
              title="曲目详情"
              className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
            >
              <Info className="h-3.5 w-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={() => void handleEnterMiniMode()}
            title="悬浮迷你播放器模式"
            className="rounded-lg p-1.5 text-zinc-400 transition-colors hover:bg-white/[0.06] hover:text-zinc-100"
          >
            <Minimize2 className="h-3.5 w-3.5" />
          </button>

          <button
            type="button"
            onClick={() => void handleTogglePin()}
            title={alwaysOnTop ? "取消窗口置顶" : "窗口置顶"}
            className={`rounded-lg p-1.5 transition-colors ${
              alwaysOnTop
                ? "bg-rose-500/20 text-rose-400"
                : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
            }`}
          >
            <Pin className="h-3.5 w-3.5" />
          </button>

          <div className="ml-0.5 flex items-center gap-1.5">
            <button
              type="button"
              onClick={toggleMute}
              className="text-zinc-400 transition-colors hover:text-white"
              title={isMuted ? "取消静音" : "静音"}
            >
              {isMuted || volume === 0 ? (
                <VolumeX className="h-3.5 w-3.5" />
              ) : (
                <Volume2 className="h-3.5 w-3.5" />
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
              className="range-slider h-1 w-16 cursor-pointer appearance-none rounded-full"
            />
          </div>

          <button
            type="button"
            onClick={toggleQueue}
            aria-label="播放队列"
            title="播放队列"
            className={`rounded-lg p-1.5 transition-colors ${
              isQueueOpen
                ? "bg-rose-500/20 text-rose-400"
                : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
            }`}
          >
            <ListMusic className="h-4 w-4" />
          </button>
        </div>
      </footer>
    </div>
  );
}
