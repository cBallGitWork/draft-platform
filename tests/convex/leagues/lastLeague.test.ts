import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { switchableLeagues } from "../../../convex/leagues/lastLeague";
import { LEAGUES_SHOWN } from "../../../convex/leagues/leagueLimits";
import { refusals } from "../../../convex/shared/leagueAccess";
import { ADMIN, accountOf, actingAs, CO_COMMISSIONER, COMMISSIONER, addManagers, adminCreatesLeague, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB } from "../../support/convex/leagues.harness";
import { fakeResend, signInDeployment, type SentEmail } from "../../support/convex/signIn.harness";
import { invite, openLastLinkTo } from "../../support/convex/joining.harness";
import { expectRefused } from "../../support/convex/test.harness";

// The league switcher (#76, spec/13, Several leagues): which league signIn/account:signedInAs says the
// app is in, and switching to another.

let t: TestConvex;
let sent: SentEmail[];
beforeEach(async () => {
  t = await signInDeployment();
  sent = fakeResend();
});

const currentLeagueOf = async (email: string) => (await accountOf(t, email)).currentLeagueId;
const switchTo = async (email: string, leagueId: Id<"leagues">) =>
  (await actingAs(t, email)).mutation(api.leagues.lastLeague.switchTo, { leagueId });

/** Two leagues, "First" and "Second", both run by COMMISSIONER, with Ann managing a team in each. */
async function annInTwoLeagues() {
  const second = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Second");
  const first = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "First");
  await addManagers(t, first, [ANN]);
  const [annsSecondTeam] = await addManagers(t, second, [ANN]);
  return { first, second, annsSecondTeam };
}

test("S01.1: whoever sets up a league with no commissioner, with no team, is in it from his first sign-in, as running it", async () => {
  const leagueId = await (await actingAs(t, ADMIN)).mutation(api.leagues.leagues.create, { name: "Sunday League", maxTeams: 4, commissionerEmail: BOB, noCommissioner: true });
  const account = await accountOf(t, BOB);
  expect(account.currentLeagueId).toBe(leagueId);
  expect(account.inLeague).toBe(true);
  expect(account.leagues.find((league) => league.leagueId === leagueId)?.roles).toEqual(["setting-up"]);
});

/** Ann in "Rovers League" alone, never having switched, and "Albion League", which sorts first, without her. */
async function annInRoversOnly() {
  const rovers = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Rovers League");
  const albion = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Albion League");
  const [annsRoversTeam] = await addManagers(t, rovers, [ANN]);
  expect(await currentLeagueOf(ANN)).toBe(rovers);
  return { rovers, albion, annsRoversTeam };
}

test("#4349 spec/13 Several leagues: a manager added to a second league stays in the one they used, whatever its name", async () => {
  const { rovers, albion } = await annInRoversOnly();
  await addManagers(t, albion, [ANN]);
  expect(await currentLeagueOf(ANN)).toBe(rovers);
});

test("S13.20: a manager removed from the league they switched to, then added to a third, stays in the one the app moved them to", async () => {
  const { rovers, albion, annsRoversTeam } = await annInRoversOnly();
  const wanderers = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Wanderers League");
  await addManagers(t, wanderers, [ANN]);
  await switchTo(ANN, rovers);
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId: rovers, teamId: annsRoversTeam });
  expect(await currentLeagueOf(ANN)).toBe(wanderers);

  await addManagers(t, albion, [ANN]);
  expect(await currentLeagueOf(ANN)).toBe(wanderers);
});

test("S13.20: a manager put back in a league they were removed from stays in the one they have played in since", async () => {
  const { rovers, albion, annsRoversTeam } = await annInRoversOnly();
  await addManagers(t, albion, [ANN]);
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId: rovers, teamId: annsRoversTeam });
  expect(await currentLeagueOf(ANN)).toBe(albion);

  await addManagers(t, rovers, [ANN]);
  expect(await currentLeagueOf(ANN)).toBe(albion);
});

test("#4349 spec/13 Several leagues: a manager named commissioner of a second league stays in the one they used", async () => {
  const { rovers, albion } = await annInRoversOnly();
  await (await actingAs(t, ADMIN)).mutation(api.leagues.leagues.nameCommissioner, { leagueId: albion, email: ANN });
  expect(await currentLeagueOf(ANN)).toBe(rovers);
});

test("#4349 spec/13 Several leagues: a manager named co-commissioner of a second league stays in the one they used", async () => {
  const { rovers, albion } = await annInRoversOnly();
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId: albion, email: ANN });
  expect(await currentLeagueOf(ANN)).toBe(rovers);
});

