import type { PanelComputerResources } from "@infinitary/contracts";

type Computer = PanelComputerResources["computers"][number];

/** What a computer has, as its last live reading gave it: sizes and a thread count, never how much was in use. */
export type Totals = { memoryBytes?: number; storageBytes?: number; threads?: number };
/** By totalsId. Its own key in the panel's store, so it outlives a restart. */
export type SavedTotals = Record<string, Totals>;
export const TOTALS_KEY = "last-totals";

// The home has no id and can move to another computer, so its name tells whose totals these are.
export const totalsId = ({ computerId, label }: Computer) => (computerId === null ? `home:${label}` : `paired:${computerId}`);

// This English panel uses the host's startup disk label, not a sum of working-copy volumes.
export const startupDisk = (reading: Computer["reading"]) =>
  reading.status === "fresh" ? reading.disks?.find(({ name }) => name === "Startup disk") : undefined;

const known = (value: number | undefined) => value !== undefined && Number.isFinite(value) && value > 0;

/** The saved totals with every live reading's put in, or the same object when none of them changed. */
export function withLiveTotals(saved: SavedTotals, computers: Computer[]): SavedTotals {
  let next = saved;
  for (const computer of computers) {
    if (computer.reading.status !== "fresh") continue;
    const id = totalsId(computer);
    const { cpu, memory } = computer.reading.observation;
    const live: Totals = {
      memoryBytes: memory.totalBytes,
      storageBytes: startupDisk(computer.reading)?.totalBytes,
      threads: cpu.logicalCpus,
    };
    // A figure missing from this reading keeps the one saved before.
    const changed = Object.entries(live).filter(([name, value]) => known(value) && value !== next[id]?.[name as keyof Totals]);
    if (changed.length) next = { ...next, [id]: { ...next[id], ...Object.fromEntries(changed) } };
  }
  return next;
}
