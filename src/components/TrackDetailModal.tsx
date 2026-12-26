import { FolderOpen, X } from "lucide-react";
import { CoverArt } from "@/components/CoverArt";
import { formatAudioBadge, formatDurationMs, formatError } from "@/lib/format";
import { revealInFileManager } from "@/lib/ipc";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";

function formatFileSize(bytes: number): string {
  if (!bytes || bytes <= 0) return "—";
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  }
  return `${(bytes / 1024).toFixed(1)} KB`;
}

export function TrackDetailModal() {
  const track = useUiStore((s) => s.detailTrack);
  const setDetailTrack = useUiStore((s) => s.setDetailTrack);

  if (!track) return null;

  const badge = formatAudioBadge(
    track.format,
    track.sampleRate,
    track.bitrateKbps
  );

  const handleReveal = async () => {
    try {
      await revealInFileManager(track.path);
    } catch (err) {
      useToastStore.getState().push(`无法定位文件：${formatError(err)}`, "error");
    }
  };

  return (
    <div
      onClick={() => setDetailTrack(null)}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4 backdrop-blur-sm"
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="glass-bar w-full max-w-md rounded-2xl border border-white/12 p-5 text-zinc-100 shadow-2xl"
      >
        <div className="mb-4 flex items-center justify-between">
          <h3 className="text-sm font-semibold">曲目详情</h3>
          <button
            type="button"
            onClick={() => setDetailTrack(null)}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="flex items-center gap-4">
          <CoverArt
            coverPath={track.coverPath}
            alt={track.title}
            className="h-20 w-20 rounded-xl shadow-lg"
            iconClassName="h-8 w-8"
          />
          <div className="min-w-0 flex-1">
            <div className="truncate text-base font-semibold text-white">
              {track.title}
            </div>
            <div className="mt-1 truncate text-xs text-zinc-300">
              {track.artist}
            </div>
            <div className="mt-0.5 truncate text-xs text-zinc-500">
              {track.album}
              {track.year ? ` · ${track.year}` : ""}
            </div>
          </div>
        </div>

        <div className="mt-5 grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5">
            <div className="text-[10px] text-zinc-500">时长</div>
            <div className="mt-0.5 font-medium tabular-nums text-zinc-200">
              {track.isLive ? "直播流" : formatDurationMs(track.durationMs)}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5">
            <div className="text-[10px] text-zinc-500">音频规格</div>
            <div className="mt-0.5 font-medium text-zinc-200">
              {badge || track.format || "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5">
            <div className="text-[10px] text-zinc-500">文件大小</div>
            <div className="mt-0.5 font-medium tabular-nums text-zinc-200">
              {track.isOnline ? "在线流媒体" : formatFileSize(track.fileSize)}
            </div>
          </div>
          <div className="rounded-xl border border-white/[0.06] bg-white/[0.03] p-2.5">
            <div className="text-[10px] text-zinc-500">累计播放</div>
            <div className="mt-0.5 font-medium tabular-nums text-zinc-200">
              {track.playCount} 次
            </div>
          </div>
        </div>

        <div className="mt-3 rounded-xl border border-white/[0.06] bg-white/[0.02] p-2.5">
          <div className="text-[10px] text-zinc-500">
            {track.isOnline ? "音频流地址" : "本地路径"}
          </div>
          <div className="mt-1 break-all font-mono text-[11px] leading-relaxed text-zinc-400">
            {track.path}
          </div>
        </div>

        {!track.isOnline && (
          <div className="mt-4 flex justify-end">
            <button
              type="button"
              onClick={() => void handleReveal()}
              className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-4 py-1.5 text-xs font-medium text-white hover:bg-white/20"
            >
              <FolderOpen className="h-3.5 w-3.5" />
              <span>在 Finder 中显示</span>
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
