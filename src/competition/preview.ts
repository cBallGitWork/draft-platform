// The Premier League section in the preview (src/app/preview.ts): twenty clubs over a made-up season,
// the current gameweek kicked off today, with a match at full time, one live, one at half-time and
// the rest to come; earlier gameweeks finished but one match postponed, later ones to come; a
// table played to them. Made-up scores.

import { seasonGameweeks } from "../../convex/gameweeks/usedGameweeks";
import { previewClubs, previewDone, previewGameweek, previewSeasonGameweeks, proLeague } from "../shared/preview";
import { previewFirstKickoffOf, previewIdOf } from "../shared/previewDraw";
import { HOUR_MS } from "../../convex/shared/time";
import { previewMatch, previewMatchBeforeKickoff } from "./matchPreview";
import { previewFinishedMatch, type CardSeasonOf } from "./finishedMatchPreview";
import type { FirstKickoff } from "../shared/openingGameweek";
import type { ClubPageData, ClubSquad, GameweekMatch, MatchPageData, CompetitionSeam, SquadPlayer } from "./seam";
import { previewPlayers } from "../scouting/preview";
import { previewFlagOf } from "../myTeam/tactics/preview";
import type { previewSeasonOf } from "../playerCard/preview";
import { squadGroupOf } from "../../convex/positions/positionTables";
import { bySquadOrder } from "../../convex/scouting/clubSquadOrder";
import { clubPageOf, type HeldMatch } from "../../convex/football/clubs/clubFixtures";

const CLUBS = previewClubs;

const CURRENT = previewGameweek;
/** How many hours after its 12:30 start (the preview calendar's, src/shared/previewDraw.ts) each of a gameweek's ten matches kicks off, a Saturday's
 *  12:30, 15:00 and 17:30, then the next day's 14:00 and 16:30, and Monday's 20:00. */
const KICKOFF_OFFSETS = [0, 2.5, 2.5, 2.5, 2.5, 5, 25.5, 25.5, 28, 55.5].map((hours) => hours * HOUR_MS);

/** The current gameweek's states, match by match; the rest of it is to come. */
const CURRENT_STATES = [
  { state: "fullTime", minutes: 90 },
  { state: "live", minutes: 67 },
  { state: "halfTime", minutes: 45 },
] as const;

/** The one match postponed and waiting for a new date, by its gameweek and place: the first of two
 *  gameweeks back, Arsenal's, so Saka's card shows how one reads (#2466). It keeps its gameweek, as
 *  the server holds one, with no kickoff time and no score. */
const POSTPONED = { gameweek: CURRENT - 2, index: 0 } as const;

const goals = (gameweek: number, index: number, side: number) => (gameweek * 3 + index * 5 + side * 7) % 4;

/** The preview's code for a gameweek's match, by its place in the gameweek. */
const previewFixtureCode = (gameweek: number, index: number) => gameweek * 100 + index;

function matchesOf(gameweek: number): GameweekMatch[] {
  // Each gameweek pairs the clubs afresh: a rotation, so no club meets itself. The sides swap every
  // other gameweek, so each club plays at home and away (#1966); odd ones, the current among them,
  // keep the first ten clubs at home.
  return KICKOFF_OFFSETS.map((offset, index) => {
    const pair = [CLUBS[index], CLUBS[10 + ((index + gameweek) % 10)]];
    const [home, away] = gameweek % 2 === 0 ? pair.toReversed() : pair;
    const fixtureCode = previewFixtureCode(gameweek, index);
    if (gameweek === POSTPONED.gameweek && index === POSTPONED.index) return { fixtureCode, kickoff: null, home, away, score: null };
    const kickoff = previewFirstKickoffOf(gameweek) + offset;
    const finished = gameweek < CURRENT;
    const current = gameweek === CURRENT ? CURRENT_STATES[index] : undefined;
    const score =
      finished || current
        ? {
            state: current?.state ?? "fullTime",
            homeGoals: goals(gameweek, index, 0),
            awayGoals: goals(gameweek, index, 1),
            minutes: current?.minutes ?? 90,
          }
        : { state: "upcoming" as const, homeGoals: null, awayGoals: null, minutes: null };
    return { fixtureCode, kickoff, home, away, score };
  });
}

