import { useState } from "react";
import {
  Clock,
  Compass,
  Disc3,
  Heart,
  ListMusic,
  Mic2,
  Music2,
  Plus,
  Settings,
} from "lucide-react";
import { useLibraryStore } from "@/stores/libraryStore";
import { useUiStore } from "@/stores/uiStore";
import type { NavSection } from "@/types/app";

interface NavItem {
  id: Exclude<NavSection, "playlist" | "settings">;
  label: string;
  icon: typeof Music2;
}

const LIBRARY_ITEMS: NavItem[] = [
  { id: "songs", label: "全部歌曲", icon: Music2 },
  { id: "albums", label: "专辑", icon: Disc3 },
  { id: "artists", label: "歌手", icon: Mic2 },
  { id: "recent", label: "最近播放", icon: Clock },
  { id: "favorites", label: "我喜欢的", icon: Heart },
];

export function Sidebar() {
  const activeSection = useUiStore((s) => s.activeSection);
  const activePlaylistId = useUiStore((s) => s.activePlaylistId);
  const setActiveSection = useUiStore((s) => s.setActiveSection);
  const openPlaylist = useUiStore((s) => s.openPlaylist);

  const tracks = useLibraryStore((s) => s.tracks);
  const playlists = useLibraryStore((s) => s.playlists);
  const createNewPlaylist = useLibraryStore((s) => s.createNewPlaylist);

  const [creating, setCreating] = useState(false);
  const [newName, setNewName] = useState("");

  const favoriteCount = tracks.filter((t) => t.isFavorite).length;

  return (
    <aside className="glass-panel flex h-full w-60 shrink-0 flex-col border-r border-white/[0.07] select-none">
      {/* macOS traffic-light safe drag header */}
      <div
        data-tauri-drag-region
        className="flex h-12 shrink-0 items-center justify-end px-4"
      >
        <span className="text-[11px] font-medium tracking-wider text-zinc-500 uppercase">
          Luohen
        </span>
      </div>

      <div className="flex-1 overflow-y-auto px-3 pb-4">
        <div className="mb-2 px-2.5 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          在线探索
        </div>
        <nav className="mb-5 space-y-0.5">
          <button
            type="button"
            onClick={() => setActiveSection("discover")}
            className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
              activeSection === "discover"
                ? "bg-rose-500/15 text-rose-400"
                : "text-zinc-300 hover:bg-white/[0.06] hover:text-white"
            }`}
          >
            <span className="flex min-w-0 items-center gap-3">
              <Compass className="h-4 w-4 shrink-0" />
              <span className="truncate">在线发现</span>
            </span>
            <span className="rounded bg-rose-500/20 px-1.5 py-0.5 text-[9px] font-semibold tracking-wider text-rose-300 uppercase">
              FREE
            </span>
          </button>
        </nav>

        <div className="mb-2 px-2.5 text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
          资料库
        </div>
        <nav className="space-y-0.5">
          {LIBRARY_ITEMS.map(({ id, label, icon: Icon }) => {
            const active = activeSection === id;
            const count =
              id === "songs"
                ? tracks.length
                : id === "favorites"
                  ? favoriteCount
                  : null;
            return (
              <button
                key={id}
                type="button"
                onClick={() => setActiveSection(id)}
                className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
                  active
                    ? "bg-rose-500/15 text-rose-400"
                    : "text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                }`}
              >
                <span className="flex min-w-0 items-center gap-3">
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{label}</span>
                </span>
                {count !== null && count > 0 && (
                  <span className="text-[11px] tabular-nums opacity-60">
                    {count}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="mt-6 mb-2 flex items-center justify-between px-2.5">
          <span className="text-[11px] font-semibold tracking-wider text-zinc-500 uppercase">
            歌单
          </span>
          <button
            type="button"
            onClick={() => setCreating((v) => !v)}
            title="新建歌单"
            className="rounded-md p-1 text-zinc-500 transition-colors hover:bg-white/[0.08] hover:text-zinc-200"
          >
            <Plus className="h-3.5 w-3.5" />
          </button>
        </div>

        {creating && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              const trimmed = newName.trim();
              if (!trimmed) return;
              void createNewPlaylist(trimmed).then((pl) => {
                if (pl) openPlaylist(pl.id);
              });
              setNewName("");
              setCreating(false);
            }}
            className="mb-2 px-1"
          >
            <input
              type="text"
              autoFocus
              value={newName}
              onChange={(e) => setNewName(e.target.value)}
              onBlur={() => {
                if (!newName.trim()) setCreating(false);
              }}
              placeholder="输入歌单名称并回车..."
              className="w-full rounded-lg border border-rose-400/40 bg-white/[0.06] px-2.5 py-1.5 text-xs text-white placeholder:text-zinc-500 focus:outline-none"
            />
          </form>
        )}

        {playlists.length === 0 ? (
          <div className="rounded-lg border border-dashed border-white/[0.07] px-3 py-3 text-xs text-zinc-500">
            <div className="flex items-center gap-2 text-zinc-400">
              <ListMusic className="h-3.5 w-3.5" />
              <span>暂无自建歌单</span>
            </div>
            <p className="mt-1 text-[11px] leading-relaxed text-zinc-500">
              点击右上角「+」即可创建歌单。
            </p>
          </div>
        ) : (
          <nav className="space-y-0.5">
            {playlists.map((pl) => {
              const active =
                activeSection === "playlist" && activePlaylistId === pl.id;
              return (
                <button
                  key={pl.id}
                  type="button"
                  onClick={() => openPlaylist(pl.id)}
                  className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-xs font-medium transition-colors ${
                    active
                      ? "bg-rose-500/15 text-rose-400"
                      : "text-zinc-300 hover:bg-white/[0.06] hover:text-white"
                  }`}
                >
                  <span className="flex min-w-0 items-center gap-2.5">
                    <ListMusic className="h-3.5 w-3.5 shrink-0 opacity-75" />
                    <span className="truncate">{pl.name}</span>
                  </span>
                  <span className="ml-2 text-[11px] tabular-nums opacity-50">
                    {pl.trackCount}
                  </span>
                </button>
              );
            })}
          </nav>
        )}
      </div>

      <div className="border-t border-white/[0.07] p-3">
        <button
          type="button"
          onClick={() => setActiveSection("settings")}
          className={`flex w-full items-center gap-3 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors ${
            activeSection === "settings"
              ? "bg-white/[0.1] text-white"
              : "text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100"
          }`}
        >
          <Settings className="h-4 w-4 shrink-0" />
          <span>设置</span>
        </button>
      </div>
    </aside>
  );
}
