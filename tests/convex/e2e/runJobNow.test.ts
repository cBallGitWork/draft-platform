import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { nextDeadline } from "../../../convex/gameweeks/deadline";
import { leagueDeadlines } from "../../../convex/gameweeks/leagueDeadlines";
import { nextOpenGameweek } from "../../../convex/gameweeks/saveGameweek";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { DAY_MS, MINUTE_MS, WEEK_MS } from "../../../convex/shared/time";
import { latestRunAt } from "../../../convex/waivers/waiverTimes";
import { actingAs, ANN, BOB, CAT, TEAM_1, TEAM_2 } from "../../support/convex/leagues.harness";
import { pendingJobs } from "../../support/convex/test.harness";
import { ANNS_FIRST_DROP, SAKA, tradeLeague, type TradeLeague } from "../../support/convex/trades.harness";
import { NEXT } from "../../support/convex/waivers.harness";

// "Run this timed job now" (spec/20, S20.17; #2288): an e2e run's server has its timed jobs off, so
// a test runs one through the job's own entry point, as at a time past the one it wants passed,
// while the server's clock stays where it is.

let w: TradeLeague;
/** When the league's next deadline, gameweek NEXT's, falls. */
let deadline: number;

beforeEach(async () => {
  w = await tradeLeague();
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
  deadline = await w.t.run(async (ctx) => nextDeadline(await leagueDeadlines(ctx, w.leagueId), Date.now())!.at);
});

const runJobNow = (job: "deadlines" | "waivers" | "offers", now?: number) =>
  w.t.mutation(internal.e2e.runJobNow.runJobNow, { job, leagueId: w.leagueId, now });
/** The gameweeks whose deadlines the league has recorded as passed. */
const passedGameweeks = () =>
  w.t.run(async (ctx) => (await ctx.db.query("passedDeadlines").collect()).filter(({ leagueId }) => leagueId === w.leagueId).map(({ gameweek }) => gameweek));

test("S20.17: without the test-only setting, running a job refuses and records nothing", async () => {
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  const before = await passedGameweeks();
  await expect(runJobNow("deadlines", deadline)).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
  expect(await passedGameweeks()).toEqual(before);
});

test("S20.17: the deadlines job records a deadline passed as at the time given, the clock where it was", async () => {
  await runJobNow("deadlines");
  expect(await passedGameweeks()).not.toContain(NEXT);

  await runJobNow("deadlines", deadline);
  expect(await passedGameweeks()).toContain(NEXT);
  expect(Date.now()).toBeLessThan(deadline);
});

test("S20.17: passing the next deadline now records it at the server's clock and moves saves to the gameweek after, the kickoffs where they were", async () => {
  const before = await w.t.run(async (ctx) => (await ctx.db.query("fixtures").collect()).map(({ kickoff }) => kickoff));
  const begun = await w.t.mutation(internal.e2e.runJobNow.passNextDeadline, { leagueId: w.leagueId });
  expect(begun).toBe(NEXT);
  expect(await passedGameweeks()).toContain(NEXT);
  expect(Date.now()).toBeLessThan(deadline);
  expect(await w.t.run(async (ctx) => nextOpenGameweek(ctx, w.leagueId, Date.now()))).toBe(NEXT + 1);
  expect(await w.t.run(async (ctx) => (await ctx.db.query("fixtures").collect()).map(({ kickoff }) => kickoff))).toEqual(before);
  expect(await pendingJobs(w.t, internal.lineup.autoTeam.atDeadline)).toContainEqual(expect.objectContaining({ args: [{ leagueId: w.leagueId, gameweek: NEXT }] }));
});

test("S20.17: the offers job closes an offer unanswered at the deadline, as at a time past it", async () => {
  await w.offer(ANN, w.bobsTeam, [ANNS_FIRST_DROP], [SAKA]);
  await runJobNow("offers");
  expect(await w.offers()).toHaveLength(1);

  await runJobNow("offers", deadline + MINUTE_MS);
  expect(await w.offers()).toEqual([]);
});

test("S20.17: the waivers job starts the league's run, as at a time past its run time", async () => {
  for (const gameweek of [NEXT, NEXT + 1]) await w.matchIs(gameweek, "fullTime");
  const runTime = latestRunAt(FIRST_RULES.waivers.runs, Date.now() + WEEK_MS)!;
  await runJobNow("waivers");
  expect(await pendingJobs(w.t, internal.waivers.waiverRunRetries.runWithRetries)).toEqual([]);

  await runJobNow("waivers", runTime + 2 * MINUTE_MS);
  const [running] = await pendingJobs(w.t, internal.waivers.waiverRunRetries.runWithRetries);
  expect(running.args[0]).toMatchObject({ leagueId: w.leagueId, at: runTime });
  await w.t.action(internal.waivers.waiverRunRetries.runWithRetries, running.args[0] as { leagueId: Id<"leagues">; at: number; backFrom: number | null });
  expect(await w.t.run(async (ctx) => (await ctx.db.query("waiverOrders").unique())?.ranAt)).toBe(runTime);
});

test("S20.17 S16.14: filing the deadline letters files each manager's as a day before the next deadline, the clock where it was", async () => {
  const deadlineLetters = async () => (await (await actingAs(w.t, BOB)).query(api.mail.mail.letters, { leagueId: w.leagueId })).filter(({ kind }) => kind === "deadline");
  expect(await deadlineLetters()).toEqual([]);

  await w.t.mutation(internal.e2e.runJobNow.fileDeadlineLetters, { leagueId: w.leagueId });
  const [letter] = await deadlineLetters();
  expect(letter.subject).toMatch(new RegExp(`^GW${NEXT} locks `));
  expect(letter.needsYou).toBe(true);
  expect(Date.now()).toBeLessThan(deadline - DAY_MS);
});

test("S20.17 S08.42: ending the league's reviews makes a trade nobody stopped, as its timer would, and cancels the timer", async () => {
  const offerId = await w.annTradesForSaka();
  expect(await pendingJobs(w.t, internal.trades.tradeReview.finish)).toHaveLength(1);

  await w.t.mutation(internal.e2e.runJobNow.endTradeReviews, { leagueId: w.leagueId });
  expect((await w.offers()).map(({ _id }) => _id)).not.toContain(offerId);
  expect(await w.squadCodes(w.annsTeam)).toContain(SAKA);
  expect(await pendingJobs(w.t, internal.trades.tradeReview.finish)).toEqual([]);
});

test("S20.17 S08.4: ending the league's reviews stops a trade most voted against, and nobody moves", async () => {
  await w.tradesAre({ review: "vote", deadline: null });
  const offerId = await w.annTradesForSaka();
  await w.against(CAT, offerId);

  await w.t.mutation(internal.e2e.runJobNow.endTradeReviews, { leagueId: w.leagueId });
  expect(await w.squadCodes(w.bobsTeam)).toContain(SAKA);
  expect(await w.squadCodes(w.annsTeam)).not.toContain(SAKA);
  expect(await w.subjectsTo(ANN)).toContain(`The trade between ${TEAM_1} and ${TEAM_2} was stopped`);
});
