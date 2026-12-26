import type { Infer } from "convex/values";
import { beforeEach, expect, test, vi } from "vitest";
import { writeScore } from "../../../convex/football/matches/matchScores";
import { api, internal } from "../../../convex/_generated/api";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { matchMoveRefusals, matchMoveWarnings } from "../../../convex/gameweeks/matchMoves";
import { noSuchGameweek } from "../../../convex/gameweeks/usedGameweeks";
import type { fixtureRecord } from "../../../convex/schema";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, HOUR_MS, WEEK_MS } from "../../../convex/shared/time";
import { deadlineBefore } from "../../support/convex/deadlineRecorder.harness";
import { actingAs, adminCreatesLeague, LEAGUE_NAME, OUTSIDER } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { fakeResend, signInDeployment } from "../../support/convex/signIn.harness";
import { expectRefused, pendingJobs, type TestConvex } from "../../support/convex/test.harness";

// The admin moves a match to another gameweek (#1417; spec/07 S07.9), an override the window rule
// (#1416, roundStarts.ts) yields to until he clears it, logged where only he sees it (spec/15).

type Fixture = Infer<typeof fixtureRecord>;

const ROUND_12 = Date.parse("2026-11-21T15:00:00Z");
const ROUNDS = [12, 13, 14, 15];
const startOf = (round: number) => ROUND_12 + (round - 12) * WEEK_MS;

/** Two matches a round, one at its start and one two hours on: `round * 10 + 1` and `+ 2`. */
const SENT: Fixture[] = ROUNDS.flatMap((round) => [
  { fixtureId: round * 10 + 1, gameweek: round, homeClubId: 1, awayClubId: 2, kickoff: startOf(round) },
  { fixtureId: round * 10 + 2, gameweek: round, homeClubId: 3, awayClubId: 4, kickoff: startOf(round) + 2 * HOUR_MS },
]);
/** Round 14's later match. */
const LATER_14 = 142;
/** The clubs SENT's matches are between, by code 1 to 4. */
const CLUBS = [
  { clubId: 1, name: "Arsenal", shortName: "ARS" },
  { clubId: 2, name: "Spurs", shortName: "TOT" },
  { clubId: 3, name: "Chelsea", shortName: "CHE" },
  { clubId: 4, name: "Fulham", shortName: "FUL" },
];

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment(ROUND_12 - DAY_MS);
  // A league made here sends its commissioner a sign-in link.
  fakeResend();
  await upsertSent();
  await t.run(async (ctx) => {
    for (const club of CLUBS) await ctx.db.insert("clubs", club);
  });
});

const upsertSent = () => t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: SENT });
const move = async (fixtureId: number, gameweek: number | null) =>
  (await asAdmin(t)).mutation(api.gameweeks.matchMoves.move, { fixtureId, gameweek });
