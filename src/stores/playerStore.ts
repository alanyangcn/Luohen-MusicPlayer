import { create } from "zustand";
import { audioEngine, EQ_FREQUENCIES } from "@/lib/audioEngine";
import { formatError } from "@/lib/format";
import { toAssetUrl } from "@/lib/ipc";
import { useLibraryStore } from "@/stores/libraryStore";
import { useToastStore } from "@/stores/toastStore";
import type { RepeatMode, Track } from "@/types/app";

const PREFS_KEY = "luohen_player_prefs_v1";

interface PersistedPrefs {
  volume: number;
  isMuted: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  eqEnabled: boolean;
  eqGains: number[];
}

function loadPrefs(): PersistedPrefs {
  const defaults: PersistedPrefs = {
    volume: 0.78,
    isMuted: false,
    repeatMode: "all",
    shuffle: false,
    eqEnabled: false,
    eqGains: Array(EQ_FREQUENCIES.length).fill(0),
  };
  if (typeof window === "undefined") return defaults;
  try {
    const raw = window.localStorage.getItem(PREFS_KEY);
    if (!raw) return defaults;
    const parsed = JSON.parse(raw) as Partial<PersistedPrefs>;
    return {
      volume:
        typeof parsed.volume === "number"
          ? Math.max(0, Math.min(1, parsed.volume))
          : defaults.volume,
      isMuted: Boolean(parsed.isMuted),
      repeatMode:
        parsed.repeatMode === "off" ||
        parsed.repeatMode === "all" ||
        parsed.repeatMode === "one"
          ? parsed.repeatMode
          : defaults.repeatMode,
      shuffle: Boolean(parsed.shuffle),
      eqEnabled: Boolean(parsed.eqEnabled),
      eqGains:
        Array.isArray(parsed.eqGains) &&
        parsed.eqGains.length === EQ_FREQUENCIES.length
          ? parsed.eqGains.map((n) => (typeof n === "number" ? n : 0))
          : defaults.eqGains,
    };
  } catch {
    return defaults;
  }
}

function savePrefs(prefs: PersistedPrefs) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors
  }
}

interface PlayerState {
  queue: Track[];
  currentIndex: number;
  currentTrack: Track | null;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  isMuted: boolean;
  repeatMode: RepeatMode;
  shuffle: boolean;
  playbackRate: number;
  sleepTimerEndAt: number | null;
  sleepAfterCurrent: boolean;
  eqEnabled: boolean;
  eqGains: number[];

  playTracks: (tracks: Track[], startIndex?: number) => Promise<void>;
  playIndex: (index: number) => Promise<void>;
  appendToQueue: (track: Track) => void;
  playNextInQueue: (track: Track) => void;
  removeFromQueue: (index: number) => void;
  moveQueueItem: (fromIndex: number, toIndex: number) => void;
  clearQueue: () => void;

  togglePlay: () => Promise<void>;
  pause: () => void;
  next: (manual?: boolean) => Promise<void>;
  prev: () => Promise<void>;
  seek: (seconds: number) => void;
  setVolume: (volume: number) => void;
  toggleMute: () => void;
  cycleRepeatMode: () => void;
  toggleShuffle: () => void;
  setPlaybackRate: (rate: number) => void;
  setSleepTimer: (minutes: number | null) => void;
  setSleepAfterCurrent: (enabled: boolean) => void;
  clearSleepTimer: () => void;

  setEqEnabled: (enabled: boolean) => void;
  setEqGain: (index: number, gain: number) => void;
  applyEqPreset: (gains: number[]) => void;

  _syncTime: (currentTime: number, duration: number) => void;
  _setPlaying: (isPlaying: boolean) => void;
  _syncTrackFavorite: (trackId: number, isFavorite: boolean) => void;
}

const initialPrefs = loadPrefs();
audioEngine.setVolume(initialPrefs.volume, initialPrefs.isMuted);
audioEngine.applyEq(initialPrefs.eqEnabled, initialPrefs.eqGains);

let playbackRequestId = 0;

function updateMediaSession(track: Track | null) {
  if (typeof navigator === "undefined" || !("mediaSession" in navigator)) {
    return;
  }
  if (!track) {
    navigator.mediaSession.metadata = null;
    return;
  }
  const artworkUrl = toAssetUrl(track.coverPath);
  navigator.mediaSession.metadata = new MediaMetadata({
    title: track.title,
    artist: track.artist,
    album: track.album,
    artwork: artworkUrl ? [{ src: artworkUrl, sizes: "512x512" }] : [],
  });
}

