// Intelligence quota: what is left on each AI account. Folded, its header
// keeps the title and says how many accounts it lists; open, it lists every
// limit an account reports, with its reset, and the one burndown per account.
//
// The numbers are the app's own quota reading (`quota.snapshot`). The
// burndown's history is this panel's own, kept by server.ts from the day
// the panel was added, because the app keeps only the latest reading.

import type { PanelProps, PanelQuotaSnapshot, PanelSummaryPart } from "@infinitary/contracts";
import { useEffect, useMemo, useState } from "react";
import { asCharted, asSeries, CHARTED_KEY, seriesKey, type Charted, type Series } from "./shared";
import { summaryParts } from "./summary";
import { QuotaView } from "./view";

/** The order accounts are shown in, set here because the order the app sends them in can change. */
const PROVIDER_ORDER = ["claude", "codex"];

/** Claude, then Codex, then any other; accounts of one provider keep the order they came in. */
function inOrder(snapshot: PanelQuotaSnapshot): PanelQuotaSnapshot {
  if (!snapshot) return null;
  const rank = ({ provider }: { provider: string }) =>
    PROVIDER_ORDER.includes(provider) ? PROVIDER_ORDER.indexOf(provider) : PROVIDER_ORDER.length;
  return { ...snapshot, providers: [...snapshot.providers].sort((a, b) => rank(a) - rank(b)) };
}

export default function Panel({ reads, store, rail }: PanelProps) {
  const [snapshot, setSnapshot] = useState<PanelQuotaSnapshot>(null);
  const [series, setSeries] = useState<Record<string, Series>>({});
  const [charted, setCharted] = useState<Charted>({});
  const [now, setNow] = useState(() => Date.now());

  useEffect(
    () =>
      reads.subscribe("quota.snapshot", (value) => {
        setSnapshot(inOrder(value));
        setNow(Date.now());
      }),
    [reads],
  );

  // The reset clock on each bar and a stale reading's age move by the minute.
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  // The recorded readings of every limit on show, kept current as the recorder adds to them.
  const wanted = useMemo(() => {
    const keys: string[] = [];
    for (const account of snapshot?.providers ?? []) {
      for (const limit of account.windows) keys.push(seriesKey(account.provider, account.accountLabel, limit.id));
    }
    return keys.join("\n");
  }, [snapshot]);
  useEffect(() => {
    let live = true;
    const keys = wanted ? wanted.split("\n") : [];
    const load = (key: string) =>
      void store.get(key).then((value) => {
        if (live) setSeries((old) => ({ ...old, [key]: asSeries(value) }));
      });
    const loadCharted = () =>
      void store.get(CHARTED_KEY).then((value) => {
        if (live) setCharted(asCharted(value));
      });
    keys.forEach(load);
    loadCharted();
    const off = store.subscribe((key) => {
      if (key === CHARTED_KEY) loadCharted();
      else if (keys.includes(key)) load(key);
    });
    return () => {
      live = false;
      off();
    };
  }, [store, wanted]);

  // Said again only when its words change, and never cleared in between.
  const said = useMemo(() => JSON.stringify(summaryParts(snapshot, now)), [snapshot, now]);
  useEffect(() => {
    rail?.summarize(JSON.parse(said) as PanelSummaryPart[] | null);
  }, [rail, said]);

  // The one choice of yours this panel keeps: which limit each account's burndown shows.
  const chart = (account: string, limit: string) => {
    const limits = { ...charted, [account]: limit };
    setCharted(limits);
    void store.set(CHARTED_KEY, { limits });
  };

  return <QuotaView snapshot={snapshot} series={series} charted={charted} now={now} onChart={chart} />;
}
