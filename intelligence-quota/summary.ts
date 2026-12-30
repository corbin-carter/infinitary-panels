// What the folded panel says in its header, beside the title: how many
// accounts the open panel lists.

import type { PanelQuotaSnapshot, PanelSummaryPart } from "@infinitary/contracts";

/** The panel also passes the time, which a count has no use for. */
export function summaryParts(snapshot: PanelQuotaSnapshot, _now?: number): PanelSummaryPart[] | null {
  const count = snapshot?.providers.length ?? 0;
  if (count === 0) return null;
  return [{ text: count === 1 ? "1 account" : `${count} accounts` }];
}