export const usePlayerStore = create<PlayerState>((set, get) => ({
  queue: [],
  currentIndex: -1,
  currentTrack: null,
  isPlaying: false,
  currentTime: 0,
  duration: 0,
  volume: initialPrefs.volume,
  isMuted: initialPrefs.isMuted,
  repeatMode: initialPrefs.repeatMode,
  shuffle: initialPrefs.shuffle,
  playbackRate: 1,
  sleepTimerEndAt: null,
  sleepAfterCurrent: false,
  eqEnabled: initialPrefs.eqEnabled,
  eqGains: initialPrefs.eqGains,

  playTracks: async (tracks, startIndex = 0) => {
    if (tracks.length === 0) return;
    const safeIndex = Math.max(0, Math.min(startIndex, tracks.length - 1));
    set({ queue: tracks.slice() });
    await get().playIndex(safeIndex);
  },

  playIndex: async (index) => {
    const { queue, volume, isMuted, eqEnabled, eqGains } = get();
    const track = queue[index];
    if (!track) return;

    const reqId = ++playbackRequestId;
    set({
      currentIndex: index,
      currentTrack: track,
      currentTime: 0,
      duration: track.durationMs / 1000,
    });

    const url = toAssetUrl(track.path);
    if (!url) {
      useToastStore.getState().push("音频路径无效", "error");
      return;
    }

    audioEngine.setVolume(volume, isMuted);
    audioEngine.setPlaybackRate(get().playbackRate);
    audioEngine.applyEq(eqEnabled, eqGains);
    updateMediaSession(track);

    try {
      await audioEngine.loadAndPlay(url);
      if (reqId !== playbackRequestId) return;
      set({ isPlaying: true });
      if (!track.isOnline && track.id > 0) {
        void useLibraryStore.getState().markTrackPlayed(track.id);
      }
    } catch (err) {
      if (reqId !== playbackRequestId) return;
      set({ isPlaying: false });
      const msg = track.isOnline
        ? `「${track.title}」当前远端音频流不可用或格式受限，请尝试其他曲目`
        : `无法播放「${track.title}」：${formatError(err)}`;
      useToastStore.getState().push(msg, "error");
    }
  },

  appendToQueue: (track) => {
    set((state) => ({ queue: [...state.queue, track] }));
    useToastStore.getState().push(`已将「${track.title}」加入播放队列`, "info");
  },

  playNextInQueue: (track) => {
    set((state) => {
      const nextQueue = state.queue.slice();
      const insertAt =
        state.currentIndex >= 0 ? state.currentIndex + 1 : nextQueue.length;
      nextQueue.splice(insertAt, 0, track);
      return { queue: nextQueue };
    });
    useToastStore.getState().push(`「${track.title}」将作为下一首播放`, "info");
  },

  removeFromQueue: (index) => {
    const state = get();
    if (index < 0 || index >= state.queue.length) return;
    const nextQueue = state.queue.slice();
    nextQueue.splice(index, 1);

    if (nextQueue.length === 0) {
      audioEngine.pause();
      updateMediaSession(null);
      set({
        queue: [],
        currentIndex: -1,
        currentTrack: null,
        isPlaying: false,
        currentTime: 0,
        duration: 0,
      });
      return;
    }

    if (index === state.currentIndex) {
      const nextIdx = Math.min(index, nextQueue.length - 1);
      set({ queue: nextQueue });
      void get().playIndex(nextIdx);
    } else {
      const adjustedIndex =
        index < state.currentIndex ? state.currentIndex - 1 : state.currentIndex;
      set({ queue: nextQueue, currentIndex: adjustedIndex });
    }
  },

  moveQueueItem: (fromIndex, toIndex) => {
    set((state) => {
      if (
        fromIndex === toIndex ||
        fromIndex < 0 ||
        toIndex < 0 ||
        fromIndex >= state.queue.length ||
        toIndex >= state.queue.length
      ) {
        return state;
      }
      const nextQueue = state.queue.slice();
      const [moved] = nextQueue.splice(fromIndex, 1);
      if (!moved) return state;
      nextQueue.splice(toIndex, 0, moved);

      let nextCurrent = state.currentIndex;
      if (state.currentIndex === fromIndex) {
        nextCurrent = toIndex;
      } else if (
        fromIndex < state.currentIndex &&
        toIndex >= state.currentIndex
      ) {
        nextCurrent = state.currentIndex - 1;
      } else if (
        fromIndex > state.currentIndex &&
        toIndex <= state.currentIndex
      ) {
        nextCurrent = state.currentIndex + 1;
      }
      return { queue: nextQueue, currentIndex: nextCurrent };
    });
  },

  clearQueue: () => {
    audioEngine.pause();
    updateMediaSession(null);
    set({
      queue: [],
      currentIndex: -1,
      currentTrack: null,
      isPlaying: false,
      currentTime: 0,
      duration: 0,
    });
  },

  togglePlay: async () => {
    const { isPlaying, currentTrack, queue } = get();
    if (!currentTrack) {
      if (queue.length > 0) {
        await get().playIndex(0);
      } else {
        const all = useLibraryStore.getState().tracks;
        if (all.length > 0) {
          await get().playTracks(all, 0);
        }
      }
      return;
    }
    if (isPlaying) {
      audioEngine.pause();
      set({ isPlaying: false });
    } else {
      try {
        await audioEngine.play();
        set({ isPlaying: true });
      } catch (err) {
        useToastStore.getState().push(`播放失败：${formatError(err)}`, "error");
      }
    }
  },

  pause: () => {
    audioEngine.pause();
    set({ isPlaying: false });
  },

  next: async (manual = true) => {
    const { queue, currentIndex, repeatMode, shuffle, sleepAfterCurrent } =
      get();
    if (!manual && sleepAfterCurrent) {
      audioEngine.pause();
      set({ isPlaying: false, sleepAfterCurrent: false });
      useToastStore.getState().push("已按睡眠定时在当前歌曲结束后停止播放", "info");
      return;
    }
    if (queue.length === 0) return;

    if (!manual && repeatMode === "one") {
      audioEngine.seek(0);
      await audioEngine.play();
      set({ isPlaying: true, currentTime: 0 });
      return;
    }

    if (shuffle && queue.length > 1) {
      let candidate = currentIndex;
      while (candidate === currentIndex) {
        candidate = Math.floor(Math.random() * queue.length);
      }
      await get().playIndex(candidate);
      return;
    }

    const nextIdx = currentIndex + 1;
    if (nextIdx < queue.length) {
      await get().playIndex(nextIdx);
    } else if (repeatMode === "all" || manual) {
      await get().playIndex(0);
    } else {
      audioEngine.pause();
      set({ isPlaying: false });
    }
  },

  prev: async () => {
    const { queue, currentIndex, currentTime } = get();
    if (queue.length === 0) return;
    if (currentTime > 3) {
      audioEngine.seek(0);
      set({ currentTime: 0 });
      return;
    }
    const prevIdx =
      currentIndex > 0 ? currentIndex - 1 : Math.max(0, queue.length - 1);
    await get().playIndex(prevIdx);
  },

  seek: (seconds) => {
    audioEngine.seek(seconds);
    set({ currentTime: seconds });
  },

  setVolume: (volume) => {
    const clamped = Math.max(0, Math.min(1, volume));
    const isMuted = clamped === 0;
    audioEngine.setVolume(clamped, isMuted);
    set({ volume: clamped, isMuted });
    const s = get();
    savePrefs({
      volume: s.volume,
      isMuted: s.isMuted,
      repeatMode: s.repeatMode,
      shuffle: s.shuffle,
      eqEnabled: s.eqEnabled,
      eqGains: s.eqGains,
    });
  },

  toggleMute: () => {
    const s = get();
    const nextMuted = !s.isMuted;
    audioEngine.setVolume(s.volume, nextMuted);
    set({ isMuted: nextMuted });
    savePrefs({
      volume: s.volume,
      isMuted: nextMuted,
      repeatMode: s.repeatMode,
      shuffle: s.shuffle,
      eqEnabled: s.eqEnabled,
      eqGains: s.eqGains,
    });
  },

  cycleRepeatMode: () => {
    const order: RepeatMode[] = ["all", "one", "off"];
    const s = get();
    const nextMode =
      order[(order.indexOf(s.repeatMode) + 1) % order.length] ?? "all";
    set({ repeatMode: nextMode });
    savePrefs({
      volume: s.volume,
      isMuted: s.isMuted,
      repeatMode: nextMode,
      shuffle: s.shuffle,
      eqEnabled: s.eqEnabled,
      eqGains: s.eqGains,
    });
  },

  toggleShuffle: () => {
    const s = get();
    const nextShuffle = !s.shuffle;
    set({ shuffle: nextShuffle });
    savePrefs({
      volume: s.volume,
      isMuted: s.isMuted,
      repeatMode: s.repeatMode,
      shuffle: nextShuffle,
      eqEnabled: s.eqEnabled,
      eqGains: s.eqGains,
    });
  },

  setPlaybackRate: (rate) => {
    const clamped = Math.max(0.5, Math.min(2.0, rate));
    audioEngine.setPlaybackRate(clamped);
    set({ playbackRate: clamped });
  },

  setSleepTimer: (minutes) => {
    if (minutes === null || minutes <= 0) {
      set({ sleepTimerEndAt: null, sleepAfterCurrent: false });
      return;
    }
    const endAt = Date.now() + minutes * 60 * 1000;
    set({ sleepTimerEndAt: endAt, sleepAfterCurrent: false });
    useToastStore.getState().push(`已设置 ${minutes} 分钟后自动暂停播放`, "info");
  },

  setSleepAfterCurrent: (enabled) => {
    set({ sleepAfterCurrent: enabled, sleepTimerEndAt: null });
    if (enabled) {
      useToastStore.getState().push("将在当前歌曲播放完毕后自动停止", "info");
    }
  },

  clearSleepTimer: () => {
    set({ sleepTimerEndAt: null, sleepAfterCurrent: false });
    useToastStore.getState().push("已取消睡眠定时", "info");
  },

  setEqEnabled: (enabled) => {
    const s = get();
    audioEngine.applyEq(enabled, s.eqGains);
    set({ eqEnabled: enabled });
    savePrefs({
      volume: s.volume,
      isMuted: s.isMuted,
      repeatMode: s.repeatMode,
      shuffle: s.shuffle,
      eqEnabled: enabled,
      eqGains: s.eqGains,
    });
  },

  setEqGain: (index, gain) => {
    const s = get();
    const clamped = Math.max(-12, Math.min(12, gain));
    const nextGains = s.eqGains.slice();
    nextGains[index] = clamped;
    audioEngine.applyEq(s.eqEnabled, nextGains);
    set({ eqGains: nextGains });
    savePrefs({
      volume: s.volume,
      isMuted: s.isMuted,
      repeatMode: s.repeatMode,
      shuffle: s.shuffle,
      eqEnabled: s.eqEnabled,
      eqGains: nextGains,
    });
  },

  applyEqPreset: (gains) => {
    const s = get();
    const nextGains = gains.slice(0, EQ_FREQUENCIES.length);
    audioEngine.applyEq(true, nextGains);
    set({ eqEnabled: true, eqGains: nextGains });
    savePrefs({
      volume: s.volume,
      isMuted: s.isMuted,
      repeatMode: s.repeatMode,
      shuffle: s.shuffle,
      eqEnabled: true,
      eqGains: nextGains,
    });
  },

  _syncTime: (currentTime, duration) => set({ currentTime, duration }),
  _setPlaying: (isPlaying) => set({ isPlaying }),
  _syncTrackFavorite: (trackId, isFavorite) =>
    set((state) => ({
      queue: state.queue.map((t) =>
        t.id === trackId ? { ...t, isFavorite } : t
      ),
      currentTrack:
        state.currentTrack?.id === trackId
          ? { ...state.currentTrack, isFavorite }
          : state.currentTrack,
    })),
}));

