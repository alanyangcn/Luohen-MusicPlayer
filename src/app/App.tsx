import { useEffect, useState } from "react";
import { listen } from "@tauri-apps/api/event";
import { FolderPlus } from "lucide-react";
import { Sidebar } from "@/components/Sidebar";
import { ToastContainer } from "@/components/ToastContainer";
import { TrackDetailModal } from "@/components/TrackDetailModal";
import { isNeteaseOpen } from "@/features/discover/NeteaseResults";
import { MainView } from "@/features/library/MainView";
import { ImmersivePlayer } from "@/features/lyrics/ImmersivePlayer";
import { MiniPlayer } from "@/features/player/MiniPlayer";
import { PlayerBar } from "@/features/player/PlayerBar";
import { QueueDrawer } from "@/features/player/QueueDrawer";
import {
  addMusicFolder,
  getAppInfo,
  isTauriRuntime,
  listenFileDrop,
  listenScanProgress,
  toAssetUrl,
} from "@/lib/ipc";
import { useLibraryStore } from "@/stores/libraryStore";
import { useLyricsStore } from "@/stores/lyricsStore";
import { bindAudioListeners, usePlayerStore } from "@/stores/playerStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import type { AppInfo } from "@/types/app";

export function App() {
  const [appInfo, setAppInfo] = useState<AppInfo | null>(null);
  const [ipcStatus, setIpcStatus] = useState<
    "checking" | "connected" | "error"
  >("checking");
  const [ipcError, setIpcError] = useState<string | null>(null);
  const [isDraggingFolder, setIsDraggingFolder] = useState(false);

  const isQueueOpen = useUiStore((s) => s.isQueueOpen);
  const isMiniMode = useUiStore((s) => s.isMiniMode);
  const theme = useUiStore((s) => s.theme);
  const currentTrack = usePlayerStore((s) => s.currentTrack);
  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const rescanAll = useLibraryStore((s) => s.rescanAll);
  const setScanProgress = useLibraryStore((s) => s.setScanProgress);
  const loadLyricsForTrack = useLyricsStore((s) => s.loadForTrack);

  // Sync dark/light root class
  useEffect(() => {
    const root = document.documentElement;
    root.classList.toggle("light", theme === "light");
    root.classList.toggle("dark", theme === "dark");
  }, [theme]);

  // Auto-load synced lyrics whenever current track changes
  useEffect(() => {
    void loadLyricsForTrack(currentTrack);
  }, [currentTrack, loadLyricsForTrack]);

  // Initialize IPC, audio listeners, library, scan progress, drag-drop & tray events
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

    void listenFileDrop({
      onEnter: () => setIsDraggingFolder(true),
      onLeave: () => setIsDraggingFolder(false),
      onDrop: (paths) => {
        if (!paths.length) return;
        void (async () => {
          let addedCount = 0;
          for (const p of paths) {
            try {
              await addMusicFolder(p);
              addedCount++;
            } catch {
              // Skip non-directory items silently
            }
          }
          if (addedCount > 0) {
            useToastStore
              .getState()
              .push(`已添加 ${addedCount} 个音乐文件夹，正在扫描...`, "info");
            await loadLibrary();
            await rescanAll();
          } else {
            useToastStore
              .getState()
              .push("请拖入包含音乐文件的文件夹以导入曲库", "info");
          }
        })();
      },
    }).then((unlisten) => unlisteners.push(unlisten));

    if (isTauriRuntime()) {
      void listen("tray://toggle-play", () => {
        if (!isNeteaseOpen()) void usePlayerStore.getState().togglePlay();
      }).then((u) => unlisteners.push(u));
      void listen("tray://next", () => {
        if (!isNeteaseOpen()) void usePlayerStore.getState().next(true);
      }).then((u) => unlisteners.push(u));
      void listen("tray://prev", () => {
        if (!isNeteaseOpen()) void usePlayerStore.getState().prev();
      }).then((u) => unlisteners.push(u));
    }

    return () => {
      active = false;
      for (const fn of unlisteners) fn();
    };
  }, [loadLibrary, rescanAll, setScanProgress]);

  // Global keyboard shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (isNeteaseOpen()) return;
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
        useUiStore.getState().setDetailTrack(null);
      }
    };

    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, []);

  // Sleep timer countdown enforcement
  useEffect(() => {
    const timer = window.setInterval(() => {
      const state = usePlayerStore.getState();
      if (state.sleepTimerEndAt && Date.now() >= state.sleepTimerEndAt) {
        state.pause();
        state.setSleepTimer(null);
        useToastStore.getState().push("睡眠定时时间到，已自动暂停播放", "info");
      }
    }, 1000);
    return () => window.clearInterval(timer);
  }, []);

  if (isMiniMode) {
    return (
      <>
        <MiniPlayer />
        <ToastContainer />
      </>
    );
  }

  const coverBg = toAssetUrl(currentTrack?.coverPath);

  return (
    <>
      <div className="app-shell relative flex h-screen w-screen flex-col overflow-hidden text-zinc-100">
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

      {isDraggingFolder && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-black/55 backdrop-blur-sm">
          <div className="glass-bar flex flex-col items-center gap-3 rounded-3xl border-2 border-dashed border-rose-400/70 px-12 py-10 text-center shadow-2xl">
            <FolderPlus className="h-10 w-10 text-rose-400" />
            <div className="text-base font-semibold text-white">
              松开鼠标导入音乐文件夹
            </div>
            <div className="text-xs text-zinc-400">
              将自动解析音频标签与封面并加入本地曲库
            </div>
          </div>
        </div>
      )}
      </div>

      <ImmersivePlayer />
      <TrackDetailModal />
      <ToastContainer />
    </>
  );
}
