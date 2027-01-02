import { beforeEach, describe, expect, test } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import {
  LISTED_PLAYERS_MOST,
  type ListedPlayer,
  type PlayersFilters,
  type PlayersSort,
} from "../../../convex/scouting/playersList";
import { ALL, BY_NAME, playersListed, serverList } from "../../support/convex/playersList.harness";
import { firstRunsOf } from "../../support/convex/screenReads.harness";
import { listOf, NO_FIGURES } from "../../../convex/scouting/playersOrder";
import { RECORDED_SEASON } from "../../support/recorded/season.payloads";
import { refusals } from "../../../convex/shared/leagueAccess";
import { SEASON_PLAYERS_MOST } from "../../../convex/stats/matchRecords";
import { seasonTotals } from "../../../convex/stats/seasonStats";
import { CLUB_PLAYERS_MOST } from "../../../convex/football/clubs/players";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { COMMISSIONER, MANAGERS, actingAs, addManagers, adminCreatesLeague, teamName, TEST_LEAGUE_TEAMS, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { ARSENAL, CHELSEA, GONE, PALMER, RICE as CDM_RICE, SAKA, insertClubs, insertDroppedPlayer, insertPlayers, type HeldPlayer } from "../../support/convex/footballRows.harness";
import { expectRefused, ROWS_TO_THE_CAP } from "../../support/convex/test.harness";

// Scouting's players list (#373, spec/19 The players list): every Premier League player now, for
// anyone in the league, filtered by who holds him, his position and his club, and sorted, as the
// screen shows it (the server reads the club's; the browser filters and sorts, #1552). Season points are "—" (null) here, with no match priced; what they add up to is
// tests/convex/stats/seasonPoints.test.ts's.

const BRENTFORD = { clubId: 94, name: "Brentford", shortName: "BRE" };

/** A second position, so a CM filter finds him. */
const RICE: HeldPlayer = { ...CDM_RICE, positions: ["CDM", "CM"] };
const MBEUMO: HeldPlayer = { playerId: 1003, name: "Mbeumo", fullName: "Bryan Mbeumo", clubId: BRENTFORD.clubId, positions: ["W", "ST"] };

let t: TestConvex;
let leagueId: Id<"leagues">;
let teams: Id<"teams">[];
beforeEach(async () => {
  ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB], atConvexLimits: true }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [CHELSEA, ARSENAL, BRENTFORD]);
    await insertPlayers(ctx, [SAKA, RICE, MBEUMO, PALMER]);
    await insertDroppedPlayer(ctx, GONE, Date.now());
    // Saka is Ann's and Palmer Bob's.
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerId: SAKA.playerId });
    await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerId: PALMER.playerId });
  });
});

const listAs = async (email: string, filters: Partial<PlayersFilters> = {}, sort: PlayersSort = BY_NAME, stat: string | null = null) =>
  playersListed(await actingAs(t, email), leagueId, { filters: { ...ALL, ...filters }, sort, stat });
const namesListed = async (filters: Partial<PlayersFilters> = {}, sort: PlayersSort = BY_NAME) =>
  (await listAs(ANN, filters, sort)).players.map((player) => player.name);

test("every Premier League player now is listed, with his club, positions and owner; one who has left is not", async () => {
  const { players } = await listAs(ANN);
  expect(players.map((player) => player.name)).toEqual(["Mbeumo", "Palmer", "Rice", "Saka"]);
  expect(players.find((player) => player.playerId === SAKA.playerId)).toEqual({
    playerId: SAKA.playerId,
    name: "Saka",
    fullName: "Bukayo Saka",
    club: ARSENAL,
    positions: ["W"],
    ownerTeamName: await teamName(t, teams[0]),
    onWaivers: null,
    positioned: true,
    seasonPoints: null,
    points: null,
    figures: NO_FIGURES,
    stat: null,
  });
  expect(players.find((player) => player.playerId === RICE.playerId)?.ownerTeamName).toBeNull();
});

test("the club filter's clubs are every club now, by name", async () => {
  expect((await listAs(ANN)).clubs).toEqual([ARSENAL, BRENTFORD, CHELSEA]);
});

test("season points are null, shown as '—', while none of a player's matches is priced", async () => {
  expect((await listAs(ANN)).players.every((player) => player.seasonPoints === null)).toBe(true);
});

