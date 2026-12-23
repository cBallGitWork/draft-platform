// The Premier League's 2026/27 season in Sportmonks' shape: sportmonks-gw6-season.json, the three
// six-hourly reads' `data` (the league with its current season, its clubs with squads, its schedule).
// NOT READ FROM SPORTMONKS: made on 23 Dec 2026 from what FPL's feed was recorded sending in October,
// before its readers went (#3459), so every match, score, kickoff and name in it is real, and each
// club, player and match keeps the number it had there as its id. Swap it for a real read once one is
// recorded.
// - All 20 clubs, all 38 rounds and all 380 matches, the scores as they stood on 26 Oct 2026 with
//   rounds 1 to 8 played.
// - The squads cut to 46 men: Hull's and Everton's forty in gameweek 6 (gw6.payloads.ts) and six others.
//   Saliba is out injured and Sessegnon suspended; Hull's Mendy is out injured too.

import type { RawFixture, RawRound, RawTeam, SportmonksPayloads } from "../../../convex/football/sportmonks/sportmonksRaw";
import { SM_STATE } from "../../../convex/football/sportmonks/sportmonksIds";
import season from "./sportmonks-gw6-season.json";

/** The year every recording here is of starts: 2026/27. */
export const RECORDED_SEASON = 2026;

/** Clubs the tests name, by their ids in the recording. */
export const CLUB_CODE = { arsenal: 3, coventry: 9, manCity: 43 } as const;

/** Players the tests name, by their ids in the recording. */
export const PLAYER_CODE = { haaland: 223094, raya: 154561, saka: 223340, saliba: 462424, sessegnon: 184349 } as const;

/** Matches the tests name, by their ids in the recording: Arsenal v Coventry opened the season,
 *  Spurs v Coventry was gameweek 7's last, and Ipswich v Forest gameweek 8's first. */
export const FIXTURE_CODE = { arsenalVCoventry: 2645195, spursVCoventry: 2645264, ipswichVForest: 2645271 } as const;

/** How many of each the first cut holds (`recordedOpening`). */
export const RECORDED_COUNT = { clubs: 20, players: 6, fixtures: 3, rounds: 3 } as const;
const OPENING_PLAYERS: ReadonlySet<number> = new Set([...Object.values(PLAYER_CODE), 184029]);

/** A fresh copy of the whole season, its results so far with it, safe to change for one test. */
export function recordedSeason(): SportmonksPayloads {
  return structuredClone(season) as unknown as SportmonksPayloads;
}

/** Every match of a season, in the schedule's order. */
export const matchesOf = ({ schedule }: SportmonksPayloads): RawFixture[] => seasonRounds({ schedule }).flatMap((round) => round.fixtures ?? []);
/** Every round of a season. */
export const seasonRounds = ({ schedule }: Pick<SportmonksPayloads, "schedule">): RawRound[] => schedule.flatMap((stage) => stage.rounds ?? []);

/** One match of a season, itself, to change for a test. */
export function matchIn(payloads: SportmonksPayloads, code: number): RawFixture {
  const match = matchesOf(payloads).find(({ id }) => id === code);
  if (match === undefined) throw new Error(`the season holds no match ${code}`);
  return match;
}

/** One club of a season, itself, to change for a test. */
export function clubIn(payloads: SportmonksPayloads, code: number): RawTeam {
  const club = payloads.teams.find(({ id }) => id === code);
  if (club === undefined) throw new Error(`the season holds no club ${code}`);
  return club;
}

/** `payloads` with only the matches `wanted` picks, and only the rounds they are in. */
export function cutTo(payloads: SportmonksPayloads, wanted: (match: RawFixture) => boolean): SportmonksPayloads {
  for (const stage of payloads.schedule) {
    for (const round of stage.rounds ?? []) round.fixtures = round.fixtures?.filter(wanted);
    stage.rounds = stage.rounds?.filter((round) => (round.fixtures ?? []).length > 0);
  }
  return payloads;
}

/** `match` with this score, in this state. */
export function withScore(match: RawFixture, state: number, home: number, away: number): void {
  match.state_id = state;
  match.scores = [
    { description: "CURRENT", score: { goals: home, participant: "home" } },
    { description: "CURRENT", score: { goals: away, participant: "away" } },
  ];
}

/** `match` put back to one not yet kicked off. */
export function notStarted(match: RawFixture): void {
  match.state_id = SM_STATE.notStarted;
  match.scores = [];
}

/** The season cut small, as it stood on the Monday night of gameweek 7: all 20 clubs, six players, and a
 *  finished match, a live one (Spurs 2-1 up on Coventry) and one to come, a fresh copy. */
export function recordedOpening(): SportmonksPayloads {
  const payloads = cutTo(recordedSeason(), ({ id }) => (Object.values(FIXTURE_CODE) as number[]).includes(id));
  for (const team of payloads.teams) {
    team.players = team.players?.filter(({ player_id }) => OPENING_PLAYERS.has(player_id));
    team.sidelined = team.sidelined?.filter(({ player_id }) => OPENING_PLAYERS.has(player_id));
  }
  withScore(matchIn(payloads, FIXTURE_CODE.spursVCoventry), SM_STATE.secondHalf, 2, 1);
  notStarted(matchIn(payloads, FIXTURE_CODE.ipswichVForest));
  return payloads;
}

/** The whole season with nothing played yet and the opening cut's six players, a fresh copy: for what
 *  only the kickoffs decide. */
export function recordedKickoffs(): SportmonksPayloads {
  const payloads = recordedSeason();
  payloads.teams = recordedOpening().teams;
  for (const match of matchesOf(payloads)) notStarted(match);
  return payloads;
}
