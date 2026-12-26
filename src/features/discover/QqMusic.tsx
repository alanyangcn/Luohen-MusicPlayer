import { useEffect, useState } from "react";
import { CheckCircle2, ListMusic, QrCode, RefreshCw } from "lucide-react";
import { formatDurationMs, formatError } from "@/lib/format";
import { qqMusic } from "@/lib/ipc";
import { useToastStore } from "@/stores/toastStore";
import type { CatalogPage, QqPlaylist, QqStatus } from "@/types/app";

const labels = {
  idle: "登录 QQ 音乐",
  connecting: "正在连接 QQ 音乐…",
  waiting: "请用手机 QQ 音乐 App 扫码",
  scanned: "已扫码，请在手机上确认",
  expired: "二维码已过期",
  refused: "已取消授权",
  failed: "登录连接失败，请检查网络后重试",
  signedIn: "已登录",
};

function report(err: unknown) {
  useToastStore.getState().push(formatError(err), "error");
}

const button = "rounded-full bg-white/10 px-3 py-1.5 text-xs hover:bg-white/15 disabled:opacity-40";

export function QqMusic() {
  const [status, setStatus] = useState<QqStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const pending = status && ["connecting", "waiting", "scanned"].includes(status.phase);

  useEffect(() => {
    if (busy || (status && !pending)) return;
    let disposed = false;
    const timer = window.setTimeout(() => {
      qqMusic.status().then((result) => {
        if (!disposed) setStatus(result);
      }).catch((err: unknown) => {
        if (disposed) return;
        report(err);
        setStatus({ phase: "failed", image: null });
      });
    }, status ? 1000 : 0);
    return () => { disposed = true; window.clearTimeout(timer); };
  }, [busy, pending, status]);

  async function changeSession(start: boolean) {
    setBusy(true);
    try {
      if (start) setStatus(await qqMusic.login());
      else {
        await qqMusic.logout();
        setStatus({ phase: "idle", image: null });
      }
    } catch (err) {
      report(err);
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  if (!status) return <div className="p-8 text-xs text-zinc-400">正在读取登录状态…</div>;
  if (status.phase === "signedIn") return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="mb-3 flex items-center gap-2 text-xs">
        <CheckCircle2 className="h-4 w-4 text-emerald-400" />QQ 音乐已登录
        <span className="flex-1 text-zinc-400">仅浏览我的歌单，暂未接入在线播放</span>
        <button className={button} disabled={busy} onClick={() => void changeSession(false)}>退出登录</button>
      </div>
      <QqLibrary />
    </div>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col items-center overflow-y-auto rounded-2xl border border-white/10 bg-white/[0.02] p-5 text-center">
      <div className="my-auto flex flex-col items-center gap-4">
        {status.image ? (
          <div className="rounded-2xl bg-white p-3">
            <img src={status.image} className="h-40 w-40" alt="QQ 音乐桌面登录二维码" />
          </div>
        ) : status.phase === "connecting" ? (
          <RefreshCw className="h-9 w-9 animate-spin text-emerald-400" />
        ) : status.phase === "scanned" ? (
          <CheckCircle2 className="h-12 w-12 text-emerald-400" />
        ) : (
          <QrCode className="h-12 w-12 text-emerald-400" />
        )}
        <h2 className="text-lg font-semibold">{labels[status.phase]}</h2>
        <p className="text-xs leading-6 text-zinc-400">
          登录后可查看自建歌单和曲目，暂不支持 QQ 音乐在线播放。<br />
          凭据仅保存在本次运行的内存中，退出应用后从本机内存清除。
        </p>
        {pending ? (
          <button disabled={busy} className={button} onClick={() => void changeSession(false)}>取消登录</button>
        ) : (
          <button disabled={busy} onClick={() => void changeSession(true)}
            className="rounded-full bg-emerald-400 px-6 py-2 text-sm font-semibold text-zinc-950 hover:bg-emerald-300">
            {status.phase === "idle" ? "获取登录二维码" : "重新获取二维码"}
          </button>
        )}
      </div>
    </div>
  );
}

function QqLibrary() {
  const [lists, setLists] = useState<QqPlaylist[]>([]);
  const [id, setId] = useState("");
  const [page, setPage] = useState(1);
  const [result, setResult] = useState<CatalogPage | null>(null);
  const [retry, setRetry] = useState(0);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    let disposed = false;
    setLoading(true);
    setError("");
    setResult(null);
    async function load() {
      if (id) {
        const data = await qqMusic.songs(id, page);
        if (!disposed) setResult(data);
      } else {
        const data = await qqMusic.playlists();
        if (!disposed) setLists(data);
      }
    }
    load().catch((err: unknown) => {
      if (!disposed) { setError(formatError(err)); report(err); }
    }).finally(() => { if (!disposed) setLoading(false); });
    return () => { disposed = true; };
  }, [id, page, retry]);

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex items-center gap-3 text-sm font-medium">
        {id && <button className={button} onClick={() => { setId(""); setPage(1); }}>返回歌单</button>}
        <span className="truncate">{id ? lists.find((list) => list.id === id)?.title : "我的歌单"}</span>
        <button className={button} disabled={loading} onClick={() => setRetry((n) => n + 1)}>刷新</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto text-sm">
        {loading ? "正在读取…" : error ? <p className="text-rose-400">{error}</p> : result ? (
          result.items.length === 0 ? "歌单暂无歌曲" : result.items.map((song, i) => (
            <div key={song.id + "-" + i} className="flex items-center gap-4 rounded-xl px-3 py-2 hover:bg-white/5">
              <span className="w-8 text-xs text-zinc-500">{(page - 1) * 30 + i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate">{song.title}</p>
                <p className="truncate text-xs text-zinc-400">{song.artist} · {song.album}</p>
              </div>
              <span className="text-xs text-zinc-400">{formatDurationMs(song.durationMs)}</span>
            </div>
          ))
        ) : lists.length === 0 ? "暂无自建歌单" : lists.map((list) => (
          <button key={list.id} onClick={() => setId(list.id)}
            className="flex w-full items-center gap-3 rounded-xl p-3 text-left hover:bg-white/5">
            <ListMusic className="h-5 w-5 text-emerald-400" />
            <span className="flex-1 truncate">{list.title}</span>
            <span className="text-xs text-zinc-400">{list.count} 首</span>
          </button>
        ))}
      </div>
      {result && (
        <div className="flex items-center justify-end gap-3 text-xs">
          <button className={button} disabled={page === 1} onClick={() => setPage(page - 1)}>上一页</button>
          第 {page} 页
          <button className={button} disabled={!result.hasMore} onClick={() => setPage(page + 1)}>下一页</button>
        </div>
      )}
    </div>
  );
}
