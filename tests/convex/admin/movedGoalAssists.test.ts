// A man never holds both a goal and its assist (#4158; spec/07 S07.18, spec/24). The match is
// sportmonksLeague.harness.ts's Hull v Everton, as movedGoals.test.ts reads it. Its second goal (event
// 506), the scorer's header in the 45th minute, is sent with no assister; these reads give it Hull's
// keeper as its assister, Sportmonks' own (`assistedBy`) or the rules' pick from the commentary's
// "Assisted by". Its 12th-minute goal (event 502) is the scorer's, its assist the rules' to rule.

import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { SPORTMONKS_STAT_IDS } from "../../../convex/football/feed/sportmonksStats";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/feed/sportmonksUrls";
import { dubiousGoalRefusals } from "../../../convex/stats/dubiousGoalWords";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { GAMEWEEK, HULL_KEEPER, HULL_SCORER, LEAGUE_KICKOFF, readTable, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { asAdmin } from "../../support/convex/feeds.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { fullTimeRead, TOKEN } from "../../support/convex/sportmonks.harness";
import { assistedBy, lateRunReads, readLeague, tickReads } from "../../support/convex/sportmonksLeague.harness";
import { SM } from "../../support/recorded/sportmonks.payloads";
import { DEWSBURY_HALL } from "../../support/convex/teamPoints.harness";
import { elapse, expectRefused, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
const { moveGoal, giveGoalBack, makeOwnGoal } = api.admin.matchStatEdits;
const { settle, waiting } = api.stats.dubiousGoals;
const REBOUND = { fixtureCode: HULL_EVERTON, eventId: 502 };
const SECOND = { fixtureCode: HULL_EVERTON, eventId: 506 };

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

const keeperAssistsSecond = () => fullTimeRead(assistedBy(SECOND.eventId, SM.schmeichel));
const commentaryGivesKeeperTheSecond = () =>
  fullTimeRead((raw) => {
    const line = raw.comments!.find(({ minute, is_goal }) => minute === 45 && is_goal)!;
    line.comment = `${line.comment} Assisted by Kasper Schmeichel.`;
  });
const assistsOf = async (playerCode: number) =>
  (await t.run((ctx) => ctx.db.query("playerMatchStats").collect())).find((row) => row.playerCode === playerCode)!.stats.assists ?? 0;
const annsPoints = async () => (await readTable(league))!.results.find((each) => each.gameweek === GAMEWEEK)!.teams[0].points!;
const onPanel = async (eventId: number) => (await (await asAdmin(t)).query(waiting, {})).goals.find((goal) => goal.eventId === eventId);
const pickable = (goal: { men: { playerId: number }[] } | undefined) => goal!.men.map(({ playerId }) => playerId);
const keeperGetsSecond = async () => {
  await (await asAdmin(t)).mutation(moveGoal, { ...SECOND, playerCode: HULL_KEEPER });
  await elapse(t, 0);
};
const giveSecondBack = async () => {
  await (await asAdmin(t)).mutation(giveGoalBack, SECOND);
  await elapse(t, 0);
};

test("S24.2, S07.18: the admin gives a goal to the man Sportmonks names its assister; his assist comes off, as for a goal nobody set up, through a later read, and comes back once the goal is given back", async () => {
  // The keeper given the second with no assister sent: his assists and Ann's points then.
  await keeperGetsSecond();
  const unassisted = [await assistsOf(HULL_KEEPER), await annsPoints()];
  await giveSecondBack();
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, keeperAssistsSecond());
  expect(await assistsOf(HULL_KEEPER)).toBe(unassisted[0]! + 1);

  await keeperGetsSecond();
  expect([await assistsOf(HULL_KEEPER), await annsPoints()]).toEqual(unassisted);
  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, keeperAssistsSecond());
  expect([await assistsOf(HULL_KEEPER), await annsPoints()]).toEqual(unassisted);

  await giveSecondBack();
  expect([await assistsOf(HULL_KEEPER), await onPanel(SECOND.eventId)]).toEqual([unassisted[0]! + 1, undefined]);
});

