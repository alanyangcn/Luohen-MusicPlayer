import { ArrowDown, ArrowUp, Trash2, Volume2, X } from "lucide-react";
import { CoverArt } from "@/components/CoverArt";
import { usePlayerStore } from "@/stores/playerStore";
import { useUiStore } from "@/stores/uiStore";

export function QueueDrawer() {
  const queue = usePlayerStore((s) => s.queue);
  const currentIndex = usePlayerStore((s) => s.currentIndex);
  const playIndex = usePlayerStore((s) => s.playIndex);
  const removeFromQueue = usePlayerStore((s) => s.removeFromQueue);
  const moveQueueItem = usePlayerStore((s) => s.moveQueueItem);
  const clearQueue = usePlayerStore((s) => s.clearQueue);
  const setQueueOpen = useUiStore((s) => s.setQueueOpen);

  return (
    <aside className="glass-panel flex h-full w-80 shrink-0 flex-col border-l border-white/[0.07]">
      <div
        data-tauri-drag-region
        className="flex h-14 shrink-0 items-center justify-between border-b border-white/[0.06] px-4"
      >
        <div>
          <div className="text-sm font-medium text-zinc-100">当前播放队列</div>
          <div className="text-[11px] text-zinc-500">{queue.length} 首曲目</div>
        </div>
        <div className="flex items-center gap-1">
          {queue.length > 0 && (
            <button
              type="button"
              onClick={clearQueue}
              className="rounded-lg px-2 py-1 text-[11px] text-zinc-400 hover:bg-white/10 hover:text-rose-400"
            >
              清空
            </button>
          )}
          <button
            type="button"
            onClick={() => setQueueOpen(false)}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
      </div>

      {queue.length === 0 ? (
        <div className="flex flex-1 items-center justify-center px-6 text-center text-xs text-zinc-500">
          队列为空，双击曲库中的歌曲即可开始播放
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto p-2">
          {queue.map((track, idx) => {
            const active = idx === currentIndex;
            return (
              <div
                key={`${track.id}-${idx}`}
                onClick={() => void playIndex(idx)}
                className={`group flex cursor-pointer items-center gap-2.5 rounded-xl px-2.5 py-2 transition-colors ${
                  active
                    ? "bg-rose-500/15 text-rose-300"
                    : "text-zinc-300 hover:bg-white/[0.05]"
                }`}
              >
                <CoverArt
                  coverPath={track.coverPath}
                  alt={track.title}
                  className="h-8 w-8 rounded-md"
                />
                <div className="min-w-0 flex-1">
                  <div
                    className={`truncate text-xs font-medium ${
                      active ? "text-rose-400" : "text-zinc-100"
                    }`}
                  >
                    {track.title}
                  </div>
                  <div className="truncate text-[11px] text-zinc-500">
                    {track.artist}
                  </div>
                </div>

                {active && (
                  <Volume2 className="h-3.5 w-3.5 shrink-0 text-rose-400" />
                )}

                <div
                  className="hidden items-center gap-0.5 group-hover:flex"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    type="button"
                    disabled={idx === 0}
                    onClick={() => moveQueueItem(idx, idx - 1)}
                    className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-30"
                    title="上移"
                  >
                    <ArrowUp className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    disabled={idx === queue.length - 1}
                    onClick={() => moveQueueItem(idx, idx + 1)}
                    className="rounded p-1 text-zinc-400 hover:bg-white/10 hover:text-white disabled:opacity-30"
                    title="下移"
                  >
                    <ArrowDown className="h-3 w-3" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeFromQueue(idx)}
                    className="rounded p-1 text-zinc-400 hover:bg-rose-500/20 hover:text-rose-400"
                    title="移除"
                  >
                    <Trash2 className="h-3 w-3" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </aside>
  );
}
