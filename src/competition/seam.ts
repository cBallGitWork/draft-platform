// The seam for the Premier League section (#49; spec/18) and the match page each fixture opens
// (#45; spec/10): what the screens read. Convex fills it in live (liveCompetition.ts); the preview
// and the tests hand the screens their own.

import type { FunctionReturnType } from "convex/server";
import type { api } from "../../convex/_generated/api";
import type { Id } from "../../convex/_generated/dataModel";
import type { MatchMarks } from "../../convex/match/matchMarks";
import type { MatchMan, MatchPageData } from "../../convex/match/matchPage";
import type { ClubSquad, SquadPlayer } from "../../convex/scouting/clubSquad";
import type { GameweekDeadline, SeasonGameweeks } from "../shared/openingGameweek";
import type { Change } from "../shared/refusal";

export type { ClubSquad, MatchMan, MatchMarks, MatchPageData, SquadPlayer };

/** A match of one gameweek, its clubs and its newest score (football/matches/matchScores:ofGameweek). */
export type GameweekMatch = FunctionReturnType<typeof api.football.matches.matchScores.ofGameweek>[number];
/** The Premier League table, and whether a match in it is still being played
 *  (football/competitionTable/standings:ofSeason). */
export type PlStandings = FunctionReturnType<typeof api.football.competitionTable.standings.ofSeason>;
/** A club's page: its place, form, next match and season's matches (football/clubs/clubPage:ofClub). */
export type ClubPageData = NonNullable<FunctionReturnType<typeof api.football.clubs.clubPage.ofClub>>;
/** One of a club's matches, from its side. */
export type ClubPageFixture = ClubPageData["fixtures"][number];

export type CompetitionSeam = {
  /** The season's gameweeks and each one's first kickoff, live (a hook): undefined while they load. */
  useGameweeks(): SeasonGameweeks | undefined;
  /** The league's own deadline in each of its season's gameweeks (gameweeks/leagueGameweeks:ofLeague), live (a hook):
   *  undefined while they load, null with no league. */
  useLeagueDeadlines(leagueId: Id<"leagues"> | null): readonly GameweekDeadline[] | null | undefined;
  /** One gameweek's matches with their scores, live (a hook): undefined while they load. */
  useGameweekMatches(gameweek: number): GameweekMatch[] | undefined;
  /** One match as the league sees it (match/matchPage:ofMatch), its commentary at `now`, the screen's minute, live
   *  (a hook): undefined while it loads, null while no match with its code is held. */
  useMatch(leagueId: Id<"leagues">, now: number, fixtureCode: number): MatchPageData | null | undefined;
  /** The table, live (a hook): undefined while it loads. */
  useStandings(): PlStandings | undefined;
  /** One club's page as the league sees it, live (a hook): undefined while it loads, null while no
   *  club with its code is held. */
  useClub(leagueId: Id<"leagues">, clubCode: number): ClubPageData | null | undefined;
  /** One club's Squad tab and top scorers in the league's numbers (scouting/clubSquad:ofClub), live
   *  (a hook): undefined while it loads, null while no club with its code is held. */
  useClubSquad(leagueId: Id<"leagues">, clubCode: number): ClubSquad | null | undefined;
  /** The admin's mark on a match (match/abandonedMatches:mark and unmark, #904; a hook): marking it
   *  abandoned with `abandoned`, else taking the mark back. */
  useAbandonedMark(): (fixtureCode: number, abandoned: boolean) => Change;
};
