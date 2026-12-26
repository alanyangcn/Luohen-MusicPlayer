import { create } from "zustand";
import type { NavSection, ThemeMode, Track } from "@/types/app";

const THEME_STORAGE_KEY = "luohen_theme";
const MINI_LYRICS_KEY = "luohen_mini_lyrics";
const RECENT_SEARCHES_KEY = "luohen_recent_searches";

function loadInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "light" ? "light" : "dark";
}

function loadMiniLyrics(): boolean {
  if (typeof window === "undefined") return true;
  const saved = window.localStorage.getItem(MINI_LYRICS_KEY);
  return saved === null ? true : saved === "true";
}

function loadRecentSearches(): string[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(RECENT_SEARCHES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as unknown;
    return Array.isArray(parsed)
      ? parsed.filter((x): x is string => typeof x === "string").slice(0, 8)
      : [];
  } catch {
    return [];
  }
}

interface UiState {
  activeSection: NavSection;
  activePlaylistId: number | null;
  searchQuery: string;
  isQueueOpen: boolean;
  isImmersiveOpen: boolean;
  isMiniMode: boolean;
  showMiniLyrics: boolean;
  alwaysOnTop: boolean;
  detailTrack: Track | null;
  theme: ThemeMode;
  recentSearches: string[];

  setActiveSection: (section: NavSection) => void;
  openPlaylist: (playlistId: number) => void;
  setSearchQuery: (query: string) => void;
  toggleQueue: () => void;
  setQueueOpen: (open: boolean) => void;
  setImmersiveOpen: (open: boolean) => void;
  toggleImmersive: () => void;
  setMiniMode: (mini: boolean) => void;
  toggleMiniLyrics: () => void;
  setAlwaysOnTop: (value: boolean) => void;
  setDetailTrack: (track: Track | null) => void;
  setTheme: (theme: ThemeMode) => void;
  addRecentSearch: (term: string) => void;
  clearRecentSearches: () => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeSection: "songs",
  activePlaylistId: null,
  searchQuery: "",
  isQueueOpen: false,
  isImmersiveOpen: false,
  isMiniMode: false,
  showMiniLyrics: loadMiniLyrics(),
  alwaysOnTop: false,
  detailTrack: null,
  theme: loadInitialTheme(),
  recentSearches: loadRecentSearches(),

  setActiveSection: (section) =>
    set({
      activeSection: section,
      activePlaylistId: section === "playlist" ? undefined : null,
    }),

  openPlaylist: (playlistId) =>
    set({ activeSection: "playlist", activePlaylistId: playlistId }),

  setSearchQuery: (query) => set({ searchQuery: query }),

  toggleQueue: () => set((state) => ({ isQueueOpen: !state.isQueueOpen })),
  setQueueOpen: (open) => set({ isQueueOpen: open }),

  setImmersiveOpen: (open) => set({ isImmersiveOpen: open }),
  toggleImmersive: () =>
    set((state) => ({ isImmersiveOpen: !state.isImmersiveOpen })),

  setMiniMode: (isMiniMode) => set({ isMiniMode }),

  toggleMiniLyrics: () =>
    set((state) => {
      const next = !state.showMiniLyrics;
      if (typeof window !== "undefined") {
        window.localStorage.setItem(MINI_LYRICS_KEY, String(next));
      }
      return { showMiniLyrics: next };
    }),

  setAlwaysOnTop: (alwaysOnTop) => set({ alwaysOnTop }),
  setDetailTrack: (detailTrack) => set({ detailTrack }),

  setTheme: (theme) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
    set({ theme });
  },

  addRecentSearch: (term) =>
    set((state) => {
      const cleaned = term.trim();
      if (!cleaned) return state;
      const next = [
        cleaned,
        ...state.recentSearches.filter(
          (item) => item.toLowerCase() !== cleaned.toLowerCase()
        ),
      ].slice(0, 8);
      if (typeof window !== "undefined") {
        window.localStorage.setItem(RECENT_SEARCHES_KEY, JSON.stringify(next));
      }
      return { recentSearches: next };
    }),

  clearRecentSearches: () => {
    if (typeof window !== "undefined") {
      window.localStorage.removeItem(RECENT_SEARCHES_KEY);
    }
    set({ recentSearches: [] });
  },
}));
