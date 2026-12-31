import { expect, test, vi } from "vitest";
import { MINUTE_MS } from "../../../convex/shared/time";
import {
  DEADLINE,
  GAMEWEEK,
  holdHullAndEverton,
  homeAt,
  homeLeague,
  HULL_SCORER,
  HULL_STARTERS,
  LEAGUE_FULL_TIME_READ,
  LEAGUE_KICKOFF,
  nameOf,
} from "../../support/convex/gameweekScores.harness";
import { EVERTON_CLUB, HULL_CITY, HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { scoreRead } from "../../support/convex/gameweekScoresMatch.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { insertPlayers } from "../../support/convex/footballRows.harness";
import { MADE_UP_CODES } from "../../support/convex/test.harness";
import { ADMIN, actingAs, ANN, BOB, COMMISSIONER } from "../../support/convex/leagues.harness";
import { leagueHomeOf } from "../../support/convex/screenReads.harness";
import { squadMoves } from "../../support/convex/lineupSquad.harness";
import { api } from "../../../convex/_generated/api";

// League home's panel of this gameweek's Premier League matches on the reader's own team (#1976):
// Ann fields Hull and Bob Everton, playing each other in gameweek 6's one match. `S12.12`, `S12.23`

/** A minute before Hull v Everton kicks off, past the deadline. */
const BEFORE_KICKOFF = LEAGUE_KICKOFF - MINUTE_MS;

test("names this gameweek's match with his players and his opponent's", async () => {
  const league = await homeLeague();
  const home = (await homeAt(league, LEAGUE_FULL_TIME_READ))!;
  expect(home.thisGameweek?.gameweek).toBe(GAMEWEEK);
  expect(home.deadline).toBe(DEADLINE);
  const [match] = home.yours!.premierLeague;
  expect(home.yours!.premierLeague).toHaveLength(1);
  expect({ fixtureCode: match.fixtureCode, home: match.home, away: match.away }).toEqual({ fixtureCode: HULL_EVERTON, home: HULL_CITY, away: EVERTON_CLUB });
  expect(match.you).toContainEqual({ playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) });
  expect(match.them).toHaveLength(20);
});

test("S12.12: after the deadline, a man traded or released stays under his old team's side for both managers, and a man signed since isn't listed", async () => {
  const league = await homeLeague();
  const [[, released], signed] = [HULL_STARTERS, MADE_UP_CODES + 1];
  await league.t.run((ctx) => insertPlayers(ctx, [{ code: signed, name: "Signed Since", fullName: "Signed Since", clubCode: HULL_CITY.code, positions: ["CM"] }]));
  vi.setSystemTime(BEFORE_KICKOFF);
  const moves = await squadMoves(league.t, league.leagueId, COMMISSIONER);
  await moves.move(HULL_SCORER, league.bobsTeam);
  await moves.release(released.playerCode);
  await moves.assign(signed, league.bobsTeam);
  await holdHullAndEverton(league);
  const sidesAs = async (email: string) => {
    const [match] = (await leagueHomeOf(await actingAs(league.t, email), league.leagueId, BEFORE_KICKOFF))!.yours!.premierLeague;
    return { you: match.you.map(({ playerCode }) => playerCode), them: match.them.map(({ playerCode }) => playerCode) };
  };

  const anns = await sidesAs(ANN);
  expect(anns.you).toEqual(expect.arrayContaining([HULL_SCORER, released.playerCode]));
  expect(anns.them).not.toContain(HULL_SCORER);
  expect([...anns.you, ...anns.them]).not.toContain(signed);
  const bobs = await sidesAs(BOB);
  expect(bobs.them).toEqual(expect.arrayContaining([HULL_SCORER, released.playerCode]));
  expect(bobs.you).not.toContain(HULL_SCORER);
  expect([...bobs.you, ...bobs.them]).not.toContain(signed);
});

test("S12.39: in total points, with no opponent, Your lineup still names his flagged starter and the panel lists his players' matches", async () => {
  const league = await homeLeague();
  await changeEveryRules(league.t, league.leagueId, (rules) => ({ ...rules, format: "totalPoints" }));
  await (await actingAs(league.t, ADMIN)).mutation(api.availability.availability.set, { code: HULL_SCORER, availability: "doubtful" });
  const scorer = { playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) };
  const home = (await homeAt(league, BEFORE_KICKOFF))!;

  expect(home.thisGameweek).toBeNull();
  expect(home.yours!.lineup).toEqual({ gameweek: GAMEWEEK, set: true, starting: 11, flagged: [{ ...scorer, availability: "doubtful", kickoff: LEAGUE_KICKOFF }], lastKickoff: LEAGUE_KICKOFF });
  const [match, ...others] = home.yours!.premierLeague;
  expect(others).toEqual([]);
  expect(match.fixtureCode).toBe(HULL_EVERTON);
  expect(match.you).toContainEqual(scorer);
  expect(match.them).toEqual([]);
});

test("S12.23: gives the match no score before a feed reads one, then its live score and clock, then full time", async () => {
  const league = await homeLeague();
  const scoreNow = async () => (await homeAt(league, LEAGUE_FULL_TIME_READ))!.yours!.premierLeague[0].score;
  expect(await scoreNow()).toBeNull();

  vi.setSystemTime(LEAGUE_KICKOFF + 30 * MINUTE_MS);
  await scoreRead(league, "live", 30);
  expect(await scoreNow()).toEqual({ state: "live", homeGoals: 1, awayGoals: 2, minutes: 30 });

  vi.setSystemTime(LEAGUE_FULL_TIME_READ);
  await scoreRead(league, "fullTime", 90);
  expect(await scoreNow()).toEqual({ state: "fullTime", homeGoals: 1, awayGoals: 2, minutes: 90 });
});