test("S24.14, S24.16, S24.19: a goal given to its official assister waits on the panel with no assist, naming the admin's scorer, leaving him out and offering Sportmonks' scorer, who can be given it", async () => {
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, keeperAssistsSecond());
  expect(await onPanel(SECOND.eventId)).toBeUndefined();
  const scorers = await assistsOf(HULL_SCORER);

  await keeperGetsSecond();
  const goal = await onPanel(SECOND.eventId);
  expect(goal).toMatchObject({ scorer: { playerId: HULL_KEEPER }, ownGoal: false, pick: { assister: null } });
  expect(pickable(goal)).toContain(HULL_SCORER);
  expect(pickable(goal)).not.toContain(HULL_KEEPER);

  await expectRefused((await asAdmin(t)).mutation(settle, { ...SECOND, assisterId: HULL_KEEPER }), dubiousGoalRefusals.notHis);
  await (await asAdmin(t)).mutation(settle, { ...SECOND, assisterId: HULL_SCORER });
  await elapse(t, 0);
  expect([await assistsOf(HULL_SCORER), await assistsOf(HULL_KEEPER)]).toEqual([scorers + 1, 0]);
  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, keeperAssistsSecond());
  expect([await assistsOf(HULL_SCORER), await assistsOf(HULL_KEEPER)]).toEqual([scorers + 1, 0]);
});

test("S24.19: a goal given to its official assister shows the admin the commentary around it from the next read", async () => {
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, keeperAssistsSecond());
  await keeperGetsSecond();
  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, keeperAssistsSecond());
  expect((await onPanel(SECOND.eventId))?.said.some(({ isGoal, minute }) => isGoal && minute === 45)).toBe(true);
});

test("S24.3, S24.15, S07.18: the admin gives a goal to the rules' pick for its assist; the pick goes, the goal waits with no assist through a later read, and the pick counts again once it is given back", async () => {
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, commentaryGivesKeeperTheSecond());
  const picked = await assistsOf(HULL_KEEPER);
  expect((await onPanel(SECOND.eventId))?.pick.assister).toMatchObject({ playerId: HULL_KEEPER });

  await keeperGetsSecond();
  expect([await assistsOf(HULL_KEEPER), (await onPanel(SECOND.eventId))?.pick.assister]).toEqual([picked - 1, null]);
  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, commentaryGivesKeeperTheSecond());
  const goal = await onPanel(SECOND.eventId);
  expect([await assistsOf(HULL_KEEPER), goal?.pick.assister]).toEqual([picked - 1, null]);
  expect(pickable(goal)).toContain(HULL_SCORER);
  expect(pickable(goal)).not.toContain(HULL_KEEPER);

  await giveSecondBack();
  expect([await assistsOf(HULL_KEEPER), (await onPanel(SECOND.eventId))?.pick.assister]).toEqual([picked, expect.objectContaining({ playerId: HULL_KEEPER })]);
});

// The second sent with its assister, so the 12th-minute goal is Hull's one goal with no assister, and
// the keeper's own stats carry an assist no goal names him for: the rules give it him (`S24.2`, Gvardiol).
const keeperStatsAssist = (raw: Parameters<NonNullable<Parameters<typeof fullTimeRead>[0]>>[0]) =>
  raw.lineups!.find((man) => man.player_id === SM.schmeichel)!.details!.push({ type_id: SPORTMONKS_STAT_IDS.assists, data: { value: 1 } });
const keeperStatsAssistFirst = () =>
  fullTimeRead((raw) => {
    assistedBy(SECOND.eventId, SM.mcCowan)(raw);
    keeperStatsAssist(raw);
  });

