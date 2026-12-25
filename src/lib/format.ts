export function formatDurationMs(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return "0:00";
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  const secStr = seconds.toString().padStart(2, "0");
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, "0")}:${secStr}`;
  }
  return `${minutes}:${secStr}`;
}

export function formatDurationSec(sec: number): string {
  return formatDurationMs(sec * 1000);
}

export function formatAudioBadge(
  format: string,
  sampleRate: number | null,
  bitrateKbps: number | null
): string {
  const parts: string[] = [];
  if (format) parts.push(format.toUpperCase());
  if (sampleRate && sampleRate >= 48000) {
    parts.push(`${(sampleRate / 1000).toFixed(sampleRate % 1000 === 0 ? 0 : 1)}kHz`);
  } else if (bitrateKbps && bitrateKbps > 0) {
    parts.push(`${bitrateKbps}kbps`);
  }
  return parts.join(" · ");
}

export function formatError(err: unknown): string {
  if (err instanceof Error) return err.message;
  if (typeof err === "string") return err;
  return "操作失败，请稍后重试";
}
