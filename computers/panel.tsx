import type { PanelComputerResources, PanelProps } from "@infinitary/contracts";
import { Empty, MicroLabel } from "@infinitary/ui";
import { Fragment, useEffect, useState } from "react";
import styles from "./computers.css";
import { COMPUTERS, type ComputerFacts, MEASURED } from "./settings";
import { type Minute, MINUTE_MS, STORAGE_KEY, TEMPERATURE_KEY } from "./temperature";
import { TemperatureTrend } from "./temperature-trend";
import { type SavedTotals, startupDisk, type Totals, TOTALS_KEY, totalsId, withLiveTotals } from "./totals";

type Computer = PanelComputerResources["computers"][number];
type Usage = { fraction: number; text: string };
type Checked = { totalBytes: number; freeBytes: number; at: number };

const percent = (fraction: number) => `${Math.round(fraction * 100)}%`;

// Memory is sold in GB of 1024^3 bytes; storage, as macOS counts it, in GB of 1e9 and TB of 1e12.
type Unit = { bytes: number; name: string; digits: number };
const MEMORY: Unit = { bytes: 1024 ** 3, name: "GB", digits: 0 };
/** The size fitted: a system that keeps some memory back reports a little less, so a part figure goes up to the next 4 GB. */
const fitted = (total: number) =>
  Number.isInteger(total / MEMORY.bytes) ? total : Math.ceil(total / MEMORY.bytes / 4) * 4 * MEMORY.bytes;
/** A drive sold as 1 TB reports a little less once formatted, so it counts in TB too. */
const storageUnit = (total: number): Unit =>
  total >= 990e9 ? { bytes: 1e12, name: "TB", digits: 1 } : { bytes: 1e9, name: "GB", digits: 0 };

const amount = (bytes: number, unit: Unit) =>
  String(Number((bytes / unit.bytes).toFixed(bytes < unit.bytes ? 1 : unit.digits)));

function capacity(used: number | undefined, total: number, unit = storageUnit(total)): Usage | undefined {
  if (used === undefined || !Number.isFinite(used) || !Number.isFinite(total) || total <= 0 || used < 0 || used > total) {
    return undefined;
  }
  return { fraction: used / total, text: `${amount(used, unit)}/${amount(total, unit)} ${unit.name}` };
}

const totalText = (total: number, unit: Unit) => `${amount(total, unit)} ${unit.name}`;

const scoreText = ({ score, estimated }: ComputerFacts) =>
  score === undefined ? undefined : `${estimated ? "~" : ""}${Math.round(score / 1000)}k`;

function ComputerIcon({ label, icon }: { label: string; icon: ComputerFacts["icon"] }) {
  // The resource read supplies a name, not a hardware model, so without an icon in settings.ts the name decides.
  const laptop = icon ? icon === "laptop" : /\b(mac\s*book|laptop|notebook|thinkpad|chromebook)\b/i.test(label);
  const desktop = icon ? icon === "desktop" : /\b(mac\s*(studio|mini|pro)|imac|desktop|workstation|tower)\b/i.test(label);
  return (
    <svg className="computers-icon" viewBox="0 0 36 30" fill="none" stroke="currentColor" strokeWidth="1.4"
      strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" focusable="false">
      {icon === "tower" ? (
        <><rect x="11" y="2.5" width="14" height="23.5" rx="1.5" /><path d="M14 7h8M14 10.5h8M17 20.5h2M13.5 26v1.5m9-1.5v1.5" /></>
      ) : icon === "console" ? (
        <path d="M6 8.5 9.8 4.3h16.4L30 8.5v17H6zM6 8.5h24M9.4 21.6h17.2" />
      ) : laptop ? (
        <><rect x="5" y="4" width="26" height="19" rx="2" /><path d="M2 23h32v1a2 2 0 0 1-2 2H4a2 2 0 0 1-2-2zM17 7h2" /></>
      ) : desktop ? (
        <><rect x="3" y="12" width="30" height="12" rx="2" /><path d="m3.5 13 5-6h19l5 6M8 18h2m3 0h2m3 0h2" /></>
      ) : (
        <><rect x="3" y="4" width="30" height="19" rx="2" /><path d="M18 23v4m-6 0h12" /></>
      )}
    </svg>
  );
}

/** A size alone, with no bar: how much was in use is not known now. */
function Total({ label, text }: { label: string; text: string }) {
  return (
    <Fragment>
      <dt><MicroLabel>{label}</MicroLabel></dt>
      <dd><span className="computers-value" dir="ltr">{text}</span></dd>
    </Fragment>
  );
}

function Metric({ label, usage }: { label: string; usage: Usage | undefined }) {
  return (
    <Fragment>
      <dt><MicroLabel>{label}</MicroLabel></dt>
      <dd>
        {usage && (
          <span className="computers-track" aria-hidden="true">
            <span style={{ inlineSize: `${usage.fraction * 100}%` }} />
          </span>
        )}
        <span className="computers-value" dir="ltr">{usage?.text ?? "Unavailable"}</span>
      </dd>
    </Fragment>
  );
}

function readingStatus(reading: Computer["reading"]) {
  if (reading.status === "fresh") return undefined;
  switch (reading.reason) {
    case "out-of-reach": return "Offline";
    case "stale": return "No recent reading";
    case "missing": return "No reading yet";
    default: return "Readings unavailable";
  }
}

/** The hourly storage check's figure (server.ts), with its age once a check was missed. */
function checkedStorage({ totalBytes, freeBytes, at }: Checked): Usage | undefined {
  const usage = capacity(totalBytes - freeBytes, totalBytes);
  const hours = Math.floor((Date.now() - at) / 3_600_000);
  return usage && hours >= 2 ? { ...usage, text: `${usage.text}, ${hours}h ago` } : usage;
}

