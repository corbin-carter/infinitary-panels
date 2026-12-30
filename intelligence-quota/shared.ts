// What the recorder (server.ts) and the drawing (panel.tsx) both need: where
// one limit's recorded readings live in the store, and how a new reading
// joins them. Every point kept here is a reading the app's quota sensor
// really took; nothing is interpolated or filled in.

/** One reading: when it was measured, the percent left, and the reset it named. */
export type Point = [at: number, percent: number, resetsAt: number | null];

export type Series = { v: 1; points: Point[] };

export const SERIES_PREFIX = "series:";
/** Where your choice of burndowns is kept: `{ limits: Charted }`. */
export const CHARTED_KEY = "charted";

/** The limit each account's burndown shows, where you picked one: account key to limit id. */
export type Charted = Record<string, string>;

/** The kept choices. An earlier `{ open: { account, limit } }` still counts for its account. */
export function asCharted(value: unknown): Charted {
  const { limits, open } = (value ?? {}) as { limits?: unknown; open?: { account?: unknown; limit?: unknown } | null };
  if (limits && typeof limits === "object") return limits as Charted;
  return typeof open?.account === "string" && typeof open.limit === "string" ? { [open.account]: open.limit } : {};
}

const MAX_POINTS = 1200;
export const KEEP_MS = 45 * 24 * 60 * 60 * 1000;
/** A run of equal readings is extended at most this often. */
const EXTEND_MS = 5 * 60 * 1000;
/** Two reset moments this close are the same reset: providers report it to the second. */
export const SAME_RESET_MS = 10 * 60 * 1000;

export function accountKey(provider: string, accountLabel: string | null | undefined): string {
  return `${provider}:${accountLabel ?? ""}`;
}

export function seriesKey(
  provider: string,
  accountLabel: string | null | undefined,
  windowId: string,
): string {
  return `${SERIES_PREFIX}${accountKey(provider, accountLabel)}:${windowId}`.slice(0, 128);
}

export function asSeries(value: unknown): Series {
  const points: Point[] = [];
  const raw = (value as { points?: unknown } | null | undefined)?.points;
  if (Array.isArray(raw)) {
    for (const entry of raw) {
      if (!Array.isArray(entry)) continue;
      const [at, percent, resetsAt] = entry as unknown[];
      if (typeof at !== "number" || typeof percent !== "number") continue;
      points.push([at, percent, typeof resetsAt === "number" ? resetsAt : null]);
    }
  }
  return { v: 1, points };
}

function sameReset(a: Point, b: Point): boolean {
  if (a[2] === null || b[2] === null) return a[2] === b[2];
  if (Math.abs(a[2] - b[2]) <= SAME_RESET_MS) return true;
  // A limit nobody has used yet reports a reset that slides with the clock.
  return Math.abs(a[2] - a[0] - (b[2] - b[0])) <= 60_000;
}

/**
 * Adds one reading. Readings that repeat the last two (the same percent,
 * the same reset) move the end of that flat run instead of adding a point,
 * so a quiet week stays a few points. Returns null when nothing is to be kept.
 */
export function append(series: Series, sample: Point, now: number): Series | null {
  const points = series.points;
  const last = points[points.length - 1];
  if (last && sample[0] <= last[0]) return null;
  const before = points[points.length - 2];
  const flat =
    before !== undefined &&
    last !== undefined &&
    Math.abs(last[1] - before[1]) < 1 &&
    Math.abs(sample[1] - before[1]) < 1 &&
    sameReset(before, last) &&
    sameReset(last, sample);
  if (flat && last && sample[0] - last[0] < EXTEND_MS) return null;
  const next = flat ? [...points.slice(0, -1), sample] : [...points, sample];
  const kept = next.filter((point) => point[0] >= now - KEEP_MS);
  return { v: 1, points: kept.slice(-MAX_POINTS) };
}
