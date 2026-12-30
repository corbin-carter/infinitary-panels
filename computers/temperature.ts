import { MEASURED } from "./settings";

/** One minute's average of each sensor of the measured computer, in °C. A null is a sensor that gave no reading. */
export type Minute = { at: number; processor: number; graphics: number; memory: number | null; drive: number | null };

export const STORAGE_KEY = "measured-storage";
export const TEMPERATURE_KEY = "measured-temperature";
export const MINUTE_MS = 60_000;
export const TREND_MS = 120 * MINUTE_MS;
/** An older reading is not shown as the number now, and leaves a gap in the trend. */
export const STALE_MS = 3 * MINUTE_MS;

/** Never used while nothing is measured: settings.ts then has no limits, and no row draws a temperature. */
const NONE = { warm: Infinity, hot: Infinity };
const LIMITS = MEASURED?.limits ?? { chip: NONE, memory: NONE, drive: NONE };
export const WARM = LIMITS.chip.warm;

export type Level = "cool" | "warm" | "hot";
const LEVELS: Level[] = ["cool", "warm", "hot"];

export type State = { at: number; celsius: number; level: Level; words: string };

/** The number is the hotter of processor and graphics; the drive and graphics memory can only raise the level. */
export function stateOf({ at, processor, graphics, memory, drive }: Minute): State {
  // Rounded first, so the level always agrees with the number shown.
  const celsius = Math.round(Math.max(processor, graphics));
  const parts = [
    { name: graphics >= processor ? "graphics chip" : "processor", value: celsius, ...LIMITS.chip },
    { name: "graphics memory", value: memory, ...LIMITS.memory },
    { name: "drive", value: drive, ...LIMITS.drive },
  ].flatMap(({ name, value, warm, hot }) => {
    if (value === null) return [];
    const shown = Math.round(value);
    return [{ name, shown, rank: shown >= hot ? 2 : shown >= warm ? 1 : 0 }];
  });
  const rank = Math.max(...parts.map((part) => part.rank));
  const level = LEVELS[rank] ?? "cool";
  const setBy = parts.filter((part) => part.rank === rank)[0];
  const name = { cool: "Cool", warm: "Warm", hot: "Hot" }[level];
  const cause = setBy && setBy !== parts[0]
    ? `set by the ${setBy.name} at ${setBy.shown} °C`
    : `read from the ${parts[0]?.name}`;
  return { at, celsius, level, words: `${name}, ${celsius} °C, ${cause}` };
}

const SIGMA_MS = (5 / 2.355) * MINUTE_MS;

/**
 * The line's height at each reading: a 5-minute average centered on it, nearest minutes counting most. Give it one
 * unbroken stretch, so nothing is averaged across a gap. Only for drawing: it lowers the peaks.
 */
export const smoothed = (stretch: State[]) => stretch.map(({ at }) => {
  let sum = 0;
  let weights = 0;
  for (const other of stretch) {
    const weight = Math.exp(-(((other.at - at) / SIGMA_MS) ** 2) / 2);
    sum += weight * other.celsius;
    weights += weight;
  }
  return sum / weights;
});
