import { expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Availability } from "../../../convex/shared/playerAvailability";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { DAY_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import {
  DEADLINE,
  earlierGameweeksFinal,
  GAMEWEEK,
  holdHullAndEverton,
  homeAt,
  HULL_BENCH,
  HULL_KEEPER,
  HULL_SCORER,
  HULL_STARTERS,
  LEAGUE_FULL_TIME_READ,
  LEAGUE_KICKOFF,
  nameOf,
  scoresLeague,
  type ScoresLeague,
} from "../../support/convex/gameweekScores.harness";
import { EVERTON_CLUB, HULL_CITY, HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { scoreRead } from "../../support/convex/gameweekScoresMatch.harness";
import { changeEveryRules } from "../../support/convex/leagueRules.harness";
import { ARSENAL, CHELSEA, completeRecord, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { MADE_UP_CODES } from "../../support/convex/test.harness";
import { ADMIN, actingAs, ANN, BOB, COMMISSIONER } from "../../support/convex/leagues.harness";
import { flaggedStartersOf, leagueHomeOf } from "../../support/convex/screenReads.harness";
import { availabilityIs, leavesLeague, squadMoves } from "../../support/convex/lineupSquad.harness";

// League home's panels on the reader's own team (#1976; Craig, 13 Nov 2026, on #1976): his squad's
// news, his lineup's flagged starters in the pitch's order, the waiver runs and his claims, and this
// gameweek's matches with his players or his opponent's. Ann fields Hull and Bob Everton, playing
// each other in gameweek 6's one match. `S12.8`, `S12.9`, `S12.12`, `S12.16`, `S12.23`

const HAMSTRING = "Hamstring injury - Expected back 29 Nov";
const SUSPENDED = "Red Card Suspension";
/** A club with no match held in gameweek 6. */
const NO_MATCH_CLUB = 999;
/** A minute before Hull v Everton kicks off, past the deadline: its flagged starters still named. */
const BEFORE_KICKOFF = LEAGUE_KICKOFF - MINUTE_MS;

/** The league with gameweek 6 the one still to play, so every Hull and Everton man has a game. */
async function homeLeague(): Promise<ScoresLeague> {
  const league = await scoresLeague();
  await earlierGameweeksFinal(league);
  return league;
}

/** The admin's availability for the player with `code`, set by hand over the feed's. */
const setByHand = async ({ t }: ScoresLeague, code: number, availability: Availability) =>
  (await actingAs(t, ADMIN)).mutation(api.availability.availability.set, { code, availability });

test("S12.8, S12.9: lists his squad's players out or doubtful, with the feed's reason, and his flagged starters in the pitch's order", async () => {
  const league = await homeLeague();
  const benchMan = HULL_BENCH.find((code) => code !== HULL_KEEPER)!;
  const [, firstStarter] = HULL_STARTERS;
  await availabilityIs(league.t, benchMan, "out", HAMSTRING);
  await availabilityIs(league.t, firstStarter.playerCode, "out", SUSPENDED, "suspension");
  // Only the admin says doubtful (#1420), of a man the feed has nothing on.
  await setByHand(league, HULL_SCORER, "doubtful");
  const yours = (await homeAt(league, BEFORE_KICKOFF))!.yours!;

  const suspended = { playerCode: firstStarter.playerCode, name: await nameOf(league, firstStarter.playerCode), availability: "out" };
  const doubtful = { playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER), availability: "doubtful" };
  const byCode = <Man extends { playerCode: number }>(men: readonly Man[]) => men.toSorted((one, other) => one.playerCode - other.playerCode);
  expect(byCode(yours.squadNews)).toEqual(
    byCode([
      { ...suspended, availabilityReason: SUSPENDED, sidelineKind: "suspension", noGame: false, oneBookingAway: null },
      { ...doubtful, availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway: null },
      { playerCode: benchMan, name: await nameOf(league, benchMan), availability: "out", availabilityReason: HAMSTRING, sidelineKind: "injury", noGame: false, oneBookingAway: null },
    ]),
  );
  // The bench man is no starter; the back line stands before the midfield.
  expect(yours.lineup).toEqual({ set: true, flagged: [suspended, doubtful].map((man) => ({ ...man, kickoff: LEAGUE_KICKOFF })), lastKickoff: LEAGUE_KICKOFF });
});

test("S06.5: flags a starter the admin sets out by hand, though the feed says nothing of him", async () => {
  const league = await homeLeague();
  await setByHand(league, HULL_SCORER, "out");
  const yours = (await homeAt(league, BEFORE_KICKOFF))!.yours!;
  expect(yours.lineup!.flagged).toEqual([{ playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER), availability: "out", kickoff: LEAGUE_KICKOFF }]);
});

test("S12.4 S12.9: flags a starter who has left the Premier League as out, though his last flag says he can play (#4402)", async () => {
  const league = await homeLeague();
  await leavesLeague(league.t, HULL_SCORER);
  const yours = (await homeAt(league, BEFORE_KICKOFF))!.yours!;
  expect(yours.lineup!.flagged).toEqual([{ playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER), availability: "out", kickoff: LEAGUE_KICKOFF }]);
});

