import { MicroLabel } from "@infinitary/ui";
import { type Level, type Minute, smoothed, STALE_MS, type State, stateOf, TREND_MS, WARM } from "./temperature";

const WIDTH = 120;
const HEIGHT = 26;
const LOWEST = 25;
const HIGHEST = 100;

const heightOf = (celsius: number) =>
  Number((HEIGHT * (1 - (Math.min(HIGHEST, Math.max(LOWEST, celsius)) - LOWEST) / (HIGHEST - LOWEST))).toFixed(1));

type Run = { level: Level; points: string[] };

/** One unbroken stretch as lines, a new one wherever the level changes. The level is each minute's own, not the smoothed line's. */
function runsOf(stretch: State[], end: number): { runs: Run[]; lastHeight: number } {
  const runs: Run[] = [];
  let before: string | undefined;
  let lastHeight = 0;
  smoothed(stretch).forEach((celsius, i) => {
    const { at, level } = stretch[i]!;
    lastHeight = heightOf(celsius);
    const point = `${((1 - (end - at) / TREND_MS) * WIDTH).toFixed(1)} ${lastHeight}`;
    const run = runs.at(-1);
    if (run?.level === level) run.points.push(point);
    else runs.push({ level, points: before ? [before, point] : [point] });
    before = point;
  });
  return { runs, lastHeight };
}

/** The measured computer's last two hours as a moving average, and its number now. */
export function TemperatureTrend({ minutes, now }: { minutes: Minute[]; now: number }) {
  const newest = minutes.filter(({ at }) => at <= now).at(-1);
  // A fresh reading sits at the end of the line; without one, the time since the last shows as a gap.
  const fresh = newest !== undefined && now - newest.at <= STALE_MS;
  const end = fresh ? newest.at : now;
  const readings = minutes.filter(({ at }) => at <= end && at >= end - TREND_MS).map(stateOf);
  const current = fresh ? readings.at(-1) : undefined;

  const stretches: State[][] = [];
  for (const reading of readings) {
    const stretch = stretches.at(-1);
    const last = stretch?.at(-1);
    if (stretch && last && reading.at - last.at <= STALE_MS) stretch.push(reading);
    else stretches.push([reading]);
  }
  const lines = stretches.map((stretch) => runsOf(stretch, end));
  const dotHeight = lines.at(-1)?.lastHeight ?? 0;
  const words = [
    current?.words ?? "No temperature reading in the last 3 minutes",
    ...(readings.length ? [`Highest minute in 2 hours: ${Math.max(...readings.map(({ celsius }) => celsius))} °C`] : []),
  ].join(". ");

  return (
    <>
      <dt><MicroLabel count="2h" style={{ gap: "var(--space-1)" }}>Temp</MicroLabel></dt>
      <dd title={words} data-unread={!current}>
        <span className="computers-trend" dir="ltr" aria-hidden="true">
          <svg viewBox={`0 0 ${WIDTH} ${HEIGHT}`} preserveAspectRatio="none" fill="none" focusable="false">
            <path className="computers-trend-limit" d={`M0 ${heightOf(WARM)}H${WIDTH}`} />
            {lines.flatMap(({ runs }) => runs).map(({ level, points }) => (
              // A lone reading closes on itself, so its round ends draw a dot.
              <path key={points.at(-1)} data-level={level} d={`M${points.join("L")}${points.length === 1 ? "h0" : ""}`} />
            ))}
          </svg>
          {current && (
            <i data-level={current.level} style={{ insetBlockStart: `${(dotHeight / HEIGHT) * 100}%` }} />
          )}
        </span>
        <span className="computers-value" dir="ltr">
          {current ? `${current.celsius} °C` : "Unavailable"}
          {current && current.level !== "cool" && (
            <span className="computers-level">{current.level === "hot" ? "Hot" : "Warm"}</span>
          )}
        </span>
      </dd>
    </>
  );
}
