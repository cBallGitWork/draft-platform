import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { TEST_LEAGUE_BOTS } from "../../../convex/e2e/testLeagueLimits";
import { ROWS_PER_RUN } from "../../../convex/leagues/leagueDeletion";
import { LEAGUES_SHOWN, USUAL_TEAMS } from "../../../convex/leagues/leagueLimits";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { refusals } from "../../../convex/shared/leagueAccess";
import { isTestManager } from "../../../convex/shared/testManagers";
import { draftSteps, midfielder } from "../../support/convex/draft.harness";
import { ARSENAL, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { accountOf, actingAs, adminCreatesLeague, addManagers, leagueRow, teamsIn, ANN } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { ADMIN, fakeResend, sentToday, signInDeployment, type SentEmail } from "../../support/convex/signIn.harness";
import { everyJobRuns, everyRow, expectRefused, SLOW_TEST, type TestConvex } from "../../support/convex/test.harness";

// Test mode's test league (spec/20 S20.27; #3087): one button makes seven bots and the admin's own
// team, the bots on auto-pick and the auto team, and a reset leaves them ready to draft again.

/** One player for each team and a few over, the last ranked first. */
const PLAYERS = Array.from({ length: 12 }, (_, index) => 101 + index);
const SEEDED_AT = Date.parse("2026-12-23T17:05:00Z");

let t: TestConvex;
let sent: SentEmail[];
beforeEach(async () => {
  t = await signInDeployment(SEEDED_AT, true);
  sent = fakeResend();
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
});

const seed = async (email = ADMIN) => (await actingAs(t, email)).mutation(api.admin.testLeague.seed, {});
const bots = async () => (await asAdmin(t)).query(api.admin.testLeague.bots, {});
const resetLeague = async (leagueId: Id<"leagues">) => (await asAdmin(t)).mutation(api.admin.testMode.resetLeague, { leagueId });
const draftRows = () => t.run((ctx) => ctx.db.query("drafts").collect());
/** The teams on auto-pick by choice, which counts no timeout. */
const onAutoPick = async () => (await draftRows()).flatMap(({ timeouts }) => timeouts ?? []).filter(({ autoPick, count }) => autoPick === "chosen" && count === 0).map(({ teamId }) => teamId);
const botTeams = async (leagueId: Id<"leagues">) => (await teamsIn(t, leagueId)).filter(({ managerEmail }) => managerEmail !== ADMIN);

describe("seeding a test league", () => {
  test("S20.27: it holds seven bots and the admin's own team, with him as commissioner", async () => {
    const { leagueId, name } = await seed();

    expect(name).toBe("Test league 23 Dec, 5.05pm");
    expect(await leagueRow(t, leagueId)).toMatchObject({ name, commissionerEmail: ADMIN, maxTeams: USUAL_TEAMS });
    const managers = (await teamsIn(t, leagueId)).map(({ managerEmail }) => managerEmail);
    expect(managers).toHaveLength(USUAL_TEAMS);
    expect(managers.filter((email) => email === ADMIN)).toHaveLength(1);
    expect(managers.filter(isTestManager)).toHaveLength(7);
  });

  test("S20.27: every bot is on auto-pick and the auto team, and the admin is on neither", async () => {
    const { leagueId } = await seed();
    const teams = await botTeams(leagueId);

    expect(await onAutoPick()).toEqual(teams.map(({ _id }) => _id));
    expect(teams.map(({ autoTeam }) => autoTeam)).toEqual(teams.map(({ managerEmail }) => ({ by: managerEmail })));
    expect((await teamsIn(t, leagueId)).find(({ managerEmail }) => managerEmail === ADMIN)?.autoTeam).toBeUndefined();
  });

  test("S20.27: it emails nobody", async () => {
    await seed();
    await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(0));

    expect(sent).toEqual([]);
    expect(await sentToday(t)).toBe(0);
  });

  test("S20.27: a second seed makes another league, its bots its own", async () => {
    const [first, second] = [await seed(), await seed()];
    const emails = [...(await botTeams(first.leagueId)), ...(await botTeams(second.leagueId))].map(({ managerEmail }) => managerEmail);

    expect(new Set(emails).size).toBe(2 * TEST_LEAGUE_BOTS);
  });

  test("S20.27: leagues seeded in the same minute are numbered, so each has a name of its own", async () => {
    // The longest a day and time get: "Sept", and an hour of two figures.
    vi.setSystemTime(Date.parse("2027-09-23T11:05:50Z"));
    expect([(await seed()).name, (await seed()).name, (await seed()).name]).toEqual(["Test league 23 Sept, 12.05pm", "Test league 23 Sept, 12.05pm 2", "Test league 23 Sept, 12.05pm 3"]);

    vi.setSystemTime(Date.parse("2027-09-23T11:06:00Z"));
    expect((await seed()).name).toBe("Test league 23 Sept, 12.06pm");
  });

  test("S20.27: only the admin may seed, and never without the test-only setting", async () => {
    await expectRefused(seed(ANN), refusals.notAdmin);
    vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
    await accountOf(t, ADMIN);
    const before = await everyRow(t);
    await expect(seed()).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
    expect(await everyRow(t)).toEqual(before);
  });
});

