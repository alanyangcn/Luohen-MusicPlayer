import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { ArrowLeft, Disc3, RefreshCw } from "lucide-react";
import { CoverArt } from "@/components/CoverArt";
import { formatDurationMs, formatError } from "@/lib/format";
import { updateNeteaseView, type NeteaseViewRequest } from "@/lib/ipc";
import { usePlayerStore } from "@/stores/playerStore";
import { useToastStore } from "@/stores/toastStore";
import type { CatalogSong } from "@/types/app";

export function isNeteaseOpen() {
  return document.getElementById("netease-panel") !== null;
}

export function NeteaseResults({ songs, offset }: { songs: CatalogSong[]; offset: number }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function navigate(request: NeteaseViewRequest) {
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      await updateNeteaseView(request);
      if (!open) usePlayerStore.getState().pause();
      setOpen(request.action !== "close");
    } catch (err) {
      if (open) setError(formatError(err));
      else useToastStore.getState().push(formatError(err), "error");
    } finally {
      setBusy(false);
    }
  }

  useEffect(() => {
    if (!open) return;
    const resize = () => void updateNeteaseView({ action: "resize" })
      .catch((err: unknown) => setError(formatError(err)));
    resize();
    window.addEventListener("resize", resize);
    return () => window.removeEventListener("resize", resize);
  }, [open]);

  const account = (
      <button type="button" disabled={busy} onClick={() => void navigate({ action: "library" })}
        className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-3 py-1.5">
        <Disc3 className="h-4 w-4" />我的音乐
      </button>
  );

  return (
    <div className="space-y-1">
      <div className="mb-2 flex items-center gap-3 rounded-xl bg-white/[0.04] px-3 py-2 text-xs">
        {account}
        <span className="text-zinc-400">播放权限以网易云网页版为准。</span>
      </div>
      {open && createPortal(
        <div id="netease-panel" role="dialog" aria-modal="true" aria-label="网易云音乐"
          className="fixed inset-0 z-[999] bg-zinc-950 text-zinc-100">
          <div data-tauri-drag-region className="flex h-[56px] items-center gap-3 pr-5 pl-24 text-xs">
            <button type="button" disabled={busy} onClick={() => void navigate({ action: "close" })}
              className="inline-flex items-center gap-1.5 hover:text-rose-400" title="关闭网易云播放器并停止在线播放">
              <ArrowLeft className="h-4 w-4" />返回曲库
            </button>
            <span data-tauri-drag-region className="flex-1 truncate text-zinc-400">
              {error || "网易云音乐 · music.163.com"}
            </span>
            {account}
            <button disabled={busy} type="button" title="重新加载" onClick={() => void navigate({ action: "reload" })}>
              <RefreshCw className="h-4 w-4" />
            </button>
          </div>
        </div>, document.body
      )}
      {songs.map((song, i) => (
        <button type="button" key={song.id} disabled={busy} title="在应用内打开网易云歌曲，使用官方播放按钮"
          onClick={() => void navigate({ action: "song", id: song.id })}
          className="flex w-full items-center gap-3 rounded-xl px-3 py-2 text-left hover:bg-white/[0.05]">
          <span className="w-6 text-center text-[11px] tabular-nums text-zinc-500">{offset + i + 1}</span>
          <CoverArt coverPath={song.coverUrl} alt="" className="h-11 w-11 rounded-lg" />
          <span className="min-w-0 flex-1">
            <span className="block truncate text-sm font-medium">{song.title}</span>
            <span className="mt-0.5 block truncate text-xs text-zinc-400">{song.artist} · {song.album}</span>
          </span>
          <span className="text-xs text-rose-400">在线听歌</span>
          <span className="w-12 text-right text-xs tabular-nums text-zinc-500">{formatDurationMs(song.durationMs)}</span>
        </button>
      ))}
    </div>
  );
}
