import { beforeEach, describe, expect, test, vi } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { refusals } from "../../../convex/shared/leagueAccess";
import { botEmail, isTestManager } from "../../../convex/shared/testManagers";
import { TEST_SIGN_IN_LIFETIME_MS } from "../../../convex/signIn/testManager";
import { TEST_MANAGER_PROVIDER } from "../../../convex/signIn/testManagerProvider";
import { notATestManager } from "../../../convex/signIn/testManagerWords";
import { actingAs, addManagers, adminCreatesLeague, ANN, teamsIn } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { ADMIN, fakeResend, signInDeployment } from "../../support/convex/signIn.harness";
import { clockRunsTo, documentsReadBy, everyRow, expectRefused, type TestConvex } from "../../support/convex/test.harness";

// Signing in as a seeded bot (spec/20 S20.28; #3088): a token the admin asks for signs one browser
// in as the bot, once and within a minute. Every other try gets the same answer, no sign-in.

let t: TestConvex;
let bot: { teamId: Id<"teams">; email: string };
beforeEach(async () => {
  t = await signInDeployment();
  fakeResend();
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
  const { leagueId } = await (await asAdmin(t)).mutation(api.admin.testLeague.seed, {});
  const team = (await teamsIn(t, leagueId)).find(({ managerEmail }) => isTestManager(managerEmail))!;
  bot = { teamId: team._id, email: team.managerEmail! };
});

const tokenFor = async (teamId: Id<"teams">, email = ADMIN) => (await (await actingAs(t, email)).mutation(api.admin.testLeague.signInAs, { teamId })).token;
const signInWith = async (params: Record<string, unknown>) => (await t.action(api.auth.signIn, { provider: TEST_MANAGER_PROVIDER, params })).tokens ?? null;
const sessions = () => t.run((ctx) => ctx.db.query("authSessions").collect());
const tokensHeld = () => t.run((ctx) => ctx.db.query("testSignIns").collect());
const userIdOf = async (email: string) => (await t.run((ctx) => ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).unique()))!._id;
/** A token for `email`'s user, written straight in, as no admin could ask for one. */
const writtenFor = async (email: string) => {
  await actingAs(t, email);
  const userId = await userIdOf(email);
  await t.run((ctx) => ctx.db.insert("testSignIns", { userId, token: `for-${email}`, expiresAt: Date.now() + TEST_SIGN_IN_LIFETIME_MS }));
  return `for-${email}`;
};

describe("a token", () => {
  test("S20.28: signs a browser in as the bot, once", async () => {
    const token = await tokenFor(bot.teamId);

    expect(await signInWith({ token })).not.toBeNull();
    expect((await sessions()).map(({ userId }) => userId)).toEqual([await userIdOf(bot.email)]);
    expect(await signInWith({ token })).toBeNull();
    expect(await sessions()).toHaveLength(1);
  });

  test("S20.28: works for a minute, then is forgotten", async () => {
    const token = await tokenFor(bot.teamId);
    vi.setSystemTime(Date.now() + TEST_SIGN_IN_LIFETIME_MS);
    expect(await signInWith({ token })).toBeNull();

    await tokenFor(bot.teamId);
    expect(await tokensHeld()).toHaveLength(1);
    await clockRunsTo(t, Date.now() + TEST_SIGN_IN_LIFETIME_MS);
    expect(await tokensHeld()).toEqual([]);
  });

  test("S20.28: unknown, missing, or for a real manager or the admin gets the same nothing", async () => {
    for (const params of [{ token: "unknown" }, {}, { token: 7 }, { token: await writtenFor(ANN) }, { token: await writtenFor(ADMIN) }]) {
      expect(await signInWith(params), JSON.stringify(params)).toBeNull();
    }
    expect(await sessions()).toEqual([]);
  });

  test("S20.28: does nothing without the test-only setting, and nothing is read or written", async () => {
    const token = await tokenFor(bot.teamId);
    vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
    const before = await everyRow(t);

    expect(await signInWith({ token })).toBeNull();
    expect(await everyRow(t)).toEqual(before);
    const { documents } = await documentsReadBy(t, (ctx) => ctx.runMutation(internal.signIn.testManager.redeem, { token }));
    expect(documents).toBe(0);
  });
});

describe("asking for a token", () => {
  test("S20.28: only the admin may, and never without the test-only setting", async () => {
    await expectRefused(tokenFor(bot.teamId, ANN), refusals.notAdmin);
    await expectRefused(tokenFor(bot.teamId, bot.email), refusals.notAdmin);
    vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
    await expect(tokenFor(bot.teamId)).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
    expect(await tokensHeld()).toEqual([]);
  });

  test("S20.28: a real manager's team, his own, one with no manager and one gone get the same refusal", async () => {
    const leagueId = await adminCreatesLeague(t);
    const teams = await addManagers(t, leagueId, [ANN, ADMIN]);
    const vacated = await t.run((ctx) => ctx.db.insert("teams", { leagueId, number: 3, name: teamNumbered(3) }));
    const gone = await t.run(async (ctx) => {
      const id = await ctx.db.insert("teams", { leagueId, number: 4, name: teamNumbered(4) });
      await ctx.db.delete("teams", id);
      return id;
    });
    for (const teamId of [...teams, vacated, gone]) await expectRefused(tokenFor(teamId), notATestManager);
    expect(await tokensHeld()).toEqual([]);
  });
});

test("S20.28: only an address on a seeded league's own domain is a bot's, and none is without the test-only setting", () => {
  expect(isTestManager(botEmail("alex", "tag1"))).toBe(true);
  for (const email of [
    undefined,
    ANN,
    "alex@bots.e2e.example.com",
    "alex@tag1.evilbots.e2e.example.com",
    "alex@evil.com.tag1.bots.e2e.example.com",
    "alex@tag1.bots.e2e.example.com.evil.com",
    "alex@tag1.bots.e2eXexample.com",
    "tag1.bots.e2e.example.com",
  ])
    expect(isTestManager(email), email).toBe(false);
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  expect(isTestManager(botEmail("alex", "tag1"))).toBe(false);
});
