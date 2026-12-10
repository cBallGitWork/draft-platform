import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { lineupNeedsYou, type DeadlineNow } from "./deadlineLetter";
import { offerOf } from "./letterShape";

/** Which of `rows`, someone's letters newest first, wait on them (S16.3; Craig, 14 Nov 2026, on
 *  #1030: a letter leaves Needs you once nothing waits on him, and stays in All): the newest letter
 *  about an offer still open to their team, or about a trade in review under their veto, and each
 *  of `deadlines` whose lineup needs something before the deadline (S16.9). */
export async function waitingOn(
  ctx: QueryCtx,
  email: string,
  rows: readonly Doc<"letters">[],
  deadlines: ReadonlyMap<Id<"letters">, DeadlineNow>,
): Promise<Set<Id<"letters">>> {
  const waiting = new Set([...deadlines].flatMap(([letterId, { locked, standing }]) => (!locked && lineupNeedsYou(standing) ? [letterId] : [])));
  const seen = new Set<Id<"tradeOffers">>();
  for (const row of rows) {
    const offerId = offerOf(row.link);
    if (offerId === undefined || seen.has(offerId)) continue;
    seen.add(offerId);
    const offer = await ctx.db.get("tradeOffers", offerId);
    if (offer === null) continue;
    const reviewer = offer.review?.reviewer;
    const waits =
      reviewer === undefined
        ? (await ctx.db.get("teams", offer.toTeamId))?.managerEmail === email
        : reviewer.kind === "veto" && reviewer.by === email;
    if (waits) waiting.add(row._id);
  }
  return waiting;
}
