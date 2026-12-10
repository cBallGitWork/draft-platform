import { beforeEach, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { leagueDeadlines } from "../../../convex/gameweeks/leagueDeadlines";
import { noDeadlineToComeRefusal } from "../../../convex/gameweeks/setDeadline";
import { noKickoffRefusal, noSuchGameweek } from "../../../convex/gameweeks/usedGameweeks";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { adminCreatesLeague } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { fakeResend, signInDeployment } from "../../support/convex/signIn.harness";
import { expectRefused, type TestConvex } from "../../support/convex/test.harness";

// Test mode's panel on the server (spec/20 S20.24 to S20.26; #3081): only with the test-only
// setting, and the time the admin types is the default 15-minute deadline's (Craig, 10 Dec 2026).

const GAMEWEEK_14 = Date.parse("2026-12-05T15:00:00Z");
/** Gameweek 14's two matches, two hours apart, and one with no kickoff time yet in gameweek 15. */
const SENT = [
  { code: 141, gameweek: 14, homeClubCode: 1, awayClubCode: 2, kickoff: GAMEWEEK_14 },
  { code: 142, gameweek: 14, homeClubCode: 3, awayClubCode: 4, kickoff: GAMEWEEK_14 + 2 * HOUR_MS },
  { code: 151, gameweek: 15, homeClubCode: 1, awayClubCode: 3, kickoff: null },
  { code: 161, gameweek: 16, homeClubCode: 2, awayClubCode: 4, kickoff: GAMEWEEK_14 + 14 * DAY_MS },
];
/** The season these hold: gameweeks 1 to 16. */
const GAMEWEEKS = 16;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  t = await signInDeployment(GAMEWEEK_14 - DAY_MS);
  fakeResend();
  await t.mutation(internal.football.footballSync.upsertFixtures, { rows: SENT });
  leagueId = await adminCreatesLeague(t);
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
});

const setDeadline = async (gameweek: number, deadline: number) => (await asAdmin(t)).mutation(api.admin.testMode.setDeadline, { gameweek, deadline });
const kickoffs = () => t.run(async (ctx) => (await ctx.db.query("fixtures").collect()).map(({ code, kickoff }) => [code, kickoff]));
const deadlineOf14 = () => t.run(async (ctx) => (await leagueDeadlines(ctx, leagueId)).get(14));

test("S20.24: without the test-only setting the admin is refused and no kickoff moves", async () => {
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  const before = await kickoffs();
  expect(await (await asAdmin(t)).query(api.admin.testMode.isOn, {})).toBe(false);
  await expect(setDeadline(14, Date.now() + MINUTE_MS)).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
  expect(await kickoffs()).toEqual(before);
});

test("S20.25: with the test-only setting the admin is told test mode is on", async () => {
  expect(await (await asAdmin(t)).query(api.admin.testMode.isOn, {})).toBe(true);
});

test("S20.26: the time typed is the 15-minute deadline's, and the gameweek's kickoffs all move by the same amount", async () => {
  const at = Date.now() + MINUTE_MS;
  await setDeadline(14, at);

  expect(await kickoffs()).toEqual([
    [141, at + 15 * MINUTE_MS],
    [142, at + 15 * MINUTE_MS + 2 * HOUR_MS],
    [151, null],
    [161, SENT[3]!.kickoff],
  ]);
  expect(await deadlineOf14()).toBe(at);
});

test("S20.26: once the deadline set passes, the gameweek has begun and stays where it fell", async () => {
  const at = Date.now() + MINUTE_MS;
  await setDeadline(14, at);
  await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(2 * MINUTE_MS));

  const passed = await t.run((ctx) => ctx.db.query("passedDeadlines").collect());
  expect(passed.map(({ gameweek, deadline }) => ({ gameweek, deadline }))).toEqual([{ gameweek: 14, deadline: at }]);
  await setDeadline(14, at + DAY_MS);
  expect(await deadlineOf14()).toBe(at);
});

const nextDeadline = async () => (await asAdmin(t)).mutation(api.admin.testMode.nextDeadline, {});
const passedDeadlines = () => t.run(async (ctx) => (await ctx.db.query("passedDeadlines").collect()).map(({ gameweek, deadline }) => ({ gameweek, deadline })));

test("S20.26: next deadline brings the next gameweek to its deadline now, so it has begun and its lineups lock", async () => {
  const now = Date.now();
  expect(await nextDeadline()).toBe(14);

  expect(await deadlineOf14()).toBe(now);
  expect(await passedDeadlines()).toEqual([{ gameweek: 14, deadline: now }]);
  expect((await kickoffs())[0]).toEqual([141, now + 15 * MINUTE_MS]);
});

test("S20.26: next deadline passes over a gameweek with no kickoff time, and is refused once every one has begun", async () => {
  expect(await nextDeadline()).toBe(14);
  expect(await nextDeadline()).toBe(16);
  await expectRefused(nextDeadline(), noDeadlineToComeRefusal);
});

test("S20.24: without the test-only setting next deadline is refused and no kickoff moves", async () => {
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  const before = await kickoffs();
  await expect(nextDeadline()).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
  expect(await kickoffs()).toEqual(before);
});

test("S20.26: a gameweek the season doesn't have, or one with no kickoff time, is refused", async () => {
  await expectRefused(setDeadline(99, Date.now()), noSuchGameweek(99, GAMEWEEKS));
  await expectRefused(setDeadline(15, Date.now()), noKickoffRefusal(15, "when its first match kicks off"));
});
