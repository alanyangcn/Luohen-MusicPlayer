import assert from "node:assert/strict";
import test from "node:test";
import { findActiveLyricIndex, parseLrc } from "./lrcParser.ts";

test("parseLrc parses multi-timestamp lines and offset correctly", () => {
  const raw = [
    "[ti:Test Song]",
    "[offset:500]",
    "[00:01.00]First line",
    "[00:05.50][00:12.00]Chorus line",
  ].join("\n");

  const parsed = parseLrc(raw);
  assert.equal(parsed.synced, true);
  assert.equal(parsed.lines.length, 3);
  assert.equal(parsed.lines[0]?.text, "First line");
  assert.ok(Math.abs((parsed.lines[0]?.timeSec ?? 0) - 1.5) < 0.001);
  assert.equal(parsed.lines[1]?.text, "Chorus line");
  assert.ok(Math.abs((parsed.lines[1]?.timeSec ?? 0) - 6.0) < 0.001);
  assert.equal(parsed.lines[2]?.text, "Chorus line");
  assert.ok(Math.abs((parsed.lines[2]?.timeSec ?? 0) - 12.5) < 0.001);

  assert.equal(findActiveLyricIndex(parsed.lines, 0.2), -1);
  assert.equal(findActiveLyricIndex(parsed.lines, 2.0), 0);
  assert.equal(findActiveLyricIndex(parsed.lines, 6.1), 1);
  assert.equal(findActiveLyricIndex(parsed.lines, 20.0), 2);
});

test("parseLrc falls back to plain lyrics when no timestamps exist", () => {
  const parsed = parseLrc("Line one\nLine two");
  assert.equal(parsed.synced, false);
  assert.equal(parsed.lines.length, 2);
  assert.equal(parsed.lines[0]?.text, "Line one");
});