describe("the filters", () => {
  test.each([
    ["all", ["Mbeumo", "Palmer", "Rice", "Saka"]],
    ["freeAgents", ["Mbeumo", "Rice"]],
    ["owned", ["Palmer", "Saka"]],
    ["onWaivers", []],
  ] as const)("by who holds him: %s", async (availability, names) => {
    expect(await namesListed({ availability })).toEqual(names);
  });

  test("on waivers: a player on them is listed there, with the run that can first take him, and is no free agent (#1200)", async () => {
    // Wednesday 13 January 2027 at 19:00, winter: the league's first runs are Wednesday and Thursday at 18:00.
    await t.run((ctx) => ctx.db.insert("waiverPlayers", { leagueId, playerId: MBEUMO.playerId, claimableFrom: Date.UTC(2027, 0, 13, 19, 0) }));
    expect(await namesListed({ availability: "onWaivers" })).toEqual(["Mbeumo"]);
    expect(await namesListed({ availability: "freeAgents" })).toEqual(["Rice"]);
    const mbeumo = (await listAs(ANN)).players.find((player) => player.playerId === MBEUMO.playerId);
    expect(mbeumo?.onWaivers).toEqual({ firstRun: { at: Date.UTC(2027, 0, 14, 18, 0), skippedIf: null } });
  });

  test("the run that can first take him is worked out at the minute from the hour's waiver clock, so the list never reads it (#1467, #2008)", async () => {
    await t.run((ctx) => ctx.db.insert("waiverPlayers", { leagueId, playerId: MBEUMO.playerId, claimableFrom: Date.UTC(2027, 0, 13, 19, 0) }));
    const firstRunOf = await firstRunsOf(await actingAs(t, ANN), leagueId, Date.UTC(2027, 0, 15, 12, 0));
    // By Friday noon, Thursday's run has gone without taking him, so the next is Wednesday's.
    expect(firstRunOf(Date.UTC(2027, 0, 13, 19, 0))).toEqual({ at: Date.UTC(2027, 0, 20, 18, 0), skippedIf: null });
    expect((await serverList(await actingAs(t, ANN), { leagueId, clubId: null, stat: null })).players.find(({ playerId }) => playerId === MBEUMO.playerId)?.onWaivers).toEqual({ claimableFrom: Date.UTC(2027, 0, 13, 19, 0) });
  });

  test("by position: a player with it among his positions", async () => {
    expect(await namesListed({ position: "W" })).toEqual(["Mbeumo", "Saka"]);
    expect(await namesListed({ position: "CM" })).toEqual(["Rice"]);
    expect(await namesListed({ position: "GK" })).toEqual([]);
  });

  test("by club", async () => {
    expect(await namesListed({ clubId: ARSENAL.clubId })).toEqual(["Rice", "Saka"]);
  });

  test("together: Arsenal's free agents who play CDM", async () => {
    expect(await namesListed({ availability: "freeAgents", clubId: ARSENAL.clubId, position: "CDM" })).toEqual(["Rice"]);
    expect(await namesListed({ availability: "owned", clubId: BRENTFORD.clubId })).toEqual([]);
  });

  test("a player owned in another league is a free agent in this one", async () => {
    const otherLeague = await adminCreatesLeague(t, TEST_LEAGUE_TEAMS, "Another league");
    const [otherTeam] = await addManagers(t, otherLeague, [MANAGERS[2]]);
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId: otherLeague, teamId: otherTeam, playerId: RICE.playerId }));
    expect(await namesListed({ availability: "freeAgents" })).toEqual(["Mbeumo", "Rice"]);
  });
});

describe("the sort", () => {
  test("by name, either way", async () => {
    expect(await namesListed({}, { by: "name", descending: true })).toEqual(["Saka", "Rice", "Palmer", "Mbeumo"]);
  });

  test("by club, then by name within one", async () => {
    expect(await namesListed({}, { by: "club", descending: false })).toEqual(["Rice", "Saka", "Mbeumo", "Palmer"]);
    expect(await namesListed({}, { by: "club", descending: true })).toEqual(["Palmer", "Mbeumo", "Rice", "Saka"]);
  });

  test("by season points, all null before scoring, falls back to the name", async () => {
    expect(await namesListed({}, { by: "points", descending: true })).toEqual(["Mbeumo", "Palmer", "Rice", "Saka"]);
  });
});

describe("sorting by a figure", () => {
  // His season points stay as they are: the list sorts by his points over the period.
  const withPoints = (name: string, code: number, points: number | null): ListedPlayer => ({
    playerId: code,
    name,
    fullName: name,
    club: ARSENAL,
    positions: [],
    ownerTeamName: null,
    onWaivers: null,
    positioned: true,
    seasonPoints: null,
    points,
    figures: NO_FIGURES,
    stat: null,
  });
  const players = [withPoints("Ann", 1, 4), withPoints("Bea", 2, null), withPoints("Cal", 3, 12), withPoints("Dee", 4, 4)];
  const order = (descending: boolean) => listOf(players, ALL, { by: "points", descending }).map((player) => player.name);

  test("most first, a tie by name, a null last", () => {
    expect(order(true)).toEqual(["Cal", "Ann", "Dee", "Bea"]);
  });

  test("fewest first, and a null still last", () => {
    expect(order(false)).toEqual(["Ann", "Dee", "Cal", "Bea"]);
  });
});