test("#4349 S01.11 spec/13 Several leagues: a manager handed the running of a second league with no commissioner stays in the one they used", async () => {
  const { rovers } = await annInRoversOnly();
  const sunday = await (await actingAs(t, ADMIN)).mutation(api.leagues.leagues.create, { name: "Albion Sunday League", maxTeams: 4, commissionerEmail: BOB, noCommissioner: true });
  await (await actingAs(t, BOB)).mutation(api.leagues.leagues.handOnSetUp, { leagueId: sunday, email: ANN });
  expect((await accountOf(t, ANN)).leagues.find((league) => league.leagueId === sunday)?.roles).toEqual(["setting-up"]);
  expect(await currentLeagueOf(ANN)).toBe(rovers);
});

test("S13.20: a manager who takes up an invite to another league is in that league next, not the one they used last", async () => {
  const { rovers, albion } = await annInRoversOnly();
  await switchTo(ANN, rovers);

  await invite(t, albion, ANN);
  await openLastLinkTo(t, sent, ANN);

  expect(await currentLeagueOf(ANN)).toBe(albion);
});

test("S13.21: a manager signing in with invites to two leagues is in the league of the newest, whatever its name", async () => {
  const { rovers, albion } = await annInRoversOnly();
  const wanderers = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Wanderers League");
  await switchTo(ANN, rovers);

  await invite(t, wanderers, ANN);
  await invite(t, albion, ANN);
  await openLastLinkTo(t, sent, ANN);

  expect(await currentLeagueOf(ANN)).toBe(albion);
  expect((await accountOf(t, ANN)).leagues.filter((league) => league.roles.length > 0).map((league) => league.leagueId)).toContain(wanderers);
});

test("#76 Done: a manager who switches leagues opens the one they switched to on their next sign-in, on another device", async () => {
  const { second } = await annInTwoLeagues();
  await switchTo(ANN, second);

  const user = await t.run((ctx) =>
    ctx.db
      .query("users")
      .withIndex("email", (q) => q.eq("email", ANN))
      .unique(),
  );
  const otherDevice = t.withIdentity({ subject: `${user!._id}|other-device-session` });
  expect((await otherDevice.query(api.signIn.account.signedInAs, {}))!.currentLeagueId).toBe(second);
});

test("switching back and forth keeps the last one, and each person keeps their own", async () => {
  const { first, second } = await annInTwoLeagues();
  await addManagers(t, second, [BOB]);
  await addManagers(t, first, [BOB]);
  await switchTo(ANN, second);
  await switchTo(ANN, first);
  await switchTo(BOB, second);

  expect(await currentLeagueOf(ANN)).toBe(first);
  expect(await currentLeagueOf(BOB)).toBe(second);
});

test("a commissioner with no team switches between the leagues they run", async () => {
  const { first, second } = await annInTwoLeagues();
  expect(await currentLeagueOf(COMMISSIONER)).toBe(second);

  await switchTo(COMMISSIONER, first);
  expect(await currentLeagueOf(COMMISSIONER)).toBe(first);
});

test("a co-commissioner with no team in a league they help run switches into it", async () => {
  const { first, second } = await annInTwoLeagues();
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId: second, email: CO_COMMISSIONER });
  await addManagers(t, first, [CO_COMMISSIONER]);
  expect(await currentLeagueOf(CO_COMMISSIONER)).toBe(second);

  await switchTo(CO_COMMISSIONER, first);
  expect(await currentLeagueOf(CO_COMMISSIONER)).toBe(first);
});

test("switching to a league they have no part in is refused, and they stay where they were", async () => {
  const { second } = await annInTwoLeagues();
  const strangers = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Strangers");
  await switchTo(ANN, second);

  await expectRefused(switchTo(ANN, strangers), refusals.notInLeague);
  expect(await currentLeagueOf(ANN)).toBe(second);
});

test("a manager removed from the league they used last is in another of theirs, then in none", async () => {
  const { first, second, annsSecondTeam } = await annInTwoLeagues();
  await switchTo(ANN, second);
  const commissioner = await actingAs(t, COMMISSIONER);
  await commissioner.mutation(api.leagues.teamLeaving.removeManager, { leagueId: second, teamId: annsSecondTeam });
  expect(await currentLeagueOf(ANN)).toBe(first);

  await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId: first });
  expect(await currentLeagueOf(ANN)).toBeNull();
});

test("S01.2 the admin, removed as a manager from the league he used last, stays in it, as its last resort", async () => {
  const { first, second } = await annInTwoLeagues();
  const [adminsTeam] = await addManagers(t, second, [ADMIN]);
  await addManagers(t, first, [ADMIN]);
  await switchTo(ADMIN, second);
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId: second, teamId: adminsTeam });

  expect(await currentLeagueOf(ADMIN)).toBe(second);
});

test("the admin, with no part in any league, is in none, though he sees them all", async () => {
  await annInTwoLeagues();
  expect(await currentLeagueOf(ADMIN)).toBeNull();
});

