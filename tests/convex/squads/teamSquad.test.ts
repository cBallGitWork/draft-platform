import { availabilityIs, leavesLeague } from "../../support/convex/lineupSquad.harness";
import { beforeEach, describe, expect, test } from "vitest";
import { api, internal } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Cell } from "../../../convex/lineup/pitch";
import { roleIn } from "../../../convex/lineup/roles";
import { cardPoints } from "../../../convex/playerCard/cardPoints";
import type { Position } from "../../../convex/positions/positionTables";
import { scoreMatch } from "../../../convex/scoring/scoring";
import { inTenths } from "../../../convex/scoring/values";
import { refusals } from "../../../convex/shared/leagueAccess";
import { DAY_MS, WEEK_MS } from "../../../convex/shared/time";
import { squadStats } from "../../../convex/squads/teamSquad";
import { latestRules } from "../../../convex/rules/rulesHistory";
import { expectRefused } from "../../support/convex/test.harness";
import { teamSquadOf } from "../../support/convex/screenReads.harness";
import { COMMISSIONER, MANAGERS, OUTSIDER, actingAs, addManagers, adminCreatesLeague, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { EXAMPLE_SET, GOAL_AND_ASSIST } from "../../support/convex/scoring.example";
import { holdExampleScoring } from "../../support/convex/siteScoring.harness";
import { ARSENAL, CHELSEA, COVENTRY, UNHELD, completeRecord, insertClubs, insertPlayers } from "../../support/convex/footballRows.harness";
import { teamNumbered } from "../../../convex/shared/teamNumbered";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";

// My team's Squad tab (#364): every player in the manager's squad with his positions, club, his
// club's next match, his season points, his total as his card and Scouting show it (spec/12;
// Craig, 13 Nov 2026, #628), and his last gameweek's: what his team got from him, the matches his
// card shows at his slot, never one labelled not counted or at his best position (#595). The site
// plays EXAMPLE_SET throughout.

const player = (code: number, name: string, clubId: number, positions: Position[]) => ({ playerId: code, name, fullName: `${name} in full`, clubId, positions });
const SAKA = player(1001, "Saka", ARSENAL.clubId, ["W"]);
const RAYA = player(1002, "Raya", ARSENAL.clubId, ["GK"]);
const PALMER = player(1003, "Palmer", CHELSEA.clubId, ["CAM"]);
const BENCHED = player(1004, "Benched", COVENTRY.clubId, ["ST"]);
const NOBODY = player(1005, "Nobody", COVENTRY.clubId, []);

const NOW = Date.parse("2026-09-01T12:00:00Z");
/** When the league is made: before gameweek 1's deadline, so it plays both gameweeks begun. */
const MADE = NOW - 3 * WEEK_MS;
const fixture = (code: number, gameweek: number, home: number, away: number, kickoff: number) => ({ fixtureId: code, gameweek, homeClubId: home, awayClubId: away, kickoff });
const GW1 = fixture(1, 1, ARSENAL.clubId, COVENTRY.clubId, NOW - 2 * WEEK_MS);
const GW2 = fixture(2, 2, CHELSEA.clubId, ARSENAL.clubId, NOW - WEEK_MS);
const NEXT_ARS = fixture(3, 3, ARSENAL.clubId, CHELSEA.clubId, NOW + DAY_MS);
const LATER_ARS = fixture(4, 4, COVENTRY.clubId, ARSENAL.clubId, NOW + WEEK_MS);

/** Where Saka stood for Ann's team in gameweek 1: not his best, so the slot's points show. */
const SAKA_SLOT: Cell = { area: "attack", lane: "right" };

const SAKA_GW1 = GOAL_AND_ASSIST;
const SAKA_GW2 = { minutes: 90, goals_scored: 2 };

let t: TestConvex;
let leagueId: Id<"leagues">;
let annTeam: Id<"teams">;
let bobTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annTeam, bobTeam] } = await freshLeague({ managers: [ANN, BOB], morning: MADE }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA, COVENTRY]);
    const players = [SAKA, RAYA, PALMER, BENCHED, NOBODY];
    await insertPlayers(ctx, players);
    for (const each of players) if (each.playerId !== BENCHED.playerId) await ctx.db.insert("squadPlayers", { leagueId, teamId: annTeam, playerId: each.playerId });
    for (const each of [GW1, GW2, NEXT_ARS, LATER_ARS]) await ctx.db.insert("fixtures", each);
    await holdExampleScoring(ctx);
    for (const gameweek of [1, 2]) await ctx.db.insert("passedDeadlines", { leagueId, gameweek, deadline: NOW - (3 - gameweek) * WEEK_MS, recordedAt: NOW });
    await ctx.db.insert("lineups", { leagueId, teamId: annTeam, fromGameweek: 1, starters: [{ playerId: SAKA.playerId, ...SAKA_SLOT }], bench: [] });
    await ctx.db.insert("lineups", { leagueId, teamId: annTeam, fromGameweek: 2, starters: [], bench: [SAKA.playerId] });
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, GW1.fixtureId, SAKA_GW1));
    await ctx.db.insert("playerMatchStats", completeRecord(SAKA.playerId, GW2.fixtureId, SAKA_GW2));
  });
});

