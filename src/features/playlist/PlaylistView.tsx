import { useEffect, useState } from "react";
import { Check, Edit3, Play, Trash2, X } from "lucide-react";
import { TrackList } from "@/features/library/TrackList";
import { useLibraryStore } from "@/stores/libraryStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useUiStore } from "@/stores/uiStore";

export function PlaylistView({ playlistId }: { playlistId: number }) {
  const playlists = useLibraryStore((s) => s.playlists);
  const playlistTracks = useLibraryStore((s) => s.playlistTracks);
  const loadPlaylistTracks = useLibraryStore((s) => s.loadPlaylistTracks);
  const renameExistingPlaylist = useLibraryStore(
    (s) => s.renameExistingPlaylist
  );
  const deleteExistingPlaylist = useLibraryStore(
    (s) => s.deleteExistingPlaylist
  );
  const playTracks = usePlayerStore((s) => s.playTracks);
  const setActiveSection = useUiStore((s) => s.setActiveSection);

  const playlist = playlists.find((p) => p.id === playlistId) ?? null;
  const tracks = playlistTracks[playlistId] ?? [];

  const [editing, setEditing] = useState(false);
  const [draftName, setDraftName] = useState("");

  useEffect(() => {
    void loadPlaylistTracks(playlistId);
  }, [playlistId, loadPlaylistTracks]);

  if (!playlist) {
    return (
      <div className="flex flex-1 items-center justify-center text-xs text-zinc-500">
        歌单不存在或已被删除
      </div>
    );
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-5 flex flex-wrap items-center justify-between gap-4 px-2">
        <div className="flex items-center gap-3">
          {editing ? (
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (draftName.trim()) {
                  void renameExistingPlaylist(playlist.id, draftName.trim());
                }
                setEditing(false);
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                autoFocus
                value={draftName}
                onChange={(e) => setDraftName(e.target.value)}
                className="rounded-lg border border-rose-400/50 bg-white/10 px-3 py-1.5 text-sm text-white focus:outline-none"
              />
              <button
                type="submit"
                className="rounded-lg bg-rose-500 p-1.5 text-white hover:bg-rose-400"
              >
                <Check className="h-4 w-4" />
              </button>
              <button
                type="button"
                onClick={() => setEditing(false)}
                className="rounded-lg bg-white/10 p-1.5 text-zinc-300 hover:bg-white/20"
              >
                <X className="h-4 w-4" />
              </button>
            </form>
          ) : (
            <>
              <div>
                <h2 className="text-xl font-semibold text-white">
                  {playlist.name}
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  共 {tracks.length} 首歌曲
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setDraftName(playlist.name);
                  setEditing(true);
                }}
                className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/10 hover:text-white"
                title="重命名歌单"
              >
                <Edit3 className="h-4 w-4" />
              </button>
            </>
          )}
        </div>

        <div className="flex items-center gap-2">
          {tracks.length > 0 && (
            <button
              type="button"
              onClick={() => void playTracks(tracks, 0)}
              className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-rose-400"
            >
              <Play className="h-3.5 w-3.5 fill-current" />
              <span>播放全部</span>
            </button>
          )}
          <button
            type="button"
            onClick={() => {
              void deleteExistingPlaylist(playlist.id).then(() => {
                setActiveSection("songs");
              });
            }}
            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.04] px-3.5 py-1.5 text-xs text-zinc-300 hover:border-rose-500/40 hover:bg-rose-500/15 hover:text-rose-300"
          >
            <Trash2 className="h-3.5 w-3.5" />
            <span>删除歌单</span>
          </button>
        </div>
      </div>

      {tracks.length === 0 ? (
        <div className="flex flex-1 flex-col items-center justify-center rounded-2xl border border-dashed border-white/10 text-xs text-zinc-500">
          歌单还是空的，可在歌曲列表右侧「⋯」菜单中将歌曲添加到此歌单。
        </div>
      ) : (
        <TrackList
          tracks={tracks}
          playlistId={playlist.id}
          showSortHeader={false}
        />
      )}
    </div>
  );
}