test("S06.5: doesn't flag a starter the admin sets available by hand over the feed's out", async () => {
  const league = await homeLeague();
  await availabilityIs(league.t, HULL_SCORER, "out", HAMSTRING);
  await setByHand(league, HULL_SCORER, "available");
  const yours = (await homeAt(league, BEFORE_KICKOFF))!.yours!;
  expect(yours.lineup).toEqual({ set: true, flagged: [], lastKickoff: LEAGUE_KICKOFF });
  expect(yours.squadNews).toEqual([]);
});

test("still flags a starter released since the deadline, who starts this gameweek all the same", async () => {
  const league = await homeLeague();
  const [, firstStarter] = HULL_STARTERS;
  await availabilityIs(league.t, firstStarter.playerCode, "out", SUSPENDED);
  vi.setSystemTime(LEAGUE_FULL_TIME_READ);
  await (await squadMoves(league.t, league.leagueId, COMMISSIONER)).release(firstStarter.playerCode);
  const yours = (await homeAt(league, BEFORE_KICKOFF))!.yours!;

  const suspended = { playerCode: firstStarter.playerCode, name: await nameOf(league, firstStarter.playerCode) };
  expect(yours.squadNews.map(({ playerCode }) => playerCode)).not.toContain(suspended.playerCode);
  expect(yours.lineup).toEqual({ set: true, flagged: [{ ...suspended, availability: "out", kickoff: LEAGUE_KICKOFF }], lastKickoff: LEAGUE_KICKOFF });
});

test("S12.16: leaves a flagged starter out of Your lineup from his match's kickoff, his note still in his squad's news", async () => {
  const league = await homeLeague();
  await setByHand(league, HULL_SCORER, "doubtful");
  // Another starter plays a day later, so this gameweek's lineup is still the one shown.
  await playsLater(league, HULL_STARTERS[0].playerCode, GAMEWEEK, LEAGUE_KICKOFF + DAY_MS);
  const scorer = { playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) };
  expect((await homeAt(league, BEFORE_KICKOFF))!.yours!.lineup).toEqual({ set: true, flagged: [{ ...scorer, availability: "doubtful", kickoff: LEAGUE_KICKOFF }], lastKickoff: LEAGUE_KICKOFF + DAY_MS });

  const yours = (await homeAt(league, LEAGUE_KICKOFF))!.yours!;
  expect(yours.lineup).toEqual({ set: true, flagged: [], lastKickoff: LEAGUE_KICKOFF + DAY_MS });
  expect(yours.squadNews).toContainEqual({ ...scorer, availability: "doubtful", availabilityReason: null, sidelineKind: null, noGame: false, oneBookingAway: null });
});

