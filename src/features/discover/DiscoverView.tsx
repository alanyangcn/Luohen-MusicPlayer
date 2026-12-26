import { useCallback, useEffect, useRef, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  Compass,
  Cloud,
  Download,
  ListPlus,
  Music2,
  Play,
  Radio,
  Disc3,
  RefreshCw,
  Search,
  Volume2,
} from "lucide-react";
import { CoverArt } from "@/components/CoverArt";
import { formatDurationMs, formatError } from "@/lib/format";
import {
  downloadOnlineTrack,
  getTrendingOnlineTracks,
  searchItunesMusic,
  searchNetease,
  searchOnlineRadio,
  searchOnlineTracks,
} from "@/lib/ipc";
import { useLibraryStore } from "@/stores/libraryStore";
import { usePlayerStore } from "@/stores/playerStore";
import { useToastStore } from "@/stores/toastStore";
import { useUiStore } from "@/stores/uiStore";
import { QqMusic } from "./QqMusic";
import { NeteaseResults } from "./NeteaseResults";
import type { CatalogSong, OnlineSearchPage, OnlineTrack, Track } from "@/types/app";

type DiscoverTab = "qq" | "netease" | "itunes" | "radio" | "audius";

const PAGE_SIZE = 20;

const ITUNES_TAGS = [
  "周杰伦",
  "陈奕迅",
  "林俊杰",
  "邓紫棋",
  "陶喆",
  "王菲",
  "五月天",
  "毛不易",
];

const NETEASE_TAGS = ["热歌榜", "新歌榜", "飙升榜", ...ITUNES_TAGS.slice(1, 6)];

const RADIO_CATEGORIES = [
  { id: "chinese", label: "华语综合" },
  { id: "tw", label: "台湾音乐" },
  { id: "hk", label: "香港电台" },
  { id: "mandopop", label: "中文流行" },
  { id: "cantopop", label: "粤语金曲" },
  { id: "global", label: "全球热门" },
] as const;

const AUDIUS_TAGS = [
  "Lo-Fi",
  "Piano",
  "Chill",
  "Electronic",
  "Jazz",
  "Synthwave",
  "Ambient",
  "Acoustic",
];

function hashToNegativeId(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  const positive = (h >>> 0) % 2_000_000_000;
  return -(positive + 1);
}

function toPlayableTrack(item: OnlineTrack): Track {
  return {
    id: hashToNegativeId(`${item.source}:${item.id}`),
    path: item.streamUrl,
    title: item.title,
    artist: item.artist,
    album: item.album,
    albumArtist: item.artist,
    trackNumber: null,
    year: null,
    durationMs: item.durationMs,
    bitrateKbps: null,
    sampleRate: null,
    format: item.format,
    fileSize: 0,
    modifiedMs: 0,
    coverPath: item.coverUrl,
    isFavorite: false,
    playCount: item.playCount,
    lastPlayedAt: null,
    addedAt: Date.now(),
    isOnline: true,
    isLive: item.isLive,
    source: item.source,
  };
}

function formatPlayCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(1)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return String(n);
}

