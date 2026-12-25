import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { Sidebar } from "@/components/Sidebar";
import { ToastContainer } from "@/components/ToastContainer";
import { MainView } from "@/features/library/MainView";
import { ImmersivePlayer } from "@/features/lyrics/ImmersivePlayer";
import { PlayerBar } from "@/features/player/PlayerBar";
import { QueueDrawer } from "@/features/player/QueueDrawer";
import {
  getAppInfo,
  isTauriRuntime,
  listenScanProgress,
  toAssetUrl,
} from "@/lib/ipc";
import { useLibraryStore } from "@/stores/libraryStore";
import { bindAudioListeners, usePlayerStore } from "@/stores/playerStore";
import { useUiStore } from "@/stores/uiStore";
import type { AppInfo } from "@/types/app";

export function App() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [ipcStatus, setIpcStatus] = useState<
    "checking" | "connected" | "error"
  >("checking");
  const [ipcError, setIpcError] = useState<string | null>(null);

  const isQueueOpen = useUiStore((s) => s.isQueueOpen);
  const theme = useUiStore((s) => s.theme);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const setScanProgress = useLibraryStore((s) => s.setScanProgress);

  // Sync dark/light root class
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("light", theme === "light");
    root.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // Initialize IPC, audio listeners, library, scan progress & tray events
  useEffect(() => {
    bindAudioListeners();
    let active = true;
    const unlisteners: Array<() => void> = [];

    getAppInfo()
      .then((info) => {
        if (!active) return;
        setAppInfo(info);
        setIpcStatus("connected");
      })
      .catch((err: unknown) => {
        if (!active) return;
        setIpcError(err instanceof Error ? err.message : String(err));
        setIpcStatus("error");
      });

    void loadLibrary();

    void listenScanProgress((ev) => {
      if (!active) return;
      setScanProgress(ev.done ? null : ev);
    }).then((unlisten) => unlisteners.push(unlisten));

    if (isTauriRuntime()) {
      void listen("tray://toggle-play", () => {
        void usePlayerStore.getState().togglePlay();
      }).then((u) => unlisteners.push(u));
      void listen("tray://next", () => {
        void usePlayerStore.getState().next(true);
      }).then((u) => unlisteners.push(u));
      void listen("tray://prev", () => {
        void usePlayerStore.getState().prev();
      }).then((u) => unlisteners.push(u));
    }

    return () => {
      active = false;
      for (const fn of unlisteners) fn();
    };
  }, [loadLibrary, setScanProgress]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === "INPUT" ||
          target.tagName === "TEXTAREA" ||
          target.isContentEditable)
      ) {
        return;
      }

      const player = usePlayerStore.getState();
      if (e.code === "Space") {
        e.preventDefault();
        void player.togglePlay();
      } else if (e.code === "ArrowRight") {
        e.preventDefault();
        if (e.metaKey || e.ctrlKey) {
          void player.next(true);
        } else {
          player.seek(player.currentTime + 5);
        }
      } else if (e.code === "ArrowLeft") {
        e.preventDefault();
        if (e.metaKey || e.ctrlKey) {
          void player.prev();
        } else {
          player.seek(Math.max(0, player.currentTime - 5));
        }
      } else if (e.key.toLowerCase() === "m") {
        player.toggleMute();
      } else if (e.key.toLowerCase() === "l") {
        if (player.currentTrack) {
          useUiStore.getState().toggleImmersive();
        }
      } else if (e.key === "Escape") {
        useUiStore.getState().setImmersiveOpen(false);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  const coverBg = toAssetUrl(currentTrack?.coverPath);

  return (
    <div className="app-shell relative flex h-screen w-screen flex-col overflow-hidden bg-[#0d0d10] text-zinc-100">
      {/* Subtle ambient background glow (dynamically tinted by current cover) */}
      {coverBg ? (
        <div
          className="pointer-events-none absolute -top-24 left-1/4 h-[420px] w-[420px] rounded-full bg-cover bg-center opacity-20 blur-[130px] saturate-150 transition-all duration-1000"
          style={{ backgroundImage: `url(${coverBg})` }}
        />
      ) : (
        <div className="pointer-events-none absolute -top-40 left-1/3 h-96 w-96 rounded-full bg-rose-500/10 blur-[120px]" />
      )}
      <div className="pointer-events-none absolute right-0 bottom-20 h-80 w-80 rounded-full bg-indigo-500/10 blur-[120px]" />

      <div className="relative z-10 flex min-h-0 flex-1">
        <Sidebar />
        <MainView
          appInfo={appInfo}
          ipcStatus={ipcStatus}
          ipcError={ipcError}
        />
        {isQueueOpen && <QueueDrawer />}
      </div>

      <div className="relative z-20">
        <PlayerBar />
      </div>

      <ImmersivePlayer />
      <ToastContainer />
    </div>
  );
}
