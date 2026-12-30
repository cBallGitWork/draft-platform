import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { draftOf, isLive, isOver } from "../draft/draftRow";
import { latestBegun, nextDeadline, type LeagueDeadlines } from "../gameweeks/deadline";
import { endFixtures, gameweekUnderWay } from "../gameweeks/gameweekEnd";
import { tradeRulesOf } from "../rules/firstRules";
import type { TradeRules } from "../rules/leagueRulesShape";
import { rulesSinceBegun } from "../rules/rulesHistory";
import { draftClosesOf, draftFirst, type DraftCloses } from "./draftCloses";
import type { TradesShut } from "./tradeShutWords";

// When no trade is offered or accepted (spec/08 Trades; #383): while the league's draft is live,
// when only its picks change squads (S08.7, Craig, 11 Nov 2026, #1482); before it starts, any with
// a player in it, a pick trade the only trade then (S08.7, Craig, 28 Dec 2026; spec/04); once its trade deadline,
// a league setting off by default, has passed, which is when that gameweek's last match is over
// (Craig, 6 Nov 2026). A gameweek the league skips shuts nothing (S13.16). And no offer goes to or from a team on
// the auto team (spec/09). The deadline is the one in force in the gameweek begun, never a change
// still waiting for the next (#1473). Each read turns on the clock only through the latest
// gameweek begun, so the Trades screen reads each one an hour can see (tradeScreen.ts, #2008).

/** Why the league's trades are shut at `now`, if they are. */
export async function tradesShut(ctx: QueryCtx, league: Doc<"leagues">, deadlines: LeagueDeadlines, now: number): Promise<TradesShut> {
  const begun = latestBegun(deadlines, now);
  return tradesShutOnceBegun(ctx, league, begun, (await tradeRulesOnceBegun(ctx, league._id, begun)).deadline);
}

/** Why the league's trades are shut while `begun` is the latest gameweek begun (null before any),
 *  with `tradeDeadline` the trade deadline then in force. */
export async function tradesShutOnceBegun(ctx: QueryCtx, league: Doc<"leagues">, begun: number | null, tradeDeadline: number | null): Promise<TradesShut> {
  const draft = await draftOf(ctx, league._id);
  if (await isLive(ctx, draft)) return "draftLive";
  if (!(await isOver(ctx, draft))) return "beforeDraft";
  if (begun === null) return null;
  if (tradeDeadline !== null && begun >= tradeDeadline) {
    if (begun > tradeDeadline || !(await gameweekUnderWay(ctx, await endFixtures(ctx, league._id), begun))) return "tradeDeadline";
  }
  return null;
}

/** The league's trade deadline gameweek in force at `now`, the one in the gameweek begun (#1473);
 *  null with none set, or before any gameweek has begun. */
export async function tradeDeadlineInForce(ctx: QueryCtx, leagueId: Id<"leagues">, deadlines: LeagueDeadlines, now: number): Promise<number | null> {
  return (await tradeRulesOnceBegun(ctx, leagueId, latestBegun(deadlines, now))).deadline;
}

/** The league's trade rules in force while `begun` is the latest gameweek begun (#1473), its trade
 *  deadline null before any has begun. */
export async function tradeRulesOnceBegun(ctx: QueryCtx, leagueId: Id<"leagues">, begun: number | null): Promise<TradeRules> {
  const rules = tradeRulesOf(await rulesSinceBegun(ctx, leagueId, begun));
  return begun === null ? { ...rules, deadline: null } : rules;
}

/** When an open offer closes unanswered: at the next deadline, `gameweek`'s at `at`; or, made in the
 *  trade deadline's gameweek, once its last match is over, a time nobody knows ahead, so `at` is
 *  null (#1492); for a pick trade, when the draft starts (S04.4): at `draftStartsAt` when its date
 *  comes first, or, with no date set, as well as the deadline, `orDraftStart` (#4451). Null while
 *  no deadline is known. */
export const offerClose = v.union(
  v.object({ gameweek: v.number(), at: v.union(v.number(), v.null()), orDraftStart: v.optional(v.literal(true)) }),
  v.object({ draftStartsAt: v.union(v.number(), v.null()) }),
  v.null(),
);
export type OfferClose = Infer<typeof offerClose>;

/** When an open offer made at `madeAt` closes unanswered: at the next deadline (spec/08), unless
 *  trades shut first, once the trade deadline's gameweek's last match is over (Craig, 6 Nov 2026,
 *  on #383), which has no time known ahead, so `at` is null (S08.9, Craig, 11 Nov 2026, on #1492);
 *  a pick trade's `draft` closes it when it starts, if that comes first (S04.4). Pure. */
export function offerCloses(deadlines: LeagueDeadlines, madeAt: number, tradeDeadline: number | null, draft: DraftCloses): OfferClose {
  const begun = latestBegun(deadlines, madeAt);
  const next =
    tradeDeadline !== null && begun !== null && begun >= tradeDeadline ? { gameweek: tradeDeadline, at: null } : nextDeadline(deadlines, madeAt);
  const first = draftFirst(draft, next?.at ?? null);
  if (first === null) return next;
  if (first !== "unset") return { draftStartsAt: first };
  return next === null ? { draftStartsAt: null } : { ...next, orDraftStart: true };
}

/** The offer's draft as `draftCloses` has it, read for it. */
export async function draftClosesFor(ctx: QueryCtx, offer: Pick<Doc<"tradeOffers">, "leagueId" | "picks" | "madeAt">): Promise<DraftCloses> {
  return offer.picks === undefined ? null : draftClosesOf(offer, await draftOf(ctx, offer.leagueId));
}
