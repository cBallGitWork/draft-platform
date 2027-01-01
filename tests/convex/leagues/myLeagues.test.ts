import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import { LEAGUES_SHOWN } from "../../../convex/leagues/leagueLimits";
import { refusals } from "../../../convex/shared/leagueAccess";
import {
  ADMIN,
  accountOf as accountIn,
  actingAs,
  COMMISSIONER,
  CO_COMMISSIONER,
  LEAGUE_NAME,
  addManagers,
  adminCreatesLeague,
  leagueRow,
  teamsIn,
  TEST_LEAGUE_TEAMS,
  type TestConvex,
  ANN,
  BOB,
  CAT,
  DAN,
} from "../../support/convex/leagues.harness";
import { ask, fakeResend, linkCode, linkNotSentLine, openLink, signInDeployment } from "../../support/convex/signIn.harness";
import { expectRefused, silenceConsoleError, everyJobRuns } from "../../support/convex/test.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";

// "Your leagues" (spec/12): what signIn/account:signedInAs tells the screens of a person's leagues, and
// #24's Done line end to end.

let t: TestConvex;
beforeEach(async () => {
  t = await signInDeployment();
  fakeResend();
});

const accountOf = (email: string) => accountIn(t, email);

describe("a person's leagues", () => {
  test("S16.11 a plain manager is sent no address but his own; the commissioner is still told he runs it", async () => {
    const leagueId = await adminCreatesLeague(t);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: ANN });
    await addManagers(t, leagueId, [BOB, CAT]);

    const bobs = JSON.stringify(await accountOf(BOB));
    expect(bobs).toContain(BOB);
    for (const other of [COMMISSIONER, ANN, CAT, ADMIN]) expect(bobs).not.toContain(other);

    const commissioners = await accountOf(COMMISSIONER);
    expect(commissioners.email).toBe(COMMISSIONER);
    expect(commissioners.leagues).toMatchObject([{ leagueId, roles: ["commissioner"] }]);
    expect(JSON.stringify(commissioners)).not.toContain(BOB);
  });

  test("lists each league they have a part in, with their roles and team, and says they're in a league", async () => {
    const leagueId = await adminCreatesLeague(t);
    await addManagers(t, leagueId, [ANN, COMMISSIONER]);

    expect(await accountOf(ANN)).toMatchObject({
      inLeague: true,
      leagues: [{ leagueId, name: LEAGUE_NAME, roles: ["manager"], teamName: teamNumbered(1), teams: 2, maxTeams: 4 }],
    });
    expect((await accountOf(COMMISSIONER)).leagues).toMatchObject([{ roles: ["commissioner", "manager"], teamName: teamNumbered(2) }]);
  });

  test("a commissioner with no team, and a co-commissioner, are in the league", async () => {
    const leagueId = await adminCreatesLeague(t);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });

    expect(await accountOf(COMMISSIONER)).toMatchObject({ inLeague: true, leagues: [{ roles: ["commissioner"], teamName: null }] });
    expect(await accountOf(CO_COMMISSIONER)).toMatchObject({ inLeague: true, leagues: [{ roles: ["co-commissioner"] }] });
  });

  test("someone with no part in any league is in none", async () => {
    await adminCreatesLeague(t);
    expect(await accountOf(ANN)).toMatchObject({ inLeague: false, leagues: [] });
  });

  test("the admin sees every league, by name, with no part in them, and so is in none", async () => {
    await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Second");
    await adminCreatesLeague(t, 2, "First");

    const admin = await accountOf(ADMIN);
    expect(admin.inLeague).toBe(false);
    expect(admin.leagues.map(({ name, roles, unsentCommissionerLink }) => ({ name, roles, unsentCommissionerLink }))).toEqual([
      { name: "First", roles: [], unsentCommissionerLink: null },
      { name: "Second", roles: [], unsentCommissionerLink: null },
    ]);
  });

  test.each([
    ["its commissioner", COMMISSIONER, { names: true, runs: true }],
    ["its co-commissioner", CO_COMMISSIONER, { names: false, runs: true }],
    ["a manager", ANN, { names: false, runs: false }],
    ["the admin", ADMIN, { names: true, runs: true }],
  ])("%s is sent the powers the server judges changes by", async (_who, email, powers) => {
    const leagueId = await adminCreatesLeague(t);
    await addManagers(t, leagueId, [ANN]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });

    expect((await accountOf(email)).leagues).toMatchObject([{ leagueId, powers }]);
  });
});