export function DiscoverView() {
  const [tab, setTab] = useState<DiscoverTab>("itunes");
  const [radioCategory, setRadioCategory] = useState<string>("chinese");
  const [query, setQuery] = useState("");
  const [activeQuery, setActiveQuery] = useState("");
  const requestId = useRef(0);
  const [songs, setSongs] = useState<CatalogSong[]>([]);
  const [items, setItems] = useState<OnlineTrack[]>([]);
  const [page, setPage] = useState(1);
  const [pageOffsets, setPageOffsets] = useState<number[]>([0]);
  const [hasMore, setHasMore] = useState(false);
  const [nextOffset, setNextOffset] = useState(0);
  const [loading, setLoading] = useState(false);
  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const listScrollRef = useRef<HTMLDivElement | null>(null);

  const loadLibrary = useLibraryStore((s) => s.loadLibrary);
  const recentSearches = useUiStore((s) => s.recentSearches);
  const addRecentSearch = useUiStore((s) => s.addRecentSearch);
  const clearRecentSearches = useUiStore((s) => s.clearRecentSearches);
  const currentTrackPath = usePlayerStore((s) => s.currentTrack?.path ?? null);
  const isPlaying = usePlayerStore((s) => s.isPlaying);
  const playTracks = usePlayerStore((s) => s.playTracks);
  const togglePlay = usePlayerStore((s) => s.togglePlay);
  const appendToQueue = usePlayerStore((s) => s.appendToQueue);

  const fetchPage = useCallback(
    async (
      targetTab: DiscoverTab,
      searchText: string,
      targetPage: number,
      offset: number,
      resetHistory: boolean,
      targetRadioCategory = "chinese"
    ) => {
      const id = ++requestId.current;
      setLoading(true);
      setErrorMsg(null);
      setActiveQuery(searchText.trim());
      setPage(targetPage);
      setPageOffsets((prev) => {
        const copy = resetHistory ? [0] : prev.slice();
        copy[targetPage - 1] = offset;
        return copy;
      });
      try {
        const trimmed = searchText.trim();
        let data: Pick<OnlineSearchPage, "hasMore" | "nextOffset">;
        if (targetTab === "netease") {
          const result = await searchNetease(trimmed, PAGE_SIZE, offset);
          if (id !== requestId.current) return;
          setSongs(result.items);
          data = result;
        } else {
          let result: OnlineSearchPage;
          if (targetTab === "itunes") {
            result = await searchItunesMusic(trimmed || "周杰伦", PAGE_SIZE, offset);
          } else if (targetTab === "audius") {
            result = trimmed
              ? await searchOnlineTracks(trimmed, PAGE_SIZE, offset)
              : await getTrendingOnlineTracks(PAGE_SIZE, offset);
          } else {
            result = await searchOnlineRadio(trimmed || undefined, targetRadioCategory, PAGE_SIZE, offset);
          }
          if (id !== requestId.current) return;
          setItems(result.items);
          data = result;
        }
        setHasMore(data.hasMore);
        setNextOffset(data.nextOffset);
        listScrollRef.current?.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        if (id !== requestId.current) return;
        const msg = formatError(err);
        setErrorMsg(msg);
        useToastStore.getState().push(`在线获取失败：${msg}`, "error");
      } finally {
        if (id === requestId.current) setLoading(false);
      }
    },
    []
  );

  useEffect(() => {
    if (tab === "qq") return;
    void fetchPage(tab, "", 1, 0, true, radioCategory);
    setQuery("");
    return () => { requestId.current++; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [tab]);

  const resultCount = tab === "netease" ? songs.length : items.length;
  const playableList = items.map(toPlayableTrack);

  const handlePlayItem = (index: number) => {
    const target = playableList[index];
    if (!target) return;
    if (currentTrackPath === target.path) {
      void togglePlay();
    } else {
      void playTracks(playableList, index);
    }
  };

  const handlePrevPage = () => {
    if (loading || page <= 1) return;
    const prevPage = page - 1;
    const prevOffset = pageOffsets[prevPage - 1] ?? 0;
    void fetchPage(tab, activeQuery, prevPage, prevOffset, false, radioCategory);
  };

  const handleNextPage = () => {
    if (loading || !hasMore) return;
    void fetchPage(tab, activeQuery, page + 1, nextOffset, false, radioCategory);
  };

  const handleDownload = async (item: OnlineTrack) => {
    if (item.isLive || item.source !== "audius" || downloadingId) return;
    setDownloadingId(item.id);
    useToastStore.getState().push(`正在下载「${item.title}」到本地曲库...`, "info");
    try {
      await downloadOnlineTrack({
        streamUrl: item.streamUrl,
        title: item.title,
        artist: item.artist,
        album: item.album,
        durationMs: item.durationMs,
        coverUrl: item.coverUrl,
      });
      await loadLibrary();
      useToastStore
        .getState()
        .push(`已下载「${item.title}」并加入本地全部歌曲`, "success");
    } catch (err) {
      useToastStore
        .getState()
        .push(`下载失败：${formatError(err)}`, "error");
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      {/* Search bar + source tabs */}
      <div className="mb-3.5 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-full border border-white/10 bg-white/[0.04] p-1">
          <button
            type="button"
            onClick={() => setTab("qq")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "qq"
                ? "bg-emerald-400 text-zinc-950 shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Disc3 className="h-3.5 w-3.5" />
            <span>QQ 音乐</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("itunes")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "itunes"
                ? "bg-rose-500 text-white shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Music2 className="h-3.5 w-3.5" />
            <span>华语正版试听</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("netease")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "netease"
                ? "bg-rose-500 text-white shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Cloud className="h-3.5 w-3.5" />
            <span>网易云音乐</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("radio")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "radio"
                ? "bg-rose-500 text-white shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>华语电台 (24h)</span>
          </button>
          <button
            type="button"
            onClick={() => setTab("audius")}
            className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium transition-colors ${
              tab === "audius"
                ? "bg-rose-500 text-white shadow-sm"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            <span>免费完整曲库</span>
          </button>
        </div>

        {tab !== "qq" && <form
          onSubmit={(e) => {
            e.preventDefault();
            if (query.trim()) addRecentSearch(query.trim());
            void fetchPage(tab, query, 1, 0, true, radioCategory);
          }}
          className="flex min-w-[240px] flex-1 max-w-md items-center gap-2"
        >
          <div className="relative flex-1">
            <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={
                tab === "netease"
                  ? "搜索网易云歌曲或歌手..."
                  : tab === "itunes"
                  ? "搜索任意华语歌手或歌名（如 周杰伦、七里香）..."
                  : tab === "radio"
                    ? "搜索电台名称（如 中廣、FM、Jazz）..."
                    : "搜索免费完整歌曲、风格（如 Lo-Fi、Piano）..."
              }
              className="w-full rounded-full border border-white/10 bg-white/[0.05] py-1.5 pr-3 pl-9 text-xs text-zinc-100 placeholder:text-zinc-500 focus:border-rose-400/50 focus:bg-white/[0.08] focus:outline-none"
            />
          </div>
          <button
            type="submit"
            disabled={loading}
            className="rounded-full bg-rose-500 px-4 py-1.5 text-xs font-medium text-white hover:bg-rose-400 disabled:opacity-50"
          >
            搜索
          </button>
        </form>}
      </div>

      {tab === "qq" ? <QqMusic /> : <>
      {/* Quick tags per channel */}
      <div className="mb-4 flex flex-wrap items-center gap-1.5">
        {(tab === "itunes" || tab === "netease") &&
          (tab === "netease" ? NETEASE_TAGS : ITUNES_TAGS).map((tag) => {
            const selected = (activeQuery || (tab === "netease" ? "热歌榜" : "周杰伦")) === tag;
            return (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setQuery(tag);
                  void fetchPage(tab, tag, 1, 0, true);
                }}
                className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${
                  selected
                    ? "border-rose-500/50 bg-rose-500/15 text-rose-300"
                    : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white"
                }`}
              >
                {tag}
              </button>
            );
          })}

        {tab === "radio" &&
          RADIO_CATEGORIES.map((cat) => {
            const selected = activeQuery === "" && radioCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                onClick={() => {
                  setRadioCategory(cat.id);
                  setQuery("");
                  void fetchPage("radio", "", 1, 0, true, cat.id);
                }}
                className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${
                  selected
                    ? "border-rose-500/50 bg-rose-500/15 text-rose-300"
                    : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white"
                }`}
              >
                {cat.label}
              </button>
            );
          })}

        {tab === "audius" && (
          <>
            <button
              type="button"
              onClick={() => {
                setQuery("");
                void fetchPage("audius", "", 1, 0, true);
              }}
              className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${
                activeQuery === ""
                  ? "border-rose-500/50 bg-rose-500/15 text-rose-300"
                  : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white"
              }`}
            >
              🔥 热门精选
            </button>
            {AUDIUS_TAGS.map((tag) => (
              <button
                key={tag}
                type="button"
                onClick={() => {
                  setQuery(tag);
                  void fetchPage("audius", tag, 1, 0, true);
                }}
                className={`rounded-full border px-3 py-1 text-[11px] transition-colors ${
                  activeQuery.toLowerCase() === tag.toLowerCase()
                    ? "border-rose-500/50 bg-rose-500/15 text-rose-300"
                    : "border-white/[0.08] bg-white/[0.03] text-zinc-400 hover:text-white"
                }`}
              >
                {tag}
              </button>
            ))}
          </>
        )}
      </div>

      {/* Recent search history chips */}
      {recentSearches.length > 0 && (
        <div className="mb-3 flex flex-wrap items-center gap-1.5 text-[11px]">
          <span className="text-zinc-500">最近搜索：</span>
          {recentSearches.map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => {
                setQuery(term);
                void fetchPage(tab, term, 1, 0, true, radioCategory);
              }}
              className="rounded-full border border-white/[0.07] bg-white/[0.03] px-2.5 py-0.5 text-zinc-400 transition-colors hover:border-rose-400/40 hover:text-zinc-100"
            >
              {term}
            </button>
          ))}
          <button
            type="button"
            onClick={clearRecentSearches}
            className="ml-1 text-[10px] text-zinc-500 hover:text-rose-400"
          >
            清空
          </button>
        </div>
      )}

      {/* Results list */}
      <div
        ref={listScrollRef}
        className="min-h-0 flex-1 overflow-y-auto pr-1 pb-3"
      >
        {tab === "netease" && (
          <NeteaseResults songs={loading || errorMsg ? [] : songs} offset={(page - 1) * PAGE_SIZE} />
        )}
        {loading ? (
          <div className="flex h-60 flex-col items-center justify-center gap-2 text-xs text-zinc-400">
            <RefreshCw className="h-5 w-5 animate-spin text-rose-400" />
            <span>正在加载第 {page} 页...</span>
          </div>
        ) : errorMsg ? (
          <div className="flex h-60 flex-col items-center justify-center gap-3 rounded-2xl border border-white/[0.06] bg-white/[0.02] p-6 text-center">
            <p className="text-xs text-rose-300">{errorMsg}</p>
            <button
              type="button"
              onClick={() =>
                void fetchPage(
                  tab,
                  activeQuery,
                  page,
                  pageOffsets[page - 1] ?? 0,
                  false,
                  radioCategory
                )
              }
              className="rounded-full bg-white/10 px-4 py-1.5 text-xs text-white hover:bg-white/20"
            >
              重新加载
            </button>
          </div>
        ) : resultCount === 0 ? (
          <div className="flex h-60 items-center justify-center text-xs text-zinc-500">
            未找到相关结果，试试切换关键词或分类标签
          </div>
        ) : tab === "netease" ? null : (
          <div className="space-y-1">
            {items.map((item, idx) => {
              const isCurrent = currentTrackPath === item.streamUrl;
              const rank = (page - 1) * PAGE_SIZE + idx + 1;
              return (
                <div
                  key={`${item.source}-${item.id}`}
                  onDoubleClick={() => handlePlayItem(idx)}
                  className={`group flex items-center gap-3 rounded-xl px-3 py-2 transition-colors select-none ${
                    isCurrent
                      ? "bg-rose-500/15 text-rose-300"
                      : "text-zinc-200 hover:bg-white/[0.05]"
                  }`}
                >
                  <span className="w-6 shrink-0 text-center text-[11px] tabular-nums text-zinc-500">
                    {rank}
                  </span>

                  <button
                    type="button"
                    onClick={() => handlePlayItem(idx)}
                    className="relative shrink-0"
                    title="播放"
                  >
                    <CoverArt
                      coverPath={item.coverUrl}
                      alt={item.title}
                      className="h-11 w-11 rounded-lg"
                    />
                    <div
                      className={`absolute inset-0 flex items-center justify-center rounded-lg bg-black/50 transition-opacity ${
                        isCurrent
                          ? "opacity-100"
                          : "opacity-0 group-hover:opacity-100"
                      }`}
                    >
                      {isCurrent && isPlaying ? (
                        <Volume2 className="h-4 w-4 text-rose-400" />
                      ) : (
                        <Play className="ml-0.5 h-4 w-4 fill-current text-white" />
                      )}
                    </div>
                  </button>

                  <div
                    onClick={() => handlePlayItem(idx)}
                    className="min-w-0 flex-1 cursor-pointer"
                  >
                    <div
                      className={`truncate text-sm font-medium ${
                        isCurrent ? "text-rose-400" : "text-zinc-100"
                      }`}
                    >
                      {item.title}
                    </div>
                    <div className="mt-0.5 truncate text-xs text-zinc-400">
                      {item.artist} · {item.album}
                    </div>
                  </div>

                  <div className="hidden items-center gap-2 sm:flex">
                    {item.isLive ? (
                      <span className="rounded-full bg-emerald-500/15 px-2 py-0.5 text-[10px] font-medium text-emerald-400">
                        LIVE · {item.format}
                      </span>
                    ) : item.source === "itunes" ? (
                      <span className="rounded-full bg-amber-500/15 px-2 py-0.5 text-[10px] font-medium text-amber-300">
                        30s 正版试听
                      </span>
                    ) : (
                      <span className="rounded bg-white/[0.06] px-2 py-0.5 text-[10px] text-zinc-400">
                        {formatPlayCount(item.playCount)} 播放
                      </span>
                    )}
                  </div>

                  <div className="w-12 text-right text-xs tabular-nums text-zinc-500">
                    {item.isLive ? "直播" : formatDurationMs(item.durationMs)}
                  </div>

                  <div className="flex items-center gap-0.5">
                    {item.source === "audius" && !item.isLive && (
                      <button
                        type="button"
                        disabled={downloadingId === item.id}
                        onClick={() => void handleDownload(item)}
                        title="下载到本地曲库"
                        className="rounded-lg p-1.5 text-zinc-500 opacity-0 transition-all group-hover:opacity-100 hover:bg-white/10 hover:text-emerald-400 disabled:opacity-100"
                      >
                        {downloadingId === item.id ? (
                          <RefreshCw className="h-4 w-4 animate-spin text-emerald-400" />
                        ) : (
                          <Download className="h-4 w-4" />
                        )}
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => appendToQueue(toPlayableTrack(item))}
                      title="加入播放队列"
                      className="rounded-lg p-1.5 text-zinc-500 opacity-0 transition-all group-hover:opacity-100 hover:bg-white/10 hover:text-white"
                    >
                      <ListPlus className="h-4 w-4" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Pagination & attribution bar */}
      <div className="flex shrink-0 flex-wrap items-center justify-between gap-2 border-t border-white/[0.06] pt-2.5 text-[11px] text-zinc-500">
        <span className="truncate">
          本页 {loading || errorMsg ? 0 : resultCount} 条 ·{" "}
          {tab === "netease"
            ? "网易云音乐 · 在应用内使用官方播放器"
            : tab === "itunes"
            ? "数据源：Apple iTunes 官方搜索 API（30s 高音质正版试听）"
            : tab === "radio"
              ? "数据源：Radio Browser 华语/全球 HTTPS 开源电台"
              : "数据源：Audius 开源免费完整曲库"}
        </span>

        <div className="flex items-center gap-2">
          <button
            type="button"
            disabled={loading || !!errorMsg || page <= 1}
            onClick={handlePrevPage}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-zinc-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <ChevronLeft className="h-3.5 w-3.5" />
            <span>上一页</span>
          </button>

          <span className="min-w-[54px] text-center text-xs font-medium tabular-nums text-zinc-300">
            第 {page} 页
          </span>

          <button
            type="button"
            disabled={loading || !!errorMsg || !hasMore}
            onClick={handleNextPage}
            className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/[0.04] px-3 py-1 text-xs text-zinc-200 transition-colors hover:bg-white/10 disabled:cursor-not-allowed disabled:opacity-35"
          >
            <span>下一页</span>
            <ChevronRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      </>}
    </div>
  );
}
