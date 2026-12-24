// The admin giving a goal to another man on its side, and back to Sportmonks' scorer (#3964; spec/07
// S07.17, S07.18, S07.19). The match is sportmonksLeague.harness.ts's: the recorded Old Firm as Hull v
// Everton, whose 12th-minute goal, a rebound from Belloumi's shot, the feed gives Hull's scorer. Hull's
// keeper is the one other man of theirs on by then; Belloumi comes on at 68 minutes.

import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { matchStatEditRefusals } from "../../../convex/admin/matchStatEditWords";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/feed/sportmonksUrls";
import { refusals } from "../../../convex/shared/leagueAccess";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { GAMEWEEK, HULL_KEEPER, HULL_SCORER, LEAGUE_KICKOFF, readTable, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { asAdmin } from "../../support/convex/feeds.harness";
import { actingAs, COMMISSIONER } from "../../support/convex/leagues.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { fullTimeRead, TOKEN } from "../../support/convex/sportmonks.harness";
import { lateRunReads, readLeague, tickReads } from "../../support/convex/sportmonksLeague.harness";
import { BELLOUMI, DEWSBURY_HALL } from "../../support/convex/teamPoints.harness";
import { elapse, expectRefused, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
const { moveGoal, giveGoalBack } = api.admin.matchStatEdits;
const { settle, waiting } = api.stats.dubiousGoals;
const REBOUND = 502;
const GOAL = { fixtureCode: HULL_EVERTON, eventId: REBOUND };

let league: ScoresLeague;
let t: TestConvex;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  league = await readLeague();
  ({ t } = league);
  // A lock makes the gameweek final, which asks for its recap, and Claude isn't set up here.
  silenceConsoleError();
  await tickReads(t, FULL_TIME, fullTimeRead());
});

const moveTo = async (playerCode: number) => (await asAdmin(t)).mutation(moveGoal, { ...GOAL, playerCode });
const giveBack = async () => (await asAdmin(t)).mutation(giveGoalBack, GOAL);
const statsOf = async (playerCode: number) =>
  (await t.run((ctx) => ctx.db.query("playerMatchStats").collect())).find((row) => row.playerCode === playerCode)!.stats;
/** The scorer's goals and the keeper's. */
const goals = async () => [(await statsOf(HULL_SCORER)).goals_scored ?? 0, (await statsOf(HULL_KEEPER)).goals_scored ?? 0];
const annsPoints = async () => (await readTable(league))!.results.find((each) => each.gameweek === GAMEWEEK)!.teams[0].points!;

test("S07.18: the admin gives a goal to another man on that side; one goal moves from the scorer to him, and Ann's points move", async () => {
  const [[scorer, keeper], points] = [await goals(), await annsPoints()];

  await moveTo(HULL_KEEPER);
  await elapse(t, 0);
  expect(await goals()).toEqual([scorer - 1, keeper + 1]);
  expect(await annsPoints()).not.toBe(points);

  // Giving it him again changes nothing.
  await moveTo(HULL_KEEPER);
  expect(await goals()).toEqual([scorer - 1, keeper + 1]);
});

test("S07.17, S07.18: his move stands through every later read, and giving it back gives the scorer his goal and Ann her points again", async () => {
  const [before, points] = [await goals(), await annsPoints()];
  await moveTo(HULL_KEEPER);

  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead());
  expect(await goals()).toEqual([before[0]! - 1, before[1]! + 1]);

  await giveBack();
  await elapse(t, 0);
  expect([await goals(), await annsPoints()]).toEqual([before, points]);
  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, fullTimeRead());
  expect(await goals()).toEqual(before);
  await expectRefused(giveBack(), matchStatEditRefusals.notMoved);
});

test("S07.17, S07.18: a goal moved off a man whose goals the admin typed leaves his typed figure standing through the next read, and the goal still reaches the other man", async () => {
  const [scorer, keeper] = await goals();
  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.setStat, { fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER, stat: "goals_scored", value: scorer! + 2 });
  await moveTo(HULL_KEEPER);
  await elapse(t, 0);
  expect(await goals()).toEqual([scorer! + 2, keeper! + 1]);

  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead());
  expect(await goals()).toEqual([scorer! + 2, keeper! + 1]);

  // Clearing his figure gives him the feed's goals less the one moved, so the match's tally holds.
  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.clearStat, { fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER, stat: "goals_scored" });
  expect(await goals()).toEqual([scorer! - 1, keeper! + 1]);
});

test("S07.18: a goal can't go to a man not yet on by then, to the other side, or be moved by a commissioner", async () => {
  const before = await goals();
  await expectRefused(moveTo(BELLOUMI), matchStatEditRefusals.notOnBySide);
  await expectRefused(moveTo(DEWSBURY_HALL), matchStatEditRefusals.notOnBySide);
  await expectRefused((await actingAs(t, COMMISSIONER)).mutation(moveGoal, { ...GOAL, playerCode: HULL_KEEPER }), refusals.notAdmin);
  // Event 503 is Everton's yellow card.
  await expectRefused((await asAdmin(t)).mutation(moveGoal, { ...GOAL, eventId: 503, playerCode: HULL_KEEPER }), matchStatEditRefusals.notAGoal);
  expect(await goals()).toEqual(before);
});

test("S07.18: moving a goal whose assist the admin settled takes his answer back, so it waits for him again and the rules' pick counts", async () => {
  await (await asAdmin(t)).mutation(settle, { ...GOAL, assisterId: HULL_KEEPER });
  await elapse(t, 0);
  const waitingIds = async () => (await (await asAdmin(t)).query(waiting, {})).goals.map(({ eventId }) => eventId);
  expect([await waitingIds(), (await statsOf(HULL_KEEPER)).assists, (await statsOf(BELLOUMI)).assists ?? 0]).toEqual([expect.not.arrayContaining([REBOUND]), 1, 0]);

  await moveTo(HULL_KEEPER);
  await elapse(t, 0);
  expect([await waitingIds(), (await statsOf(HULL_KEEPER)).assists ?? 0, (await statsOf(BELLOUMI)).assists]).toEqual([expect.arrayContaining([REBOUND]), 0, 1]);
});

test("S07.19: once the match has locked, its goals can't be moved or given back", async () => {
  await moveTo(HULL_KEEPER);
  await t.run(async (ctx) => {
    const status = (await ctx.db.query("matchStatsStatus").unique())!;
    await ctx.db.patch("matchStatsStatus", status._id, { state: "locked", lockedAt: FULL_TIME + HOUR_MS });
  });
  await expectRefused(moveTo(HULL_KEEPER), matchStatEditRefusals.locked);
  await expectRefused(giveBack(), matchStatEditRefusals.locked);
});
