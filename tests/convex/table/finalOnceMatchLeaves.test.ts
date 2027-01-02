import { beforeEach, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { DAY_MS } from "../../../convex/shared/time";
import { GAMEWEEK, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { fullTimeRecords, holdMovedIn, lockMatch, MOVED_IN } from "../../support/convex/gameweekScoresMatch.harness";
import { readLeavingOut } from "../../support/convex/footballRows.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { fakeClaude } from "../../support/convex/scouts.harness";
import { everyJobRuns } from "../../support/convex/test.harness";

// A gameweek goes final with no lock when its last unlocked match leaves it, postponed, dropped or
// moved by the admin (spec/05 S05.54): its scores, shares and recap are stored then, and the moment
// is recorded (spec/14 S14.41), just as at a lock (finalScores.test.ts).

let league: ScoresLeague;
beforeEach(async () => {
  league = await scoresLeague();
  fakeClaude();
  await holdMovedIn(league, Date.now() + 30 * DAY_MS);
  await fullTimeRecords(league);
  await lockMatch(league);
});

const storedNow = () =>
  league.t.run(async (ctx) => ({
    scores: (await ctx.db.query("finalScores").collect()).map(({ fixtureIds }) => fixtureIds),
    shares: (await ctx.db.query("teamGameweekStats").collect()).length,
    recaps: (await ctx.db.query("recaps").collect()).map(({ gameweek }) => gameweek),
    recordedFinal: (await ctx.db.query("gameweekStarts").collect()).some((row) => row.gameweek === GAMEWEEK && row.finalAt !== undefined),
  }));
const NOTHING_STORED = { scores: [], shares: 0, recaps: [], recordedFinal: false };
const STORED = { scores: [[HULL_EVERTON], [HULL_EVERTON]], shares: 2, recaps: [GAMEWEEK], recordedFinal: true };

const movedInRow = { fixtureId: MOVED_IN, gameweek: GAMEWEEK, homeClubId: 901, awayClubId: 902 };
const leaves = {
  "the feed postpones": () => league.t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: [{ ...movedInRow, gameweek: null, kickoff: null }] }),
  "the feed drops": () =>
    league.t.mutation(internal.football.matches.droppedRows.markDropped, {
      competition: PREMIER_LEAGUE,
      table: "fixtures",
      sentKeys: [HULL_EVERTON],
      droppedAt: Date.now(),
      paginationOpts: { cursor: null, numItems: 100 },
    }),
  "the admin moves": async () => (await asAdmin(league.t)).mutation(api.gameweeks.matchMoves.move, { fixtureId: MOVED_IN, gameweek: GAMEWEEK + 1 }),
};

test.each(Object.entries(leaves))("S05.54: the last unlocked match %s out of the gameweek makes it final: stored, its recap written, its moment recorded", async (_how, leave) => {
  await everyJobRuns(league.t);
  expect(await storedNow()).toEqual(NOTHING_STORED);

  await leave();
  await everyJobRuns(league.t);
  expect(await storedNow()).toEqual(STORED);
});

const movedIn = () => league.t.run((ctx) => ctx.db.query("fixtures").withIndex("by_fixtureId", (q) => q.eq("fixtureId", MOVED_IN)).unique());

test("S05.54: one read leaving out the last unlocked match stores nothing; sent back, it is held as before (#4730)", async () => {
  await everyJobRuns(league.t);
  const before = await movedIn();

  expect(await readLeavingOut(league.t, "fixtures", [MOVED_IN])).toMatchObject({ marked: 0 });
  await everyJobRuns(league.t);
  expect(await storedNow()).toEqual(NOTHING_STORED);
  expect(await movedIn()).toMatchObject({ unsentAt: expect.any(Number) });
  expect(await movedIn()).not.toHaveProperty("droppedAt");

  await readLeavingOut(league.t, "fixtures", []);
  await everyJobRuns(league.t);
  expect(await storedNow()).toEqual(NOTHING_STORED);
  expect(await movedIn()).toMatchObject(before!);
  expect(await movedIn()).not.toHaveProperty("unsentAt");
});

test("S05.54: two reads in a row leaving out the last unlocked match make the gameweek final (#4730)", async () => {
  await readLeavingOut(league.t, "fixtures", [MOVED_IN]);
  await everyJobRuns(league.t);
  expect(await readLeavingOut(league.t, "fixtures", [MOVED_IN])).toMatchObject({ marked: 1 });
  await everyJobRuns(league.t);
  expect(await storedNow()).toEqual(STORED);
});

test("S05.54: a postponed match with no kickoff left out of one read leaves at once (#4730)", async () => {
  await league.t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: [{ ...movedInRow, gameweek: null, kickoff: null }] });
  expect(await readLeavingOut(league.t, "fixtures", [MOVED_IN])).toMatchObject({ marked: 1 });
});

test("S05.54: a match re-timed in a gameweek still being played stores nothing", async () => {
  await league.t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: [{ ...movedInRow, kickoff: Date.now() + DAY_MS }] });
  await everyJobRuns(league.t);
  expect(await storedNow()).toEqual(NOTHING_STORED);
});
