import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { CLEARED_TABLES } from "../../../convex/e2e/resetDraft";
import { leagueDeadlines } from "../../../convex/gameweeks/leagueDeadlines";
import { noDeadlineToComeRefusal } from "../../../convex/gameweeks/setDeadline";
import { tablesKeyedToLeague } from "../../../convex/leagues/leagueDeletion";
import { draftSteps, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { aRowInEveryTable, leagueWithPeople, rowsKeyedTo } from "../../support/convex/leagueDeletion.harness";
import { addManagers, ANN, BOB, filledByHand, teamsIn } from "../../support/convex/leagues.harness";
import { giveDeadlineRule } from "../../support/convex/leagueRules.harness";
import { noKickoffRefusal, noSuchGameweek } from "../../../convex/gameweeks/usedGameweeks";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { DAY_MS, HOUR_MS, MINUTE_MS } from "../../../convex/shared/time";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { adminCreatesLeague } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { fakeResend, signInDeployment } from "../../support/convex/signIn.harness";
import { expectRefused, type TestConvex } from "../../support/convex/test.harness";

// Test mode's panel on the server (spec/20 S20.24 to S20.26; #3081): only with the test-only
// setting, and the time the admin types is the default 15-minute deadline's (Craig, 10 Dec 2026).

const GAMEWEEK_14 = Date.parse("2026-12-05T15:00:00Z");
/** Gameweek 14's two matches, two hours apart, and one with no kickoff time yet in gameweek 15. */
const SENT = [
  { fixtureId: 141, gameweek: 14, homeClubId: 1, awayClubId: 2, kickoff: GAMEWEEK_14 },
  { fixtureId: 142, gameweek: 14, homeClubId: 3, awayClubId: 4, kickoff: GAMEWEEK_14 + 2 * HOUR_MS },
  { fixtureId: 151, gameweek: 15, homeClubId: 1, awayClubId: 3, kickoff: null },
  { fixtureId: 161, gameweek: 16, homeClubId: 2, awayClubId: 4, kickoff: GAMEWEEK_14 + 14 * DAY_MS },
];
/** The season these hold: gameweeks 1 to 16. */
const GAMEWEEKS = 16;

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  t = await signInDeployment(GAMEWEEK_14 - DAY_MS);
  fakeResend();
  await t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: SENT });
  leagueId = await adminCreatesLeague(t);
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
});

const setDeadline = async (gameweek: number, deadline: number) => (await asAdmin(t)).mutation(api.admin.testMode.setDeadline, { gameweek, deadline });
const kickoffs = () => t.run(async (ctx) => (await ctx.db.query("fixtures").collect()).map(({ fixtureId, kickoff }) => [fixtureId, kickoff]));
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

