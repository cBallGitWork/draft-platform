import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx, QueryCtx } from "../_generated/server";
import type { LeagueDeadlines } from "../gameweeks/deadline";
import type { LeagueRules } from "../rules/leagueRulesShape";
import type { SeasonRules } from "../rules/rulesHistory";

// A switch of the waiver order's type (#1198, spec/08 Waivers and free agency). It counts from the
// next deadline, as every rule change does (S03.11; Craig, 19 Nov 2026, on #2706: "Both wait for
// the next gameweek"), and from the order as it stood then (Craig, 6 Nov 2026, on #1200), so nobody
// jumps the queue by the switch: waiverOrder.ts's `orderStateAt` keeps it as the order's start.

export type OrderType = LeagueRules["waivers"]["order"];
export type OrderStart = { teams: readonly Id<"teams">[]; gameweek: number | null };
type HeldWinners = { winners: readonly Id<"teams">[]; gameweek: number | null };

/** The league's waiver order as it stands at a moment, before the latest gameweek ended is read:
 *  the order type in force, the start a switch of type left and the winners that may still count.
 *  `switched` says a switch since the last run, made or skipped, worked `start` out afresh. */
export type OrderState = { type: OrderType; start: OrderStart | null; held: HeldWinners | null; switched: boolean };

/** The league's waiver order row, or null before any run. */
export function waiverOrderRow(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"waiverOrders"> | null> {
  return ctx.db
    .query("waiverOrders")
    .withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId))
    .unique();
}

/** The order the league's waivers start from since its last change of order type, or null if the
 *  type was never changed. */
export function waiverStartRow(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<Doc<"waiverStarts"> | null> {
  return ctx.db
    .query("waiverStarts")
    .withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId))
    .unique();
}

/** The order a switch of type left, if it still stands with the latest gameweek ended `gameweek`:
 *  under rotating for good, under reverse table order until a later gameweek ends. Teams no longer
 *  in the league are passed over, and any not in it go last, in `teams`' order. Pure. */
export function startingFrom<Team>(
  order: OrderType,
  start: { teams: readonly Team[]; gameweek: number | null } | null,
  gameweek: number | null,
  teams: readonly Team[],
): Team[] | null {
  if (start === null || (order === "reverseStandings" && start.gameweek !== gameweek)) return null;
  return [...start.teams.filter((team) => teams.includes(team)), ...teams.filter((team) => !start.teams.includes(team))];
}

/** Each gameweek whose deadline passed after `since` (any, if null) and by `until` with a different
 *  order type in force from the gameweek begun before it, oldest first: the type before it, and the
 *  latest gameweek ended at that deadline, the one begun before it, as the new one is under way.
 *  Pure. */
export function typeSwitches(season: SeasonRules, deadlines: LeagueDeadlines, since: number | null, until: number): { before: OrderType; ended: number | null }[] {
  const typeSince = (begun: number | null) => season.sinceBegun(begun).waivers.order;
  const begun = [...deadlines]
    .filter((entry): entry is [number, number] => entry[1] !== null && entry[1] <= until)
    .sort(([one], [other]) => one - other);
  return begun.flatMap(([gameweek, at], index) => {
    const ended = index === 0 ? null : begun[index - 1][0];
    const before = typeSince(ended);
    return (since === null || at > since) && before !== typeSince(gameweek) ? [{ before, ended }] : [];
  });
}

/** Saves the start `state` worked out as the league's, when a switch of type worked it out afresh. */
export async function keepStart(ctx: MutationCtx, leagueId: Id<"leagues">, state: OrderState): Promise<void> {
  if (!state.switched || state.start === null) return;
  const fields = { teams: [...state.start.teams], gameweek: state.start.gameweek };
  const start = await waiverStartRow(ctx, leagueId);
  if (start === null) await ctx.db.insert("waiverStarts", { leagueId, ...fields });
  else await ctx.db.patch("waiverStarts", start._id, fields);
}
