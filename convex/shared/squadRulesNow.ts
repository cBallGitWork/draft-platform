import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { deadlinePassedSince, type LeagueDeadlines } from "../gameweeks/deadline";
import { passedDeadlinesOf } from "../gameweeks/passedDeadlines";
import { draftOf } from "../draft/draftRow";
import { squadAsPlayed } from "../rules/gameMode";
import type { LeagueRules } from "../rules/leagueRulesShape";
import { rulesInForceNow } from "../rules/rulesHistory";

// Which squad rules measure a league's squads (S04.73; #4985): from the moment its draft starts
// until the next deadline, the squad rules it started under, so a 16-round draft never reads
// "16 of 15"; otherwise the rules in force (S03.11). From that deadline the rules in force say the
// same. The squad count, the trades' "of N", the squad warnings and the checks on signings, bids
// and trades read it; scoring and line-ups stay on the rules in force.

type SquadRules = LeagueRules["squad"];

/** The squad rules the draft started under while no deadline has passed since it started, by
 *  `at`, as `inForce`'s game mode plays them (`squadAsPlayed`); else `inForce`'s. Pure. */
export function squadRulesAt(draft: Pick<Doc<"drafts">, "started"> | null, deadlines: LeagueDeadlines, at: number, inForce: LeagueRules): SquadRules {
  const started = draft?.started;
  const drafting = started !== undefined && started.at <= at && !deadlinePassedSince(deadlines, started.at, at);
  return drafting ? squadAsPlayed(inForce, started.squad) : inForce.squad;
}

/** The rules in force now (`rulesInForceNow`), their squad the one measuring the league's squads
 *  now: as `squadRulesAt` judges by the recorded deadlines, so a read needs no clock. */
export async function squadRulesNow(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<LeagueRules> {
  const rules = await rulesInForceNow(ctx, leagueId);
  const passed = await passedDeadlinesOf(ctx, leagueId);
  return { ...rules, squad: squadRulesAt(await draftOf(ctx, leagueId), passed, Number.POSITIVE_INFINITY, rules) };
}
