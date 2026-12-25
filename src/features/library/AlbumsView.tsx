import { useMemo, useState } from "react";
import { ArrowLeft, Play } from "lucide-react";
import { CoverArt } from "@/components/CoverArt";
import { TrackList } from "@/features/library/TrackList";
import { usePlayerStore } from "@/stores/playerStore";
import type { Track } from "@/types/app";

interface AlbumGroup {
  key: string;
  album: string;
  artist: string;
  year: number | null;
  coverPath: string | null;
  tracks: Track[];
}

export function AlbumsView({ tracks }: { tracks: Track[] }) {
  const [selectedKey, setSelectedKey] = useState<string | null>(null);
  const playTracks = usePlayerStore((s) => s.playTracks);

  const albums = useMemo<AlbumGroup[]>(() => {
    const map = new Map<string, AlbumGroup>();
    for (const t of tracks) {
      const key = `${t.album}__${t.albumArtist || t.artist}`;
      const existing = map.get(key);
      if (existing) {
        existing.tracks.push(t);
        if (!existing.coverPath && t.coverPath) existing.coverPath = t.coverPath;
      } else {
        map.set(key, {
          key,
          album: t.album,
          artist: t.albumArtist || t.artist,
          year: t.year,
          coverPath: t.coverPath,
          tracks: [t],
        });
      }
    }
    return Array.from(map.values()).sort((a, b) =>
      a.album.localeCompare(b.album, "zh-CN")
    );
  }, [tracks]);

  const selected = albums.find((a) => a.key === selectedKey) ?? null;

  if (selected) {
    const orderedTracks = selected.tracks
      .slice()
      .sort((a, b) => (a.trackNumber ?? 999) - (b.trackNumber ?? 999));
    return (
      <div className="flex min-h-0 flex-1 flex-col">
        <div className="mb-5 flex items-center gap-5 px-2">
          <button
            type="button"
            onClick={() => setSelectedKey(null)}
            className="rounded-full border border-white/10 bg-white/[0.04] p-2 text-zinc-300 hover:bg-white/10 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
          </button>
          <CoverArt
            coverPath={selected.coverPath}
            alt={selected.album}
            className="h-24 w-24 rounded-2xl shadow-xl"
            iconClassName="h-9 w-9"
          />
          <div className="min-w-0 flex-1">
            <h2 className="truncate text-xl font-semibold text-white">
              {selected.album}
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {selected.artist}
              {selected.year ? ` · ${selected.year}` : ""} ·{" "}
              {orderedTracks.length} 首曲目
            </p>
            <button
              type="button"
              onClick={() => void playTracks(orderedTracks, 0)}
              className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-rose-400"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>播放整张专辑</span>
            </button>
          </div>
        </div>
        <TrackList tracks={orderedTracks} showSortHeader={false} />
      </div>
    );
  }

  return (
    <div className="grid grid-cols-2 gap-5 overflow-y-auto pr-1 pb-6 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5">
      {albums.map((alb) => (
        <div
          key={alb.key}
          onClick={() => setSelectedKey(alb.key)}
          className="group cursor-pointer rounded-2xl border border-white/[0.06] bg-white/[0.025] p-3 transition-all hover:border-white/15 hover:bg-white/[0.05]"
        >
          <div className="relative mb-3 aspect-square w-full overflow-hidden rounded-xl">
            <CoverArt
              coverPath={alb.coverPath}
              alt={alb.album}
              className="h-full w-full rounded-xl"
              iconClassName="h-10 w-10"
            />
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                void playTracks(alb.tracks, 0);
              }}
              className="absolute right-2.5 bottom-2.5 flex h-10 w-10 translate-y-2 items-center justify-center rounded-full bg-rose-500 text-white opacity-0 shadow-lg transition-all group-hover:translate-y-0 group-hover:opacity-100 hover:bg-rose-400"
              title="播放专辑"
            >
              <Play className="ml-0.5 h-4 w-4 fill-current" />
            </button>
          </div>
          <div className="truncate text-sm font-medium text-zinc-100">
            {alb.album}
          </div>
          <div className="mt-0.5 truncate text-xs text-zinc-400">
            {alb.artist} · {alb.tracks.length} 首
          </div>
        </div>
      ))}
    </div>
  );
}
