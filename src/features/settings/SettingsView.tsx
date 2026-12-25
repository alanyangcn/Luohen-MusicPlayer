import {
  FolderPlus,
  Keyboard,
  Moon,
  RefreshCw,
  Sliders,
  Sun,
  Trash2,
} from "lucide-react";
import { EQ_FREQUENCIES, EQ_PRESETS } from "@/lib/audioEngine";
import { useLibraryStore } from "@/stores/libraryStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useUiStore } from "@/stores/uiStore";

const PRESET_LABELS: Record<string, string> = {
  flat: "平坦",
  bassBoost: "重低音",
  vocal: "人声增强",
  acoustic: "原声",
  electronic: "电子",
  classical: "古典",
};

const SHORTCUTS = [
  { key: "Space", desc: "播放 / 暂停" },
  { key: "← / →", desc: "快退 / 快进 5 秒" },
  { key: "⌘/Ctrl + ← / →", desc: "上一首 / 下一首" },
  { key: "M", desc: "静音 / 取消静音" },
  { key: "L", desc: "展开 / 收起沉浸式歌词页" },
];

export function SettingsView() {
  const folders = useLibraryStore((s) => s.folders);
  const isScanning = useLibraryStore((s) => s.isScanning);
  const importFolderAndScan = useLibraryStore((s) => s.importFolderAndScan);
  const rescanAll = useLibraryStore((s) => s.rescanAll);
  const removeFolder = useLibraryStore((s) => s.removeFolder);

  const theme = useUiStore((s) => s.theme);
  const setTheme = useUiStore((s) => s.setTheme);

  const eqEnabled = usePlayerStore((s) => s.eqEnabled);
  const eqGains = usePlayerStore((s) => s.eqGains);
  const setEqEnabled = usePlayerStore((s) => s.setEqEnabled);
  const setEqGain = usePlayerStore((s) => s.setEqGain);
  const applyEqPreset = usePlayerStore((s) => s.applyEqPreset);

  return (
    <div className="space-y-6 overflow-y-auto pr-1 pb-8">
      {/* Folders management */}
      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
        <div className="mb-4 flex items-center justify-between">
          <div>
            <h3 className="text-sm font-semibold text-white">本地音乐目录</h3>
            <p className="mt-0.5 text-xs text-zinc-400">
              自动递归扫描 MP3、FLAC、M4A、WAV、OGG 等常见有损与无损格式
            </p>
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              disabled={isScanning}
              onClick={() => void rescanAll()}
              className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/[0.05] px-3.5 py-1.5 text-xs text-zinc-200 hover:bg-white/10 disabled:opacity-50"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 ${isScanning ? "animate-spin" : ""}`}
              />
              <span>重新扫描</span>
            </button>
            <button
              type="button"
              onClick={() => void importFolderAndScan()}
              className="inline-flex items-center gap-1.5 rounded-full bg-rose-500 px-3.5 py-1.5 text-xs font-medium text-white hover:bg-rose-400"
            >
              <FolderPlus className="h-3.5 w-3.5" />
              <span>添加文件夹</span>
            </button>
          </div>
        </div>

        {folders.length === 0 ? (
          <div className="rounded-xl border border-dashed border-white/10 px-4 py-6 text-center text-xs text-zinc-500">
            暂未添加任何音乐文件夹
          </div>
        ) : (
          <div className="space-y-2">
            {folders.map((folder) => (
              <div
                key={folder.id}
                className="flex items-center justify-between rounded-xl border border-white/[0.06] bg-white/[0.02] px-3.5 py-2.5 text-xs"
              >
                <span className="truncate font-mono text-zinc-300">
                  {folder.path}
                </span>
                <button
                  type="button"
                  onClick={() => void removeFolder(folder.id)}
                  className="ml-3 rounded-lg p-1.5 text-zinc-500 hover:bg-rose-500/15 hover:text-rose-400"
                  title="移除此目录"
                >
                  <Trash2 className="h-3.5 w-3.5" />
                </button>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Theme */}
      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
        <h3 className="text-sm font-semibold text-white">外观主题</h3>
        <p className="mt-0.5 text-xs text-zinc-400">
          切换深色毛玻璃或浅色极简视觉风格
        </p>
        <div className="mt-4 flex gap-3">
          <button
            type="button"
            onClick={() => setTheme("dark")}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium transition-colors ${
              theme === "dark"
                ? "border-rose-500/60 bg-rose-500/15 text-rose-300"
                : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white"
            }`}
          >
            <Moon className="h-3.5 w-3.5" />
            <span>深色毛玻璃</span>
          </button>
          <button
            type="button"
            onClick={() => setTheme("light")}
            className={`inline-flex items-center gap-2 rounded-xl border px-4 py-2 text-xs font-medium transition-colors ${
              theme === "light"
                ? "border-rose-500/60 bg-rose-500/15 text-rose-500"
                : "border-white/10 bg-white/[0.03] text-zinc-400 hover:text-white"
            }`}
          >
            <Sun className="h-3.5 w-3.5" />
            <span>浅色极简</span>
          </button>
        </div>
      </section>

      {/* 10-band EQ */}
      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Sliders className="h-4 w-4 text-rose-400" />
            <div>
              <h3 className="text-sm font-semibold text-white">
                10 段音频均衡器 (EQ)
              </h3>
              <p className="text-xs text-zinc-400">
                基于 Web Audio BiquadFilterNode 实时调节频响曲线
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => setEqEnabled(!eqEnabled)}
            className={`rounded-full px-3.5 py-1 text-xs font-medium transition-colors ${
              eqEnabled
                ? "bg-rose-500 text-white"
                : "border border-white/10 bg-white/[0.05] text-zinc-400"
            }`}
          >
            {eqEnabled ? "已开启" : "已关闭"}
          </button>
        </div>

        <div className="mt-4 flex flex-wrap gap-2">
          {Object.entries(EQ_PRESETS).map(([key, gains]) => (
            <button
              key={key}
              type="button"
              onClick={() => applyEqPreset(gains)}
              className="rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-[11px] text-zinc-300 hover:border-rose-400/50 hover:text-white"
            >
              {PRESET_LABELS[key] ?? key}
            </button>
          ))}
        </div>

        <div className="mt-5 grid grid-cols-5 gap-3 sm:grid-cols-10">
          {EQ_FREQUENCIES.map((freq, idx) => {
            const gain = eqGains[idx] ?? 0;
            const label = freq >= 1000 ? `${freq / 1000}k` : `${freq}`;
            return (
              <div
                key={freq}
                className="flex flex-col items-center gap-2 rounded-xl border border-white/[0.05] bg-white/[0.02] py-3"
              >
                <span className="text-[10px] tabular-nums text-zinc-400">
                  {gain > 0 ? `+${gain}` : gain}dB
                </span>
                <input
                  type="range"
                  min={-12}
                  max={12}
                  step={1}
                  disabled={!eqEnabled}
                  value={gain}
                  onChange={(e) => setEqGain(idx, Number(e.target.value))}
                  className="h-24 w-1.5 cursor-pointer accent-rose-500 disabled:opacity-40"
                  style={{ writingMode: "vertical-lr", direction: "rtl" }}
                />
                <span className="text-[10px] text-zinc-500">{label}Hz</span>
              </div>
            );
          })}
        </div>
      </section>

      {/* Keyboard shortcuts */}
      <section className="rounded-2xl border border-white/[0.07] bg-white/[0.025] p-5">
        <div className="mb-3 flex items-center gap-2">
          <Keyboard className="h-4 w-4 text-rose-400" />
          <h3 className="text-sm font-semibold text-white">快捷键</h3>
        </div>
        <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {SHORTCUTS.map((s) => (
            <div
              key={s.key}
              className="flex items-center justify-between rounded-xl border border-white/[0.05] bg-white/[0.02] px-3 py-2 text-xs"
            >
              <span className="text-zinc-400">{s.desc}</span>
              <kbd className="rounded-md border border-white/10 bg-white/[0.06] px-2 py-0.5 font-mono text-[11px] text-zinc-200">
                {s.key}
              </kbd>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}