/** Prices the squad's season points afresh, as the queued refresh does (seasonPointsQueue.ts). */
const priceSeasons = () => t.mutation(internal.stats.seasonPoints.refresh, { playerIds: [SAKA, RAYA, PALMER, NOBODY].map(({ playerId }) => playerId) });
const read = async (email = ANN) => {
  await priceSeasons();
  return teamSquadOf(await actingAs(t, email), leagueId, NOW);
};
const rowOf = async (code: number) => (await read()).players.find((each) => each.playerId === code)!;
const priced = (stats: Record<string, number>, positions: Position[], slot: Cell | null) =>
  (slot === null ? cardPoints(stats, EXAMPLE_SET, positions) : scoreMatch(stats, EXAMPLE_SET, slot, roleIn(slot, undefined).key)).total!;
/** Saka's points as his card prices them: gameweek 1 at his slot, gameweek 2, on the bench with
 *  nobody to come on for, at his best, labelled not counted. */
const sakaGw1 = () => priced(SAKA_GW1, ["W"], SAKA_SLOT);
const sakaGw2 = () => priced(SAKA_GW2, ["W"], null);
/** Saka's season points: both matches at his main position, whatever his team got from them. */
const sakaSeason = (gw1 = priced(SAKA_GW1, ["W"], null)) => inTenths(gw1 + sakaGw2());

/** A commissioner's override of the player's points in the match (#32), in `league`. */
const overrides = (playerId: number, { fixtureId, gameweek }: { fixtureId: number; gameweek: number }, points: number, league = leagueId) =>
  t.run(async (ctx) => {
    await ctx.db.insert("pointsOverrides", { leagueId: league, gameweek, fixtureId, playerId, points, reason: "The feed was wrong", by: COMMISSIONER, at: NOW });
  });

test("someone running no team in the league is refused", async () => {
  await expectRefused(read(COMMISSIONER), refusals.runsNoTeam);
});

test("another manager reads his own team's squad, not Ann's", async () => {
  expect(await read(BOB)).toMatchObject({ teamName: teamNumbered(2), players: [] });
});

