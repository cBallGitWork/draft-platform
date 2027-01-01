import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { refusals } from "../../../convex/shared/leagueAccess";
import { TEAM_NAME_MAX } from "../../../convex/leagues/leagueLimits";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import {
  ADMIN,
  actingAs,
  COMMISSIONER,
  CO_COMMISSIONER,
  addManager,
  addManagers,
  adminCreatesLeague,
  eventsIn,
  onTheList,
  teamsIn,
  type TestConvex,
  ANN,
  BOB,
  CAT,
  DAN,
  EVE,
  TEAM_1,
  TEAM_2,
  TEAM_3,
  freshLeague,
} from "../../support/convex/leagues.harness";
import { invitesPage } from "../../support/convex/joining.harness";
import { expectRefused } from "../../support/convex/test.harness";

// A league's teams, their names and their managers (#24 stories 4, 5 and 7; spec/13).

let t: TestConvex;
let leagueId: Id<"leagues">;
beforeEach(async () => {
  ({ t, leagueId } = await freshLeague());
});

const teamNames = async () => (await teamsIn(t, leagueId)).map(({ name, managerEmail }) => ({ name, managerEmail }));

describe("adding managers", () => {
  test("each one added makes a team, Team 1 onwards, and is filed for Mail", async () => {
    const [annsTeam] = await addManagers(t, leagueId, [ANN, BOB]);

    expect(await teamNames()).toEqual([
      { name: TEAM_1, managerEmail: ANN },
      { name: TEAM_2, managerEmail: BOB },
    ]);
    expect((await eventsIn(t, leagueId))[2]).toEqual({ by: ADMIN, kind: "managerAdded", email: ANN, teamId: annsTeam, teamName: TEAM_1 });
  });

  test('a new team starts as "Team N" (spec/13, Teams)', () => {
    // eslint-disable-next-line no-restricted-syntax -- the one place the name teamNumbered gives is pinned, so every other test can use it
    expect(teamNumbered(3)).toBe("Team 3");
  });

  test("an added manager is let sign in", async () => {
    await addManagers(t, leagueId, [ANN]);
    expect(await onTheList(t, ANN)).toBe(true);
  });

  test("the commissioner can run a team, joining like anyone", async () => {
    await addManagers(t, leagueId, [COMMISSIONER]);
    expect(await teamNames()).toEqual([{ name: TEAM_1, managerEmail: COMMISSIONER }]);
  });

  test("past the maximum, no team is made", async () => {
    await addManagers(t, leagueId, [ANN, BOB, CAT, DAN]);
    await expectRefused(addManagers(t, leagueId, [EVE]), refusals.full(4));
    expect(await teamNames()).toHaveLength(4);
  });

  test("one manager runs one team in a league", async () => {
    await addManagers(t, leagueId, [ANN]);
    await expectRefused(addManagers(t, leagueId, [ANN]), refusals.alreadyManager(ANN));
  });

  test("a new team skips a Team N that another team took as its name", async () => {
    const [annsTeam] = await addManagers(t, leagueId, [ANN]);
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: TEAM_2 });
    await addManagers(t, leagueId, [BOB]);
    expect((await teamNames()).map((team) => team.name)).toEqual([TEAM_2, TEAM_3]);
  });

  // "admin only (not commissioner or co-commissioner)" (Craig, 22 Oct 2026): they invite instead.
  test("only the admin adds a manager directly: not the commissioner, the co-commissioner or a manager", async () => {
    await addManagers(t, leagueId, [ANN]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    const before = await teamNames();
    for (const email of [COMMISSIONER, CO_COMMISSIONER, ANN]) {
      await expectRefused((await actingAs(t, email)).mutation(api.leagues.teams.addManager, { leagueId, email: BOB }), refusals.notAdmin);
    }
    expect(await teamNames()).toEqual(before);
  });
});

