// The admin giving a goal to another man on its side, and back to Sportmonks' scorer (#3964; spec/07
// S07.17, S07.18, S07.19, S07.21). The match is sportmonksLeague.harness.ts's: the recorded Old Firm as Hull v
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
import { lateRunReads, readLeague, scorerWith, tickReads } from "../../support/convex/sportmonksLeague.harness";
import { withScore } from "../../support/recorded/season.payloads";
import { SM } from "../../support/recorded/sportmonks.payloads";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";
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
  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.saveStats, { fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER, figures: [{ stat: "goals_scored", value: scorer! + 2 }] });
  await moveTo(HULL_KEEPER);
  await elapse(t, 0);
  expect(await goals()).toEqual([scorer! + 2, keeper! + 1]);

  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead());
  expect(await goals()).toEqual([scorer! + 2, keeper! + 1]);

  // Clearing his figure gives him the feed's goals less the one moved, so the match's tally holds.
  await (await asAdmin(t)).mutation(api.admin.matchStatEdits.saveStats, { fixtureCode: HULL_EVERTON, playerCode: HULL_SCORER, figures: [{ stat: "goals_scored", value: null }] });
  expect(await goals()).toEqual([scorer! - 1, keeper! + 1]);
});

/** The full-time read with Sportmonks giving the rebound to `to` (a recorded man's id) in its events
 *  and its own stats, off Hull's scorer, who has two in the recording. */
const sportmonksGivesReboundTo = (to: number) =>
  fullTimeRead((raw) => {
    raw.events!.find((event) => event.id === REBOUND)!.player_id = to;
    scorerWith(1)(raw);
    raw.lineups!.find((man) => man.player_id === to)!.details!.push({ type_id: SPORTMONKS_STAT_IDS.goals_scored, data: { value: 1 } });
  });

test("S07.21: the admin gives the scorer's goal to the keeper, then Sportmonks gives it him too; the move drops away, so the keeper has one goal, not two", async () => {
  const [scorer, keeper] = await goals();
  await moveTo(HULL_KEEPER);

  await lateRunReads(t, FULL_TIME + HOUR_MS, sportmonksGivesReboundTo(SM.schmeichel));
  expect(await goals()).toEqual([scorer! - 1, keeper! + 1]);
  // Nothing is left moved to give back.
  await expectRefused(giveBack(), matchStatEditRefusals.notMoved);
});

test("S07.21: Sportmonks giving the moved goal to a third man leaves the admin's move standing", async () => {
  const [scorer, keeper] = await goals();
  const thirdMansGoals = async () => (await statsOf(BELLOUMI)).goals_scored ?? 0;
  const third = await thirdMansGoals();
  await moveTo(HULL_KEEPER);

  // One goal, one man: it comes off the third man, and the first scorer loses it once, not twice.
  await lateRunReads(t, FULL_TIME + HOUR_MS, sportmonksGivesReboundTo(SM.mcCowan));
  expect([await goals(), await thirdMansGoals()]).toEqual([[scorer! - 1, keeper! + 1], third]);
  // Given back, it goes to the man Sportmonks names now.
  await giveBack();
  await elapse(t, 0);
  expect([await goals(), await thirdMansGoals()]).toEqual([[scorer! - 1, keeper], third + 1]);
});

test("S07.21: Sportmonks giving the goal to the admin's man, then to a third man, brings the admin's move back", async () => {
  const [scorer, keeper] = await goals();
  await moveTo(HULL_KEEPER);
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, sportmonksGivesReboundTo(SM.schmeichel));
  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, sportmonksGivesReboundTo(SM.mcCowan));
  expect([await goals(), (await statsOf(BELLOUMI)).goals_scored ?? 0]).toEqual([[scorer! - 1, keeper! + 1], 0]);
});

