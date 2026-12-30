// The recorder. The app keeps only the latest reading of each limit, so a
// burndown needs its own history: once a minute this asks the app's record
// for the current readings and keeps each new one in the panel's store. It
// reads no provider itself; the app's quota sensor is the only source.

import type { BackgroundTask, ServerContext, SqlValue } from "@infinitary/contracts";
import { append, asSeries, KEEP_MS, SERIES_PREFIX, seriesKey, type Point } from "./shared";

const QUERY = `
  SELECT provider, account_label, status, stale, measured_at, window_id, percent_remaining, resets_at
  FROM v_quota_windows_v1`;

const DAY_MS = 24 * 60 * 60 * 1000;

/** The newest reading already looked at, by series key, so a quiet minute costs one query. */
const seen = new Map<string, number>();
let prunedAt = 0;

const text = (value: SqlValue | undefined): string | null =>
  typeof value === "string" && value.length > 0 ? value : null;
const number = (value: SqlValue | undefined): number | null =>
  typeof value === "number" && Number.isFinite(value) ? value : null;

async function record(context: ServerContext): Promise<void> {
  const answer = await context.sql(QUERY);
  if ("refused" in answer) {
    context.log(`readings not recorded: ${answer.refused}`);
    return;
  }
  const now = Date.now();
  for (const row of answer.rows) {
    const provider = text(row.provider);
    const windowId = text(row.window_id);
    const at = number(row.measured_at);
    const percent = number(row.percent_remaining);
    // Only a reading the sensor really took: not a carried-forward one, not an unread limit.
    if (!provider || !windowId || at === null || percent === null) continue;
    if (row.status !== "ok" || row.stale === 1 || at > now + 5 * 60 * 1000) continue;
    const key = seriesKey(provider, text(row.account_label), windowId);
    if ((seen.get(key) ?? 0) >= at) continue;
    const sample: Point = [at, percent, number(row.resets_at)];
    const next = append(asSeries(await context.db.get(key)), sample, now);
    if (next) await context.db.set(key, next);
    seen.set(key, at);
  }
  if (now - prunedAt > DAY_MS) {
    prunedAt = now;
    // A limit that has not been read for 45 days is an account or plan that is gone.
    for (const entry of await context.db.list(SERIES_PREFIX)) {
      if (entry.updatedAt < now - KEEP_MS) await context.db.delete(entry.key);
    }
  }
}

export const background: Record<string, BackgroundTask> = {
  record: { everyMs: 60_000, run: record },
};
