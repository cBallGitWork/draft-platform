import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import { DEFAULT_DEADLINE_RULE, isLocked } from "../../convex/gameweeks/deadline";
import { FIRST_GAMEWEEK } from "../../convex/gameweeks/usedGameweeks";
import { MINUTE_MS, seasonStartYear } from "../../convex/shared/time";

/** How many gameweeks the season has, and each one's first kickoff (football/competitionTable/rounds:firstKickoffs). */
export type SeasonGameweeks = FunctionReturnType<typeof api.football.competitionTable.rounds.firstKickoffs>;
/** A gameweek's first kickoff. */
export type FirstKickoff = SeasonGameweeks["firstKickoffs"][number];
/** A gameweek's deadline, the league's own (gameweeks/leagueGameweeks:ofLeague), null while none is known. */
export type GameweekDeadline = { gameweek: number; deadline: number | null };

/** The gameweek a season's fixtures open on, the current one (spec/18; the admin's Matches tab):
 *  the latest whose deadline has passed by `now`, as a gameweek runs from its deadline (S07.9);
 *  before any has, the first to come; with no kickoff times held, the season's first. The deadlines
 *  are the league's own, `leagueDeadlines`, or with no league the default rule's before each first
 *  kickoff, as for a league whose season is over while the kickoffs are a later season's (#4635).
 *  Both lists are in gameweek order. */
export function openingGameweek(firstKickoffs: readonly FirstKickoff[], now: number, leagueDeadlines?: readonly GameweekDeadline[] | null): number {
  const deadlines =
    (leagueDeadlines && !isEarlierSeason(leagueDeadlines, firstKickoffs) ? leagueDeadlines : null) ??
    firstKickoffs.map(({ gameweek, firstKickoff }) => ({ gameweek, deadline: firstKickoff - DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS }));
  const begun = deadlines.findLast(({ deadline }) => isLocked(deadline, now));
  return (begun ?? firstKickoffs[0])?.gameweek ?? FIRST_GAMEWEEK;
}

/** Whether a league's deadlines are an earlier season's than the kickoffs held, as once its season
 *  is over and the feed sends the next (finishedSeasonOf, convex/gameweeks/passedDeadlines.ts). A
 *  league plays one season, so its first deadline says which. */
function isEarlierSeason(leagueDeadlines: readonly GameweekDeadline[], firstKickoffs: readonly FirstKickoff[]): boolean {
  const first = leagueDeadlines.find(({ deadline }) => deadline !== null)?.deadline;
  const kickoff = firstKickoffs[0]?.firstKickoff;
  return first != null && kickoff !== undefined && seasonStartYear(first) < seasonStartYear(kickoff);
}