/** The real cores when settings.ts lists them; the app's own count is of threads, so it says so. */
function coreText(facts: ComputerFacts | undefined, threads: number | undefined) {
  if (facts) return `${facts.cores} ${facts.cores === 1 ? "core" : "cores"}`;
  if (threads === undefined || !Number.isInteger(threads) || threads <= 0) return undefined;
  return `${threads} ${threads === 1 ? "thread" : "threads"}`;
}

type RowProps = Computer & {
  checked: Checked | undefined;
  /** Only for a computer whose temperature is read. */
  temperature: Minute[] | undefined;
  /** From the last live reading, shown while there is none. */
  totals: Totals | undefined;
};

function ComputerRow({ label, reading, checked, temperature, totals }: RowProps) {
  const facts = COMPUTERS[label];
  const fresh = reading.status === "fresh" ? reading : undefined;
  const cpu = fresh?.observation.cpu;
  const coreLabel = coreText(facts, fresh ? cpu?.logicalCpus : totals?.threads);
  const score = facts && scoreText(facts);
  const busy = cpu && Number.isFinite(cpu.idleFraction) && cpu.idleFraction >= 0 && cpu.idleFraction <= 1
    ? 1 - cpu.idleFraction
    : undefined;
  const memory = fresh && capacity(fresh.memoryUsedBytes, fitted(fresh.observation.memory.totalBytes), MEMORY);
  const disk = startupDisk(reading);
  const storage = disk
    ? capacity(disk.totalBytes - disk.freeBytes, disk.totalBytes)
    : checked && checkedStorage(checked);
  const status = readingStatus(reading);
  const memoryTotal = totals?.memoryBytes;
  const storageTotal = totals?.storageBytes ?? checked?.totalBytes;

  return (
    <li className="computers-machine" data-offline={reading.status === "unknown" && reading.reason === "out-of-reach"}>
      <ComputerIcon label={label} icon={facts?.icon} />
      <div className="computers-info">
        <div className="computers-heading">
          <span className="computers-name">
            {label}
            {score && <>{" "}<span className="computers-score" dir="ltr">({score})</span></>}
          </span>
          {coreLabel && (
            <span className="computers-cores" dir="ltr">
              {facts && <span className="computers-chip">{facts.chip}</span>}
              <span className="computers-count">{coreLabel}</span>
            </span>
          )}
        </div>
        {status ? (
          <>
            <div className="computers-status">{status}</div>
            {(memoryTotal || storageTotal) && (
              <dl className="computers-metrics">
                {memoryTotal && <Total label="Memory" text={totalText(fitted(memoryTotal), MEMORY)} />}
                {storageTotal && <Total label="Storage" text={totalText(storageTotal, storageUnit(storageTotal))} />}
              </dl>
            )}
          </>
        ) : (
          <dl className="computers-metrics">
            <Metric label="CPU" usage={busy === undefined ? undefined : { fraction: busy, text: percent(busy) }} />
            <Metric label="Memory" usage={memory} />
            <Metric label="Storage" usage={storage} />
            {temperature && <TemperatureTrend minutes={temperature} now={Date.now()} />}
          </dl>
        )}
      </div>
    </li>
  );
}

export default function Panel({ reads, rail, store }: PanelProps) {
  const [snapshot, setSnapshot] = useState<PanelComputerResources>();
  useEffect(() => reads.subscribe("computers.resources", setSnapshot), [reads]);

  const [storage, setStorage] = useState<Checked>();
  const [minutes, setMinutes] = useState<Minute[]>([]);
  const [totals, setTotals] = useState<SavedTotals>();
  const [, redraw] = useState(0);
  useEffect(() => {
    const read = () => {
      void store.get(STORAGE_KEY).then((value) => setStorage(value as Checked | undefined));
      void store.get(TEMPERATURE_KEY).then((value) => setMinutes((value as Minute[] | undefined) ?? []));
      void store.get(TOTALS_KEY).then((value) => setTotals((value as SavedTotals | undefined) ?? {}));
    };
    read();
    return store.subscribe(read);
  }, [store]);
  // Written only when a total changes, so the live readings themselves are never stored.
  useEffect(() => {
    if (!totals || !snapshot) return;
    const next = withLiveTotals(totals, snapshot.computers);
    if (next === totals) return;
    setTotals(next);
    void store.set(TOTALS_KEY, next);
  }, [store, snapshot, totals]);
  // When the readings stop, nothing else would take the last number away.
  useEffect(() => {
    const timer = setInterval(() => redraw((count) => count + 1), MINUTE_MS / 2);
    return () => clearInterval(timer);
  }, []);

  const count = snapshot?.computers.length ?? 0;
  useEffect(() => {
    rail?.summarize(count ? [{ text: `${count} ${count === 1 ? "computer" : "computers"}` }] : null);
  }, [rail, count]);

  return (
    <div className="computers">
      <style>{styles}</style>
      {!count ? <Empty>{snapshot ? "No computers" : "Waiting for computer readings"}</Empty> : (
        <ul className="computers-list" role="list">
          {snapshot?.computers.map((computer) => (
            <ComputerRow key={computer.computerId === null ? "home" : `paired:${computer.computerId}`} {...computer}
              totals={totals?.[totalsId(computer)]}
              checked={computer.label === MEASURED?.label ? storage : undefined}
              temperature={computer.label === MEASURED?.label ? minutes : undefined} />
          ))}
        </ul>
      )}
    </div>
  );
}
