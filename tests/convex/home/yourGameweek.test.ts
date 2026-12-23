import { expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Availability } from "../../../convex/availability/availability";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { MINUTE_MS } from "../../../convex/shared/time";
import {
  DEADLINE,
  GAMEWEEK,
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
import { ADMIN, actingAs, ANN, COMMISSIONER } from "../../support/convex/leagues.harness";
import { flaggedStartersOf } from "../../support/convex/screenReads.harness";
import { squadMoves } from "../../support/convex/lineupSquad.harness";

// League home's panels on the reader's own team (#1976; Craig, 13 Nov 2026, on #1976): his squad's
// news, his lineup's flagged starters in the pitch's order, the waiver runs and his claims, and this
// gameweek's matches with his players or his opponent's. Ann fields Hull and Bob Everton, playing
// each other in gameweek 6's one match. `S12.8`, `S12.9`, `S12.12`, `S12.16`, `S12.23`

const KNOCK = "Knock - 75% chance of playing";
const HAMSTRING = "Hamstring injury - Expected back 29 Nov";
/** A minute before Hull v Everton kicks off, past the deadline: its flagged starters still named. */
const BEFORE_KICKOFF = LEAGUE_KICKOFF - MINUTE_MS;

/** Gives FPL's news note to the player with `code`, and the availability the football sync fills with it. */
const giveNews = ({ t }: ScoresLeague, code: number, news: string, chanceOfPlaying: number | null) =>
  t.run(async (ctx) => {
    const row = await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", code)).unique();
    await ctx.db.patch("players", row!._id, { news, chanceOfPlaying, availability: chanceOfPlaying === 0 ? "out" : "doubtful" });
  });

/** The admin's availability for the player with `code`, set by hand over the feed's. */
const setByHand = async ({ t }: ScoresLeague, code: number, availability: Availability) =>
  (await actingAs(t, ADMIN)).mutation(api.availability.availability.set, { code, availability });

test("lists each of his squad's players FPL gives a note, word for word, and his flagged starters in the pitch's order", async () => {
  const league = await scoresLeague();
  const benchMan = HULL_BENCH.find((code) => code !== HULL_KEEPER)!;
  const [, firstStarter] = HULL_STARTERS;
  await giveNews(league, HULL_SCORER, KNOCK, 75);
  await giveNews(league, benchMan, HAMSTRING, 0);
  await giveNews(league, firstStarter.playerCode, "Suspended", 0);
  const yours = (await homeAt(league, BEFORE_KICKOFF))!.yours!;

  const noted = await Promise.all(
    [
      [firstStarter.playerCode, "Suspended", 0],
      [HULL_SCORER, KNOCK, 75],
      [benchMan, HAMSTRING, 0],
    ].map(async ([playerCode, news, chanceOfPlaying]) => ({ playerCode, name: await nameOf(league, playerCode as number), news, chanceOfPlaying })),
  );
  expect(yours.squadNews.toSorted((one, other) => one.playerCode - other.playerCode)).toEqual(noted.toSorted((one, other) => (one.playerCode as number) - (other.playerCode as number)));
  // The bench man is no starter; the back line stands before the midfield.
  const flagged = [
    { playerCode: noted[0].playerCode, name: noted[0].name, availability: "out", kickoff: LEAGUE_KICKOFF },
    { playerCode: noted[1].playerCode, name: noted[1].name, availability: "doubtful", kickoff: LEAGUE_KICKOFF },
  ];
  expect(yours.lineup).toEqual({ set: true, flagged });
});

test("S12.9: flags a starter Sportmonks lists as injured, sent with no chance of playing", async () => {
  const league = await scoresLeague();
  await league.t.run(async (ctx) => {
    const row = await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", HULL_SCORER)).unique();
    await ctx.db.patch("players", row!._id, { news: HAMSTRING, availability: "out", chanceOfPlaying: undefined });
  });
  const yours = (await homeAt(league, BEFORE_KICKOFF))!.yours!;
  expect(yours.lineup!.flagged).toEqual([{ playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER), availability: "out", kickoff: LEAGUE_KICKOFF }]);
});

test("S06.5: flags a starter the admin sets out by hand, though the feed says nothing of him", async () => {
  const league = await scoresLeague();
  await setByHand(league, HULL_SCORER, "out");
  const yours = (await homeAt(league, BEFORE_KICKOFF))!.yours!;
  expect(yours.lineup!.flagged).toEqual([{ playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER), availability: "out", kickoff: LEAGUE_KICKOFF }]);
});

test("S06.5: doesn't flag a starter the admin sets available by hand over the feed's out", async () => {
  const league = await scoresLeague();
  await giveNews(league, HULL_SCORER, HAMSTRING, 0);
  await setByHand(league, HULL_SCORER, "available");
  expect((await homeAt(league, BEFORE_KICKOFF))!.yours!.lineup).toEqual({ set: true, flagged: [] });
});

test("still flags a starter released since the deadline, who starts this gameweek all the same", async () => {
  const league = await scoresLeague();
  const [, firstStarter] = HULL_STARTERS;
  await giveNews(league, firstStarter.playerCode, "Suspended", 0);
  vi.setSystemTime(LEAGUE_FULL_TIME_READ);
  await (await squadMoves(league.t, league.leagueId, COMMISSIONER)).release(firstStarter.playerCode);
  const yours = (await homeAt(league, BEFORE_KICKOFF))!.yours!;

  const suspended = { playerCode: firstStarter.playerCode, name: await nameOf(league, firstStarter.playerCode) };
  expect(yours.squadNews.map(({ playerCode }) => playerCode)).not.toContain(suspended.playerCode);
  expect(yours.lineup).toEqual({ set: true, flagged: [{ ...suspended, availability: "out", kickoff: LEAGUE_KICKOFF }] });
});

