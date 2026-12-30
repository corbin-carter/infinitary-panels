import type { BackgroundTask } from "@infinitary/contracts";
import { execFile } from "node:child_process";
import { readdir, readFile } from "node:fs/promises";
import { homedir, hostname, platform } from "node:os";
import { setTimeout as sleep } from "node:timers/promises";
import { promisify } from "node:util";
import { MEASURED, type Sensor } from "./settings";
import { type Minute, MINUTE_MS, STORAGE_KEY, TEMPERATURE_KEY, TREND_MS } from "./temperature";

const HOUR_MS = 3_600_000;
const run = promisify(execFile);
/** Whether this runs on the computer settings.ts names under MEASURED. */
const onMeasured = () => platform() === "linux" && hostname() === MEASURED?.hostname;

const NAMES: Sensor[] = ["processor", "graphics", "memory", "drive"];
const HWMON = "/sys/class/hwmon";
const READ_EVERY_MS = 2_000;
const READS = 27; // The last read is at 52 seconds, so a run ends before the next is due.
const LATEST_READ_MS = 56_000;

const mean = (values: number[]) =>
  Number((values.reduce((sum, value) => sum + value, 0) / values.length).toFixed(1));

/** Found by the driver's name, since the hwmon numbers can change at each start. */
async function sensorPaths(): Promise<Partial<Record<Sensor, string>>> {
  const folders = new Map<string, string>();
  for (const entry of (await readdir(HWMON)).sort()) {
    const name = await readFile(`${HWMON}/${entry}/name`, "utf8").then((text) => text.trim(), () => "");
    if (name && !folders.has(name)) folders.set(name, `${HWMON}/${entry}`);
  }
  return Object.fromEntries(NAMES.flatMap((sensor) => {
    const [driver, input] = MEASURED?.sensors[sensor] ?? [];
    const folder = driver && folders.get(driver);
    return folder ? [[sensor, `${folder}/${input}`]] : [];
  }));
}

async function readCelsius(path: string | undefined): Promise<number | undefined> {
  if (!path) return undefined;
  const value = await readFile(path, "utf8").then((text) => Number.parseInt(text, 10) / 1000, () => Number.NaN);
  return value > 0 && value < 150 ? value : undefined;
}

/** Reads every 2 seconds for most of a minute; undefined when the computer slept part way. */
async function averageMinute(): Promise<Minute | undefined> {
  const paths = await sensorPaths();
  const seen: Record<Sensor, number[]> = { processor: [], graphics: [], memory: [], drive: [] };
  const start = performance.now();
  let last = Date.now();
  for (let read = 0; read < READS && performance.now() - start < LATEST_READ_MS; read++) {
    await sleep(Math.max(0, start + read * READ_EVERY_MS - performance.now()));
    if (Math.abs(Date.now() - last) > 10_000) return undefined;
    last = Date.now();
    await Promise.all(NAMES.map(async (sensor) => {
      const value = await readCelsius(paths[sensor]);
      if (value !== undefined) seen[sensor].push(value);
    }));
  }
  const average = (sensor: Sensor) => (seen[sensor].length > READS / 2 ? mean(seen[sensor]) : null);
  const processor = average("processor");
  const graphics = average("graphics");
  if (processor === null || graphics === null) {
    throw new Error(`no steady ${processor === null ? "processor" : "graphics"} temperature this minute`);
  }
  return { at: Date.now(), processor, graphics, memory: average("memory"), drive: average("drive") };
}

/**
 * The last two hours from SteamOS's fan controller log, when settings.ts names one. It writes a row about every 5
 * seconds and extra rows when the fan changes speed, so each row counts for the seconds until the next one. It has no
 * drive temperature.
 */
export function minutesFromFanLog(text: string, now: number): Minute[] {
  const [header = "", ...lines] = text.split("\n");
  const names = header.trim().split(",");
  const [at, processor, graphics, memory] = ["TIMESTAMP", "CPU_TEMP", "GPU_JXN_TEMP", "GPU_MEM_TEMP"]
    .map((name) => names.indexOf(name)) as [number, number, number, number];
  if (Math.min(at, processor, graphics, memory) < 0) return [];
  const end = Math.floor(now / 1000);
  const rows = lines
    .map((line) => line.split(",").map(Number))
    .filter((row) => row.length === names.length && row.every((value, i) => names[i] === "FAN_SRC" || Number.isFinite(value)));
  const buckets = new Map<number, { seconds: number; processor: number; graphics: number; memory: number }>();
  rows.forEach((row, i) => {
    const from = row[at]!;
    const until = Math.min(rows[i + 1]?.[at] ?? from, from + 10, end);
    for (let second = Math.max(from, end - TREND_MS / 1000); second < until; second++) {
      const ago = Math.floor((end - 1 - second) / 60);
      const bucket = buckets.get(ago) ?? { seconds: 0, processor: 0, graphics: 0, memory: 0 };
      bucket.seconds += 1;
      bucket.processor += row[processor]!;
      bucket.graphics += row[graphics]!;
      bucket.memory += row[memory]!;
      buckets.set(ago, bucket);
    }
  });
  return [...buckets]
    .filter(([, { seconds }]) => seconds >= 30)
    .sort(([a], [b]) => b - a)
    .map(([ago, sum]) => ({
      at: (end - ago * 60) * 1000,
      processor: mean([sum.processor / sum.seconds]),
      graphics: mean([sum.graphics / sum.seconds]),
      memory: mean([sum.memory / sum.seconds]),
      drive: null,
    }));
}

const recent = (minutes: Minute[], now: number) => minutes.filter(({ at }) => at > now - TREND_MS && at <= now);

// A failed check throws, which the host logs, and the last figures stay.
export const background: Record<string, BackgroundTask> = {
  // The home folder's disk, for a computer whose storage the app does not read: directly on that computer, over SSH elsewhere.
  storage: {
    everyMs: HOUR_MS,
    run: async ({ db }) => {
      const local = onMeasured();
      const ssh = MEASURED?.ssh;
      if (!local && !ssh) return;
      const { stdout } = await run(
        local || !ssh ? "df" : "ssh",
        local || !ssh
          ? ["-P", "-B1", homedir()]
          : ["-T", "-o", "BatchMode=yes", "-o", "ConnectTimeout=10", "--", ssh, "df -P -B1 ~"],
        { timeout: 30_000 },
      );
      const [, totalBytes, , freeBytes] = (stdout.trim().split("\n").at(-1) ?? "").split(/\s+/).map(Number);
      if (!Number.isSafeInteger(totalBytes) || !Number.isSafeInteger(freeBytes)) throw new Error("df gave no sizes");
      await db.set(STORAGE_KEY, { totalBytes, freeBytes, at: Date.now() });
    },
  },
  // The sensors are read only where this runs, so only while your first mate lives on that computer.
  temperature: {
    everyMs: MINUTE_MS,
    run: async ({ db }) => {
      if (!onMeasured()) return;
      const kept = async () => recent(((await db.get(TEMPERATURE_KEY)) as Minute[] | undefined) ?? [], Date.now());
      if (MEASURED?.fanLog && !(await kept()).length) {
        const filled = await readFile(MEASURED.fanLog, "utf8")
          .then((text) => minutesFromFanLog(text, Date.now()), () => []);
        if (filled.length) await db.set(TEMPERATURE_KEY, filled);
      }
      const minute = await averageMinute();
      if (minute) await db.set(TEMPERATURE_KEY, [...(await kept()), minute]);
    },
  },
};
