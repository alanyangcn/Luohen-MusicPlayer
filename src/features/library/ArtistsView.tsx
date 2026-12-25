import { useMemo, useState } from "react";
import { Mic2, Play } from "lucide-react";
import { TrackList } from "@/features/library/TrackList";
import { usePlayerStore } from "@/stores/playerStore";
import type { Track } from "@/types/app";

interface ArtistGroup {
  artist: string;
  tracks: Track[];
}

export function ArtistsView({ tracks }: { tracks: Track[] }) {
  const playTracks = usePlayerStore((s) => s.playTracks);

  const artists = useMemo<ArtistGroup[]>(() => {
    const map = new Map<string, Track[]>();
    for (const t of tracks) {
      const list = map.get(t.artist) ?? [];
      list.push(t);
      map.set(t.artist, list);
    }
    return Array.from(map.entries())
      .map(([artist, list]) => ({ artist, tracks: list }))
      .sort((a, b) => a.artist.localeCompare(b.artist, "zh-CN"));
  }, [tracks]);

  const [selectedArtist, setSelectedArtist] = useState<string | null>(null);
  const active =
    artists.find((a) => a.artist === selectedArtist) ?? artists[0] ?? null;

  return (
    <div className="flex min-h-0 flex-1 gap-4">
      <div className="w-56 shrink-0 overflow-y-auto rounded-2xl border border-white/[0.06] bg-white/[0.02] p-2">
        {artists.map((group) => {
          const isSelected = active?.artist === group.artist;
          return (
            <button
              key={group.artist}
              type="button"
              onClick={() => setSelectedArtist(group.artist)}
              className={`flex w-full items-center justify-between rounded-xl px-3 py-2 text-left text-xs transition-colors ${
                isSelected
                  ? "bg-rose-500/15 text-rose-400"
                  : "text-zinc-300 hover:bg-white/[0.05]"
              }`}
            >
              <span className="flex min-w-0 items-center gap-2">
                <Mic2 className="h-3.5 w-3.5 shrink-0 opacity-70" />
                <span className="truncate">{group.artist}</span>
              </span>
              <span className="ml-2 shrink-0 text-[11px] text-zinc-500">
                {group.tracks.length}
              </span>
            </button>
          );
        })}
      </div>

      <div className="flex min-h-0 flex-1 flex-col rounded-2xl border border-white/[0.06] bg-white/[0.02] p-3">
        {active && (
          <>
            <div className="mb-3 flex items-center justify-between px-2">
              <div>
                <h2 className="text-base font-semibold text-white">
                  {active.artist}
                </h2>
                <p className="text-xs text-zinc-400">
                  共 {active.tracks.length} 首歌曲
                </p>
              </div>
              <button
                type="button"
                onClick={() => void playTracks(active.tracks, 0)}
                className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-400"
              >
                <Play className="h-3.5 w-3.5 fill-current" />
                <span>全部播放</span>
              </button>
            </div>
            <TrackList tracks={active.tracks} showSortHeader={false} />
          </>
        )}
      </div>
    </div>
  );
}