describe("the rows", () => {
  test("hold every player in the squad, back to front by position, with his club and positions", async () => {
    const { teamName, players } = await read();
    expect(teamName).toBe(teamNumbered(1));
    expect(players.map(({ name, positions, club }) => [name, positions, club.shortName])).toEqual([
      ["Raya", ["GK"], "ARS"],
      ["Palmer", ["CAM"], "CHE"],
      ["Saka", ["W"], "ARS"],
      ["Nobody", [], "COV"],
    ]);
  });

  // His row has no squad move, so he was in Ann's squad at both begun gameweeks' deadlines and
  // joins their lineups' benches (lineups.ts). Scoring counts him as not playing (#810), so the
  // rest of her squad keeps its points; before #812 this read threw.
  test("keep one whose player the football sync doesn't hold as his code, after the rest, the rest's points kept (#323)", async () => {
    const before = await read();
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: annTeam, playerId: UNHELD }));
    const { players, unheld } = await read();
    expect(players).toEqual(before.players);
    expect(unheld).toEqual([UNHELD]);
  });

  test("keep one for a team with no lineup yet (#323)", async () => {
    await t.run((ctx) => ctx.db.insert("squadPlayers", { leagueId, teamId: bobTeam, playerId: UNHELD }));
    expect(await read(BOB)).toMatchObject({ players: [], unheld: [UNHELD] });
  });

  test("give his club's next match after now, home or away, or none", async () => {
    expect((await rowOf(SAKA.playerId)).nextFixtures[0]).toEqual({ gameweek: 3, kickoff: NEXT_ARS.kickoff, opponent: CHELSEA, home: true });
    expect((await rowOf(PALMER.playerId)).nextFixtures[0]).toEqual({ gameweek: 3, kickoff: NEXT_ARS.kickoff, opponent: ARSENAL, home: false });
    expect((await rowOf(NOBODY.playerId)).nextFixtures[0]).toEqual({ gameweek: 4, kickoff: LATER_ARS.kickoff, opponent: ARSENAL, home: true });
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("fixtures").collect()) await ctx.db.patch("fixtures", row._id, { kickoff: NOW - DAY_MS });
    });
    expect((await rowOf(SAKA.playerId)).nextFixtures).toEqual([]);
  });

  test("give up to his club's next three matches, soonest first, reading on past those of clubs already full", async () => {
    await t.run(async (ctx) => {
      for (const [index, gameweek] of [5, 6].entries()) await ctx.db.insert("fixtures", fixture(10 + index, gameweek, ARSENAL.clubId, COVENTRY.clubId, NOW + (2 + index) * WEEK_MS));
    });
    expect((await rowOf(SAKA.playerId)).nextFixtures.map(({ gameweek, opponent }) => [gameweek, opponent.shortName])).toEqual([
      [3, "CHE"],
      [4, "COV"],
      [5, "COV"],
    ]);
    // Coventry's third comes after Arsenal have their three.
    expect((await rowOf(NOBODY.playerId)).nextFixtures.map(({ gameweek }) => gameweek)).toEqual([4, 5, 6]);
    expect((await rowOf(PALMER.playerId)).nextFixtures.map(({ gameweek }) => gameweek)).toEqual([3]);
  });

  test("S05.58: say whether he can play and why not, the admin's setting over the feed's", async () => {
    await availabilityIs(t, SAKA.playerId, "out", "Red Card Suspension");
    expect(await rowOf(SAKA.playerId)).toMatchObject({ availability: "out", availabilityReason: "Red Card Suspension" });
    expect(await rowOf(RAYA.playerId)).toMatchObject({ availability: "available", availabilityReason: null });

    await t.run((ctx) => ctx.db.insert("availabilitySettings", { playerId: RAYA.playerId, availability: "doubtful" }));
    expect(await rowOf(RAYA.playerId)).toMatchObject({ availability: "doubtful", availabilityReason: null });
  });

  test("give the most players the league's rules let a squad hold", async () => {
    const rules = await t.run((ctx) => latestRules(ctx, leagueId));
    expect(rules?.squad.size?.maximum).toEqual(expect.any(Number));
    expect((await read()).squadMaximum).toBe(rules?.squad.size?.maximum);
  });
});

