import { create } from "zustand";
import { fetchTrackLyrics } from "@/lib/ipc";
import { parseLrc, type ParsedLyrics } from "@/lib/lrcParser";
import type { Track } from "@/types/app";

interface LyricsState {
  trackKey: string | null;
  lyrics: ParsedLyrics | null;
  source: string | null;
  loading: boolean;
  offsetSec: number;
  loadForTrack: (track: Track | null) => Promise<void>;
  setOffsetSec: (offset: number) => void;
}

let requestSeq = 0;

export const useLyricsStore = create<LyricsState>((set, get) => ({
  trackKey: null,
  lyrics: null,
  source: null,
  loading: false,
  offsetSec: 0,

  loadForTrack: async (track) => {
    if (!track) {
      set({
        trackKey: null,
        lyrics: null,
        source: null,
        loading: false,
        offsetSec: 0,
      });
      return;
    }

    const key = `${track.path}|${track.title}|${track.artist}`;
    if (get().trackKey === key && (get().lyrics !== null || get().loading)) {
      return;
    }

    if (track.isLive) {
      set({
        trackKey: key,
        lyrics: { synced: false, lines: [] },
        source: "live",
        loading: false,
        offsetSec: 0,
      });
      return;
    }

    const seq = ++requestSeq;
    set({
      trackKey: key,
      lyrics: null,
      source: null,
      loading: true,
      offsetSec: 0,
    });

    try {
      const payload = await fetchTrackLyrics({
        trackPath: track.path,
        title: track.title,
        artist: track.artist,
        album: track.album,
        durationMs: track.durationMs,
        isOnline: Boolean(track.isOnline),
      });
      if (seq !== requestSeq) return;
      if (payload) {
        set({
          lyrics: parseLrc(payload.rawText),
          source: payload.source,
          loading: false,
        });
      } else {
        set({
          lyrics: { synced: false, lines: [] },
          source: null,
          loading: false,
        });
      }
    } catch {
      if (seq !== requestSeq) return;
      set({
        lyrics: { synced: false, lines: [] },
        source: null,
        loading: false,
      });
    }
  },

  setOffsetSec: (offsetSec) => set({ offsetSec }),
}));