const SEASON = seasonGameweeks(previewSeasonGameweeks);
const firstKickoffs: FirstKickoff[] = SEASON.map((gameweek) => ({
  gameweek,
  firstKickoff: previewFirstKickoffOf(gameweek),
}));
const matches = new Map(SEASON.map((gameweek) => [gameweek, matchesOf(gameweek)]));

/** A gameweek's matches, as Football lists them: every other preview reads its Premier League
 *  matches here, so a club's match is the same on every screen (#2455). */
export const previewGameweekMatches = (gameweek: number): readonly GameweekMatch[] => matches.get(gameweek) ?? [];
/** Whether `match` is one of the club's. */
export const playsIn = (clubCode: number, { home, away }: Pick<GameweekMatch, "home" | "away">) => home.code === clubCode || away.code === clubCode;
/** A club's match in a gameweek: every club plays once in each. */
export const previewClubMatch = (gameweek: number, clubCode: number): GameweekMatch | undefined =>
  previewGameweekMatches(gameweek).find((match) => playsIn(clubCode, match));
/** A club's matches still to come, soonest first, each with its gameweek. */
export const previewClubUpcoming = (clubCode: number) =>
  [...matches].flatMap(([gameweek, gameweekMatches]) =>
    gameweekMatches.filter((match) => match.score?.state === "upcoming" && playsIn(clubCode, match)).map((match) => ({ ...match, gameweek, kickoff: match.kickoff ?? 0 })),
  );
/** A club's matches postponed and waiting for a new date, each with its gameweek: held with no
 *  kickoff time, as the player card reads them (playerCard.ts, `postponedFixtures`). */
export const previewClubPostponed = (clubCode: number) =>
  [...matches].flatMap(([gameweek, gameweekMatches]) => gameweekMatches.filter((match) => match.kickoff === null && playsIn(clubCode, match)).map((match) => ({ ...match, gameweek })));
/** A match's goals at full time, home side first: its score once over, the made-up result it is
 *  heading for before then, which the matchup's replay plays it to. */
export function previewFullTimeGoals({ fixtureCode }: Pick<GameweekMatch, "fixtureCode">): readonly [number, number] {
  const [gameweek, index] = [Math.floor(fixtureCode / 100), fixtureCode % 100];
  return [goals(gameweek, index, 0), goals(gameweek, index, 1)];
}

/** Each match's own page: its clubs, gameweek, kickoff and score as the gameweek lists them, so
 *  the score pressed is the score opened (#2450); the sheets and lines are the recorded match's
 *  alone, so none here. */
const pages = new Map(
  [...matches].flatMap(([gameweek, gameweekMatches]) =>
    gameweekMatches.map(({ fixtureCode, kickoff, home, away, score }) => {
      const page: MatchPageData = { ...previewMatchBeforeKickoff, men: [], fixtureCode, gameweek, kickoff, home, away, score: score?.state === "upcoming" ? null : score };
      return [fixtureCode, page] as const;
    }),
  ),
);
/** A club's standings row, as Sportmonks' standings hold one (spec/18 `S18.2`), from the preview's
 *  own results (#4244): every match with a score so far, the live ones at their score as a live
 *  table has them, none postponed or to come. Its move since the gameweek began is made up. */
function standingOf(club: (typeof CLUBS)[number], index: number) {
  const row = { played: 0, won: 0, drawn: 0, lost: 0, goalsFor: 0, goalsAgainst: 0 };
  for (const match of [...matches.values()].flat()) {
    if (!playsIn(club.code, match) || match.score === null || match.score.homeGoals === null || match.score.awayGoals === null) continue;
    const home = match.home.code === club.code;
    const [scored, conceded] = home ? [match.score.homeGoals, match.score.awayGoals] : [match.score.awayGoals, match.score.homeGoals];
    row.played += 1;
    row.goalsFor += scored;
    row.goalsAgainst += conceded;
    if (scored > conceded) row.won += 1;
    else if (scored === conceded) row.drawn += 1;
    else row.lost += 1;
  }
  return { club, ...row, goalDifference: row.goalsFor - row.goalsAgainst, points: row.won * 3 + row.drawn, moved: ((index * 3) % 7) - 3 };
}
/** The current gameweek is live, so the table is provisional; the feed parts every club, so each
 *  has its own place. */
const standings = {
  rows: CLUBS.map(standingOf)
    .toSorted((one, other) => other.points - one.points || other.goalDifference - one.goalDifference || other.goalsFor - one.goalsFor)
    .map((row, index) => ({ ...row, position: index + 1 })),
  provisional: true,
  liveGameweek: CURRENT,
};