test("S07.18: a moved goal Sportmonks then rules out counts for nobody", async () => {
  const [scorer, keeper] = await goals();
  await moveTo(HULL_KEEPER);
  await lateRunReads(
    t,
    FULL_TIME + 10 * MINUTE_MS,
    fullTimeRead((raw) => {
      raw.events = raw.events!.filter((event) => event.id !== REBOUND);
      // Every later goal's running score is one short for Hull, whose first goal it was.
      for (const event of raw.events) event.result = event.result?.replace(/^\d+/, (home) => String(Number(home) - 1)) ?? null;
      withScore(raw, raw.state_id!, 1, 1);
      scorerWith(1)(raw);
    }),
  );
  expect(await goals()).toEqual([scorer! - 1, keeper]);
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

// Event 506 is the scorer's second, on 45 minutes, for 2-0; 504 is Everton's penalty, Dewsbury-Hall's,
// for 2-1. The 12th-minute goal put Hull in front for good, so it is the winning goal.
const SECOND = { fixtureCode: HULL_EVERTON, eventId: 506 };
const PENALTY = { fixtureCode: HULL_EVERTON, eventId: 504 };
const { makeOwnGoal, tickWinningGoal } = api.admin.matchStatEdits;
const ownGoalBy = async (playerCode: number, goal = SECOND) => (await asAdmin(t)).mutation(makeOwnGoal, { ...goal, playerCode });
const tick = async (goal: typeof GOAL) => (await asAdmin(t)).mutation(tickWinningGoal, goal);
/** The scorer's goals and Dewsbury-Hall's own goals. */
const ownGoals = async () => [(await statsOf(HULL_SCORER)).goals_scored ?? 0, (await statsOf(DEWSBURY_HALL)).own_goals ?? 0];
/** The scorer's winning goal and the keeper's. */
const winners = async () => [(await statsOf(HULL_SCORER)).winning_goal, (await statsOf(HULL_KEEPER)).winning_goal];

test("S07.18: the admin makes a goal an own goal by a man on the other side; the scorer loses the goal, he has the own goal, and it stands through a later read", async () => {
  const [[scorer, own], points] = [await ownGoals(), await annsPoints()];

  await ownGoalBy(DEWSBURY_HALL);
  await elapse(t, 0);
  expect(await ownGoals()).toEqual([scorer! - 1, own! + 1]);
  expect(await annsPoints()).not.toBe(points);

  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead());
  expect(await ownGoals()).toEqual([scorer! - 1, own! + 1]);

  await (await asAdmin(t)).mutation(giveGoalBack, SECOND);
  await elapse(t, 0);
  expect([await ownGoals(), await annsPoints()]).toEqual([[scorer, own], points]);
});

test("S07.18: an own goal turned back into a goal for a man on the scoring side takes the own goal off the other side's man", async () => {
  const [[scorer, own], keeper] = [await ownGoals(), (await statsOf(HULL_KEEPER)).goals_scored ?? 0];
  await ownGoalBy(DEWSBURY_HALL);
  await (await asAdmin(t)).mutation(moveGoal, { ...SECOND, playerCode: HULL_KEEPER });
  expect([...(await ownGoals()), (await statsOf(HULL_KEEPER)).goals_scored]).toEqual([scorer! - 1, own, keeper + 1]);
});

test("S07.18: an own goal can't go to a man on the scoring side, or to one not on by then", async () => {
  const before = await ownGoals();
  await expectRefused(ownGoalBy(HULL_KEEPER), matchStatEditRefusals.notOnByOtherSide);
  await expectRefused(ownGoalBy(BELLOUMI), matchStatEditRefusals.notOnByOtherSide);
  expect(await ownGoals()).toEqual(before);
});

test("S07.11, S07.18: the winning goal goes with its goal to the man the admin gives it, and nobody has it once he makes it an own goal", async () => {
  expect(await winners()).toEqual([1, 0]);
  await moveTo(HULL_KEEPER);
  expect(await winners()).toEqual([0, 1]);
  await ownGoalBy(DEWSBURY_HALL, GOAL);
  expect([...(await winners()), (await statsOf(DEWSBURY_HALL)).winning_goal]).toEqual([0, 0, 0]);
});

test("S07.11: the admin ticks another goal as the winner; it comes off the one that had it, the points move, and it stands through a later read", async () => {
  await (await asAdmin(t)).mutation(moveGoal, { ...SECOND, playerCode: HULL_KEEPER });
  const points = await annsPoints();

  await tick(SECOND);
  await elapse(t, 0);
  expect(await winners()).toEqual([0, 1]);
  expect(await annsPoints()).not.toBe(points);

  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, fullTimeRead());
  expect(await winners()).toEqual([0, 1]);

  await tick(GOAL);
  expect(await winners()).toEqual([1, 0]);
});

test("S07.11, S07.20: the winning goal is never ticked on the losers' goal or an own goal, and making the ticked goal an own goal takes the tick off", async () => {
  await expectRefused(tick(PENALTY), matchStatEditRefusals.losersGoal);
  await tick(SECOND);
  await ownGoalBy(DEWSBURY_HALL);
  await expectRefused(tick(SECOND), matchStatEditRefusals.ownGoalWinner);
  // With the tick gone, the goal that put Hull in front for good has it again.
  expect(await winners()).toEqual([1, 0]);
  expect(await t.run((ctx) => ctx.db.query("winningGoalTicks").collect())).toEqual([]);
});

test("S07.20: in a draw nobody can be given the winning goal", async () => {
  const drawn = fullTimeRead((raw) => {
    raw.events = raw.events!.filter(({ id }) => id !== SECOND.eventId);
    raw.events!.find(({ id }) => id === PENALTY.eventId)!.result = "1-1";
    raw.scores!.find(({ description, score }) => description === "CURRENT" && score.participant === "home")!.score.goals = 1;
  });
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, drawn);
  await expectRefused(tick(GOAL), matchStatEditRefusals.drawn);
  expect(await winners()).toEqual([0, 0]);
});

test("S07.19: once the match has locked, no goal can be made an own goal or ticked as the winner", async () => {
  await t.run(async (ctx) => {
    const status = (await ctx.db.query("matchStatsStatus").unique())!;
    await ctx.db.patch("matchStatsStatus", status._id, { state: "locked", lockedAt: FULL_TIME + HOUR_MS });
  });
  await expectRefused(ownGoalBy(DEWSBURY_HALL), matchStatEditRefusals.locked);
  await expectRefused(tick(SECOND), matchStatEditRefusals.locked);
});
