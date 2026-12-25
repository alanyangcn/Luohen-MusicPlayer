import { create } from "zustand";
import type { NavSection, ThemeMode } from "@/types/app";

const THEME_STORAGE_KEY = "luohen_theme";

function loadInitialTheme(): ThemeMode {
  if (typeof window === "undefined") return "dark";
  const saved = window.localStorage.getItem(THEME_STORAGE_KEY);
  return saved === "light" ? "light" : "dark";
}

interface UiState {
  activeSection: NavSection;
  activePlaylistId: number | null;
  searchQuery: string;
  isQueueOpen: boolean;
  isImmersiveOpen: boolean;
  theme: ThemeMode;

  setActiveSection: (section: NavSection) => void;
  openPlaylist: (playlistId: number) => void;
  setSearchQuery: (query: string) => void;
  toggleQueue: () => void;
  setQueueOpen: (open: boolean) => void;
  setImmersiveOpen: (open: boolean) => void;
  toggleImmersive: () => void;
  setTheme: (theme: ThemeMode) => void;
}

export const useUiStore = create<UiState>((set) => ({
  activeSection: "songs",
  activePlaylistId: null,
  searchQuery: "",
  isQueueOpen: false,
  isImmersiveOpen: false,
  theme: loadInitialTheme(),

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

  setTheme: (theme) => {
    if (typeof window !== "undefined") {
      window.localStorage.setItem(THEME_STORAGE_KEY, theme);
    }
    set({ theme });
  },
}));
