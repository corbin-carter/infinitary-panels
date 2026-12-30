// The open panel: each account as one circle around its company logo, with
// every limit it reports beside it. The circle, the large number and the
// burndown under them always show one limit: the one you pressed, or
// until then the one with the least left. Pressing that limit again folds the
// burndown away, and once more brings it back. It draws what it is handed and
// reads nothing itself.

import type { PanelQuotaProvider, PanelQuotaSnapshot, PanelQuotaWindow } from "@infinitary/contracts";
import { Empty } from "@infinitary/ui";
import { Burndown } from "./chart";
import { accountNames, age, figureOf, inLimitOrder, limitName, paceWords, toneOf } from "./format";
import { Ring } from "./ring";
import { accountKey, seriesKey, type Charted, type Series } from "./shared";
import styles from "./quota.css";

export type QuotaViewProps = {
  snapshot: PanelQuotaSnapshot;
  /** Recorded readings, by series key. */
  series: Record<string, Series>;
  /** Your kept picks, by account; this look's are under pickKey. */
  charted: Charted;
  now: number;
  onChart: (account: string, limit: string) => void;
};

/**
 * Where this look keeps an account's pick. Picks kept under the bare account
 * key chose only a chart, before there was a circle, so they do not count.
 */
const pickKey = (account: string): string => `circle:${account}`;

/** Where an account's folded burndown is kept: FOLDED while it is folded away. It stays so when another limit is pressed. */
const foldKey = (account: string): string => `fold:${account}`;
const FOLDED = "folded";

/**
 * The limit an account shows: your pick while the account still
 * reports it, else of the limits that were read the one with the least left.
 */
function shownOf(limits: PanelQuotaWindow[], picked: string | undefined): PanelQuotaWindow | undefined {
  const pick = limits.find((limit) => limit.id === picked);
  if (pick) return pick;
  const read = limits.filter((limit) => limit.percentRemaining !== undefined);
  const left = (limit: PanelQuotaWindow) => limit.percentRemaining ?? 0;
  if (read.length > 0) return read.reduce((least, next) => (left(next) < left(least) ? next : least));
  return limits.find((limit) => limit.resetsAtMs !== undefined) ?? limits[0];
}

/**
 * What to say when an account has no fresh reading. The sensor's own
 * sentence is shown as it wrote it; only a proven sign-out says to sign in.
 */
function unread(account: PanelQuotaProvider): string | null {
  if (account.status === "ok" && account.windows.length > 0) return null;
  if (account.detail) return account.detail;
  if (account.windows.length > 0) return null;
  if (account.status === "auth_required") return "Sign in again to read this account.";
  if (account.status === "not_measured") return "No usage limit is read for this sign-in.";
  if (account.status === "rate_limited") return "Not read this time: the provider is rate limiting.";
  return "Not read this time.";
}

function Limit({
  limit,
  stale,
  shown,
  folded,
  onPress,
}: {
  limit: PanelQuotaWindow;
  stale: boolean;
  shown: boolean;
  /** Whether the account's burndown is folded away. */
  folded: boolean;
  onPress: () => void;
}) {
  const { name, models } = limitName(limit.label);
  const percent = limit.percentRemaining === undefined ? undefined : `${Math.round(limit.percentRemaining)}%`;
  const words = [
    limit.label,
    percent ? `${percent} left` : "not read",
    stale ? null : paceWords(limit.pace),
    limit.resetText,
  ].filter(Boolean);
  const open = shown && !folded;
  const press = open ? "Hide its burndown" : shown || !folded ? "Show its burndown" : "Show it in the circle";
  return (
    <button
      type="button"
      className="iq-limit"
      aria-pressed={shown}
      aria-expanded={shown ? open : undefined}
      aria-label={`${words.join(", ")}. ${press}.`}
      onClick={onPress}
    >
      <span className="iq-name">
        <span className="iq-word">{name}</span>
        {/* Every row keeps the arrow's room, so none moves when another is pressed. */}
        <svg className="iq-arrow" viewBox="0 0 10 10" aria-hidden="true">
          <path d="M2 3.5l3 3 3-3" />
        </svg>
      </span>
      <span className="iq-left" data-tone={figureOf(limit, stale)}>
        {percent ?? "–"}
      </span>
      <span className="iq-sub">
        {models ? <span className="iq-models">{models}</span> : null}
        {limit.resetText ? <span className="iq-reset">{limit.resetText}</span> : null}
      </span>
    </button>
  );
}

function Account({
  account,
  name,
  series,
  picked,
  folded,
  now,
  onPick,
  onFold,
}: {
  account: PanelQuotaProvider;
  name: string;
  series: Record<string, Series>;
  picked: string | undefined;
  folded: boolean;
  now: number;
  onPick: (limit: string) => void;
  onFold: (folded: boolean) => void;
}) {
  const { provider, accountLabel, stale } = account;
  const limits = inLimitOrder(account.windows);
  const shown = shownOf(limits, picked);
  const said = unread(account);
  return (
    <section className="iq-account" aria-label={name}>
      <div className="iq-top">
        <Ring provider={provider} label={account.label} limit={shown} stale={stale} now={now} />
        <div className="iq-side">
          <div className="iq-head">
            <span className="iq-who">{name}</span>
            {limits.length > 0 ? <span className="iq-colhead">Left</span> : null}
            {account.status === "auth_required" ? (
              <span className="iq-verdict">sign in again</span>
            ) : stale && account.measuredAt ? (
              <span className="iq-verdict">as of {age(account.measuredAt, now)} ago</span>
            ) : null}
          </div>
          {said ? <p className="iq-said">{said}</p> : null}
          {limits.map((limit) => (
            <Limit
              key={limit.id}
              limit={limit}
              stale={stale}
              shown={limit === shown}
              folded={folded}
              onPress={() => (limit === shown ? onFold(!folded) : onPick(limit.id))}
            />
          ))}
        </div>
      </div>
      {shown && !folded ? (
        <Burndown
          key={shown.id}
          limit={shown}
          series={series[seriesKey(provider, accountLabel, shown.id)]}
          measuredAt={account.measuredAt}
          stale={stale}
          now={now}
          color={toneOf(shown, stale)}
        />
      ) : null}
    </section>
  );
}

export function QuotaView({ snapshot, series, charted, now, onChart }: QuotaViewProps) {
  if (!snapshot) return <Empty>No quota reading yet</Empty>;
  const accounts = snapshot.providers;
  if (accounts.length === 0) return <Empty>No AI account is connected</Empty>;
  const names = accountNames(accounts, " · ");
  return (
    <div className="iq">
      <style>{styles}</style>
      {accounts.map((account, index) => {
        const key = accountKey(account.provider, account.accountLabel);
        const pick = pickKey(key);
        const fold = foldKey(key);
        return (
          <Account
            key={key}
            account={account}
            name={names[index] ?? account.label}
            series={series}
            picked={charted[pick]}
            folded={charted[fold] === FOLDED}
            now={now}
            onPick={(limit) => onChart(pick, limit)}
            onFold={(folded) => onChart(fold, folded ? FOLDED : "")}
          />
        );
      })}
    </div>
  );
}