// Bind HTMLAudioElement & MediaSession listeners once
let listenersBound = false;
export function bindAudioListeners(): void {
  if (listenersBound || typeof window === "undefined") return;
  listenersBound = true;

  for (const el of audioEngine.allElements) {
    el.addEventListener("timeupdate", () => {
      if (!audioEngine.isActiveElement(el)) return;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      usePlayerStore.getState()._syncTime(el.currentTime, dur);
    });
    el.addEventListener("loadedmetadata", () => {
      if (!audioEngine.isActiveElement(el)) return;
      const dur = Number.isFinite(el.duration) ? el.duration : 0;
      usePlayerStore.getState()._syncTime(el.currentTime, dur);
    });
    el.addEventListener("ended", () => {
      if (!audioEngine.isActiveElement(el)) return;
      void usePlayerStore.getState().next(false);
    });
    el.addEventListener("pause", () => {
      if (!audioEngine.isActiveElement(el)) return;
      usePlayerStore.getState()._setPlaying(false);
    });
    el.addEventListener("play", () => {
      if (!audioEngine.isActiveElement(el)) return;
      usePlayerStore.getState()._setPlaying(true);
    });
  }

  if ("mediaSession" in navigator) {
    try {
      navigator.mediaSession.setActionHandler("play", () => {
        void usePlayerStore.getState().togglePlay();
      });
      navigator.mediaSession.setActionHandler("pause", () => {
        usePlayerStore.getState().pause();
      });
      navigator.mediaSession.setActionHandler("nexttrack", () => {
        void usePlayerStore.getState().next(true);
      });
      navigator.mediaSession.setActionHandler("previoustrack", () => {
        void usePlayerStore.getState().prev();
      });
    } catch {
      // Some platforms restrict specific action handlers
    }
  }
}