describe("renaming a team", () => {
  let annsTeam: Id<"teams">;
  beforeEach(async () => {
    [annsTeam] = await addManagers(t, leagueId, [ANN, BOB]);
  });

  test("its manager renames it, trimmed, and it's filed", async () => {
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "  Red Army  " });

    expect((await teamNames())[0].name).toBe("Red Army");
    expect((await eventsIn(t, leagueId)).at(-1)).toEqual({ by: ANN, kind: "teamRenamed", teamId: annsTeam, from: TEAM_1, to: "Red Army" });
  });

  test(`a name of ${TEAM_NAME_MAX} characters is kept, and one longer is refused`, async () => {
    const ann = await actingAs(t, ANN);
    await ann.mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "x".repeat(TEAM_NAME_MAX) });
    await expectRefused(ann.mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "x".repeat(TEAM_NAME_MAX + 1) }), refusals.teamNameTooLong);
    expect((await teamNames())[0].name).toBe("x".repeat(TEAM_NAME_MAX));
  });

  test(`S13.2: an emoji counts as one character as it looks, and "rovers " clashes with "Rovers"`, async () => {
    const ann = await actingAs(t, ANN);
    const flags = "\u{1F3F4}\u{E0067}\u{E0062}\u{E0065}\u{E006E}\u{E0067}\u{E007F}".repeat(TEAM_NAME_MAX);
    await ann.mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: flags });
    expect((await teamNames())[0].name).toBe(flags);

    await (await actingAs(t, BOB)).mutation(api.leagues.teamSettings.rename, { teamId: (await teamsIn(t, leagueId))[1]._id, name: "Rovers" });
    await expectRefused(ann.mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "rovers " }), refusals.teamNameTaken("rovers"));
  });

  test("its manager changes only its capitals, and it's filed", async () => {
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "TEAM 1" });

    expect((await teamNames())[0].name).toBe("TEAM 1");
    expect((await eventsIn(t, leagueId)).at(-1)).toEqual({ by: ANN, kind: "teamRenamed", teamId: annsTeam, from: TEAM_1, to: "TEAM 1" });
  });

  test("renaming it to the name it has, give or take spaces, files nothing", async () => {
    const before = await eventsIn(t, leagueId);
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: ` ${TEAM_1} ` });
    expect(await eventsIn(t, leagueId)).toEqual(before);
  });

  test("a name another team in the league has is refused, whatever its capitals", async () => {
    const ann = await actingAs(t, ANN);
    await expectRefused(ann.mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "team 2" }), refusals.teamNameTaken("team 2"));
  });

  test(`LG-074 S13.2: Bob and Cat both rename to "Rovers" at once: one is saved, the other refused as taken`, async () => {
    const [catsTeam] = await addManagers(t, leagueId, [CAT]);
    const bobsTeam = (await teamsIn(t, leagueId))[1]._id;
    const [bob, cat] = [await actingAs(t, BOB), await actingAs(t, CAT)];
    const results = await Promise.allSettled([
      bob.mutation(api.leagues.teamSettings.rename, { teamId: bobsTeam, name: "Rovers" }),
      cat.mutation(api.leagues.teamSettings.rename, { teamId: catsTeam, name: "Rovers" }),
    ]);

    expect(results.filter((result) => result.status === "fulfilled")).toHaveLength(1);
    const refused = results.find((result) => result.status === "rejected");
    expect(String(refused?.reason)).toContain(refusals.teamNameTaken("Rovers"));
    expect((await teamNames()).filter(({ name }) => name === "Rovers")).toHaveLength(1);
  });

  test("a name a team in another league has is fine", async () => {
    const otherLeague = await adminCreatesLeague(t, 2, "Other league");
    const [catsTeam] = await addManagers(t, otherLeague, [CAT]);
    await (await actingAs(t, CAT)).mutation(api.leagues.teamSettings.rename, { teamId: catsTeam, name: "Red Army" });

    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "Red Army" });
    expect((await teamNames())[0].name).toBe("Red Army");
  });

  test("a blank name is refused", async () => {
    await expectRefused((await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "   " }), refusals.blankName);
  });

  test("another manager, or the commissioner, can't rename it; the admin can", async () => {
    for (const email of [BOB, COMMISSIONER]) {
      await expectRefused((await actingAs(t, email)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "Mine" }), refusals.notManager);
    }
    await (await actingAs(t, ADMIN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "Admin's pick" });
    expect((await teamNames())[0].name).toBe("Admin's pick");
  });
});

