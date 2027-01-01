import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { draftReportOf, type WeighedPick } from "../../../convex/draft/draftReport";
import { FIRST_PRESETS } from "../../../convex/lineup/presets";
import type { Position } from "../../../convex/positions/positionTables";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { draftStarted } from "../../support/convex/draft.harness";
import { insertSeasonPoints, TESTS_SEASON } from "../../support/convex/footballRows.harness";
import { actingAs, ANN, BOB, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";

// The draft report's read (spec/04 S04.69 to S04.72; #4987): each squad as drafted, its best
// eleven by points split into its parts, what it is short of, the steals and the picks too early,
// and the season it opens on. Every expected figure below is worked out by hand in its comments.

const formation = (name: string) => FIRST_PRESETS.find((preset) => preset.name === name)!.cells;

describe("the report's figures (S04.69, S04.72)", () => {
  // Nine teams, 16 rounds, snake order. Round r's position is ROUNDS[r - 1]; team t picks
  // 9(r-1)+t+1 in odd rounds and 9r-t in even ones. A pick's points are 1000 - 5 x its number,
  // but for the tweaks below. Four teams draft other positions:
  // team 2 its CBs as FBs, team 4 rounds 7, 8, 9 and 14 as FBs, team 6 its STs as CBs, team 8 its
  // FBs as CBs. Measured in a 4-4-2, a squad's best eleven is its best GK, best four of CB and FB,
  // best two CMs and two WMs (`S06.25`), and best two STs.
  const ROUNDS: Position[] = ["GK", "CB", "CB", "FB", "FB", "CM", "CM", "WM", "WM", "ST", "ST", "GK", "CB", "CM", "ST", "FB"];
  const TWEAKS = new Map<number, number | null>([
    [140, 998], // team 4's round-16 FB: rank 1, a steal by 139
    [130, 948], // team 3's round-15 ST: rank 9, a steal by 121
    [120, 898], // team 6's round-14 CM: rank 20, a steal by 100
    [2, 100], // team 1's round-1 GK: rank 143, too early by 141
    [5, 150], // team 4's round-1 GK: rank 142, too early by 137
    [9, 200], // team 8's round-1 GK: rank 141, too early by 132
    [143, null], // team 1's round-16 FB: a dash
  ]);
  const teams = Array.from({ length: 9 }, (_, index) => `team${index}` as Id<"teams">);
  const picks: WeighedPick[] = Array.from({ length: 144 }, (_, index) => {
    const pick = index + 1;
    const round = Math.ceil(pick / 9);
    const slot = (pick - 1) % 9;
    const team = round % 2 === 1 ? slot : 8 - slot;
    let position = ROUNDS[round - 1];
    if (team === 2 && position === "CB") position = "FB";
    if (team === 4 && [7, 8, 9, 14].includes(round)) position = "FB";
    if (team === 6 && position === "ST") position = "CB";
    if (team === 8 && position === "FB") position = "CB";
    return { pick, teamId: teams[team], playerCode: pick, positions: [position], points: TWEAKS.has(pick) ? TWEAKS.get(pick)! : 1000 - 5 * pick };
  });
  const report = draftReportOf(teams, picks, [formation("4-4-2")]);

  test("S04.69: each squad's best eleven by part and whole squad, best eleven first", () => {
    // An untweaked team t: keeper pick t+1 (995 - 5t); defence picks 18-t, 19+t, 36-t, 37+t
    // (4000 - 5 x 110 = 3450); midfield 54-t, 55+t, 72-t, 73+t (4000 - 5 x 254 = 2730); attack
    // 90-t, 91+t (2000 - 5 x 181 = 1095). Its 16 picks add to 1160, so 16000 - 5800 = 10200.
    const untweaked = (t: number) => ({ teamId: teams[t], bestEleven: 8270 - 5 * t, keeper: 995 - 5 * t, defence: 3450, midfield: 2730, attack: 1095, wholeSquad: 10200 });
    expect(report.squads.map(({ shortOf: _shortOf, ...figures }) => figures)).toEqual([
      // Team 3: its ST at pick 130 (948) and pick 87 (565) up front; 10200 - 350 + 948.
      { ...untweaked(3), bestEleven: 8673, attack: 1513, wholeSquad: 10798 },
      untweaked(0),
      untweaked(2),
      untweaked(5),
      untweaked(7),
      // Team 8: its GK at pick 9 (200) loses to pick 100's (500); 10200 - 955 + 200.
      { ...untweaked(8), bestEleven: 7775, keeper: 500, wholeSquad: 9445 },
      // Team 1: its GK at pick 2 (100) loses to pick 107's (465); 10200 - 990 + 100 - 285 for the dash.
      { ...untweaked(1), bestEleven: 7740, keeper: 465, wholeSquad: 9025 },
      // Team 6: no ST, so no attack; its CM at pick 120 (898) with pick 48 (760), and its WMs, picks 66 and 79 (670, 605).
      { ...untweaked(6), bestEleven: 7348, midfield: 2933, attack: 0, wholeSquad: 10698 },
      // Team 4: GK pick 104 (480); defence pick 140 (998) with picks 14, 23, 32 (930, 885, 840);
      // midfield its one CM, pick 50 (750); 10200 - 975 + 150 - 300 + 998.
      { ...untweaked(4), bestEleven: 5978, keeper: 480, defence: 3653, midfield: 750, wholeSquad: 10073 },
    ]);
  });

  test("S04.72: a squad is short of a centre-back, a full-back or a striker with none, and midfielders with one", () => {
    const shortOf = new Map(report.squads.map((squad) => [squad.teamId, squad.shortOf]));
    expect(teams.map((teamId) => shortOf.get(teamId))).toEqual([[], [], ["centreBack"], [], ["midfielders"], [], ["striker"], [], ["fullBack"]]);
  });

  test("S04.69, S04.71: the three steals and three too early, widest first, a dash in neither", () => {
    expect(report.steals).toEqual([
      { pick: 140, teamId: teams[4], playerCode: 140, points: 998, rank: 1 },
      { pick: 130, teamId: teams[3], playerCode: 130, points: 948, rank: 9 },
      { pick: 120, teamId: teams[6], playerCode: 120, points: 898, rank: 20 },
    ]);
    expect(report.tooEarly).toEqual([
      { pick: 2, teamId: teams[1], playerCode: 2, points: 100, rank: 143 },
      { pick: 5, teamId: teams[4], playerCode: 5, points: 150, rank: 142 },
      { pick: 9, teamId: teams[8], playerCode: 9, points: 200, rank: 141 },
    ]);
  });

  test("S04.69: the best eleven is the best of the league's formations", () => {
    // GK 10, four CBs at 10, three CMs at 10, STs at 30 and 20 and an AM at 10. A 4-4-2 leaves a midfield
    // slot and the AM out (130); a 4-3-1-2 stands him behind the two strikers (140).
    const squad: WeighedPick[] = [
      ...(["GK", "CB", "CB", "CB", "CB", "CM", "CM", "CM"] as const).map((position, index) => ({ position, points: 10, index })),
      ...[30, 20, 10].map((points, index) => ({ position: index < 2 ? ("ST" as const) : ("CAM" as const), points, index: 8 + index })),
      // Neither a dash nor a minus adds to it.
      { position: "GK" as const, points: null, index: 11 },
      { position: "CB" as const, points: -5, index: 12 },
    ].map(({ position, points, index }) => ({ pick: index + 1, teamId: teams[0], playerCode: index + 1, positions: [position], points }));
    expect(draftReportOf([teams[0]], squad, [formation("4-4-2"), formation("4-3-1-2")]).squads[0]).toEqual({
      teamId: teams[0],
      bestEleven: 140,
      keeper: 10,
      defence: 40,
      midfield: 30,
      attack: 60,
      wholeSquad: 135,
      shortOf: ["fullBack"],
    });
  });
});

describe("the report as a league reads it (S04.70, S04.71)", () => {
  let t: TestConvex;
  let leagueId: Id<"leagues">;
  let teams: Id<"teams">[];
  const LAST_SEASON = TESTS_SEASON - 1;
  // Ann drafts a CM (1) and an ST (4), Bob a CM (2) and a GK (3).
  const DRAFTED: { code: number; team: number; positions: Position[] }[] = [
    { code: 1, team: 0, positions: ["CM"] },
    { code: 2, team: 1, positions: ["CM"] },
    { code: 3, team: 1, positions: ["GK"] },
    { code: 4, team: 0, positions: ["ST"] },
  ];
  const read = async (season?: "this" | "last") => (await actingAs(t, ANN)).query(api.draft.draftReport.report, { leagueId, ...(season && { season }) });
  const makePicks = (count: number) =>
    t.run(async (ctx) => {
      for (const [index, { code, team, positions }] of DRAFTED.slice(0, count).entries()) {
        await ctx.db.insert("draftPicks", { leagueId, pick: index + 1, teamId: teams[team], playerCode: code, at: Date.now(), positions });
      }
    });

  beforeEach(async () => {
    ({ t, leagueId, teams } = await freshLeague({ managers: [ANN, BOB] }));
    await draftStarted(t, leagueId, teams, 2);
    await t.run(async (ctx) => {
      // A match this season, not yet played; last season's points for three of the four.
      await ctx.db.insert("fixtures", { code: 1, gameweek: 1, homeClubCode: 1, awayClubCode: 2, kickoff: Date.UTC(TESTS_SEASON, 7, 20), competition: PREMIER_LEAGUE });
      await insertSeasonPoints(ctx, LAST_SEASON, 1, { CM: 40 });
      await insertSeasonPoints(ctx, LAST_SEASON, 2, { CM: 90 });
      await insertSeasonPoints(ctx, LAST_SEASON, 4, { ST: 70 });
    });
  });

  test("S04.69: no report before the draft is over, nor once the league isn't drafting", async () => {
    await makePicks(3);
    expect(await read()).toBeNull();
    await t.run(async (ctx) => {
      const draft = (await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)).unique())!;
      await ctx.db.replace("drafts", draft._id, { leagueId, notDrafting: Date.now() });
    });
    expect(await read()).toBeNull();
  });

  test("S04.71: with no match played it opens on last season, a player with no points a dash in neither list", async () => {
    await makePicks(4);
    const report = (await read())!;
    expect(report).toMatchObject({ opensOn: "last", season: "last", seasons: { this: TESTS_SEASON, last: LAST_SEASON } });
    // Ranks: Bob's CM 90 first, Ann's ST 70 second, Ann's CM 40 third; Bob's GK (3) has none.
    expect(report.steals).toEqual([{ pick: 4, teamId: teams[0], playerCode: 4, points: 70, rank: 2 }, { pick: 2, teamId: teams[1], playerCode: 2, points: 90, rank: 1 }]);
    expect(report.tooEarly).toEqual([{ pick: 1, teamId: teams[0], playerCode: 1, points: 40, rank: 3 }]);
    expect(report.squads.map(({ teamId, bestEleven, wholeSquad }) => ({ teamId, bestEleven, wholeSquad }))).toEqual([
      { teamId: teams[0], bestEleven: 110, wholeSquad: 110 },
      { teamId: teams[1], bestEleven: 90, wholeSquad: 90 },
    ]);
  });

  test("S04.71: once a match this season has points it opens on this season, last still there to switch to", async () => {
    await makePicks(4);
    await t.run((ctx) => insertSeasonPoints(ctx, TESTS_SEASON, 3, { GK: 6 }));
    // Only Bob's GK (pick 3) has points this season: rank 1, a steal by two.
    expect(await read()).toMatchObject({ opensOn: "this", season: "this", steals: [{ pick: 3, teamId: teams[1], playerCode: 3, points: 6, rank: 1 }], tooEarly: [] });
    expect((await read())!.squads.find(({ teamId }) => teamId === teams[1])).toMatchObject({ bestEleven: 6, keeper: 6 });
    expect(await read("last")).toMatchObject({ opensOn: "this", season: "last" });
  });

  test("S04.71: the board's points follow the season switch, a dash for a pick with none held", async () => {
    await makePicks(4);
    await t.run((ctx) => insertSeasonPoints(ctx, TESTS_SEASON, 3, { GK: 6 }));
    expect((await read("last"))!.board).toEqual([
      { pick: 1, points: 40 },
      { pick: 2, points: 90 },
      { pick: 3, points: null },
      { pick: 4, points: 70 },
    ]);
    expect((await read("this"))!.board).toEqual([
      { pick: 1, points: null },
      { pick: 2, points: null },
      { pick: 3, points: 6 },
      { pick: 4, points: null },
    ]);
  });

  test("S04.55: the report says when the draft started and the first gameweek whose deadline fell after it", async () => {
    await makePicks(4);
    const startAt = (at: number) =>
      t.run(async (ctx) => {
        const draft = (await ctx.db.query("drafts").withIndex("by_leagueId", (q) => q.eq("leagueId", leagueId)).unique())!;
        await ctx.db.patch("drafts", draft._id, { started: { ...draft.started!, at } });
      });
    await t.run((ctx) =>
      ctx.db.insert("fixtures", { code: 2, gameweek: 2, homeClubCode: 1, awayClubCode: 2, kickoff: Date.UTC(TESTS_SEASON, 7, 27), competition: PREMIER_LEAGUE }),
    );
    const beforeTheSeason = Date.UTC(TESTS_SEASON, 7, 1);
    await startAt(beforeTheSeason);
    expect((await read())!.drafted).toEqual({ at: beforeTheSeason, beforeGameweek: 1 });
    const afterGameweekOne = Date.UTC(TESTS_SEASON, 7, 21);
    await startAt(afterGameweekOne);
    expect((await read())!.drafted).toEqual({ at: afterGameweekOne, beforeGameweek: 2 });
    await startAt(Date.UTC(TESTS_SEASON, 8, 1));
    expect((await read())!.drafted.beforeGameweek).toBeNull();
  });

  test("S04.70: a player signed or sold since keeps counting for the team that drafted him", async () => {
    await makePicks(4);
    const before = await read();
    // Bob sells his CM (2) to Ann's squad, and signs a free agent with points.
    await t.run(async (ctx) => {
      await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[0], playerCode: 2 });
      await ctx.db.insert("squadPlayers", { leagueId, teamId: teams[1], playerCode: 99 });
      await insertSeasonPoints(ctx, LAST_SEASON, 99, { CM: 500 });
    });
    expect(await read()).toEqual(before);
    expect(before!.squads.find(({ teamId }) => teamId === teams[1])).toMatchObject({ midfield: 90 });
  });
});
