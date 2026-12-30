// One limit's burndown: the percent left, from the window's start to its
// reset. The solid line joins readings the recorder really kept; the dashed
// diagonal is even pace, a guide and not data. Where no reading was taken
// for a long stretch and the number moved, the two readings are joined by a
// dotted line, so an unrecorded stretch never passes as a recorded one.
// A limit that reports no reset, such as one not used yet, has no window to
// draw: its chart runs from its first reading without a reset to now.

import type { PanelQuotaWindow } from "@infinitary/contracts";
import { useId, useState, type PointerEvent } from "react";
import { clock, day, dayClock, fullMoment, moment, paceWords, sentence } from "./format";
import { SAME_RESET_MS, type Point, type Series } from "./shared";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;

type Props = {
  limit: PanelQuotaWindow;
  series: Series | undefined;
  /** When the account's current reading was taken. */
  measuredAt: number | undefined;
  stale: boolean;
  now: number;
  color: string;
};

const clamp = (value: number, low: number, high: number): number => Math.min(high, Math.max(low, value));

/** Where a 7px dot sits across the plot: whole at the reset too, never past the panel's edge. */
const inside = (percent: number): string => `min(${percent}%, 100% - 3.5px)`;

export function Burndown({ limit, series, measuredAt, stale, now, color }: Props) {
  const clip = useId();
  const [hover, setHover] = useState<number | null>(null);
  const reset = limit.resetsAtMs;
  const end = reset ?? now;

  const span = typeof limit.windowSeconds === "number" && limit.windowSeconds > 0 ? limit.windowSeconds * 1000 : null;
  const windowStart = span === null || reset === undefined ? null : end - span;

  // This window's readings: the ones whose own reset is this reset, or with none, those since the last reset named.
  const kept = series?.points ?? [];
  const sinceReset = kept.map((entry) => entry[2] !== null).lastIndexOf(true) + 1;
  const points: Point[] = kept.filter(([at, , resetsAt], index) => {
    if (at > end) return false;
    if (reset === undefined) return index >= sinceReset;
    if (windowStart === null) return resetsAt !== null && Math.abs(resetsAt - end) <= SAME_RESET_MS;
    return resetsAt === null ? at >= windowStart : resetsAt > windowStart + MINUTE;
  });
  const last = points[points.length - 1];
  if (typeof limit.percentRemaining === "number" && typeof measuredAt === "number" && (!last || measuredAt > last[0])) {
    points.push([measuredAt, limit.percentRemaining, reset ?? null]);
  }

  const first = points[0];
  const start = windowStart ?? first?.[0] ?? now;
  const length = Math.max(1, end - start);
  const gap = Math.max(45 * MINUTE, length * 0.02);
  const x = (at: number): number => ((at - start) / length) * 100;
  const y = (percent: number): number => 100 - clamp(percent, 0, 100);

  let solid = "";
  let dotted = "";
  points.forEach((point, index) => {
    const at = `${x(point[0]).toFixed(2)} ${y(point[1]).toFixed(2)}`;
    const before = points[index - 1];
    const unrecorded = before !== undefined && point[0] - before[0] > gap && Math.abs(point[1] - before[1]) >= 1;
    if (before && unrecorded) dotted += `M${x(before[0]).toFixed(2)} ${y(before[1]).toFixed(2)}L${at}`;
    solid += `${before && !unrecorded ? "L" : "M"}${at}`;
  });

  const shown = hover !== null ? points[hover] : undefined;
  const current = points[points.length - 1];
  // How much of a moment the axis has to say: a session's hours, a day's weekdays, a week's dates.
  const said = length <= 12 * HOUR ? clock : length <= 6 * 24 * HOUR ? dayClock : fullMoment;
  const from = length <= 12 * HOUR ? clock(start) : length <= 6 * 24 * HOUR ? dayClock(start) : day(start);
  const covered = windowStart !== null && first !== undefined && first[0] <= windowStart + gap;
  const pace = stale ? null : paceWords(limit.pace);

  const point = (event: PointerEvent<HTMLDivElement>) => {
    if (points.length === 0) return;
    const box = event.currentTarget.getBoundingClientRect();
    const at = start + ((event.clientX - box.left) / Math.max(1, box.width)) * length;
    let nearest = 0;
    points.forEach((candidate, index) => {
      const best = points[nearest];
      if (best && Math.abs(candidate[0] - at) < Math.abs(best[0] - at)) nearest = index;
    });
    setHover(nearest);
  };

  const recorded =
    first === undefined
      ? "No reading recorded in this window yet."
      : reset === undefined
        ? limit.percentRemaining === 100
          ? `Not used yet. The ${span === 7 * 24 * HOUR ? "week" : "window"} starts at first use, and its reset time shows then.`
          : "No reset time is reported for this limit."
        : covered
          ? null
          : `Recorded since ${moment(first[0], now)}. Earlier usage in this window was not kept.`;
  const label = [
    `${sentence(limit.label)} burndown`,
    current ? `${Math.round(current[1])}% left` : "not read",
    reset === undefined ? null : `resets ${fullMoment(reset)}`,
    recorded,
  ]
    .filter(Boolean)
    .join(", ");

  return (
    <div className="iq-chart">
      <div className="iq-y" aria-hidden="true">
        <span>100%</span>
        <span>0%</span>
      </div>
      <div
        className="iq-plot"
        role="img"
        aria-label={label}
        onPointerMove={point}
        onPointerLeave={() => setHover(null)}
      >
        <svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">
          <clipPath id={clip}>
            <rect x="0" y="-20" width="100" height="140" />
          </clipPath>
          <line className="iq-rule" x1="0" y1="0" x2="100" y2="0" />
          <line className="iq-rule" x1="0" y1="100" x2="100" y2="100" />
          {windowStart !== null ? <line className="iq-even" x1="0" y1="0" x2="100" y2="100" /> : null}
          <g clipPath={`url(#${clip})`} style={{ stroke: color }}>
            {dotted ? <path className="iq-line iq-unrecorded" d={dotted} /> : null}
            {solid ? <path className="iq-line" d={solid} /> : null}
          </g>
        </svg>
        {shown ? <i className="iq-cross" style={{ left: `min(${clamp(x(shown[0]), 0, 100)}%, 100% - 1px)` }} /> : null}
        {current && x(current[0]) >= 0 ? (
          <i
            className="iq-dot"
            style={{ left: inside(x(current[0])), top: `${y(current[1])}%`, background: color }}
          />
        ) : null}
        {shown && shown !== current && x(shown[0]) >= 0 ? (
          <i className="iq-dot iq-dot-shown" style={{ left: inside(x(shown[0])), top: `${y(shown[1])}%`, borderColor: color }} />
        ) : null}
      </div>
      <div className="iq-axis" aria-hidden="true">
        {shown ? (
          <span className="iq-readout">
            {said(shown[0])} · {Math.round(shown[1])}% left
          </span>
        ) : (
          <>
            <span>{from}</span>
            <span>{reset === undefined ? "now" : said(reset)}</span>
          </>
        )}
      </div>
      <div className="iq-caption">
        <span>
          {sentence(limit.label)}
          {pace ? (
            <>
              {" · "}
              <span data-tone={limit.pace === "ahead" ? "warn" : undefined}>{pace}</span>
            </>
          ) : null}
        </span>
        {windowStart !== null ? (
          <span className="iq-key">
            <i aria-hidden="true" />
            even pace
          </span>
        ) : null}
      </div>
      {recorded ? <p className="iq-note">{recorded}</p> : null}
    </div>
  );
}