test("S01.2 the admin switches into a league he has no part in, so he reaches its draft room, and it opens next time", async () => {
  const { second } = await annInTwoLeagues();
  await switchTo(ADMIN, second);

  expect(await currentLeagueOf(ADMIN)).toBe(second);
  expect((await accountOf(t, ADMIN)).switchableLeagueIds).toContain(second);
  expect(await (await actingAs(t, ADMIN)).query(api.draft.draftBoard.inMenu, { leagueId: second })).toBe(true);
});

test("a league being deleted is never the one the app is in, nor one to switch to, for whoever deleted it either", async () => {
  const { first, second } = await annInTwoLeagues();
  await switchTo(COMMISSIONER, first);
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId: first });

  expect(await currentLeagueOf(COMMISSIONER)).toBe(second);
  expect(await currentLeagueOf(ANN)).toBe(second);
  await expectRefused(switchTo(COMMISSIONER, first), refusals.beingDeleted);
});

test("a manager can't switch into a league someone else is deleting, and isn't told it is going", async () => {
  const { first, second } = await annInTwoLeagues();
  await switchTo(ANN, second);
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId: first });

  await expectRefused(switchTo(ANN, first), refusals.notInLeague);
  expect(await currentLeagueOf(ANN)).toBe(second);
});

test("the admin with a team in a league someone else is deleting is told it is being deleted", async () => {
  const { first } = await annInTwoLeagues();
  await addManagers(t, first, [ADMIN]);
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId: first });

  await expectRefused(switchTo(ADMIN, first), refusals.beingDeleted);
});

test("S01.2 the admin with no part in a league being deleted, which he sees, is told it is being deleted", async () => {
  const { first } = await annInTwoLeagues();
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId: first });

  expect((await accountOf(t, ADMIN)).leagues.map((league) => league.leagueId)).toContain(first);
  await expectRefused(switchTo(ADMIN, first), refusals.beingDeleted);
});

test("switching to a league that doesn't exist is refused as one they have no part in", async () => {
  const { second } = await annInTwoLeagues();
  const gone = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Gone");
  await t.run((ctx) => ctx.db.delete("leagues", gone));
  await switchTo(ANN, second);

  await expectRefused(switchTo(ANN, gone), refusals.notInLeague);
  await expectRefused(switchTo(ADMIN, gone), refusals.notInLeague);
  expect(await currentLeagueOf(ANN)).toBe(second);
});

test("#207: the switcher's list is the server's, by the one rule that picks the league the app is in", async () => {
  const { first, second } = await annInTwoLeagues();
  const third = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Third");
  await addManagers(t, second, [ADMIN]);
  await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagueDeletion.deleteLeague, { leagueId: first });

  // Who, the leagues they see, those they can switch between and the one the app is in: never one
  // being deleted, but one the admin only oversees (S01.2, S13.13), and the first they have a part in.
  const cases: [email: string, sees: Id<"leagues">[], switchable: Id<"leagues">[], current: Id<"leagues">][] = [
    [ANN, [second], [second], second],
    [COMMISSIONER, [first, second, third], [second, third], second],
    [ADMIN, [first, second, third], [second, third], second],
  ];
  for (const [email, sees, switchable, current] of cases) {
    const account = await accountOf(t, email);
    expect(account.leagues.map((league) => league.leagueId)).toEqual(sees);
    expect(account.switchableLeagueIds).toEqual(switchable);
    expect(account.switchableLeagueIds).toEqual(switchableLeagues(account.leagues).map((league) => league.leagueId));
    expect(account.currentLeagueId).toBe(current);
  }
});

test("#488: only a league the switcher lists is one to switch to, so one past the end of its list is refused", async () => {
  // LEAGUES_SHOWN + 1 leagues the commissioner runs: the list keeps the first LEAGUES_SHOWN made.
  const made = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "League 0");
  const pastTheEnd = await t.run(async (ctx) => {
    const { _id, _creationTime, ...row } = (await ctx.db.get("leagues", made))!;
    let last = made;
    for (let copy = 1; copy <= LEAGUES_SHOWN; copy++) last = await ctx.db.insert("leagues", { ...row, name: `League ${copy}` });
    return last;
  });
  const { leaguesCut, switchableLeagueIds, currentLeagueId } = await accountOf(t, COMMISSIONER);
  expect(leaguesCut).toBe(true);
  expect(switchableLeagueIds).toHaveLength(LEAGUES_SHOWN);
  expect(switchableLeagueIds).not.toContain(pastTheEnd);

  await expectRefused(switchTo(COMMISSIONER, pastTheEnd), refusals.notInLeague);
  expect(await currentLeagueOf(COMMISSIONER)).toBe(currentLeagueId);
  const lastListed = switchableLeagueIds.at(-1)!;
  await switchTo(COMMISSIONER, lastListed);
  expect(await currentLeagueOf(COMMISSIONER)).toBe(lastListed);
});
