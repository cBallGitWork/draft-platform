import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { refusals } from "../../../convex/shared/leagueAccess";
import { MOST_IN_SQUAD } from "../../../convex/leagues/leagueLimits";
import { NO_AREA_MINIMUMS, rulesWith } from "../../support/convex/leagueRules.harness";
import { ADMIN, COMMISSIONER, CO_COMMISSIONER, actingAs, addManager, addManagers, adminCreatesLeague, eventsIn, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB, CAT, DAN, TEAM_2, freshLeague } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, GONE, UNHELD, insertClubs, insertDroppedPlayer, insertSetPositions } from "../../support/convex/footballRows.harness";
import { squadRefusals } from "../../../convex/squads/squads";
import { squadCodes as joinOrder } from "../../../convex/squads/squadPlace";
import { CURRENT_CLUBS_MOST } from "../../../convex/football/clubs/players";
import { expectRefused } from "../../support/convex/test.harness";
import { SAKA, squadMoves } from "../../support/convex/lineupSquad.harness";
import { startingName } from "../../../convex/mail/letterWords";
import { teamNumbered } from "../../../convex/leagues/teams";

// Assigning players (#31, spec/15 Assigning players): the commissioners and the admin put any
// player on any team, move him, or release him; one team per player in a league; each files a
// letter; the league's squad limits warn but don't block.

const CLUBS = [
  ARSENAL,
  CHELSEA,
  { code: 14, name: "Liverpool", shortName: "LIV" },
];
/** Sixty players, numbered from 1001, spread over the three clubs. */
const PLAYER_CODES = Array.from({ length: 60 }, (_, i) => 1001 + i);

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB, CAT, DAN] }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, CLUBS);
    for (const [i, code] of PLAYER_CODES.entries()) {
      const name = code === SAKA ? "Saka" : `Player ${code}`;
      await ctx.db.insert("players", { code, name, fullName: code === SAKA ? "Bukayo Saka" : name, clubCode: CLUBS[i % 3].code });
    }
    await insertDroppedPlayer(ctx, GONE, Date.now());
  });
});

const as = async (email: string) => {
  const person = await actingAs(t, email);
  return {
    ...(await squadMoves(t, leagueId, email)),
    squads: () => person.query(api.squads.squads.squads, { leagueId }),
    find: (text: string) => person.query(api.squads.squads.findPlayers, { leagueId, text }),
  };
};
type Commissioner = Awaited<ReturnType<typeof as>>;
const squadCodes = async () => (await (await as(COMMISSIONER)).squads()).map((team) => team.players.map((player) => player.code));
const lastEvent = async () => (await eventsIn(t, leagueId)).at(-1);

/** Gives the league these squad limits, written straight into its rules. */
const setSquadRules = async (squad: typeof FIRST_RULES.squad) => {
  await t.run(async (ctx) => {
    const row = await ctx.db
      .query("leagueRules")
      .withIndex("by_leagueId_and_fromGameweek", (q) => q.eq("leagueId", leagueId))
      .first();
    await ctx.db.patch("leagueRules", row!._id, { rules: rulesWith({ squad }) });
  });
};

test("#31 Done: four teams of 15 can be filled, and each squad says it's over the league's 14", async () => {
  await setSquadRules({ size: { minimum: 11, maximum: 14 }, minimumByArea: null, maxPerClub: null });
  const commissioner = await as(COMMISSIONER);
  for (const [i, code] of PLAYER_CODES.entries()) await commissioner.assign(code, teams[i % 4]);

  const squads = await commissioner.squads();
  expect(squads.map((team) => team.players.length)).toEqual([15, 15, 15, 15]);
  for (const team of squads) expect(team.warnings).toContainEqual({ kind: "overMaximum", players: 15, maximum: 14 });
});

test("each squad names its manager and its auto team, and whether its manager switched it on (spec/09)", async () => {
  await (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: teams[0], on: true });
  await (await actingAs(t, COMMISSIONER)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: teams[1], on: true });
  await (await actingAs(t, CAT)).mutation(api.leagues.teams.leave, { leagueId });
  const squads = await (await as(COMMISSIONER)).squads();
  expect(squads.map(({ managerEmail, autoTeam }) => [managerEmail, autoTeam])).toEqual([
    [ANN, { on: true, endsAfter: null, byManager: true }],
    [BOB, { on: true, endsAfter: null, byManager: false }],
    [null, { on: true, endsAfter: null, byManager: false }],
    [DAN, { on: false, endsAfter: null, byManager: false }],
  ]);
});