describe("removing and leaving", () => {
  let annsTeam: Id<"teams">;
  beforeEach(async () => {
    [annsTeam] = await addManagers(t, leagueId, [ANN, BOB]);
    await (await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "Red Army" });
  });

  const annsLeagues = async () => (await (await actingAs(t, ANN)).query(api.signIn.account.signedInAs, {}))?.leagues;

  test.each([COMMISSIONER, ADMIN])("%s removes a manager: they lose the league at once, and the team stays with its name", async (remover) => {
    await (await actingAs(t, remover)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam });

    expect(await annsLeagues()).toEqual([]);
    expect((await teamNames())[0]).toEqual({ name: "Red Army", managerEmail: undefined });
    expect((await eventsIn(t, leagueId)).at(-1)).toEqual({
      by: remover,
      kind: "managerRemoved",
      email: ANN,
      teamId: annsTeam,
      teamName: "Red Army",
    });
    await expectRefused((await actingAs(t, ANN)).mutation(api.leagues.teamSettings.rename, { teamId: annsTeam, name: "Back" }), refusals.notManager);
  });

  test("a manager leaves: it works like a removal, and is filed", async () => {
    await (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId });

    expect(await annsLeagues()).toEqual([]);
    expect((await teamNames())[0]).toEqual({ name: "Red Army", managerEmail: undefined });
    expect((await eventsIn(t, leagueId)).at(-1)).toEqual({
      by: ANN,
      kind: "managerLeft",
      email: ANN,
      teamId: annsTeam,
      teamName: "Red Army",
    });
  });

  describe("a co-commissioner who runs a team loses that role too, at once (S13.14)", () => {
    const nameCoCommissioner = async (email: string) => (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email });
    beforeEach(() => nameCoCommissioner(ANN));

    test.each([
      ["removed", async () => (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam })],
      ["leaving", async () => (await actingAs(t, ANN)).mutation(api.leagues.teamLeaving.leave, { leagueId })],
    ])("%s: the league is gone for them, its invites page and settings too, until they're named again", async (_, goes) => {
      await goes();

      expect(await annsLeagues()).toEqual([]);
      expect(await invitesPage(t, leagueId, ANN)).toBeNull();
      await expectRefused((await actingAs(t, ANN)).mutation(api.leagues.leagues.setMaxTeams, { leagueId, maxTeams: 6 }), refusals.notRunner);

      await nameCoCommissioner(ANN);
      expect((await annsLeagues())?.map(({ roles }) => roles)).toEqual([["co-commissioner"]]);
    });

    test("another manager going leaves the co-commissioner as they were", async () => {
      await (await actingAs(t, BOB)).mutation(api.leagues.teamLeaving.leave, { leagueId });
      expect((await annsLeagues())?.map(({ roles }) => roles)).toEqual([["co-commissioner", "manager"]]);
    });
  });

  test("someone with no team in the league can't leave it", async () => {
    await expectRefused((await actingAs(t, CAT)).mutation(api.leagues.teamLeaving.leave, { leagueId }), refusals.runsNoTeam);
  });

  test("a manager can't remove another", async () => {
    await expectRefused((await actingAs(t, BOB)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam }), refusals.notRunner);
  });

  test("a vacated team counts toward the maximum, and can be handed to someone new", async () => {
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam });
    await addManagers(t, leagueId, [CAT, DAN]);
    await expectRefused(addManagers(t, leagueId, [EVE]), refusals.full(4));

    await addManager(t, leagueId, EVE, annsTeam);
    expect((await teamNames())[0]).toEqual({ name: "Red Army", managerEmail: EVE });
  });

  test("a removed manager can be added back", async () => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam });
    await addManager(t, leagueId, ANN, annsTeam);

    expect((await annsLeagues())?.map((league) => league.teamName)).toEqual(["Red Army"]);
  });

  test("a team in another league can't be handed on here", async () => {
    const otherLeague = await adminCreatesLeague(t, 2, "Other league");
    const [catsTeam] = await addManagers(t, otherLeague, [CAT]);
    await (await actingAs(t, CAT)).mutation(api.leagues.teamLeaving.leave, { leagueId: otherLeague });

    await expectRefused(addManager(t, leagueId, DAN, catsTeam), refusals.noTeam);
  });

  test("removing the manager of a vacated team is refused", async () => {
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam });
    await expectRefused(commissioner.mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam }), refusals.noManager);
  });

  test("a removal asked about one manager is refused once the team has another, who stays", async () => {
    const commissioner = await actingAs(t, COMMISSIONER);
    await commissioner.mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam, email: ANN });
    await addManager(t, leagueId, CAT, annsTeam);

    await expectRefused(commissioner.mutation(api.leagues.teamLeaving.removeManager, { leagueId, teamId: annsTeam, email: ANN }), refusals.otherManager);
    expect((await teamNames())[0]).toMatchObject({ managerEmail: CAT });
  });

  test("a team that has a manager can't be handed to another", async () => {
    await expectRefused(addManager(t, leagueId, CAT, annsTeam), refusals.notVacated);
  });
});