describe("more leagues than the list shows (#144)", () => {
  /** `count` leagues in all: one made as the admin makes them, and copies of its row. */
  async function leaguesInAll(count: number) {
    const leagueId = await adminCreatesLeague(t);
    await t.run(async (ctx) => {
      const { _id, _creationTime, ...row } = (await ctx.db.get("leagues", leagueId))!;
      for (let copy = 1; copy < count; copy++) await ctx.db.insert("leagues", { ...row, name: `${row.name} ${copy}` });
    });
  }

  test.each([
    ["the admin, who sees every league", ADMIN],
    ["a commissioner of them all", COMMISSIONER],
  ])("%s is told the list stops short, and shows as many as it can", async (_, email) => {
    await leaguesInAll(LEAGUES_SHOWN + 1);
    const account = await accountOf(email);
    expect(account.leaguesCut).toBe(true);
    expect(account.leagues).toHaveLength(LEAGUES_SHOWN);
  });

  test("a list that holds them all says nothing of more", async () => {
    await leaguesInAll(LEAGUES_SHOWN);
    const account = await accountOf(ADMIN);
    expect(account.leaguesCut).toBeUndefined();
    expect(account.leagues).toHaveLength(LEAGUES_SHOWN);
  });
});

describe("a commissioner's sign-in link that didn't go", () => {
  beforeEach(() => fakeResend(500));

  test("is kept on the league for the admin, and only him, to see", async () => {
    const logged = silenceConsoleError();
    const leagueId = await adminCreatesLeague(t);
    expect(logged).toHaveBeenCalledWith(expect.stringContaining(linkNotSentLine(COMMISSIONER)));

    const [summary] = (await accountOf(ADMIN)).leagues;
    expect(summary).toMatchObject({ leagueId, unsentCommissionerLink: { email: COMMISSIONER, reply: "notSent" } });
    const [commissionersSummary] = (await accountOf(COMMISSIONER)).leagues;
    expect(commissionersSummary.unsentCommissionerLink).toBeNull();
  });

  test("no longer shows once the commissioner signs in some other way", async () => {
    const logged = silenceConsoleError();
    await adminCreatesLeague(t);
    expect(logged).toHaveBeenCalledWith(expect.stringContaining(linkNotSentLine(COMMISSIONER)));
    const sent = fakeResend();
    await ask(t, COMMISSIONER);
    await openLink(t, linkCode(sent[0]));

    const [summary] = (await accountOf(ADMIN)).leagues;
    expect(summary.unsentCommissionerLink).toBeNull();
  });

  test("isn't kept when it comes back after another commissioner was named", async () => {
    const logged = silenceConsoleError();
    const admin = await actingAs(t, ADMIN);
    const leagueId = await admin.mutation(api.leagues.leagues.create, { name: "L", maxTeams: 4, commissionerEmail: ANN });
    await admin.mutation(api.leagues.leagues.nameCommissioner, { leagueId, email: COMMISSIONER });
    await everyJobRuns(t);
    expect(logged).toHaveBeenCalledWith(expect.stringContaining(linkNotSentLine(ANN)));
    expect(logged).toHaveBeenCalledWith(expect.stringContaining(linkNotSentLine(COMMISSIONER)));
    // Ann's link, sent first, is the last to answer.
    await t.mutation(internal.leagues.leagues.recordCommissionerLink, { leagueId, email: ANN, reply: "notSent" });

    expect((await leagueRow(t, leagueId))?.commissionerLink).toEqual({ email: COMMISSIONER, reply: "notSent" });
  });
});

test("#24 Done: a league of four fills, renames, refuses a duplicate, keeps a left team, and a co-commissioner runs it", async () => {
  const admin = await actingAs(t, ADMIN);
  const leagueId = await admin.mutation(api.leagues.leagues.create, { name: "Mini beta", maxTeams: 4, commissionerEmail: COMMISSIONER });
  const commissioner = await actingAs(t, COMMISSIONER);
  await commissioner.mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: ANN });
  const co = await actingAs(t, ANN);

  const [annsTeam, bobsTeam] = await addManagers(t, leagueId, [ANN, BOB, CAT, DAN]);
  await co.mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "Red Army" });
  const bob = await actingAs(t, BOB);
  await expectRefused(bob.mutation(api.leagues.teamSettings.rename, { teamId: bobsTeam, name: "RED ARMY" }), refusals.teamNameTaken("RED ARMY"));
  await bob.mutation(api.leagues.teamLeaving.leave, { leagueId });
  await expectRefused(co.mutation(api.leagues.leagues.nameCommissioner, { leagueId, email: ANN }), refusals.notNamer);

  expect((await teamsIn(t, leagueId)).map(({ name, managerEmail }) => [name, managerEmail])).toEqual([
    ["Red Army", ANN],
    [teamNumbered(2), undefined],
    [teamNumbered(3), CAT],
    [teamNumbered(4), DAN],
  ]);
});