/** Moves the starter with `playerCode` to Arsenal, playing Chelsea in `gameweek` at `kickoff`. */
const playsLater = ({ t }: ScoresLeague, playerCode: number, gameweek: number, kickoff: number) =>
  t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    const player = await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", playerCode)).unique();
    await ctx.db.patch("players", player!._id, { clubCode: ARSENAL.code });
    await ctx.db.insert("fixtures", { code: MADE_UP_CODES + 100 + gameweek, gameweek, homeClubCode: ARSENAL.code, awayClubCode: CHELSEA.code, kickoff });
  });

test("S12.16 S12.22 S16.7 S16.8: once none of this gameweek's starters is left to kick off, Your lineup and Needs you name a flagged starter in the next; from its deadline Needs you reads the one after (#4347)", async () => {
  const league = await homeLeague();
  await setByHand(league, HULL_SCORER, "doubtful");
  await playsLater(league, HULL_STARTERS[0].playerCode, GAMEWEEK, LEAGUE_KICKOFF + DAY_MS);
  // Hull play again a week on, in gameweek 7, his lineup carried into it.
  const nextKickoff = LEAGUE_KICKOFF + WEEK_MS;
  const nextDeadline = nextKickoff - FIRST_RULES.deadline.minutesBeforeFirstKickoff * MINUTE_MS;
  await league.t.run((ctx) => ctx.db.insert("fixtures", { code: MADE_UP_CODES + 7, gameweek: GAMEWEEK + 1, homeClubCode: HULL_CITY.code, awayClubCode: EVERTON_CLUB.code, kickoff: nextKickoff }));
  const ann = await actingAs(league.t, ANN);
  const inNext = [{ playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER), availability: "doubtful", kickoff: nextKickoff }];

  // Gameweek 6 locked, its deadline passed: Needs you is about gameweek 7 already.
  expect(await flaggedStartersOf(ann, league.leagueId, BEFORE_KICKOFF)).toEqual(inNext);
  // His own match kicked off, another starter's still to come: the strip keeps gameweek 6 (S12.16).
  expect((await homeAt(league, LEAGUE_KICKOFF))!.yours!.lineup!.flagged).toEqual([]);
  // All kicked off: the strip turns to gameweek 7, and names him as Needs you does.
  const allKickedOff = LEAGUE_KICKOFF + DAY_MS;
  expect((await homeAt(league, allKickedOff))!.yours!.lineup).toEqual({ set: true, flagged: inNext, lastKickoff: nextKickoff });
  expect(await flaggedStartersOf(ann, league.leagueId, allKickedOff)).toEqual(inNext);
  // Gameweek 7 locked: its lineup can't change, so Needs you leaves it for gameweek 8's.
  expect(await flaggedStartersOf(ann, league.leagueId, nextDeadline)).not.toContainEqual(inNext[0]);
});

test("S12.61: lists a fit man whose club has no match in the gameweek still to play as no game, below the out and doubtful", async () => {
  const league = await homeLeague();
  const [noGameMan, injuredNoGame] = HULL_BENCH.filter((code) => code !== HULL_KEEPER);
  // Both move to a club with no match in gameweek 6; the injured one's injury wins (S05.57).
  await league.t.run(async (ctx) => {
    for (const code of [noGameMan, injuredNoGame]) {
      const player = await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", code)).unique();
      await ctx.db.patch("players", player!._id, { clubCode: NO_MATCH_CLUB });
    }
  });
  await availabilityIs(league.t, injuredNoGame, "out", HAMSTRING);
  await setByHand(league, HULL_SCORER, "doubtful");
  const { squadNews } = (await homeAt(league, BEFORE_KICKOFF))!.yours!;

  const lines = squadNews.map(({ playerCode, availability, noGame }) => ({ playerCode, availability, noGame }));
  expect(lines.slice(0, 2).toSorted((one, other) => one.playerCode - other.playerCode)).toEqual(
    [
      { playerCode: injuredNoGame, availability: "out", noGame: false },
      { playerCode: HULL_SCORER, availability: "doubtful", noGame: false },
    ].toSorted((one, other) => one.playerCode - other.playerCode),
  );
  expect(lines.slice(2)).toEqual([{ playerCode: noGameMan, availability: "available", noGame: true }]);
});

