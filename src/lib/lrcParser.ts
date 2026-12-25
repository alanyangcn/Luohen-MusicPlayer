export interface LyricLine {
  timeSec: number;
  text: string;
}

export interface ParsedLyrics {
  synced: boolean;
  lines: LyricLine[];
}

const TIMESTAMP_RE = /\[(\d{1,3}):(\d{2})(?:[.:](\d{1,3}))?\]/g;
const OFFSET_RE = /^\[offset:\s*([+-]?\d+)\s*\]$/i;

export function parseLrc(rawText: string): ParsedLyrics {
  const rawLines = rawText.replace(/\r\n?/g, "\n").split("\n");
  let offsetSec = 0;
  const timed: LyricLine[] = [];
  const plain: LyricLine[] = [];

  for (const raw of rawLines) {
    const trimmed = raw.trim();
    if (!trimmed) continue;

    const offsetMatch = OFFSET_RE.exec(trimmed);
    if (offsetMatch?.[1]) {
      offsetSec = Number(offsetMatch[1]) / 1000;
      continue;
    }

    TIMESTAMP_RE.lastIndex = 0;
    const timestamps: number[] = [];
    let match: RegExpExecArray | null;
    while ((match = TIMESTAMP_RE.exec(trimmed)) !== null) {
      const minutes = Number(match[1]);
      const seconds = Number(match[2]);
      const fracRaw = match[3] ?? "0";
      const frac =
        fracRaw.length === 3
          ? Number(fracRaw) / 1000
          : fracRaw.length === 2
            ? Number(fracRaw) / 100
            : Number(fracRaw) / 10;
      timestamps.push(minutes * 60 + seconds + frac);
    }

    const text = trimmed.replace(TIMESTAMP_RE, "").trim();
    if (timestamps.length > 0) {
      if (text) {
        for (const t of timestamps) {
          timed.push({ timeSec: Math.max(0, t + offsetSec), text });
        }
      }
    } else if (!/^\[(ti|ar|al|by|re|ve):/i.test(trimmed)) {
      plain.push({ timeSec: 0, text: trimmed });
    }
  }

  if (timed.length > 0) {
    timed.sort((a, b) => a.timeSec - b.timeSec);
    return { synced: true, lines: timed };
  }

  return { synced: false, lines: plain };
}

export function findActiveLyricIndex(
  lines: LyricLine[],
  currentTimeSec: number
): number {
  if (lines.length === 0) return -1;
  let low = 0;
  let high = lines.length - 1;
  let answer = -1;

  while (low <= high) {
    const mid = (low + high) >> 1;
    const item = lines[mid];
    if (!item) break;
    if (item.timeSec <= currentTimeSec + 0.12) {
      answer = mid;
      low = mid + 1;
    } else {
      high = mid - 1;
    }
  }
  return answer;
}