test("each squad gives its manager's display name, to anyone in the league, and the most players the rules let it hold (S25.12)", async () => {
  await setSquadRules({ size: { minimum: 11, maximum: 14 }, minimumByArea: null, maxPerClub: null });
  await (await actingAs(t, ANN)).mutation(api.signIn.displayName.change, { name: "Annie" });
  await (await actingAs(t, CAT)).mutation(api.leagues.teams.leave, { leagueId });
  const squads = await (await as(BOB)).squads();
  expect(squads.map(({ managerName, squadMaximum }) => [managerName, squadMaximum])).toEqual([
    ["Annie", 14],
    [startingName(BOB), 14],
    [null, 14],
    [startingName(DAN), 14],
  ]);
});

test("a manager is never sent another manager's email, only those who run the league are", async () => {
  const squads = await (await as(ANN)).squads();
  expect(squads.map(({ managerEmail }) => managerEmail)).toEqual([null, null, null, null]);
});

describe("a player is on one team in a league at most", () => {
  test("assigning one already on a team is refused, saying where he is", async () => {
    const commissioner = await as(COMMISSIONER);
    await commissioner.assign(SAKA, teams[0]);
    await expectRefused(commissioner.assign(SAKA, teams[1]), squadRefusals.alreadyOwned("Saka", teamNumbered(1)));
    expect(await squadCodes()).toEqual([[SAKA], [], [], []]);
  });

  test("moving him takes him off his old team", async () => {
    const commissioner = await as(COMMISSIONER);
    await commissioner.assign(SAKA, teams[0]);
    await commissioner.move(SAKA, teams[2]);
    expect(await squadCodes()).toEqual([[], [], [SAKA], []]);
  });

  test("moved, he joins his new team last, never in his old row's place (#2037)", async () => {
    const commissioner = await as(COMMISSIONER);
    for (const [code, team] of [[1002, 0], [SAKA, 1], [1003, 0]]) await commissioner.assign(code, teams[team]);
    await commissioner.move(SAKA, teams[0]);
    expect(await t.run((ctx) => joinOrder(ctx, teams[0]))).toEqual([1002, 1003, SAKA]);
  });

  test("released, he is a free agent, and can be assigned again", async () => {
    const commissioner = await as(COMMISSIONER);
    await commissioner.assign(SAKA, teams[0]);
    await commissioner.release(SAKA);
    expect(await squadCodes()).toEqual([[], [], [], []]);
    await commissioner.assign(SAKA, teams[3]);
    expect(await squadCodes()).toEqual([[], [], [], [SAKA]]);
  });

  test("another league can have him too", async () => {
    const other = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Another league");
    const [othersTeam] = await addManagers(t, other, [ANN]);
    await (await as(COMMISSIONER)).assign(SAKA, teams[0]);
    await (await actingAs(t, COMMISSIONER)).mutation(api.squads.squads.assign, { leagueId: other, playerCode: SAKA, teamId: othersTeam });
    expect(await squadCodes()).toEqual([[SAKA], [], [], []]);
  });
});

describe("each change files one letter to the league", () => {
  test.each([
    ["assigning", async () => {}, (c: Commissioner) => c.assign(SAKA, teams[0]), { kind: "playerAssigned", teamName: teamNumbered(1) }],
    ["moving", (c: Commissioner) => c.assign(SAKA, teams[0]), (c: Commissioner) => c.move(SAKA, teams[1]), { kind: "playerMoved", fromTeamName: teamNumbered(1), teamName: teamNumbered(2) }],
    ["releasing", (c: Commissioner) => c.assign(SAKA, teams[0]), (c: Commissioner) => c.release(SAKA), { kind: "playerReleased", teamName: teamNumbered(1) }],
  ])("%s", async (_what, setUp, change, event) => {
    const commissioner = await as(COMMISSIONER);
    await setUp(commissioner);
    const before = (await eventsIn(t, leagueId)).length;
    await change(commissioner);
    expect((await eventsIn(t, leagueId)).length - before).toBe(1);
    expect(await lastEvent()).toMatchObject({ by: COMMISSIONER, playerCode: SAKA, playerName: "Saka", ...event });
  });

  test("Ann, managing a team, gets the letter", async () => {
    await (await as(COMMISSIONER)).assign(SAKA, teams[1]);
    const letters = await (await actingAs(t, ANN)).query(api.mail.mail.letters, {});
    expect(letters[0]).toMatchObject({ subject: `Saka joined ${TEAM_2}` });
  });
});