test("S20.26: next deadline begins the gameweek in a league just made whose own deadline is earlier than the default's", async () => {
  await giveDeadlineRule(t, leagueId, 90);
  await addManagers(t, leagueId, [ANN, BOB]);
  await filledByHand(t, leagueId);
  vi.advanceTimersByTime(MINUTE_MS);
  const now = Date.now();
  expect(await nextDeadline()).toBe(14);

  // 90 minutes before a kick-off 15 minutes away would fall before the league was made.
  expect(await passedDeadlines()).toEqual([{ gameweek: 14, deadline: now }]);
  const [played] = await t.run((ctx) => ctx.db.query("playedFixtures").collect());
  expect(played).toMatchObject({ gameweek: 14, fixtures: [expect.anything()] });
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

describe("resetting a league to before its draft", () => {
  const resetLeague = async (id = leagueId) => (await asAdmin(t)).mutation(api.admin.testMode.resetLeague, { leagueId: id });
  const { read, start, pickAndWait, pass, setSquadSize } = draftSteps(() => ({ t, leagueId }));

  /** The league the file's own setup made, which a reset leaves alone. */
  let firstLeague: Id<"leagues">;
  beforeEach(async () => {
    firstLeague = leagueId;
    leagueId = await leagueWithPeople(t);
  });

  test("S20.26: squads, picks, lineups and results go; managers, settings and what was sent stay", async () => {
    await aRowInEveryTable(t, leagueId);
    const teamsBefore = await teamsIn(t, leagueId);
    const before = await rowsKeyedTo(t, leagueId);
    await resetLeague();

    const cleared: readonly string[] = CLEARED_TABLES;
    const expected = Object.fromEntries(tablesKeyedToLeague.map((table) => [table, cleared.includes(table) ? 0 : before[table]]));
    expect(await rowsKeyedTo(t, leagueId)).toEqual(expected);
    expect(await teamsIn(t, leagueId)).toEqual(teamsBefore);
  });

  test("S20.26: a drafted league's draft room opens fresh, and its draft runs again", async () => {
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      await insertPlayers(ctx, [midfielder(101), midfielder(102)]);
    });
    await setSquadSize(2);
    await start();
    await pickAndWait(ANN, 101);
    await resetLeague();
    await pass(DAY_MS);

    expect(await t.run((ctx) => ctx.db.query("draftPicks").collect())).toEqual([]);
    expect(await read()).toMatchObject({ status: "waiting" });
    await start();
    await pickAndWait(ANN, 101);
    expect(await t.run(async (ctx) => (await ctx.db.query("squadPlayers").collect()).map(({ playerId }) => playerId))).toEqual([101]);
  });

  test("S20.26: the deadlines, fixture swaps and checks a finished draft leaves go; each manager's last league and the scoring start stay (#3243)", async () => {
    await aRowInEveryTable(t, leagueId);
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { scoringStart: 14 }));
    await resetLeague();

    expect(await rowsKeyedTo(t, leagueId)).toMatchObject({ passedDeadlines: 0, keptDeadlines: 0, fixtureEdits: 0, leagueChecks: 0, lastLeagues: 1 });
    expect((await t.run((ctx) => ctx.db.get("leagues", leagueId)))?.scoringStart).toBe(14);
  });

  test("S20.26: drafted, played on, reset and drafted again, the gameweek opens again and its deadline letters come (#3243)", async () => {
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL]);
      await insertPlayers(ctx, [midfielder(101), midfielder(102)]);
    });
    await setSquadSize(1);
    const draftsAndGetsLetters = async () => {
      await start();
      await pickAndWait(ANN, 101);
      await pickAndWait(BOB, 102);
      expect(await read()).toMatchObject({ status: "over" });
      await t.mutation(internal.mail.deadlineLetter.fileLeague, { leagueId });
    };
    const annsLetters = () =>
      t.run(async (ctx) => (await ctx.db.query("letters").collect()).filter(({ to, deadline }) => to === ANN && deadline?.gameweek === 14).length);

    await draftsAndGetsLetters();
    expect(await annsLetters()).toBe(1);
    await nextDeadline();
    // The feed's next sync puts the kickoffs back where they really are.
    await t.mutation(internal.football.matches.footballRows.upsertFixtures, { competition: PREMIER_LEAGUE, rows: SENT });
    expect(await deadlineOf14()).toBeLessThan(Date.now() + 1);

    await resetLeague();
    expect(await deadlineOf14()).toBe(GAMEWEEK_14 - 15 * MINUTE_MS);
    await draftsAndGetsLetters();
    expect(await annsLetters()).toBe(2);
  });

  test("S20.26: the admin picks from every league but one being deleted", async () => {
    const deleted = await leagueWithPeople(t, "Going");
    await (await asAdmin(t)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId: deleted });
    const { leagues, more } = await (await asAdmin(t)).query(api.admin.testMode.leagues, {});
    expect(leagues.map(({ leagueId: id }) => id).sort()).toEqual([firstLeague, leagueId].sort());
    expect(more).toBe(false);
  });

  test("S20.24: without the test-only setting the reset is refused and nothing goes", async () => {
    await aRowInEveryTable(t, leagueId);
    const before = await rowsKeyedTo(t, leagueId);
    vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
    await expect(resetLeague()).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
    expect(await rowsKeyedTo(t, leagueId)).toEqual(before);
  });
});
