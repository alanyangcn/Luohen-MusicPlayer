import { useEffect, useMemo, useRef, useState } from "react";
import {
  ChevronDown,
  Heart,
  Pause,
  Play,
  Repeat,
  Repeat1,
  Shuffle,
  SkipBack,
  SkipForward,
} from "lucide-react";
import { CoverArt } from "@/components/CoverArt";
import { audioEngine } from "@/lib/audioEngine";
import { formatDurationSec } from "@/lib/format";
import { getTrackLyrics, toAssetUrl } from "@/lib/ipc";
import {
  findActiveLyricIndex,
  parseLrc,
  type ParsedLyrics,
} from "@/lib/lrcParser";
import { useLibraryStore } from "@/stores/libraryStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useUiStore } from "@/stores/uiStore";

export function ImmersivePlayer() {
  const isImmersiveOpen = useUiStore((s) => s.isImmersiveOpen);
  const setImmersiveOpen = useUiStore((s) => s.setImmersiveOpen);

  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const currentTime = usePlayerStore((s) => s.currentTime);
  const duration = usePlayerStore((s) => s.duration);
  const repeatMode = usePlayerStore((s) => s.repeatMode);
  const shuffle = usePlayerStore((s) => s.shuffle);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const next = usePlayerStore((s) => s.next);
  const prev = usePlayerStore((s) => s.prev);
  const seek = usePlayerStore((s) => s.seek);
  const cycleRepeatMode = usePlayerStore((s) => s.cycleRepeatMode);
  const toggleShuffle = usePlayerStore((s) => s.toggleShuffle);
  const syncTrackFavorite = usePlayerStore((s) => s._syncTrackFavorite);
  const toggleTrackFavorite = useLibraryStore((s) => s.toggleTrackFavorite);

  const [lyrics, setLyrics] = useState<ParsedLyrics | null>(null);
  const [lyricsSource, setLyricsSource] = useState<string | null>(null);
  const activeLineRef = useRef<HTMLButtonElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    if (!isImmersiveOpen || !currentTrack) return;
    let cancelled = false;
    setLyrics(null);
    setLyricsSource(null);
    getTrackLyrics(currentTrack.path)
      .then((payload) => {
        if (cancelled) return;
        if (payload) {
          setLyrics(parseLrc(payload.rawText));
          setLyricsSource(payload.source);
        } else {
          setLyrics({ synced: false, lines: [] });
        }
      })
      .catch(() => {
        if (!cancelled) setLyrics({ synced: false, lines: [] });
      });
    return () => {
      cancelled = true;
    };
  }, [isImmersiveOpen, currentTrack]);

  const activeIndex = useMemo(() => {
    if (!lyrics || !lyrics.synced) return -1;
    return findActiveLyricIndex(lyrics.lines, currentTime);
  }, [lyrics, currentTime]);

  useEffect(() => {
    if (activeIndex >= 0 && activeLineRef.current) {
      activeLineRef.current.scrollIntoView({
        behavior: "smooth",
        block: "center",
      });
    }
  }, [activeIndex]);

  // Subtle spectrum visualizer
  useEffect(() => {
    if (!isImmersiveOpen) return;
    let rafId = 0;
    const buffer = new Uint8Array(new ArrayBuffer(64));

    const draw = () => {
      const canvas = canvasRef.current;
      if (canvas) {
        const ctx = canvas.getContext("2d");
        if (ctx) {
          const w = canvas.width;
          const h = canvas.height;
          ctx.clearRect(0, 0, w, h);
          const ok = isPlaying && audioEngine.getFrequencyData(buffer);
          const barCount = 32;
          const gap = 4;
          const barW = (w - gap * (barCount - 1)) / barCount;
          for (let i = 0; i < barCount; i++) {
            const val = ok ? (buffer[i] ?? 0) / 255 : 0.06;
            const barH = Math.max(3, val * h);
            ctx.fillStyle = "rgba(251, 113, 133, 0.72)";
            ctx.beginPath();
            ctx.roundRect(i * (barW + gap), h - barH, barW, barH, 3);
            ctx.fill();
          }
        }
      }
      rafId = requestAnimationFrame(draw);
    };

    rafId = requestAnimationFrame(draw);
    return () => cancelAnimationFrame(rafId);
  }, [isImmersiveOpen, isPlaying]);

  if (!isImmersiveOpen || !currentTrack) return null;

  const bgUrl = toAssetUrl(currentTrack.coverPath);
  const progressPct =
    duration > 0 ? Math.min(100, (currentTime / duration) * 100) : 0;

  return (
    <div className="fixed inset-0 z-50 flex flex-col overflow-hidden bg-[#0a0a0e] text-white">
      {/* Blurred dynamic cover backdrop */}
      {bgUrl && (
        <div
          className="pointer-events-none absolute inset-0 scale-125 bg-cover bg-center opacity-35 blur-[90px] saturate-150 transition-all duration-700"
          style={{ backgroundImage: `url(${bgUrl})` }}
        />
      )}
      <div className="pointer-events-none absolute inset-0 bg-gradient-to-b from-black/50 via-black/55 to-black/85" />

      {/* Top bar */}
      <header
        data-tauri-drag-region
        className="relative z-10 flex h-14 shrink-0 items-center justify-between px-6"
      >
        <button
          type="button"
          onClick={() => setImmersiveOpen(false)}
          className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.06] px-3 py-1.5 text-xs text-zinc-200 hover:bg-white/15"
        >
          <ChevronDown className="h-4 w-4" />
          <span>收起</span>
        </button>

        <div className="text-xs text-zinc-400">
          {lyricsSource === "lrc"
            ? "外挂 .lrc 歌词"
            : lyricsSource === "embedded"
              ? "内嵌歌词"
              : "沉浸式播放"}
        </div>
        <div className="w-16" />
      </header>

      {/* Main split: Cover & Controls | Lyrics */}
      <div className="relative z-10 mx-auto grid min-h-0 w-full max-w-6xl flex-1 grid-cols-1 items-center gap-10 px-10 pb-8 md:grid-cols-2">
        {/* Left: Cover + Info + Spectrum + Controls */}
        <div className="flex flex-col items-center">
          <CoverArt
            coverPath={currentTrack.coverPath}
            alt={currentTrack.title}
            className="h-72 w-72 rounded-3xl shadow-[0_24px_80px_rgba(0,0,0,0.65)] ring-1 ring-white/15"
            iconClassName="h-20 w-20"
          />

          <canvas
            ref={canvasRef}
            width={288}
            height={34}
            className="mt-5 opacity-85"
          />

          <div className="mt-4 flex w-full max-w-sm items-center justify-between gap-3">
            <div className="min-w-0">
              <h2 className="truncate text-xl font-semibold tracking-tight">
                {currentTrack.title}
              </h2>
              <p className="mt-0.5 truncate text-sm text-zinc-300/80">
                {currentTrack.artist} · {currentTrack.album}
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                void toggleTrackFavorite(currentTrack.id).then(() => {
                  syncTrackFavorite(currentTrack.id, !currentTrack.isFavorite);
                });
              }}
              className={`rounded-full p-2 transition-colors ${
                currentTrack.isFavorite
                  ? "text-rose-400"
                  : "text-zinc-400 hover:text-white"
              }`}
            >
              <Heart
                className={`h-5 w-5 ${currentTrack.isFavorite ? "fill-current" : ""}`}
              />
            </button>
          </div>

          {/* Progress */}
          <div className="mt-5 flex w-full max-w-sm items-center gap-2.5 text-[11px] tabular-nums text-zinc-300/75">
            <span className="w-9 text-right">
              {formatDurationSec(currentTime)}
            </span>
            <input
              type="range"
              min={0}
              max={duration || 1}
              step={0.1}
              value={Math.min(currentTime, duration || 1)}
              onChange={(e) => seek(Number(e.target.value))}
              style={{
                background: `linear-gradient(to right, #fb7185 ${progressPct}%, rgba(255,255,255,0.2) ${progressPct}%)`,
              }}
              className="range-slider h-1 flex-1 cursor-pointer appearance-none rounded-full"
            />
            <span className="w-9">{formatDurationSec(duration)}</span>
          </div>

          {/* Controls */}
          <div className="mt-5 flex items-center gap-6">
            <button
              type="button"
              onClick={toggleShuffle}
              className={
                shuffle ? "text-rose-400" : "text-zinc-400 hover:text-white"
              }
            >
              <Shuffle className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => void prev()}
              className="text-zinc-200 hover:text-white"
            >
              <SkipBack className="h-5 w-5 fill-current" />
            </button>
            <button
              type="button"
              onClick={() => void togglePlay()}
              className="flex h-12 w-12 items-center justify-center rounded-full bg-white text-zinc-950 shadow-xl transition-transform hover:scale-105 active:scale-95"
            >
              {isPlaying ? (
                <Pause className="h-5 w-5 fill-current" />
              ) : (
                <Play className="ml-0.5 h-5 w-5 fill-current" />
              )}
            </button>
            <button
              type="button"
              onClick={() => void next(true)}
              className="text-zinc-200 hover:text-white"
            >
              <SkipForward className="h-5 w-5 fill-current" />
            </button>
            <button
              type="button"
              onClick={cycleRepeatMode}
              className={
                repeatMode !== "off"
                  ? "text-rose-400"
                  : "text-zinc-400 hover:text-white"
              }
            >
              {repeatMode === "one" ? (
                <Repeat1 className="h-4 w-4" />
              ) : (
                <Repeat className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Right: Synced Lyrics */}
        <div className="flex h-full max-h-[68vh] flex-col overflow-y-auto px-4 py-12">
          {!lyrics || lyrics.lines.length === 0 ? (
            <div className="my-auto text-center text-sm text-zinc-400">
              <p>暂无歌词</p>
              <p className="mt-2 text-xs text-zinc-500">
                支持自动读取同目录同名 `.lrc` 文件或音频内嵌歌词标签
              </p>
            </div>
          ) : (
            <div className="space-y-5 py-16">
              {lyrics.lines.map((line, idx) => {
                const isActive = lyrics.synced && idx === activeIndex;
                return (
                  <button
                    key={`${idx}-${line.timeSec}`}
                    ref={isActive ? activeLineRef : null}
                    type="button"
                    onClick={() => {
                      if (lyrics.synced) seek(line.timeSec);
                    }}
                    className={`block w-full text-left transition-all duration-300 ${
                      isActive
                        ? "scale-[1.02] text-2xl font-semibold text-white"
                        : "text-lg font-medium text-white/40 hover:text-white/75"
                    }`}
                  >
                    {line.text}
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
