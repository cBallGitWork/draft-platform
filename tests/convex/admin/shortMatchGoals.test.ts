// A finished match Sportmonks sent a goal short of its score, on the Matches tab and through the
// admin's goal moves (#4579; spec/07 S07.11, S07.16, S07.18, S07.20). The match is sportmonksLeague.harness.ts's: the
// recorded Old Firm as Hull v Everton, 2-1, its goals the 12th-minute rebound (1-0), the scorer's
// second on 45 minutes (2-0) and Everton's penalty (2-1).

import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { FIRST_PLATFORM_SETTINGS } from "../../../convex/admin/platformSettingDefaults";
import { matchStatEditRefusals } from "../../../convex/admin/matchStatEditWords";
import { SPORTMONKS_TOKEN_ENV } from "../../../convex/football/feed/sportmonksUrls";
import type { RawFixture } from "../../../convex/football/feed/sportmonksRaw";
import { HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { HULL_KEEPER, HULL_SCORER, LEAGUE_KICKOFF } from "../../support/convex/gameweekScores.harness";
import { asAdmin } from "../../support/convex/feeds.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { fullTimeRead, TOKEN } from "../../support/convex/sportmonks.harness";
import { LEAGUE_LIVE_READ, liveRead, readLeague, statusOfMatch, tickReads } from "../../support/convex/sportmonksLeague.harness";
import { withScore } from "../../support/recorded/season.payloads";
import { clockRunsTo, elapse, expectRefused, silenceConsoleError, type TestConvex } from "../../support/convex/test.harness";

const FULL_TIME = LEAGUE_KICKOFF + 2 * HOUR_MS;
const GOALS_CLOSE = FULL_TIME + FIRST_PLATFORM_SETTINGS.dubiousGoalsLockHours * HOUR_MS;
const { moveGoal, giveGoalBack, tickWinningGoal } = api.admin.matchStatEdits;
const REBOUND = { fixtureCode: HULL_EVERTON, eventId: 502 };
const SECOND = 506;

let t: TestConvex;
beforeEach(async () => {
  vi.useFakeTimers();
  vi.stubEnv(SPORTMONKS_TOKEN_ENV, TOKEN);
  ({ t } = await readLeague());
  // The short match's run fails, and a lock asks for the gameweek's recap, which Claude isn't set up for here.
  silenceConsoleError();
});

/** The full-time read with the 2-0 never sent, so the goals go 1-0, then 2-1. */
const middleGoalUnsent = (raw: RawFixture) => void (raw.events = raw.events!.filter(({ id }) => id !== SECOND));
/** The full-time read ending 2-2, its equaliser never sent. */
const lastGoalUnsent = (raw: RawFixture) => withScore(raw, raw.state_id!, 2, 2);

const matchesTab = async () => (await asAdmin(t)).query(api.admin.matchStatReads.matchOf, { fixtureCode: HULL_EVERTON });
const moveTo = async (playerCode: number) => (await asAdmin(t)).mutation(moveGoal, { ...REBOUND, playerCode });
const winningGoals = () => t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).map(({ stats }) => stats.winning_goal ?? 0));

test("S07.16, S07.18: a finished match with a middle goal never sent opens on the Matches tab, its goals listed and none the winner", async () => {
  await tickReads(t, FULL_TIME, fullTimeRead(middleGoalUnsent));

  const { state, goals } = await matchesTab();
  expect(state).toBe("provisional");
  expect(goals.map(({ eventId }) => eventId)).toEqual(expect.arrayContaining([REBOUND.eventId]));
  expect(goals.some(({ winner, answer }) => winner || answer?.canWin === true)).toBe(false);
  await expectRefused((await asAdmin(t)).mutation(tickWinningGoal, REBOUND), matchStatEditRefusals.goalsShort);
});

test("S07.16, S07.18: with a goal moved before full time, a match a middle goal short is stored, the goal can be given back, and it locks 3 hours after", async () => {
  await tickReads(t, LEAGUE_LIVE_READ, liveRead());
  await moveTo(HULL_KEEPER);
  await elapse(t, 0);

  await tickReads(t, FULL_TIME, fullTimeRead(middleGoalUnsent));
  expect(await statusOfMatch(t)).toBe("provisional");
  expect(await winningGoals()).not.toContain(1);

  await (await asAdmin(t)).mutation(giveGoalBack, REBOUND);
  await elapse(t, 0);
  const scorer = await t.run(async (ctx) => (await ctx.db.query("playerMatchStats").collect()).find(({ playerCode }) => playerCode === HULL_SCORER)!.stats);
  expect(scorer.goals_scored).toBe(2);

  await clockRunsTo(t, GOALS_CLOSE - MINUTE_MS);
  expect(await statusOfMatch(t)).toBe("provisional");
  await clockRunsTo(t, GOALS_CLOSE + MINUTE_MS);
  expect(await statusOfMatch(t)).toBe("locked");
});

test("S07.20: a 2-2 whose last goal is never sent marks no winning goal, and nobody gets one when a goal is moved", async () => {
  await tickReads(t, FULL_TIME, fullTimeRead(lastGoalUnsent));
  expect((await matchesTab()).goals.some(({ winner, answer }) => winner || answer?.canWin === true)).toBe(false);

  await moveTo(HULL_KEEPER);
  await elapse(t, 0);
  expect(await winningGoals()).not.toContain(1);
});