test("S12.16: leaves a flagged starter out of Your lineup from his match's kickoff, his note still in his squad's news", async () => {
  const league = await scoresLeague();
  await giveNews(league, HULL_SCORER, KNOCK, 75);
  const scorer = { playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) };
  expect((await homeAt(league, BEFORE_KICKOFF))!.yours!.lineup).toEqual({ set: true, flagged: [{ ...scorer, availability: "doubtful", kickoff: LEAGUE_KICKOFF }] });

  const yours = (await homeAt(league, LEAGUE_KICKOFF))!.yours!;
  expect(yours.lineup).toEqual({ set: true, flagged: [] });
  expect(yours.squadNews).toContainEqual({ ...scorer, news: KNOCK, chanceOfPlaying: 75 });
});

test("S12.16: keeps a flagged starter in Your lineup while his club has no match dated this gameweek", async () => {
  const league = await scoresLeague();
  await giveNews(league, HULL_SCORER, KNOCK, 75);
  // Hull v Everton is postponed: still in gameweek 6, with no kickoff.
  await league.t.run(async (ctx) => {
    const match = await ctx.db.query("fixtures").withIndex("by_code", (q) => q.eq("code", HULL_EVERTON)).unique();
    await ctx.db.patch("fixtures", match!._id, { kickoff: null });
  });
  const scorer = { playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) };

  expect((await homeAt(league, LEAGUE_FULL_TIME_READ))!.yours!.lineup).toEqual({ set: true, flagged: [{ ...scorer, availability: "doubtful", kickoff: null }] });
});

test("S16.7: Mail's own read lists the flagged starters Home's Your lineup names, before the kickoff and from it on", async () => {
  const league = await scoresLeague();
  const [, firstStarter] = HULL_STARTERS;
  await giveNews(league, HULL_SCORER, KNOCK, 75);
  await giveNews(league, firstStarter.playerCode, "Suspended", 0);
  const ann = await actingAs(league.t, ANN);

  const before = await flaggedStartersOf(ann, league.leagueId, BEFORE_KICKOFF);
  expect(before.map(({ playerCode }) => playerCode)).toEqual([firstStarter.playerCode, HULL_SCORER]);
  expect(before).toEqual((await homeAt(league, BEFORE_KICKOFF))!.yours!.lineup!.flagged);
  expect(await flaggedStartersOf(ann, league.leagueId, LEAGUE_KICKOFF)).toEqual([]);
});

test("S16.7: Mail's own read lists no one for a commissioner running no team", async () => {
  const league = await scoresLeague();
  await giveNews(league, HULL_SCORER, KNOCK, 75);
  expect(await flaggedStartersOf(await actingAs(league.t, COMMISSIONER), league.leagueId, BEFORE_KICKOFF)).toEqual([]);
});

test("holds the league's waiver runs and his claims waiting", async () => {
  const league = await scoresLeague();
  const yours = (await homeAt(league, LEAGUE_FULL_TIME_READ))!.yours!;
  expect(yours.waiverRuns).toEqual(FIRST_RULES.waivers.runs);
  expect(yours.claims).toBe(0);
});

test("names this gameweek's match with his players and his opponent's", async () => {
  const league = await scoresLeague();
  const home = (await homeAt(league, LEAGUE_FULL_TIME_READ))!;
  expect(home.thisGameweek?.gameweek).toBe(GAMEWEEK);
  expect(home.deadline).toBe(DEADLINE);
  const [match] = home.yours!.premierLeague;
  expect(home.yours!.premierLeague).toHaveLength(1);
  expect({ fixtureCode: match.fixtureCode, home: match.home, away: match.away }).toEqual({ fixtureCode: HULL_EVERTON, home: HULL_CITY, away: EVERTON_CLUB });
  expect(match.you).toContainEqual({ playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) });
  expect(match.them).toHaveLength(20);
});

test("S12.39: in total points, with no opponent, Your lineup still names his flagged starter and the panel lists his players' matches", async () => {
  const league = await scoresLeague();
  await changeEveryRules(league.t, league.leagueId, (rules) => ({ ...rules, format: "totalPoints" }));
  await giveNews(league, HULL_SCORER, KNOCK, 75);
  const scorer = { playerCode: HULL_SCORER, name: await nameOf(league, HULL_SCORER) };
  const home = (await homeAt(league, BEFORE_KICKOFF))!;

  expect(home.thisGameweek).toBeNull();
  expect(home.yours!.lineup).toEqual({ set: true, flagged: [{ ...scorer, availability: "doubtful", kickoff: LEAGUE_KICKOFF }] });
  const [match, ...others] = home.yours!.premierLeague;
  expect(others).toEqual([]);
  expect(match.fixtureCode).toBe(HULL_EVERTON);
  expect(match.you).toContainEqual(scorer);
  expect(match.them).toEqual([]);
});

test("S12.23: gives the match no score before a feed reads one, then its live score and clock, then full time", async () => {
  const league = await scoresLeague();
  const scoreNow = async () => (await homeAt(league, LEAGUE_FULL_TIME_READ))!.yours!.premierLeague[0].score;
  expect(await scoreNow()).toBeNull();

  vi.setSystemTime(LEAGUE_KICKOFF + 30 * MINUTE_MS);
  await scoreRead(league, "live", 30);
  expect(await scoreNow()).toEqual({ state: "live", homeGoals: 1, awayGoals: 2, minutes: 30, clockLabel: null });

  vi.setSystemTime(LEAGUE_FULL_TIME_READ);
  await scoreRead(league, "fullTime", 90);
  expect(await scoreNow()).toEqual({ state: "fullTime", homeGoals: 1, awayGoals: 2, minutes: 90, clockLabel: null });
});