describe("who may", () => {
  test.each([CO_COMMISSIONER, ADMIN])("%s may", async (email) => {
    await (await actingAs(t, COMMISSIONER)).mutation(api.leagues.leagues.nameCoCommissioner, { leagueId, email: CO_COMMISSIONER });
    await (await as(email)).assign(SAKA, teams[0]);
    expect(await squadCodes()).toEqual([[SAKA], [], [], []]);
  });

  test("a manager may not, nor search", async () => {
    const ann = await as(ANN);
    await expectRefused(ann.assign(SAKA, teams[0]), refusals.notRunner);
    await expectRefused(ann.find("Saka"), refusals.notRunner);
  });

  test("a manager sees every squad", async () => {
    await (await as(COMMISSIONER)).assign(SAKA, teams[1]);
    expect((await (await as(ANN)).squads()).map((team) => team.players.map((player) => player.name))).toEqual([[], ["Saka"], [], []]);
  });
});

describe("refused, saying why, and nothing changes", () => {
  test.each([
    ["a player who doesn't exist", (c: Commissioner) => c.assign(UNHELD, teams[0]), squadRefusals.noPlayer],
    ["a player who has left the Premier League", (c: Commissioner) => c.assign(GONE.code, teams[0]), squadRefusals.playerGone("Gone")],
    ["moving a free agent", (c: Commissioner) => c.move(SAKA, teams[0]), squadRefusals.freeAgent("Saka")],
    ["releasing a free agent", (c: Commissioner) => c.release(SAKA), squadRefusals.freeAgent("Saka")],
  ])("%s", async (_what, change, reason) => {
    await expectRefused(change(await as(COMMISSIONER)), reason);
    expect(await squadCodes()).toEqual([[], [], [], []]);
  });

  test("moving him to the team he's on", async () => {
    const commissioner = await as(COMMISSIONER);
    await commissioner.assign(SAKA, teams[0]);
    await expectRefused(commissioner.move(SAKA, teams[0]), squadRefusals.alreadyThere("Saka", teamNumbered(1)));
  });

  test("a team from another league", async () => {
    const other = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Another league");
    const [othersTeam] = await addManagers(t, other, [ANN]);
    await expectRefused((await as(COMMISSIONER)).assign(SAKA, othersTeam), refusals.noTeam);
  });

  test(`a team already holding ${MOST_IN_SQUAD}, the most any can`, async () => {
    await t.run(async (ctx) => {
      for (let i = 0; i < MOST_IN_SQUAD; i += 1) await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerCode: 5000 + i });
    });
    await expectRefused((await as(COMMISSIONER)).assign(SAKA, teams[0]), squadRefusals.squadFull);
  });
});

describe("squad limits warn, never block", () => {
  test("under the minimum, and over the most per club", async () => {
    await setSquadRules({ size: { minimum: 11, maximum: 14 }, minimumByArea: null, maxPerClub: 1 });
    const commissioner = await as(COMMISSIONER);
    // 1001 and 1004 are both Arsenal's.
    await commissioner.assign(1001, teams[0]);
    await commissioner.assign(1004, teams[0]);

    expect((await commissioner.squads())[0].warnings).toEqual([
      { kind: "underMinimum", players: 2, minimum: 11 },
      { kind: "overClubMaximum", clubShortName: "ARS", players: 2, maximum: 1 },
    ]);
  });

  test("short of an area's minimum, with a wing back filling only one of defence and midfield (#317)", async () => {
    await setSquadRules({ size: null, minimumByArea: { ...NO_AREA_MINIMUMS, defence: 1, midfield: 1 }, maxPerClub: null });
    await t.run((ctx) => insertSetPositions(ctx, SAKA, ["WB"]));
    await (await as(COMMISSIONER)).assign(SAKA, teams[0]);

    expect((await (await as(COMMISSIONER)).squads())[0].warnings).toEqual([{ kind: "underAreaMinimum", area: "midfield", players: 0, minimum: 1 }]);
  });

  test("#911: a player no feed has placed fills the area the admin set, and none with no area set", async () => {
    await setSquadRules({ size: null, minimumByArea: { ...NO_AREA_MINIMUMS, defence: 1 }, maxPerClub: null });
    await (await as(COMMISSIONER)).assign(SAKA, teams[0]);
    const short = [{ kind: "underAreaMinimum", area: "defence", players: 0, minimum: 1 }];
    expect((await (await as(COMMISSIONER)).squads())[0].warnings).toEqual(short);

    await (await actingAs(t, ADMIN)).mutation(api.positions.unplacedAreas.setUnplacedArea, { code: SAKA, area: "defence" });
    expect((await (await as(COMMISSIONER)).squads())[0].warnings).toEqual([]);
  });

  test("a league with no squad limits warns of nothing", async () => {
    await setSquadRules({ size: null, minimumByArea: null, maxPerClub: null });
    await (await as(COMMISSIONER)).assign(SAKA, teams[0]);
    expect((await (await as(COMMISSIONER)).squads())[0].warnings).toEqual([]);
  });
});

