import { beforeEach, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import { endFixtures, gameweekEnd } from "../../../convex/gameweeks/gameweekEnd";
import { leagueDeadlines } from "../../../convex/gameweeks/leagueDeadlines";
import { fixtureByCode } from "../../../convex/football/matches/fixtures";
import { DAY_MS, HOUR_MS } from "../../../convex/shared/time";
import { inWaiverLock, runInWaiverLock } from "../../../convex/waivers/waiverLock";
import { GAMEWEEK, holdHullAndEverton, LEAGUE_KICKOFF, scoresLeague, type ScoresLeague } from "../../support/convex/gameweekScores.harness";
import { holdMovedIn, scoreRead } from "../../support/convex/gameweekScoresMatch.harness";
import { HULL_EVERTON } from "../../support/convex/matchStats.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";

// When a gameweek is over: a match abandoned or postponed counts as never played (spec/05 S05.6,
// S05.4), so neither keeps the waiver lock on (spec/08 S08.14).

let league: ScoresLeague;
beforeEach(async () => {
  league = await scoresLeague();
  await holdHullAndEverton(league);
});

const end = () => league.t.run(async (ctx) => gameweekEnd(ctx, await endFixtures(ctx, league.leagueId), GAMEWEEK));
const waiversLocked = () => league.t.run(async (ctx) => inWaiverLock(ctx, league.leagueId, await leagueDeadlines(ctx, league.leagueId), Date.now()));

/** Whether a waiver run at `at`, made now, falls in the lock. */
const runLocked = (at: number) => league.t.run(async (ctx) => runInWaiverLock(ctx, league.leagueId, await leagueDeadlines(ctx, league.leagueId), Date.now(), at));

/** The match is live an hour in, then abandoned: the feed reads it as not started from then on. */
async function abandonedByTheFeed() {
  vi.setSystemTime(LEAGUE_KICKOFF + HOUR_MS);
  await scoreRead(league, "live", 60);
  vi.setSystemTime(LEAGUE_KICKOFF + 2 * HOUR_MS);
  await scoreRead(league, "upcoming", 0);
}

test("S05.6: a match marked abandoned is over, from when it was marked, so the waiver lock ends", async () => {
  await abandonedByTheFeed();
  expect(await waiversLocked()).toBe(true);

  const markedAt = Date.now();
  await (await asAdmin(league.t)).mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  vi.setSystemTime(LEAGUE_KICKOFF + DAY_MS);

  expect(await end()).toEqual({ underWay: false, endedAt: markedAt });
  expect(await waiversLocked()).toBe(false);
});

test("S05.46: taking the abandoned mark back puts the gameweek under way again", async () => {
  await abandonedByTheFeed();
  const admin = await asAdmin(league.t);
  await admin.mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  await admin.mutation(api.match.abandonedMatches.unmark, { fixtureCode: HULL_EVERTON });

  expect(await end()).toEqual({ underWay: true });
  expect(await waiversLocked()).toBe(true);
});

test("S05.7: an abandoned match's replay holds its gameweek open until it is over, the old mark still on it", async () => {
  await abandonedByTheFeed();
  await (await asAdmin(league.t)).mutation(api.match.abandonedMatches.mark, { fixtureCode: HULL_EVERTON });
  expect(await end()).toMatchObject({ underWay: false });

  const replayAt = LEAGUE_KICKOFF + 3 * DAY_MS;
  await league.t.run(async (ctx) => {
    const match = await fixtureByCode(ctx, HULL_EVERTON);
    await ctx.db.patch("fixtures", match!._id, { kickoff: replayAt });
  });
  expect(await end()).toEqual({ underWay: true });

  vi.setSystemTime(replayAt + HOUR_MS);
  await scoreRead(league, "live", 60);
  expect(await end()).toEqual({ underWay: true });

  vi.setSystemTime(replayAt + 2 * HOUR_MS);
  await scoreRead(league, "fullTime", 90);
  expect(await end()).toEqual({ underWay: false, endedAt: replayAt + 2 * HOUR_MS });
});

test("S05.4: a postponed match with no new date doesn't hold its gameweek open, and one with a date does", async () => {
  vi.setSystemTime(LEAGUE_KICKOFF + 2 * HOUR_MS);
  const fullTimeAt = Date.now();
  await scoreRead(league, "fullTime", 90);
  await holdMovedIn(league, null);
  expect(await end()).toEqual({ underWay: false, endedAt: fullTimeAt });

  await holdMovedIn(league, Date.now() + DAY_MS);
  expect(await end()).toEqual({ underWay: true });
});

test("S20.39: a gameweek whose match is first read long over is over with no moment known, so a waiver run made late for a time before that read isn't skipped", async () => {
  vi.setSystemTime(LEAGUE_KICKOFF + 5 * DAY_MS);
  await scoreRead(league, "fullTime", 90);

  expect(await end()).toEqual({ underWay: false, endedAt: null });
  expect(await waiversLocked()).toBe(false);
  expect(await runLocked(LEAGUE_KICKOFF + 2 * DAY_MS)).toBe(false);
});

test("S20.39: a match seen going to full time keeps that moment through every later read, so a waiver run before it is skipped and one after it isn't", async () => {
  vi.setSystemTime(LEAGUE_KICKOFF + HOUR_MS);
  await scoreRead(league, "live", 60);
  const fullTimeAt = LEAGUE_KICKOFF + 2 * HOUR_MS;
  vi.setSystemTime(fullTimeAt);
  await scoreRead(league, "fullTime", 90);
  vi.setSystemTime(LEAGUE_KICKOFF + DAY_MS);
  await scoreRead(league, "fullTime", 95);

  expect(await end()).toEqual({ underWay: false, endedAt: fullTimeAt });
  expect(await runLocked(fullTimeAt - HOUR_MS)).toBe(true);
  expect(await runLocked(fullTimeAt + HOUR_MS)).toBe(false);
});