test("S20.27: once its draft starts, the bots pick at once from the rankings, and it waits on the admin", async () => {
  const { leagueId } = await seed();
  const { start, pass, setSquadSize } = draftSteps(() => ({ t, leagueId }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL]);
    await insertPlayers(ctx, PLAYERS.map((code) => midfielder(code)));
    await ctx.db.insert("draftRanking", { players: PLAYERS.map((code, index) => ({ playerId: code, rank: PLAYERS.length - index })), uploadedAt: SEEDED_AT });
  });
  await setSquadSize(1);
  await start(ADMIN);
  await pass(0);

  const order = (await draftRows())[0]!.started!.teamIds;
  const adminsTeam = (await teamsIn(t, leagueId)).find(({ managerEmail }) => managerEmail === ADMIN)!;
  const adminsTurn = order.indexOf(adminsTeam._id);
  const picks = await t.run((ctx) => ctx.db.query("draftPicks").collect());
  expect(picks.map(({ playerId, at }) => [playerId, at])).toEqual(PLAYERS.toReversed().slice(0, adminsTurn).map((code) => [code, SEEDED_AT]));
  expect((await draftRows())[0]!.clock).toMatchObject({ pick: adminsTurn + 1, startsAt: SEEDED_AT });
}, SLOW_TEST.timeout);

describe("the bots the admin picks from", () => {
  test("S20.28: each test league's bots, by name, and no real manager or league without a bot", async () => {
    const real = await adminCreatesLeague(t);
    await addManagers(t, real, [ANN]);
    const { leagueId, name } = await seed();

    const { leagues, more } = await bots();
    expect(more).toBe(false);
    const [league, ...others] = leagues;
    expect(others).toEqual([]);
    expect(league).toMatchObject({ leagueId, leagueName: name });
    expect(league!.bots.map(({ teamId }) => teamId)).toEqual((await botTeams(leagueId)).map(({ _id }) => _id));
    expect(league!.bots[0]).toMatchObject({ managerName: "alex" });
    expect(new Set(league!.bots.map(({ managerName }) => managerName)).size).toBe(TEST_LEAGUE_BOTS);
  });

  test("S20.28: a league being deleted isn't offered", async () => {
    const { leagueId } = await seed();
    await (await asAdmin(t)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId });

    expect(await bots()).toEqual({ leagues: [], more: false });
  });

  test("S20.28: it says when there are more leagues than it read", async () => {
    await adminCreatesLeague(t);
    await t.run(async (ctx) => {
      const { _id, _creationTime, ...row } = (await ctx.db.query("leagues").first())!;
      for (let copy = 1; copy <= LEAGUES_SHOWN; copy += 1) await ctx.db.insert("leagues", { ...row, name: `League ${copy}` });
    });

    expect(await bots()).toEqual({ leagues: [], more: true });
  });
});

describe("resetting a league", () => {
  test("S20.27: its bots are on auto-pick again once the last batch has gone", async () => {
    const { leagueId } = await seed();
    const teams = await botTeams(leagueId);
    // More rows than one run deletes, so the reset takes a second.
    await t.run(async (ctx) => {
      for (let pick = 1; pick <= ROWS_PER_RUN + 1; pick += 1) await ctx.db.insert("draftPicks", { leagueId, pick, teamId: teams[0]!._id, playerId: pick, at: SEEDED_AT, positions: ["CM"] });
    });
    await resetLeague(leagueId);
    expect(await draftRows()).toEqual([]);
    await t.finishAllScheduledFunctions(() => vi.advanceTimersByTime(0));

    expect(await t.run((ctx) => ctx.db.query("draftPicks").collect())).toEqual([]);
    expect(await onAutoPick()).toEqual(teams.map(({ _id }) => _id));
    expect((await botTeams(leagueId)).every(({ autoTeam }) => autoTeam !== undefined)).toBe(true);
  });

  test("S20.27: a league with no bots gets no draft row", async () => {
    const leagueId = await adminCreatesLeague(t);
    await addManagers(t, leagueId, [ANN]);
    await resetLeague(leagueId);
    await everyJobRuns(t);

    expect(await draftRows()).toEqual([]);
  });
});

test("S20.27: the bots' reset hands nothing on without the test-only setting", async () => {
  const { leagueId } = await seed();
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  await expect(t.mutation(internal.e2e.resetDraft.carryOn, { leagueId })).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
});
