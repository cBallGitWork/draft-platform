import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { deleteAccountRefusals } from "../../../convex/signIn/accountWords";
import {
  ANN,
  BOB,
  COMMISSIONER,
  LEAGUE_NAME,
  actingAs,
  addManagers,
  adminCreatesLeague,
  eventsIn,
  freshLeague,
  managersOf,
  noCommissionerLeague,
  onTheList,
  type TestConvex,
} from "../../support/convex/leagues.harness";
import { deletes } from "../../support/convex/leagueDeletion.harness";
import { everyJobRuns, expectRefused } from "../../support/convex/test.harness";

// Deleting an account (spec/25, Deleting the account): refused while he runs a league (S25.10),
// otherwise it works as leaving each of his leagues (S25.9), and his sign-in ends at once (S25.8).
// His offers cancelled and claims withdrawn are tested beside leaving's: tests/convex/trades/
// leavingClosesOffers.test.ts and tests/convex/waivers/waiverClaims.test.ts.

const SECOND_LEAGUE = "Sunday League";

const deleteAccount = async (t: TestConvex, email: string) => (await actingAs(t, email)).mutation(api.signIn.deleteAccount.deleteAccount, {});

/** The rows that let `email` sign in: his user, its sessions and his place on the allowed list. */
const signInRows = (t: TestConvex, email: string) =>
  t.run(async (ctx) => {
    const user = await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).unique();
    const sessions = user === null ? [] : await ctx.db.query("authSessions").withIndex("userId", (q) => q.eq("userId", user._id)).collect();
    return { user: user !== null, sessions: sessions.length };
  });

