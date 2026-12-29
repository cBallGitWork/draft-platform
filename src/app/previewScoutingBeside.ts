// What Scouting's preview takes from the previews that read its players: each one's points and
// totals from his card, his flag from My team, his club's next matches from Football, and the
// stat race from the cards of the men two teams start; and Football's club Squad tab and finished
// match, from the same cards. Here, not in src/scouting/preview.ts or src/competition/preview.ts, which the card's
// preview imports, and added to them by the app (src/app/previewApp.tsx).

import { NEXT_MATCHES_SHOWN } from "../../convex/squads/squadLimits";
import { sumStats, type Stats } from "../../convex/stats/statTotals";
import { previewFlagOf, previewStarterCodes } from "../myTeam/tactics/preview";
import { previewSeasonOf } from "../playerCard/preview";
import { previewClubSquadOf, previewClubUpcoming, previewMatchOf } from "../competition/preview";
import { previewClubs, previewGameweek, proLeague } from "../shared/preview";
import { previewOpponent } from "../shared/previewDraw";
import { PREVIEW_PERIOD_GAMEWEEKS, previewFiguresOf, previewPlayers, previewPlayersListOf, previewStatRaceOf, type PreviewTotalsOf } from "../scouting/preview";
import type { BesideList, Period, ScoutingSeam } from "../scouting/seam";

/** Whether a gameweek counts in the period: the season counts all. */
const inPeriod = (period: Period) => (gameweek: number | null) => period === "season" || PREVIEW_PERIOD_GAMEWEEKS[period].includes(gameweek ?? 0);

/** His points over the period, as his card adds them up; null ("—") with no match in it. */
const pointsOf = (code: number, period: Period) => {
  const { seasonPoints, pointsIn } = previewSeasonOf(code);
  if (period === "season") return seasonPoints;
  const points = PREVIEW_PERIOD_GAMEWEEKS[period].map(pointsIn).filter((each) => each !== null);
  return points.length === 0 ? null : points.reduce((sum, each) => sum + each, 0);
};

/** His totals over the period: his card's matches in it added up, so the list, the comparison and
 *  the per-90 panel count what he did (#4244). */
const totalsOf: PreviewTotalsOf = (period, { code }) => sumStats(previewSeasonOf(code).matches.flatMap(({ gameweek, stats }) => (inPeriod(period)(gameweek) && stats !== null ? [stats] : [])));

/** The stat race's totals: the manager's and his opponent's starters' finished matches on their
 *  cards, as the race counts a team's starters once a gameweek is final (convex/scouting/statRace.ts);
 *  the teams whose starters the preview doesn't hold have a made-up season of nine gameweeks. */
const OPPONENT_STARTERS = previewPlayers.filter(({ ownerTeamName }) => ownerTeamName === previewOpponent).slice(0, 11).map(({ code }) => code);
const startersOf = new Map([[proLeague.teamName, previewStarterCodes], [previewOpponent, OPPONENT_STARTERS]]);
/** A made-up team's least and its spread in each category, over nine gameweeks of starters. */
const MADE_UP_RANGES: Stats = { goals_scored: 9, assists: 7, clean_sheets: 3, goals_conceded: 14, saves: 18, penalties_saved: 0, penalties_missed: 0, yellow_cards: 10, red_cards: 0, own_goals: 0 };
const teamTotalsOf = (teamName: string, teamIndex: number): Stats => {
  const starters = startersOf.get(teamName);
  if (starters === undefined) return Object.fromEntries(Object.entries(MADE_UP_RANGES).map(([stat, least], index) => [stat, least + ((teamIndex * 7 + index * 5) % (least > 0 ? 8 : 2))]));
  return sumStats(starters.flatMap((code) => previewSeasonOf(code).matches.flatMap(({ provisional, stats }) => (provisional || stats === null ? [] : [stats]))));
};

/** The preview's season started this year (2026/27), as its card's last season is 2025. */
const PREVIEW_SEASON = 2026;
const BESIDE: BesideList = {
  nextFixtures: new Map(
    previewClubs.map(({ code }) => [
      code,
      previewClubUpcoming(code)
        .slice(0, NEXT_MATCHES_SHOWN)
        .map(({ gameweek, kickoff, home, away }) => ({ gameweek, kickoff, home: home.code === code, opponent: home.code === code ? away : home })),
    ]),
  ),
  flags: new Map(previewPlayers.map(({ code }) => [code, previewFlagOf(code)])),
  season: { startYear: PREVIEW_SEASON, latest: { gameweek: previewGameweek, live: true } },
};

/** A club's Squad tab on Football's preview, each man's season his card's, as Scouting's is. */
export const previewClubSquad = previewClubSquadOf(previewSeasonOf);
/** Football's match pages, the current gameweek's finished match from its men's cards (#4245). */
export const previewMatchPage = previewMatchOf(previewSeasonOf);

const figures = previewFiguresOf(totalsOf);
export const previewBeside: Pick<ScoutingSeam, "useBesideList" | "usePlayersList" | "useComparison" | "usePer90" | "useStatRace"> = {
  useComparison: (leagueId, codes, stat, period) => figures.useComparison(leagueId, codes, stat, period)?.map((player) => ({ ...player, seasonPoints: pointsOf(player.code, "season") })),
  usePer90: figures.usePer90,
  useBesideList: () => BESIDE,
  usePlayersList: previewPlayersListOf(previewPlayers, pointsOf, totalsOf),
  useStatRace: previewStatRaceOf(teamTotalsOf),
};
