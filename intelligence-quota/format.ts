// Words and times, written the way the app's own quota rows write them
// ("resets 2:50pm", "as of 3h ago").

import type { PanelQuotaProvider, PanelQuotaWindow } from "@infinitary/contracts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

// The locale the frame's document names; a bare call writes US forms in the packaged Mac app.
const format = (options: Intl.DateTimeFormatOptions, at: number): string =>
  new Intl.DateTimeFormat(document.documentElement.getAttribute("data-locale") ?? undefined, options).format(at);

/** "2:50pm" */
export const clock = (at: number): string =>
  format({ hour: "numeric", minute: "2-digit" }, at).replace(
    /\s*([AP])M$/i,
    (_match, half: string) => `${half.toLowerCase()}m`,
  );

/** "Dec 27" */
export const day = (at: number): string => format({ month: "short", day: "numeric" }, at);

/** "Sun" */
const weekday = (at: number): string => format({ weekday: "short" }, at);

/** "Sun 6:00pm" */
export const dayClock = (at: number): string => `${weekday(at)} ${clock(at)}`;

const sameDay = (a: number, b: number): boolean => new Date(a).toDateString() === new Date(b).toDateString();

/** A moment said as briefly as it stays clear: "10:05am" today, "Tue 10:05am" this week, "Dec 12 10:05am". */
export function moment(at: number, now: number): string {
  if (sameDay(at, now)) return clock(at);
  return Math.abs(now - at) < 6 * DAY ? dayClock(at) : `${day(at)} ${clock(at)}`;
}

/** "Sun Dec 27 6:00pm": a moment with nothing left to work out. */
export const fullMoment = (at: number): string => `${weekday(at)} ${day(at)} ${clock(at)}`;

/** "12m", "3h", "2d": how long ago a carried-forward reading was taken. */
export function age(at: number, now: number): string {
  const gone = Math.max(0, now - at);
  if (gone < HOUR) return `${Math.max(1, Math.round(gone / MINUTE))}m`;
  if (gone < 2 * DAY) return `${Math.round(gone / HOUR)}h`;
  return `${Math.round(gone / DAY)}d`;
}

export const sentence = (words: string): string => words.charAt(0).toUpperCase() + words.slice(1);

/**
 * What to call each account: the provider's name, and the account's own
 * label only where two accounts share a provider.
 */
export function accountNames(providers: PanelQuotaProvider[], joiner: string): string[] {
  return providers.map((account) => {
    const shared = providers.filter((other) => other.provider === account.provider).length > 1;
    return shared && account.accountLabel ? `${account.label}${joiner}${account.accountLabel}` : account.label;
  });
}

/** The app's pace words. "Ahead" is the warning: burning faster than the reset clock. */
export function paceWords(pace: PanelQuotaWindow["pace"]): string | null {
  if (pace === "ahead") return "ahead of pace";
  if (pace === "on_pace") return "on pace";
  if (pace === "behind") return "behind pace";
  return null;
}

/** The color the app's own meter gives a limit, so a chart and its bar say the same thing. */
export function toneOf(limit: PanelQuotaWindow, stale: boolean): string {
  if (stale) return "var(--idle)";
  if (typeof limit.percentRemaining === "number" && limit.percentRemaining <= 10) return "var(--danger)";
  if (limit.pace === "ahead") return "var(--warn)";
  if (limit.pace === "on_pace") return "var(--accent)";
  if (limit.pace === "behind") return "var(--ok)";
  return "var(--idle)";
}

/** The color the app's own meter gives a limit's number. */
export function figureOf(limit: PanelQuotaWindow, stale: boolean): "quiet" | "danger" | "warn" | undefined {
  const left = limit.percentRemaining;
  if (stale || left === undefined) return "quiet";
  if (left < 20) return "danger";
  return left < 50 ? "warn" : undefined;
}

/** Nothing left, as the number beside it says: under half a percent reads as 0%. */
export const isSpent = (percent: number): boolean => Math.round(percent) <= 0;

/** Where the reset clock stands: the share of the window still to run, in percent. */
export function clockPercent(limit: PanelQuotaWindow, stale: boolean, now: number): number | undefined {
  if (stale || !limit.pace || limit.pace === "unknown") return undefined;
  if (typeof limit.resetsAtMs !== "number" || !limit.windowSeconds) return undefined;
  return Math.min(100, Math.max(0, ((limit.resetsAtMs - now) / (limit.windowSeconds * 1000)) * 100));
}

/** A limit's name, and the models it covers where the app adds them: "weekly (Gemini, Orchestrator)". */
export function limitName(label: string): { name: string; models?: string } {
  const [, name, models] = /^(.+?)\s*\((.+)\)$/.exec(label) ?? [];
  return name && models ? { name: sentence(name), models } : { name: sentence(label) };
}

/** The order an account's limits run in: longest window first, then the shorter name. */
export const inLimitOrder = (limits: PanelQuotaWindow[]): PanelQuotaWindow[] =>
  [...limits].sort(
    (a, b) => (b.windowSeconds ?? 0) - (a.windowSeconds ?? 0) || a.label.length - b.label.length,
  );