describe("any stat, as a season total (spec/19, sortable by any stat)", () => {
  const THIS_SEASON = RECORDED_SEASON;
  // Saka and Mbeumo have goals this season, Palmer more last season, and Rice no totals at all.
  beforeEach(() =>
    t.run(async (ctx) => {
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: THIS_SEASON, playerId: SAKA.playerId, stats: { goals_scored: 3, expected_goals: 2.5 } });
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: THIS_SEASON, playerId: MBEUMO.playerId, stats: { goals_scored: 5, expected_goals: 1.25 } });
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: THIS_SEASON, playerId: PALMER.playerId, stats: { expected_goals: 0.5 } });
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: THIS_SEASON - 1, playerId: PALMER.playerId, stats: { goals_scored: 22 } });
    }),
  );
  const totalsListed = async (stat: string, sort: PlayersSort = { by: "stat", descending: true }, filters: Partial<PlayersFilters> = {}) =>
    (await listAs(ANN, filters, sort, stat)).players.map((player) => [player.name, player.stat]);

  test("each player has this season's total of the shown stat, 0 with none held, sorted the most first", async () => {
    expect(await totalsListed("goals_scored")).toEqual([
      ["Mbeumo", 5],
      ["Saka", 3],
      ["Palmer", 0],
      ["Rice", 0],
    ]);
  });

  test("the fewest first, ties by name", async () => {
    expect(await totalsListed("expected_goals", { by: "stat", descending: false })).toEqual([
      ["Rice", 0],
      ["Palmer", 0.5],
      ["Mbeumo", 1.25],
      ["Saka", 2.5],
    ]);
  });

  test("shown while another column sorts, and with the filters", async () => {
    expect(await totalsListed("goals_scored", BY_NAME, { clubId: ARSENAL.clubId })).toEqual([
      ["Rice", 0],
      ["Saka", 3],
    ]);
  });

  test("before the new season's first match, last season's totals are shown (#647)", async () => {
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("playerSeasonStats").collect()) {
        if (row.season === THIS_SEASON) await ctx.db.delete("playerSeasonStats", row._id);
      }
    });
    expect(await totalsListed("goals_scored")).toEqual([
      ["Palmer", 22],
      ["Mbeumo", 0],
      ["Rice", 0],
      ["Saka", 0],
    ]);
  });

  test("with no totals held in any season, every player's total is 0", async () => {
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("playerSeasonStats").collect()) await ctx.db.delete("playerSeasonStats", row._id);
    });
    expect((await totalsListed("goals_scored")).every(([, total]) => total === 0)).toBe(true);
  });

  test("with no stat shown, no player has one", async () => {
    expect((await listAs(ANN)).players.every((player) => player.stat === null)).toBe(true);
  });

  test("a stat the catalogue doesn't hold is refused", async () => {
    await expect(listAs(ANN, {}, BY_NAME, "not_a_stat")).rejects.toThrow("No stat not_a_stat is in the catalogue");
  });

  // The list reads each player's totals from his Scouting row (#1559); per 90 and the draft's
  // players still read the season's totals whole, and hit this cap.
  const holdTotalsPastTheCap = () =>
    t.run(async (ctx) => {
      for (let code = 0; code < SEASON_PLAYERS_MOST; code += 1) {
        await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: THIS_SEASON, playerId: 50_000 + code, stats: {} });
      }
    });

  test(`more than ${SEASON_PLAYERS_MOST} players with totals in a season throws, never a silent cut`, async () => {
    await holdTotalsPastTheCap();
    await expect(t.run((ctx) => seasonTotals(ctx, THIS_SEASON))).rejects.toThrow(`More than ${SEASON_PLAYERS_MOST} players have totals`);
  });

  test("the list reads each player's totals from his own row, never the season's every total (#1559)", async () => {
    await holdTotalsPastTheCap();
    expect(await totalsListed("goals_scored", BY_NAME, { clubId: ARSENAL.clubId })).toEqual([
      ["Rice", 0],
      ["Saka", 3],
    ]);
  });
});

describe("who may read it", () => {
  test("a commissioner running no team reads it", async () => {
    expect((await listAs(COMMISSIONER)).players).toHaveLength(4);
  });

  test("someone not in the league is refused", async () => {
    await expectRefused(listAs(MANAGERS[3]), refusals.notInLeague);
  });
});

test(`more than ${LISTED_PLAYERS_MOST} current players throws, never a silent cut`, ROWS_TO_THE_CAP, async () => {
  const clubsNeeded = Math.ceil((LISTED_PLAYERS_MOST + 1) / CLUB_PLAYERS_MOST);
  await t.run(async (ctx) => {
    let code = 10_000;
    for (let club = 0; club < clubsNeeded; club += 1) {
      const clubId = 500 + club;
      await ctx.db.insert("clubs", { clubId, name: `Club ${club}`, shortName: `C${club}` });
      for (let each = 0; each < CLUB_PLAYERS_MOST; each += 1) {
        code += 1;
        await ctx.db.insert("players", { playerId: code, name: `P${code}`, fullName: `Player ${code}`, clubId });
      }
    }
  });
  await expect(listAs(ANN)).rejects.toThrow(`More than ${LISTED_PLAYERS_MOST} players`);
});
