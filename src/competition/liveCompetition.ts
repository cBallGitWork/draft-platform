import { useMutation, useQuery } from "convex/react";
import { useCallback, useMemo } from "react";
import { api } from "../../convex/_generated/api";
import { matchPageAt } from "../../convex/matchup/commentaryAt";
import { refusalOf } from "../shared/refusal";
import { changeFailedWords } from "../shared/words";
import type { CompetitionSeam } from "./seam";

/** The Premier League seam filled in by Convex. The match page is read without the minute, so it
 *  is read again only when its data changes; its commentary's delay is judged here at the screen's
 *  minute (#1550; commentaryAt.ts). */
export const liveCompetition: CompetitionSeam = {
  useGameweeks: () => useQuery(api.football.competitionTable.rounds.firstKickoffs, {}),
  useLeagueDeadlines: (leagueId) => {
    const held = useQuery(api.gameweeks.leagueGameweeks.ofLeague, leagueId === null ? "skip" : { leagueId });
    return leagueId === null ? null : held;
  },
  useGameweekMatches: (gameweek) => useQuery(api.football.matches.matchScores.ofGameweek, { gameweek }),
  useMatch: (leagueId, now, fixtureCode) => {
    const held = useQuery(api.match.matchPage.ofMatch, { leagueId, fixtureCode });
    return useMemo(() => (held === undefined || held === null ? held : matchPageAt(held, now)), [held, now]);
  },
  useStandings: () => useQuery(api.football.competitionTable.standings.ofSeason, {}),
  useClub: (leagueId, clubCode) => useQuery(api.football.clubs.clubPage.ofClub, { leagueId, clubCode }),
  useClubSquad: (leagueId, clubCode) => useQuery(api.scouting.clubSquad.ofClub, { leagueId, clubCode }),
  useAbandonedMark: () => {
    const mark = useMutation(api.match.abandonedMatches.mark);
    const unmark = useMutation(api.match.abandonedMatches.unmark);
    return useCallback(
      (fixtureCode: number, abandoned: boolean) =>
        refusalOf(() => (abandoned ? mark : unmark)({ fixtureCode }), "Marking a match abandoned", changeFailedWords),
      [mark, unmark],
    );
  },
};