describe("finding a player", () => {
  test("by name, with his team in this league, never one who has left", async () => {
    const commissioner = await as(COMMISSIONER);
    await commissioner.assign(SAKA, teams[0]);
    expect(await commissioner.find("Saka")).toEqual([{ code: SAKA, name: "Saka", fullName: "Bukayo Saka", teamName: teamNumbered(1) }]);
    expect(await commissioner.find("Gone")).toEqual([]);
    expect(await commissioner.find("  ")).toEqual([]);
  });

  test("S15.20 by his name folded to plain letters, short or full: Ødegaard is found by 'Odegaard', 'odeg' and 'Ødegaard'", async () => {
    await t.run((ctx) => ctx.db.insert("players", { code: 5100, name: "Ødegaard", fullName: "Martin Ødegaard", clubCode: ARSENAL.code }));
    const commissioner = await as(COMMISSIONER);
    for (const text of ["Odegaard", "odeg", "Ødegaard", "Martin Odegaard"]) {
      expect((await commissioner.find(text)).map((player) => player.code)).toEqual([5100]);
    }
  });

  test("a squad row naming a team outside the league is an error, never a free agent", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Another league");
    const outsider = await addManager(t, otherLeague, ANN);
    await t.run(async (ctx) => {
      await ctx.db.insert("squadPlayers", { leagueId, teamId: outsider, playerCode: SAKA });
    });
    await expect((await as(COMMISSIONER)).find("Saka")).rejects.toThrow(`player ${SAKA} is owned by team ${outsider}, which isn't in league ${leagueId}`);
  });

  test("those who have left never crowd out one still here", async () => {
    await t.run(async (ctx) => {
      for (let i = 0; i < 30; i += 1) {
        await ctx.db.insert("players", { code: 3000 + i, name: "Smith", fullName: `Gone Smith ${i}`, clubCode: ARSENAL.code, droppedAt: Date.now() });
      }
      await ctx.db.insert("players", { code: 4000, name: "Smith", fullName: "Here Smith", clubCode: ARSENAL.code });
    });
    expect((await (await as(COMMISSIONER)).find("Smith")).map((player) => player.code)).toEqual([4000]);
  });
});

// Clubs are never deleted, only marked dropped, so seasons pile up (#142).
describe("a player's club", () => {
  test(`is named however many clubs were held before his, past ${CURRENT_CLUBS_MOST}`, async () => {
    const PROMOTED = { code: 90, name: "Promoted", shortName: "PRO" };
    const NEWCOMER = 5000;
    await t.run(async (ctx) => {
      for (let index = 0; index < CURRENT_CLUBS_MOST; index += 1) {
        await ctx.db.insert("clubs", { code: 100 + index, name: `Old ${index}`, shortName: "OLD", droppedAt: Date.now() });
      }
      await ctx.db.insert("clubs", PROMOTED);
      await ctx.db.insert("players", { code: NEWCOMER, name: "Newcomer", fullName: "New Comer", clubCode: PROMOTED.code });
    });
    const commissioner = await as(COMMISSIONER);
    await commissioner.assign(NEWCOMER, teams[0]);
    expect((await commissioner.squads())[0].players).toEqual([{ code: NEWCOMER, name: "Newcomer", clubShortName: PROMOTED.shortName, gone: false }]);
  });

  test("that isn't held fails the squads loudly, never a blank name", async () => {
    const UNKNOWN_CLUB = 999;
    const ORPHAN = 5001;
    await t.run((ctx) => ctx.db.insert("players", { code: ORPHAN, name: "Orphan", fullName: "Or Phan", clubCode: UNKNOWN_CLUB }));
    const commissioner = await as(COMMISSIONER);
    await commissioner.assign(ORPHAN, teams[0]);
    await expect(commissioner.squads()).rejects.toThrow(`No club with code ${UNKNOWN_CLUB} is held`);
  });
});