describe("the season's stats", () => {
  test("are his totals in the newest season held, the rest 0, as Scouting reads them", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: 2026, playerId: SAKA.playerId, stats: { appearances: 2, minutes: 180, goals_scored: 3, assists: 1, yellow_cards: 1, tackles: 4 } });
    });
    expect((await rowOf(SAKA.playerId)).stats).toEqual({ appearances: 2, minutes: 180, goals: 3, assists: 1, cleanSheets: 0, saves: 0, yellowCards: 1, redCards: 0 });
    expect((await rowOf(RAYA.playerId)).stats).toEqual(squadStats({}));
  });

  test("come from his own totals row alone, so one with none counted shows no goals beside no minutes", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: 2026, playerId: SAKA.playerId, stats: { appearances: 2, minutes: 180, goals_scored: 3, clean_sheets: 1 } });
    });
    const { players } = await read();
    for (const { stats } of players.filter(({ playerId }) => playerId !== SAKA.playerId)) expect(stats).toEqual(squadStats({}));
    for (const { stats } of players) if (stats!.minutes === 0) expect(Object.values(stats!).every((value) => value === 0)).toBe(true);
  });

  test("are none while no season's totals are held", async () => {
    expect((await rowOf(SAKA.playerId)).stats).toBeNull();
  });
});

describe("the form", () => {
  test("is his points in each of the league's begun gameweeks, oldest first, '—' where none is priced", async () => {
    expect((await rowOf(SAKA.playerId)).form).toEqual([sakaGw1(), sakaGw2()]);
    expect((await rowOf(RAYA.playerId)).form).toEqual([null, null]);
  });
});

describe("the points", () => {
  test("for the season are his total, every match at his main position; for the last gameweek, what he scored though he stayed benched (S12.49, #628)", async () => {
    expect(sakaGw1()).not.toBe(priced(SAKA_GW1, ["W"], null));
    expect(sakaGw2()).toBeGreaterThan(0);
    expect(await rowOf(SAKA.playerId)).toMatchObject({ seasonPoints: sakaSeason(), lastGameweekPoints: sakaGw2() });
    expect((await read()).lastGameweek).toBe(2);
  });

  test("leave out a match whose whole record hasn't arrived", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("playerMatchStats", completeRecord(PALMER.playerId, GW2.fixtureId, { minutes: 90, goals_scored: 1 }, { arrived: false }));
    });
    expect(await rowOf(PALMER.playerId)).toMatchObject({ seasonPoints: null, lastGameweekPoints: null });
  });

  test("mark a player who has left the Premier League, with none of his old club's matches to come (S12.4)", async () => {
    // Coventry, his old club, still has a match to come.
    expect((await rowOf(NOBODY.playerId)).nextFixtures).not.toEqual([]);
    await leavesLeague(t, NOBODY.playerId);
    expect(await rowOf(NOBODY.playerId)).toMatchObject({ name: NOBODY.name, gone: true, nextFixtures: [], schedule: [] });
    expect(await rowOf(SAKA.playerId)).toMatchObject({ gone: false });
  });

  test("are '—' for a player with no match priced", async () => {
    expect(await rowOf(RAYA.playerId)).toMatchObject({ seasonPoints: null, lastGameweekPoints: null });
  });

  test("take the league's override of his points in a match in place of what his record scores", async () => {
    const overridden = 12.5;
    expect(sakaGw1()).not.toBe(overridden);
    await overrides(SAKA.playerId, GW1, overridden);
    expect(await rowOf(SAKA.playerId)).toMatchObject({ seasonPoints: sakaSeason(overridden), lastGameweekPoints: sakaGw2() });
  });

  test("take an override of a match whose whole record hasn't arrived", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("playerMatchStats", completeRecord(PALMER.playerId, GW2.fixtureId, { minutes: 90, goals_scored: 1 }, { arrived: false }));
    });
    await overrides(PALMER.playerId, GW2, 4);
    // Priced now, so no longer '—', and shown though he wasn't in the lineup (S12.49).
    expect(await rowOf(PALMER.playerId)).toMatchObject({ seasonPoints: 4, lastGameweekPoints: 4 });
  });

  test("leave another league's override out", async () => {
    await overrides(SAKA.playerId, GW1, 12.5, await adminCreatesLeague(t));
    expect(await rowOf(SAKA.playerId)).toMatchObject({ seasonPoints: sakaSeason(), lastGameweekPoints: sakaGw2() });
  });
});