const gameweekOf = async (code: number) =>
  t.run(async (ctx) => (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", code)).unique())!.gameweek);

test("a match moved from gameweek 14 to 15 is in 15, and back in 14 once the move is cleared", async () => {
  expect(await move(LATER_14, 15)).toEqual({ warnings: [] });
  expect(await gameweekOf(LATER_14)).toBe(15);

  await move(LATER_14, null);
  expect(await gameweekOf(LATER_14)).toBe(14);
});

test("the window rule yields to a move: the next sync leaves the match where the admin put it, until he clears it", async () => {
  await move(LATER_14, 15);

  await upsertSent();
  expect(await gameweekOf(LATER_14)).toBe(15);

  await move(LATER_14, null);
  await upsertSent();
  expect(await gameweekOf(LATER_14)).toBe(14);
});

test("a moved match the feed then postpones goes to no gameweek once the move is cleared, as the sync would put it", async () => {
  await move(LATER_14, 15);
  await t.mutation(internal.football.matches.footballRows.upsertFixtures, {
    competition: PREMIER_LEAGUE, rows: SENT.map((match) => (match.fixtureId === LATER_14 ? { ...match, gameweek: null } : match)),
  });
  expect(await gameweekOf(LATER_14)).toBe(15);

  await move(LATER_14, null);
  expect(await gameweekOf(LATER_14)).toBeNull();
});

test("a match no longer in the feed can't be moved", async () => {
  await t.run(async (ctx) => {
    const match = (await ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", LATER_14)).unique())!;
    await ctx.db.patch("fixtures", match._id, { droppedAt: Date.now() });
  });

  await expectRefused(move(LATER_14, 15), matchMoveRefusals.dropped);
});

test("only the admin moves a match or reads his log", async () => {
  const outsider = await actingAs(t, OUTSIDER);
  await expectRefused(outsider.mutation(api.gameweeks.matchMoves.move, { fixtureId: LATER_14, gameweek: 15 }), refusals.notAdmin);
  await expectRefused(outsider.query(api.gameweeks.matchMoves.log, {}), refusals.notAdmin);
  await expectRefused(outsider.query(api.gameweeks.matchMoves.gameweekMatches, { gameweek: 14 }), refusals.notAdmin);
  expect(await gameweekOf(LATER_14)).toBe(14);
});

test("a gameweek's matches, in kickoff order and named, mark the one he moved in with where it came from", async () => {
  await move(LATER_14, 15);
  const matches = (gameweek: number) => asAdmin(t).then((admin) => admin.query(api.gameweeks.matchMoves.gameweekMatches, { gameweek }));

  expect(await matches(15)).toEqual([
    { fixtureId: LATER_14, match: "Chelsea v Fulham", kickoff: startOf(14) + 2 * HOUR_MS, score: null, move: { unmoved: 14 } },
    { fixtureId: 151, match: "Arsenal v Spurs", kickoff: startOf(15), score: null, move: null },
    { fixtureId: 152, match: "Chelsea v Fulham", kickoff: startOf(15) + 2 * HOUR_MS, score: null, move: null },
  ]);
  expect((await matches(14)).map(({ fixtureId }) => fixtureId)).toEqual([141]);
});

test("a match not held, or a gameweek the season doesn't have, is refused", async () => {
  await expectRefused(move(999, 15), matchMoveRefusals.noMatch);
  await expectRefused(move(LATER_14, 16), noSuchGameweek(16, 15));
});

test("his moves and clears are logged, newest first", async () => {
  await move(LATER_14, 15);
  vi.advanceTimersByTime(HOUR_MS);
  await move(LATER_14, null);

  const { rows, more } = await (await asAdmin(t)).query(api.gameweeks.matchMoves.log, {});
  expect(rows.map(({ fixtureId, match, from, to }) => ({ fixtureId, match, from, to }))).toEqual([
    { fixtureId: LATER_14, match: "Chelsea v Fulham", from: 15, to: null },
    { fixtureId: LATER_14, match: "Chelsea v Fulham", from: 14, to: 15 },
  ]);
  expect(more).toBe(false);
});

test("a move that makes a gameweek's deadline fall before the gameweek before it ends warns the admin", async () => {
  await adminCreatesLeague(t);

  // Round 14's opener into gameweek 15: 15's first kickoff, before 14's later match.
  expect(await move(141, 15)).toEqual({ warnings: [matchMoveWarnings.beforeLastEnds(15, [LEAGUE_NAME])] });
});

test("a played match moved to a gameweek not yet begun warns that its deadline is already past", async () => {
  await adminCreatesLeague(t);
  vi.setSystemTime(startOf(14) + HOUR_MS);

  expect(await move(141, 15)).toEqual({ warnings: [matchMoveWarnings.past(15, [LEAGUE_NAME])] });
  expect(await gameweekOf(141)).toBe(15);
});

test("a move that brings the next deadline forward brings its alarm forward too", async () => {
  await adminCreatesLeague(t);
  // Played midweek in gameweek 12's window, three days before gameweek 13's first match.
  const midweek = { fixtureId: 123, gameweek: 12, homeClubId: 1, awayClubId: 3, kickoff: startOf(13) - 3 * DAY_MS };
  vi.setSystemTime(startOf(12) + DAY_MS);
  await t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: [...SENT, midweek] });
  const alarms = async () => (await pendingJobs(t, internal.gameweeks.deadlineRecorder.recordDueDeadlines)).map((job) => job.scheduledTime);
  expect(await alarms()).toEqual([deadlineBefore(startOf(13))]);

  await move(midweek.fixtureId, 13);
  expect(await alarms()).toEqual([deadlineBefore(midweek.kickoff)]);
});

test("a move that puts a gameweek's deadline in the past begins the gameweek at once", async () => {
  await adminCreatesLeague(t);
  vi.setSystemTime(startOf(14) + HOUR_MS);
  await move(141, 15);

  const passed = await t.run((ctx) => ctx.db.query("passedDeadlines").collect());
  expect(passed.find(({ gameweek }) => gameweek === 15)?.deadline).toBe(deadlineBefore(startOf(14)));
});

test("S20.39 a league, its matches, their rounds, kickoffs and starts, and a move are each the Premier League's", async () => {
  await adminCreatesLeague(t);
  vi.setSystemTime(startOf(14) + HOUR_MS);
  await upsertSent();
  await move(LATER_14, 15);

  const held = await t.run(async (ctx) => ({
    leagues: await ctx.db.query("leagues").collect(),
    fixtures: await ctx.db.query("fixtures").collect(),
    roundStarts: await ctx.db.query("roundStarts").collect(),
    gameweekKickoffs: await ctx.db.query("gameweekKickoffs").collect(),
    gameweekStarts: await ctx.db.query("gameweekStarts").collect(),
    matchMoves: await ctx.db.query("matchMoves").collect(),
  }));
  for (const rows of Object.values(held)) {
    expect(rows.length).toBeGreaterThan(0);
    expect(new Set(rows.map(({ competition }) => competition))).toEqual(new Set([PREMIER_LEAGUE]));
  }
});

test("a gameweek's match that has kicked off is listed with its clubs and score", async () => {
  await t.run((ctx) => writeScore(ctx, { fixtureId: 151, competition: PREMIER_LEAGUE, readBy: "live", readAt: startOf(15) + HOUR_MS, state: "live", homeGoals: 2, awayGoals: 1, minutes: 60 }));
  const matches = await (await asAdmin(t)).query(api.gameweeks.matchMoves.gameweekMatches, { gameweek: 15 });
  expect(matches.map(({ score }) => score)).toEqual([{ home: "Arsenal", homeGoals: 2, away: "Spurs", awayGoals: 1 }, null]);
});
