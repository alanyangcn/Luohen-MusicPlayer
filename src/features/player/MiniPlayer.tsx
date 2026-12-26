import { useMemo } from "react";
import { Maximize2, Pause, Play, SkipBack, SkipForward } from "lucide-react";
import { CoverArt } from "@/components/CoverArt";
import { formatDurationSec } from "@/lib/format";
import { setMiniWindowMode } from "@/lib/ipc";
import { findActiveLyricIndex } from "@/lib/lrcParser";
import { useLyricsStore } from "@/stores/lyricsStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useUiStore } from "@/stores/uiStore";

export function MiniPlayer() {
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const prev = usePlayerStore((s) => s.prev);
  const next = usePlayerStore((s) => s.next);
  const seek = usePlayerStore((s) => s.seek);

  const lyrics = useLyricsStore((s) => s.lyrics);
  const offsetSec = useLyricsStore((s) => s.offsetSec);
  const setMiniMode = useUiStore((s) => s.setMiniMode);
  const setAlwaysOnTop = useUiStore((s) => s.setAlwaysOnTop);

  const currentLyricText = useMemo(() => {
    if (!lyrics || lyrics.lines.length === 0) return null;
    if (lyrics.synced) {
      const idx = findActiveLyricIndex(lyrics.lines, currentTime + offsetSec);
      if (idx >= 0) return lyrics.lines[idx]?.text ?? null;
      return lyrics.lines[0]?.text ?? null;
    }
    return (
      lyrics.lines.find((l) => /[\p{L}\p{N}]/u.test(l.text))?.text ??
      lyrics.lines[0]?.text ??
      null
    );
  }, [lyrics, currentTime, offsetSec]);

  const progressPct =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  const handleRestore = async () => {
    setMiniMode(false);
    setAlwaysOnTop(false);
    await setMiniWindowMode(false);
  };

  return (
    <div className="app-shell glass-bar flex h-screen w-screen flex-col justify-between overflow-hidden p-3.5 text-zinc-100 select-none">
      {/* Draggable header with restore button */}
      <div
        data-tauri-drag-region
        className="flex items-center justify-between pl-[76px]"
      >
        <span className="text-[10px] font-medium tracking-wider text-zinc-500 uppercase">
          Luohen Mini
        </span>
        <button
          type="button"
          onClick={() => void handleRestore()}
          title="还原完整窗口"
          className="rounded-md p-1 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
        >
          <Maximize2 className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* Main compact row */}
      <div className="flex items-center gap-3">
        <div
          className={`shrink-0 rounded-full p-0.5 ${
            isPlaying ? "ring-2 ring-rose-500/45" : ""
          }`}
        >
          <CoverArt
            coverPath={currentTrack?.coverPath}
            alt={currentTrack?.title ?? "未在播放"}
            className={`h-12 w-12 rounded-full ${
              isPlaying ? "animate-slow-spin" : ""
            }`}
            iconClassName="h-5 w-5"
          />
        </div>

        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-white">
            {currentTrack ? currentTrack.title : "未在播放"}
          </div>
          <div className="truncate text-[11px] text-rose-400">
            {currentLyricText ??
              (currentTrack ? currentTrack.artist : "还原窗口选择曲目")}
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => void prev()}
            className="rounded-full p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <SkipBack className="h-3.5 w-3.5 fill-current" />
          </button>
          <button
            type="button"
            onClick={() => void togglePlay()}
            className="flex h-8 w-8 items-center justify-center rounded-full bg-rose-500 text-white shadow-md hover:bg-rose-400"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5 fill-current" />
            ) : (
              <Play className="ml-0.5 h-3.5 w-3.5 fill-current" />
            )}
          </button>
          <button
            type="button"
            onClick={() => void next(true)}
            className="rounded-full p-1.5 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <SkipForward className="h-3.5 w-3.5 fill-current" />
          </button>
        </div>
      </div>

      {/* Compact timeline */}
      <div className="flex items-center gap-2 text-[10px] tabular-nums text-zinc-500">
        {currentTrack?.isLive ? (
          <div className="flex w-full items-center justify-center gap-1.5 text-emerald-400">
            <span className="h-1.5 w-1.5 animate-pulse rounded-full bg-emerald-400" />
            <span>LIVE 实时广播中</span>
          </div>
        ) : (
          <>
            <span>{formatDurationSec(currentTime)}</span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(currentTime, duration || 1)}
              disabled={!currentTrack}
              onChange={(e) => seek(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #fb7185 ${progressPct}%, rgba(255,255,255,0.16) ${progressPct}%)`,
              }}
              className="range-slider h-1 flex-1 cursor-pointer appearance-none rounded-full"
            />
            <span>{formatDurationSec(duration)}</span>
          </>
        )}
      </div>
    </div>
  );
}