describe("the last gameweek", () => {
  test("is the latest the league plays: with gameweek 2 unticked, gameweek 1", async () => {
    await t.run(async (ctx) => {
      await ctx.db.patch("leagues", leagueId, { unusedGameweeks: [2] });
    });
    const squad = await read();
    expect(squad.lastGameweek).toBe(1);
    expect(squad.players.find((each) => each.playerId === SAKA.playerId)).toMatchObject({ seasonPoints: sakaSeason(), lastGameweekPoints: sakaGw1() });
  });

  test("is none for a league made after the deadlines passed, until its first gameweek begins, and his matches add nothing", async () => {
    await t.run(async (ctx) => {
      for (const row of await ctx.db.query("passedDeadlines").collect()) await ctx.db.patch("passedDeadlines", row._id, { deadline: MADE - DAY_MS });
    });
    const squad = await read();
    expect(squad.lastGameweek).toBeNull();
    // The table scores none of the league's gameweeks (#577), but his season points are still his
    // card's total (#628).
    expect(squad.players.find((each) => each.playerId === SAKA.playerId)).toMatchObject({ seasonPoints: sakaSeason(), lastGameweekPoints: null });
  });
});

// Another team's squad, read-only, from its owner's name on a player's card (#1027; Craig, 9 Nov
// 2026): its players, positions, clubs and season points, the same as the Squad tab's.
describe("another team's squad", () => {
  const readTeam = async (email: string, teamId = annTeam) => (await actingAs(t, email)).query(api.squads.otherSquad.ofTeam, { leagueId, teamId });

  test("is the team's players in the Squad tab's order, with his positions, club and season points as the Squad tab has them", async () => {
    const mine = await read();
    const { teamName, players } = await readTeam(BOB);
    expect(teamName).toBe(mine.teamName);
    expect(players).toEqual(mine.players.map(({ playerId, name, fullName, positions, club, gone, seasonPoints }) => ({ playerId, name, fullName, positions, club, gone, seasonPoints })));
    expect(players.find(({ playerId }) => playerId === SAKA.playerId)?.seasonPoints).toBe(sakaSeason());
  });

  test("asked for an hour, gives each player his club's next match, and none once he has left the league", async () => {
    await t.run(async (ctx) => {
      const palmer = await ctx.db.query("players").withIndex("by_playerId", (q) => q.eq("playerId", PALMER.playerId)).unique();
      await ctx.db.patch("players", palmer!._id, { droppedAt: NOW });
    });
    const { players } = await (await actingAs(t, COMMISSIONER)).query(api.squads.otherSquad.ofTeam, { leagueId, teamId: annTeam, hour: NOW });
    expect(Object.fromEntries(players.map(({ name, nextFixtures }) => [name, nextFixtures?.map(({ opponent, home }) => [opponent.shortName, home])]))).toEqual({
      Raya: [[CHELSEA.shortName, true]],
      Palmer: [],
      Saka: [[CHELSEA.shortName, true]],
      Nobody: [[ARSENAL.shortName, true]],
    });
  });

  test("is read by the commissioner, who runs no team, and refused to someone outside the league", async () => {
    expect((await readTeam(COMMISSIONER)).players).toHaveLength(4);
    await expectRefused(readTeam(OUTSIDER), refusals.notInLeague);
  });

  test("is refused for a team in another league", async () => {
    const otherLeague = await adminCreatesLeague(t);
    const [stranger] = await addManagers(t, otherLeague, [MANAGERS[2]]);
    await expectRefused(readTeam(BOB, stranger), refusals.noTeam);
  });
});
