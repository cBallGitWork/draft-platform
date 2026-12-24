import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { FIRST_GAMEWEEK } from "../../convex/gameweeks/usedGameweeks";

/** How many gameweeks the season has, and each one's first kickoff (football/competitionTable/rounds:firstKickoffs). */
export type SeasonGameweeks = FunctionReturnType<typeof api.football.competitionTable.rounds.firstKickoffs>;
/** A gameweek's first kickoff. */
export type FirstKickoff = SeasonGameweeks["firstKickoffs"][number];

/** The gameweek a season's fixtures open on, the current one (spec/18; the admin's Matches tab): the latest whose first match has
 *  kicked off by `now`, or before any has, the first to come; with no kickoff times held, the
 *  season's first. `firstKickoffs` are in gameweek order. */
export function openingGameweek(firstKickoffs: readonly FirstKickoff[], now: number): number {
  const begun = firstKickoffs.findLast(({ firstKickoff }) => firstKickoff <= now);
  return (begun ?? firstKickoffs[0])?.gameweek ?? FIRST_GAMEWEEK;
}