test("S12.63: lists a fit man one booking from a ban last, below a man with no game", async () => {
  const league = await homeLeague();
  const [noGameMan] = HULL_BENCH.filter((code) => code !== HULL_KEEPER);
  await league.t.run(async (ctx) => {
    const player = await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", noGameMan)).unique();
    await ctx.db.patch("players", player!._id, { clubCode: NO_MATCH_CLUB });
    for (const gameweek of [1, 2, 3, 4]) {
      const code = MADE_UP_CODES + gameweek;
      await ctx.db.insert("fixtures", { code, gameweek, homeClubCode: HULL_CITY.code, awayClubCode: EVERTON_CLUB.code, kickoff: LEAGUE_KICKOFF - (GAMEWEEK - gameweek) * WEEK_MS });
      await ctx.db.insert("playerMatchStats", completeRecord(HULL_SCORER, code, { yellow_cards: 1 }));
    }
  });
  const { squadNews } = (await homeAt(league, BEFORE_KICKOFF))!.yours!;

  expect(squadNews.map(({ playerCode, availability, noGame }) => ({ playerCode, availability, noGame }))).toEqual([
    { playerCode: noGameMan, availability: "available", noGame: true },
    { playerCode: HULL_SCORER, availability: "available", noGame: false },
  ]);
  expect(squadNews[1].oneBookingAway).toMatchObject({ bookings: 4, banAt: 5 });
});

test("S12.16: keeps a flagged starter in Your lineup while his club has no match dated this gameweek", async () => {
  const league = await homeLeague();
  await setByHand(league, HULL_SCORER, "doubtful");
  // Hull v Everton is postponed: still in gameweek 6, with no kickoff.
  await league.t.run(async (ctx) => {
    const match = await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", HULL_EVERTON)).unique();
    await ctx.db.patch("fixtures", match!._id, { kickoff: null });
  });
  const scorer = { playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) };

  expect((await homeAt(league, LEAGUE_FULL_TIME_READ))!.yours!.lineup).toEqual({ set: true, flagged: [{ ...scorer, availability: "doubtful", kickoff: null }], lastKickoff: null });
});

test("S16.7: Mail's own read lists, in the pitch's order, the flagged starters Home's Your lineup names once the gameweek is played", async () => {
  const league = await homeLeague();
  const [, firstStarter] = HULL_STARTERS;
  await setByHand(league, HULL_SCORER, "doubtful");
  await availabilityIs(league.t, firstStarter.playerCode, "out", SUSPENDED);
  const ann = await actingAs(league.t, ANN);

  const after = await flaggedStartersOf(ann, league.leagueId, LEAGUE_FULL_TIME_READ);
  expect(after.map(({ playerCode }) => playerCode)).toEqual([firstStarter.playerCode, HULL_SCORER]);
  expect(after).toEqual((await homeAt(league, LEAGUE_FULL_TIME_READ))!.yours!.lineup!.flagged);
});

test("S16.7: Mail's own read lists no one for a commissioner running no team", async () => {
  const league = await homeLeague();
  await setByHand(league, HULL_SCORER, "doubtful");
  expect(await flaggedStartersOf(await actingAs(league.t, COMMISSIONER), league.leagueId, BEFORE_KICKOFF)).toEqual([]);
});

test("holds the league's waiver runs and his claims waiting", async () => {
  const league = await homeLeague();
  const yours = (await homeAt(league, LEAGUE_FULL_TIME_READ))!.yours!;
  expect(yours.waiverRuns).toEqual(FIRST_RULES.waivers.runs);
  expect(yours.claims).toBe(0);
});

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
  await setByHand(league, HULL_SCORER, "doubtful");
  const scorer = { playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) };
  const home = (await homeAt(league, BEFORE_KICKOFF))!;

  expect(home.thisGameweek).toBeNull();
  expect(home.yours!.lineup).toEqual({ set: true, flagged: [{ ...scorer, availability: "doubtful", kickoff: LEAGUE_KICKOFF }], lastKickoff: LEAGUE_KICKOFF });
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