describe("deleting an account", () => {
  let t: TestConvex;
  let leagueId: Id<"leagues">;
  beforeEach(async () => {
    ({ t, leagueId } = await freshLeague({ managers: [ANN, BOB] }));
  });

  test("is refused for a commissioner, naming every league he runs (S25.10)", async () => {
    await adminCreatesLeague(t, 4, SECOND_LEAGUE);

    await expectRefused(deleteAccount(t, COMMISSIONER), deleteAccountRefusals.stillRunning({ handOn: [LEAGUE_NAME, SECOND_LEAGUE] }));
    expect(await signInRows(t, COMMISSIONER)).toEqual({ user: true, sessions: 0 });
  });

  test("is refused for a co-commissioner, naming his league, and changes nothing (S25.10)", async () => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: ANN });

    await expectRefused(deleteAccount(t, ANN), deleteAccountRefusals.stillRunning({ stepDown: [LEAGUE_NAME] }));
    expect((await managersOf(t, leagueId))[0].managerEmail).toBe(ANN);
  });

  test("is refused for a commissioner of one and co-commissioner of another, naming both once (S25.10)", async () => {
    const other = await adminCreatesLeague(t, 4, SECOND_LEAGUE);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId: other, email: ANN });
    await t.run((ctx) => ctx.db.patch("leagues", leagueId, { commissionerEmail: ANN }));

    await expectRefused(deleteAccount(t, ANN), deleteAccountRefusals.stillRunning({ handOn: [LEAGUE_NAME], stepDown: [SECOND_LEAGUE] }));
  });

  test("takes a manager in two leagues off both teams, each left to the auto team and filed as leaving (S25.9)", async () => {
    const otherLeague = await adminCreatesLeague(t, 4, SECOND_LEAGUE);
    const [annsOtherTeam] = await addManagers(t, otherLeague, [ANN]);
    const annsTeam = (await managersOf(t, leagueId))[0];

    await deleteAccount(t, ANN);

    expect(await managersOf(t, leagueId)).toEqual([{ name: annsTeam.name, managerEmail: undefined }, expect.objectContaining({ managerEmail: BOB })]);
    expect((await managersOf(t, otherLeague))[0].managerEmail).toBeUndefined();
    expect((await eventsIn(t, otherLeague)).at(-1)).toEqual({ by: ANN, kind: "managerLeft", email: ANN, teamId: annsOtherTeam, teamName: expect.any(String) });
    expect((await eventsIn(t, leagueId)).at(-1)).toMatchObject({ by: ANN, kind: "managerLeft", email: ANN });
  });

  test("takes a manager off his team in a league being deleted too", async () => {
    await deletes(t, COMMISSIONER, leagueId);
    await deleteAccount(t, ANN);
    expect((await managersOf(t, leagueId))[0].managerEmail).toBeUndefined();
  });

  test("ends his sign-in at once: his user, his sessions and his place on the allowed list go (S25.8)", async () => {
    const ann = await actingAs(t, ANN);
    await t.run(async (ctx) => {
      const user = (await ctx.db.query("users").withIndex("email", (q) => q.eq("email", ANN)).unique())!;
      await ctx.db.insert("authSessions", { userId: user._id, expirationTime: Date.now() + 60_000 });
    });

    await ann.mutation(api.signIn.deleteAccount.deleteAccount, {});

    expect(await signInRows(t, ANN)).toEqual({ user: false, sessions: 0 });
    expect(await onTheList(t, ANN)).toBe(false);
    expect(await ann.query(api.signIn.account.signedInAs, {})).toBeNull();
  });

  test("works however many refresh tokens a long sign-in holds, and every one goes (S25.8)", async () => {
    const ann = await actingAs(t, ANN);
    const sessionId = await t.run(async (ctx) => {
      const user = (await ctx.db.query("users").withIndex("email", (q) => q.eq("email", ANN)).unique())!;
      const sessionId = await ctx.db.insert("authSessions", { userId: user._id, expirationTime: Date.now() + 60_000 });
      for (let i = 0; i < 450; i++) await ctx.db.insert("authRefreshTokens", { sessionId, expirationTime: Date.now() + 60_000 });
      return sessionId;
    });

    await ann.mutation(api.signIn.deleteAccount.deleteAccount, {});

    expect(await signInRows(t, ANN)).toEqual({ user: false, sessions: 0 });
    expect(await ann.query(api.signIn.account.signedInAs, {})).toBeNull();
    await everyJobRuns(t);
    const tokensLeft = await t.run(async (ctx) => (await ctx.db.query("authRefreshTokens").withIndex("sessionId", (q) => q.eq("sessionId", sessionId)).collect()).length);
    expect(tokensLeft).toBe(0);
  });

  test("clears the failed sign-ins counted against him and his sessions' verifiers, and nobody else's (S25.8)", async () => {
    const ann = await actingAs(t, ANN);
    await actingAs(t, BOB);
    await t.run(async (ctx) => {
      for (const email of [ANN, BOB]) {
        const user = (await ctx.db.query("users").withIndex("email", (q) => q.eq("email", email)).unique())!;
        const sessionId = await ctx.db.insert("authSessions", { userId: user._id, expirationTime: Date.now() + 60_000 });
        await ctx.db.insert("authVerifiers", { sessionId, signature: email });
        const accountId = await ctx.db.insert("authAccounts", { userId: user._id, provider: "test-account", providerAccountId: email });
        for (const identifier of [email, accountId]) await ctx.db.insert("authRateLimits", { identifier, attemptsLeft: 3, lastAttemptTime: Date.now() });
      }
    });

    await ann.mutation(api.signIn.deleteAccount.deleteAccount, {});

    const left = await t.run(async (ctx) => ({
      verifiers: (await ctx.db.query("authVerifiers").collect()).map(({ signature }) => signature),
      limits: (await ctx.db.query("authRateLimits").collect()).map(({ identifier }) => identifier),
      bobsAccounts: (await ctx.db.query("authAccounts").collect()).filter(({ providerAccountId }) => providerAccountId === BOB).map(({ _id }) => _id as string),
    }));
    expect(left.verifiers).toEqual([BOB]);
    expect(left.limits).toEqual([BOB, ...left.bobsAccounts.slice(-1)]);
  });
});

test("is refused for the manager setting up a league with no commissioner, naming it (S25.10, S01.1)", async () => {
  const { t, leagueId } = await noCommissionerLeague();
  const setUpBy = (await t.run((ctx) => ctx.db.get("leagues", leagueId)))!.setUpBy!;

  await expectRefused(deleteAccount(t, setUpBy), deleteAccountRefusals.stillRunning({ handOn: [LEAGUE_NAME] }));
});