/** Football's preview; the app adds the club's Squad tab (previewClubSquadOf) and the current
 *  gameweek's finished match in full (previewMatchOf). */
export const previewCompetition: Omit<CompetitionSeam, "useClubSquad"> = {
  useGameweeks: () => ({ seasonGameweeks: previewSeasonGameweeks, firstKickoffs }),
  useGameweekMatches: (gameweek) => matches.get(gameweek) ?? [],
  // Each fixture opens its own page; the recorded match (matchPreview.ts) opens by its own code.
  useMatch: (_leagueId, _now, fixtureCode) => pages.get(fixtureCode) ?? (fixtureCode === previewMatch.fixtureCode ? previewMatch : null),
  useStandings: () => standings,
  useClub: (_leagueId, clubCode) => previewClub(clubCode),
  // The preview changes nothing: the mark goes through as if saved.
  useAbandonedMark: () => previewDone,
};

/** Each match's page, the current gameweek's at full time told in full from the men's cards
 *  (finishedMatchPreview.ts; #4245). */
export function previewMatchOf(seasonOf: CardSeasonOf): CompetitionSeam["useMatch"] {
  const finished = matches.get(CURRENT)!.find(({ score }) => score?.state === "fullTime")!;
  const page = previewFinishedMatch({ ...finished, gameweek: CURRENT }, seasonOf);
  return (leagueId, now, fixtureCode) => (fixtureCode === page.fixtureCode ? page : previewCompetition.useMatch(leagueId, now, fixtureCode));
}

/** A preview player's season as his card adds it up (../playerCard/preview.ts, which reads this
 *  file, so the app hands it in: src/app/previewScoutingBeside.ts). */
type SeasonOf = (playerCode: number) => Pick<ReturnType<typeof previewSeasonOf>, "matches" | "seasonPoints" | "pointsIn">;

/** A club's Squad tab from Scouting's preview players at it, each row his card's season (#4244):
 *  his points, those in the last five finished gameweeks, his starts and minutes, Waivers where
 *  Scouting has him on them. */
export const previewClubSquadOf =
  (seasonOf: SeasonOf): CompetitionSeam["useClubSquad"] =>
  (_leagueId, clubCode): ClubSquad | null => {
    if (!CLUBS.some(({ code }) => code === clubCode)) return null;
    // The current gameweek is under way, so the five before it are the last finished.
    const gameweeks = [5, 4, 3, 2, 1].map((back) => CURRENT - back);
    const players: SquadPlayer[] = previewPlayers
      .filter(({ club }) => club.code === clubCode)
      .map(({ code, name, fullName, positions, ownerTeamName, onWaivers }) => {
        const { matches, seasonPoints, pointsIn } = seasonOf(code);
        const row = { seasonPoints, lastGameweeks: gameweeks.map(pointsIn), starts: matches.filter(({ minutes }) => (minutes ?? 0) >= 60).length, minutes: matches.reduce((sum, { minutes }) => sum + (minutes ?? 0), 0) };
        return { code, name, fullName, positions, group: squadGroupOf(positions), ownerTeamName, ownerTeamId: ownerTeamName === null ? null : previewIdOf(ownerTeamName), mine: ownerTeamName === proLeague.teamName, onWaivers: onWaivers !== null, ...row, ...previewFlagOf(code) };
      })
      .toSorted(bySquadOrder);
    const topScorers = players
      .toSorted((one, other) => (other.seasonPoints ?? 0) - (one.seasonPoints ?? 0))
      .slice(0, 3)
      .map(({ code, name, seasonPoints }) => ({ code, name, seasonPoints: seasonPoints ?? 0 }));
    return { gameweeks, pointsSeason: null, players, topScorers };
  };

/** A club's page from the made-up season, by the server's own rules (clubFixtures.ts). */
const heldMatches: HeldMatch[] = [...matches].flatMap(([gameweek, gameweekMatches]) => gameweekMatches.map((match) => ({ ...match, gameweek })));
const placeOf = (code: number) => standings.rows.find(({ club }) => club.code === code) ?? null;
function previewClub(clubCode: number): ClubPageData | null {
  const club = CLUBS.find(({ code }) => code === clubCode);
  return club === undefined ? null : clubPageOf(club, heldMatches, placeOf);
}
