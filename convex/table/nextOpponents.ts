import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import type { SeasonRules } from "../rules/rulesHistory";
import { scheduleOf } from "./playedFixtures";
import { gamesOf } from "./teamGames";

/** Whom each of `teams` meets in its first gameweek from `from` with an opponent of its own, a bye
 *  or the league's average passed over; a team with none left has no entry. */
export async function nextOpponents(ctx: QueryCtx, league: Doc<"leagues">, rules: SeasonRules, from: number, teams: readonly Doc<"teams">[]): Promise<Map<Id<"teams">, { gameweek: number; opponents: Id<"teams">[] }>> {
  const schedule = (await scheduleOf(ctx, league, rules)).filter(({ gameweek }) => gameweek >= from);
  const next = new Map<Id<"teams">, { gameweek: number; opponents: Id<"teams">[] }>();
  for (const { _id } of teams) {
    for (const { gameweek, against } of gamesOf(schedule, _id)) {
      if (against.kind !== "team") continue;
      const held = next.get(_id);
      if (held === undefined || gameweek < held.gameweek) next.set(_id, { gameweek, opponents: [against.team] });
      else if (gameweek === held.gameweek) held.opponents.push(against.team);
    }
  }
  return next;
}