test("S24.2, S24.3, S07.18: the admin gives a goal to the man whose own stats carry its assist; that assist comes off, the goal waits with no assist through a later read, another man can be given it, and it is the keeper's again once the goal is given back", async () => {
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, keeperStatsAssistFirst());
  const scorers = await assistsOf(HULL_SCORER);
  expect([await assistsOf(HULL_KEEPER), await onPanel(REBOUND.eventId)]).toEqual([1, undefined]);

  await (await asAdmin(t)).mutation(moveGoal, { ...REBOUND, playerCode: HULL_KEEPER });
  await elapse(t, 0);
  expect(await assistsOf(HULL_KEEPER)).toBe(0);
  const goal = await onPanel(REBOUND.eventId);
  expect(goal).toMatchObject({ scorer: { playerId: HULL_KEEPER }, pick: { assister: null } });
  expect(pickable(goal)).toContain(HULL_SCORER);
  expect(pickable(goal)).not.toContain(HULL_KEEPER);
  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, keeperStatsAssistFirst());
  expect([await assistsOf(HULL_KEEPER), (await onPanel(REBOUND.eventId))?.pick.assister]).toEqual([0, null]);

  await (await asAdmin(t)).mutation(settle, { ...REBOUND, assisterId: HULL_SCORER });
  await elapse(t, 0);
  await lateRunReads(t, FULL_TIME + 30 * MINUTE_MS, keeperStatsAssistFirst());
  expect([await assistsOf(HULL_SCORER), await assistsOf(HULL_KEEPER)]).toEqual([scorers + 1, 0]);

  await (await asAdmin(t)).mutation(giveGoalBack, REBOUND);
  await elapse(t, 0);
  expect([await assistsOf(HULL_SCORER), await assistsOf(HULL_KEEPER), await onPanel(REBOUND.eventId)]).toEqual([scorers, 1, undefined]);
  await lateRunReads(t, FULL_TIME + 40 * MINUTE_MS, keeperStatsAssistFirst());
  expect([await assistsOf(HULL_SCORER), await assistsOf(HULL_KEEPER), await onPanel(REBOUND.eventId)]).toEqual([scorers, 1, undefined]);
});

// The second sent with no assister again, so Hull have two goals with none: his stats alone no longer
// tell which of them his assist is for.
test("S24.2, S24.3, S07.18: a goal given to the man whose own stats carry its assist keeps that assist off him when a later read sends a second goal for his side with no assister, and gives it back once the goal is", async () => {
  await lateRunReads(t, FULL_TIME + 10 * MINUTE_MS, keeperStatsAssistFirst());
  await (await asAdmin(t)).mutation(moveGoal, { ...REBOUND, playerCode: HULL_KEEPER });
  await elapse(t, 0);
  expect(await assistsOf(HULL_KEEPER)).toBe(0);

  await lateRunReads(t, FULL_TIME + 20 * MINUTE_MS, fullTimeRead(keeperStatsAssist));
  expect([await assistsOf(HULL_KEEPER), (await onPanel(REBOUND.eventId))?.pick.assister]).toEqual([0, null]);
  await lateRunReads(t, FULL_TIME + 30 * MINUTE_MS, fullTimeRead(keeperStatsAssist));
  expect(await assistsOf(HULL_KEEPER)).toBe(0);

  await (await asAdmin(t)).mutation(giveGoalBack, REBOUND);
  await elapse(t, 0);
  expect([await assistsOf(HULL_KEEPER), await onPanel(REBOUND.eventId)]).toEqual([1, undefined]);
  await lateRunReads(t, FULL_TIME + 40 * MINUTE_MS, fullTimeRead(keeperStatsAssist));
  expect([await assistsOf(HULL_KEEPER), await onPanel(REBOUND.eventId)]).toEqual([1, undefined]);
});

test("S24.11, S07.18: a goal the admin makes an own goal by the other side can have its assist given to the man Sportmonks named its scorer", async () => {
  const scorers = await assistsOf(HULL_SCORER);
  await (await asAdmin(t)).mutation(makeOwnGoal, { ...REBOUND, playerCode: DEWSBURY_HALL });
  const goal = await onPanel(REBOUND.eventId);
  expect(goal).toMatchObject({ scorer: { playerId: DEWSBURY_HALL }, ownGoal: true });
  expect(pickable(goal)).toContain(HULL_SCORER);

  await (await asAdmin(t)).mutation(settle, { ...REBOUND, assisterId: HULL_SCORER });
  await elapse(t, 0);
  expect(await assistsOf(HULL_SCORER)).toBe(scorers + 1);
});
