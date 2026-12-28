import { v, type Infer } from "convex/values";

// Why trades are shut, in words (tradeShut.ts judges when): pure, so the refusal (tradeOffers.ts)
// and the Trades screen's notice (src/trades/words.ts) read one sentence for one fact
// (ARCHITECTURE.md, Where code lives, rule 2).

/** Why no trade can be offered or accepted now, or null while trades are open. */
export const tradesShutReason = v.union(v.literal("draftLive"), v.literal("beforeDraft"), v.literal("tradeDeadline"), v.null());

/** Why trades are shut, or null while they are open. */
export type TradesShut = Infer<typeof tradesShutReason>;

/** Whether `shut` refuses a trade: `beforeDraft` refuses one with a player in it, never a trade of
 *  picks only (`picksOnly`), the one trade before the draft starts (S08.7, spec/04). */
export function shutTo(shut: TradesShut, picksOnly: boolean): shut is NonNullable<TradesShut> {
  return shut !== null && !(shut === "beforeDraft" && picksOnly);
}

/** The sentence for each reason trades are shut. */
export const shutWords: Record<NonNullable<TradesShut>, string> = {
  draftLive: "Trades are shut while the draft is live.",
  beforeDraft: "Player trades open once the league's draft is over.",
  tradeDeadline: "The league's trade deadline has passed.",
};
