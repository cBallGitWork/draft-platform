import { beforeEach, expect, test, vi } from "vitest";
import { internal } from "../../../convex/_generated/api";
import { MOST_ACCOUNTS, sparkEmail } from "../../../convex/e2e/spark";
import { E2E_FUNCTIONS_SETTING } from "../../../convex/outbound/deploymentSettings";
import { teamsOf } from "../../../convex/shared/leagueAccess";
import { HOUR_MS } from "../../../convex/shared/time";
import { signInDeployment } from "../../support/convex/signIn.harness";
import type { TestConvex } from "../../support/convex/test.harness";

// A Spark run's throwaway accounts (Forge's bug hunt, forge#93): made by Forge's Cortana at a run's
// start and cleared at its end, behind the test-only setting like every e2e function (S20.17).

const RUN = "spark-202612081200-ab12";
let t: TestConvex;

beforeEach(async () => {
  vi.useFakeTimers();
  t = await signInDeployment();
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "on");
});

const make = (count = 2, runId = RUN) => t.mutation(internal.e2e.spark.makeAccounts, { runId, count });
const clear = (runId = RUN) => t.mutation(internal.e2e.spark.clearAccounts, { runId });
const runRows = () => t.run(async (ctx) => ({
  users: await ctx.db.query("users").collect(),
  leagues: await ctx.db.query("leagues").collect(),
  allowed: await ctx.db.query("allowedEmails").collect(),
}));

test("S20.17: without the test-only setting, neither makes nor clears anything", async () => {
  vi.stubEnv(E2E_FUNCTIONS_SETTING, "");
  await expect(make()).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
  await expect(clear()).rejects.toThrow(`${E2E_FUNCTIONS_SETTING} isn't set`);
  expect((await runRows()).users).toEqual([]);
});

test("a run's accounts share one league: A its commissioner, each other managing a team by invite", async () => {
  const accounts = await make(3);
  expect(accounts.map((account) => account.email)).toEqual([0, 1, 2].map((i) => sparkEmail(RUN, i)));
  expect(accounts[0].email).toBe(`${RUN}-a@e2e.example.com`);
  const [{ leagueId }] = accounts;
  const { league, teams } = await t.run(async (ctx) => ({ league: await ctx.db.get("leagues", leagueId), teams: await teamsOf(ctx, leagueId) }));
  expect(league?.commissionerEmail).toBe(accounts[0].email);
  expect(accounts.map((account) => account.role)).toEqual(["commissioner", "manages team 1", "manages team 2"]);
  expect(teams.map((team) => team.managerEmail)).toEqual([accounts[1].email, accounts[2].email]);
  expect(accounts.map((account) => account.teamId)).toEqual([undefined, teams[0]._id, teams[1]._id]);
});

test("no account is sent a sign-in link: each has opened one already", async () => {
  await make();
  const { users } = await runRows();
  expect(users.every((user) => user.emailVerificationTime !== undefined)).toBe(true);
  const scheduled = await t.run((ctx) => ctx.db.system.query("_scheduled_functions").collect());
  expect(scheduled.map((job) => job.name)).not.toContain("leagues/leagues:sendCommissionerLink");
});

test("a small run still gets a league of the fewest teams", async () => {
  const [only] = await make(1);
  const league = await t.run((ctx) => ctx.db.get("leagues", only.leagueId));
  expect(league?.maxTeams).toBe(2);
});

test("a run id Cortana wouldn't give, or a count out of range, is refused", async () => {
  await expect(make(2, "josh-1")).rejects.toThrow("isn't a Spark run id");
  await expect(make(0)).rejects.toThrow(`1 to ${MOST_ACCOUNTS} accounts`);
  await expect(make(MOST_ACCOUNTS + 1)).rejects.toThrow(`1 to ${MOST_ACCOUNTS} accounts`);
  await expect(clear("spark-oops")).rejects.toThrow("isn't a Spark run id");
});

test("clearing removes the run's people at once and deletes its league, telling no one; others stay", async () => {
  const other = "spark-202612081300-cd34";
  await make(2);
  await make(2, other);
  expect(await clear()).toEqual({ left: [] });
  await t.finishAllScheduledFunctions(vi.runAllTimers);
  const { users, leagues, allowed } = await runRows();
  expect(users.map((user) => user.email)).toEqual([sparkEmail(other, 0), sparkEmail(other, 1)]);
  expect(leagues.map((league) => league.commissionerEmail)).toEqual([sparkEmail(other, 0)]);
  expect(allowed.map((row) => row.email).filter((email) => email.startsWith(RUN))).toEqual([]);
  const notices = await t.run((ctx) => ctx.db.query("emailSends").collect());
  expect(notices).toEqual([]);
});

test("clearing leaves none of a person's sessions, accounts, refresh tokens or codes behind", async () => {
  const [{ userId, email }] = await make();
  const inAnHour = Date.now() + HOUR_MS;
  await t.run(async (ctx) => {
    const sessionId = await ctx.db.insert("authSessions", { userId, expirationTime: inAnHour });
    await ctx.db.insert("authRefreshTokens", { sessionId, expirationTime: inAnHour });
    const accountId = await ctx.db.insert("authAccounts", { userId, provider: "resend", providerAccountId: email });
    await ctx.db.insert("authVerificationCodes", { accountId, provider: "resend", code: "a-code", expirationTime: inAnHour });
  });
  await clear();
  const left = await t.run(async (ctx) => [
    ...(await ctx.db.query("authSessions").collect()),
    ...(await ctx.db.query("authRefreshTokens").collect()),
    ...(await ctx.db.query("authAccounts").collect()),
    ...(await ctx.db.query("authVerificationCodes").collect()),
  ]);
  expect(left).toEqual([]);
});

test("clearing twice is harmless", async () => {
  await make();
  await clear();
  expect(await clear()).toEqual({ left: [] });
});
