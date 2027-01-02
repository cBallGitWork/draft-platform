import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { LeagueRules } from "../../../convex/rules/leagueRulesShape";
import { refusals } from "../../../convex/shared/leagueAccess";
import { PREMIER_LEAGUE } from "../../../convex/shared/competitions";
import { ARSENAL, CHELSEA, insertClubs, insertPlayers, type HeldPlayer, insertSeasonPoints, setLines } from "../../support/convex/footballRows.harness";
import { changeRules, HELD_FIRST_RULES, holdGameweeks, NO_AREA_MINIMUMS, rulesWith } from "../../support/convex/leagueRules.harness";
import { documentsReadBy, expectRefused } from "../../support/convex/test.harness";
import { COMMISSIONER, OUTSIDER, type TestConvex, ANN, BOB, freshLeague } from "../../support/convex/leagues.harness";
import { draftSteps } from "../../support/convex/draft.harness";

// The draft room's players list's legal flag (spec/04, The draft room; #1099): the players the
// reader's team can't take as its next pick, and why, by the pick's own rule, while the draft runs.

let t: TestConvex;
let leagueId: Id<"leagues">;

const player = (code: number, clubId: number, position: HeldPlayer["positions"][number]): HeldPlayer => ({
  playerId: code,
  name: `Player ${code}`,
  fullName: `Player ${code}`,
  clubId,
  positions: [position],
});
const ARSENAL_MID = player(101, ARSENAL.clubId, "CM");
const ARSENAL_STRIKER = player(102, ARSENAL.clubId, "ST");
const CHELSEA_MID = player(201, CHELSEA.clubId, "CM");
const CHELSEA_KEEPER = player(202, CHELSEA.clubId, "GK");

const setSquadRules = (squad: Partial<LeagueRules["squad"]>) =>
  t.run(async (ctx) => {
    for (const row of await ctx.db.query("leagueRules").withIndex("by_leagueId_and_fromGameweek", (q) => q.eq("leagueId", leagueId)).collect()) {
      await ctx.db.patch("leagueRules", row._id, {
        rules: { ...row.rules!, squad: { size: { minimum: 1, maximum: 2 }, minimumByArea: null, maxPerClub: null, ...squad } },
      });
    }
  });

const { as, start, pickAndWait: pick } = draftSteps(() => ({ t, leagueId }));
const greyedOut = async (email: string) => (await as(email)).query(api.draft.draftPlayers.greyedOut, { leagueId });
const byCode = (greyed: { playerId: number }[]) => [...greyed].sort((one, other) => one.playerId - other.playerId);

beforeEach(async () => {
  ({ t, leagueId } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5 }));
  await t.run(async (ctx) => {
    await insertClubs(ctx, [ARSENAL, CHELSEA]);
    await insertPlayers(ctx, [ARSENAL_MID, ARSENAL_STRIKER, CHELSEA_MID, CHELSEA_KEEPER]);
  });
});

describe("the players a team can't take", () => {
  test("are none before the draft starts", async () => {
    await setSquadRules({ maxPerClub: 1 });
    expect(await greyedOut(ANN)).toEqual([]);
  });

  test("are those of a club the team is at the maximum for, whoever is on the clock", async () => {
    await setSquadRules({ maxPerClub: 1 });
    await start();
    await pick(ANN, ARSENAL_MID.playerId);

    expect(byCode(await greyedOut(ANN))).toEqual([
      { playerId: ARSENAL_MID.playerId, reason: "clubFull" },
      { playerId: ARSENAL_STRIKER.playerId, reason: "clubFull" },
    ]);
    expect(await greyedOut(BOB)).toEqual([]);
  });

  test("are every outfielder when the last pick must fill an area's minimum", async () => {
    await setSquadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    await start();
    await pick(ANN, ARSENAL_MID.playerId);

    expect(byCode(await greyedOut(ANN))).toEqual([
      { playerId: ARSENAL_MID.playerId, reason: "areasShort" },
      { playerId: ARSENAL_STRIKER.playerId, reason: "areasShort" },
      { playerId: CHELSEA_MID.playerId, reason: "areasShort" },
    ]);
  });

  test("S22.10 are none in a classic league, which takes midfielders with every pick, even one whose draft started with minimums before #4420", async () => {
    ({ t, leagueId } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5, classic: true }));
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL, CHELSEA]);
      await insertPlayers(ctx, [ARSENAL_MID, ARSENAL_STRIKER, CHELSEA_MID, CHELSEA_KEEPER]);
      await setLines(ctx);
    });
    await setSquadRules({ minimumByArea: { ...NO_AREA_MINIMUMS, goalkeeper: 1 } });
    await start();
    await pick(ANN, ARSENAL_MID.playerId);

    expect(await greyedOut(ANN)).toEqual([]);
    await pick(BOB, CHELSEA_KEEPER.playerId);
    await pick(BOB, ARSENAL_STRIKER.playerId);
    await pick(ANN, CHELSEA_MID.playerId);
  });

  test("S04.74 are none with no club maximum and no area minimum, and in a classic league, with no eleven to field, no player is read to say so", async () => {
    await setSquadRules({ maxPerClub: null, minimumByArea: null });
    await start();
    await pick(ANN, ARSENAL_MID.playerId);
    // Squads of two can't field eleven whoever is picked, so the eleven greys no one either.
    expect(await greyedOut(BOB)).toEqual([]);

    ({ t, leagueId } = await freshLeague({ managers: [ANN, BOB], maxTeams: 5, classic: true }));
    await t.run(async (ctx) => {
      await insertClubs(ctx, [ARSENAL, CHELSEA]);
      await insertPlayers(ctx, [ARSENAL_MID, ARSENAL_STRIKER, CHELSEA_MID, CHELSEA_KEEPER]);
      await setLines(ctx);
    });
    await setSquadRules({ maxPerClub: null, minimumByArea: null });
    await start();
    await pick(ANN, ARSENAL_MID.playerId);

    const reads = async () => documentsReadBy(await as(BOB), (ctx) => ctx.runQuery(api.draft.draftPlayers.greyedOut, { leagueId }));
    const before = await reads();
    expect(before.output).toEqual([]);
    // Two more players held, and the read is no bigger.
    await t.run((ctx) => insertPlayers(ctx, [player(301, ARSENAL.clubId, "ST"), player(302, CHELSEA.clubId, "ST")]));
    expect(await reads()).toEqual(before);
  });

  test("are every player for a team with no picks left, with no club maximum or area minimum too", async () => {
    await setSquadRules({ size: { minimum: 1, maximum: 1 } });
    await start();
    await pick(ANN, ARSENAL_MID.playerId);

    const everyone = [ARSENAL_MID, ARSENAL_STRIKER, CHELSEA_MID, CHELSEA_KEEPER].map(({ playerId }) => ({ playerId, reason: "squadFull" }));
    expect(byCode(await greyedOut(ANN))).toEqual(everyone);
    expect(await greyedOut(BOB)).toEqual([]);
  });

  test("are none for a commissioner who runs no team, and none once the draft is over", async () => {
    await setSquadRules({ maxPerClub: 1, size: { minimum: 1, maximum: 1 } });
    await start();
    expect(await greyedOut(COMMISSIONER)).toEqual([]);
    await pick(ANN, ARSENAL_MID.playerId);
    await pick(BOB, CHELSEA_MID.playerId);
    expect(await greyedOut(ANN)).toEqual([]);
  });

  test("are refused to anyone outside the league", async () => {
    await expectRefused(greyedOut(OUTSIDER), refusals.notInLeague);
  });
});

describe("the players the team on the clock can't take, for the commissioner's Pick for (#1475)", () => {
  const greyedOnTheClock = async (email: string) => (await as(email)).query(api.draft.draftPlayers.greyedOnTheClock, { leagueId });

  test("are none before the draft starts", async () => {
    await setSquadRules({ maxPerClub: 1 });
    expect(await greyedOnTheClock(COMMISSIONER)).toEqual([]);
  });

  test("follow the team on the clock's squad rules, not the commissioner's", async () => {
    await setSquadRules({ maxPerClub: 1 });
    await start();
    await pick(ANN, ARSENAL_MID.playerId);
    // Bob is on the clock, twice by the snake: his squad, not Ann's, greys the list.
    expect(await greyedOnTheClock(COMMISSIONER)).toEqual([]);
    await pick(BOB, CHELSEA_MID.playerId);
    expect(byCode(await greyedOnTheClock(COMMISSIONER))).toEqual([
      { playerId: CHELSEA_MID.playerId, reason: "clubFull" },
      { playerId: CHELSEA_KEEPER.playerId, reason: "clubFull" },
    ]);
  });

  test("are refused to a manager who doesn't run the league", async () => {
    await expectRefused(greyedOnTheClock(ANN), refusals.notRunner);
  });
});

describe("the draft room's figures", () => {
  const figuresOf = async (email: string) => (await as(email)).query(api.draft.draftPlayers.figures, { leagueId });
  /** The club maximum is the board's, which already reads the draft's row, so a pick never reruns
   *  the figures (#1537). */
  const clubMaximumOf = async (email: string) => (await (await as(email)).query(api.draft.draftBoard.ofLeague, { leagueId })).maxPerClub;
  const byCodeOf = <Figure extends { playerId: number }>(figures: { players: Figure[] }) => new Map(figures.players.map((each) => [each.playerId, each]));

  test("rank the admin's ranking first, then last season's points, newcomers last, with each one's overview", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("draftRanking", { players: [{ playerId: CHELSEA_KEEPER.playerId, rank: 1 }], uploadedAt: Date.now() });
      await insertSeasonPoints(ctx, 2025, ARSENAL_MID.playerId, { CM: 120 });
      await insertSeasonPoints(ctx, 2025, CHELSEA_MID.playerId, { CM: 150 });
      await insertSeasonPoints(ctx, 2025, CHELSEA_KEEPER.playerId, { GK: 90 });
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: 2025, playerId: ARSENAL_MID.playerId, stats: { appearances: 30, goals_scored: 4, assists: 6 } });
    });
    const figures = await figuresOf(ANN);
    const of = byCodeOf(figures);
    expect([CHELSEA_KEEPER, CHELSEA_MID, ARSENAL_MID, ARSENAL_STRIKER].map(({ playerId }) => of.get(playerId)?.rank)).toEqual([1, 2, 3, 4]);
    expect(of.get(CHELSEA_MID.playerId)?.lastSeasonPoints).toBe(150);
    expect(of.get(ARSENAL_STRIKER.playerId)?.lastSeasonPoints).toBeNull();
    expect(of.get(ARSENAL_MID.playerId)?.overview).toEqual({ appearances: 30, goals: 4, assists: 6, cleanSheets: 0 });
    expect(figures).toMatchObject({ lastSeason: 2025, statsSeason: 2025 });
  });

  test("S04.58: name this season once any of its matches is priced, last season's points still beside it", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("fixtures", { fixtureId: 1, gameweek: 20, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff: Date.UTC(2027, 0, 9) });
      await insertSeasonPoints(ctx, 2025, CHELSEA_MID.playerId, { CM: 150 });
    });
    expect(await figuresOf(ANN)).toMatchObject({ lastSeason: 2025, thisSeason: null });
    await t.run((ctx) => insertSeasonPoints(ctx, 2026, CHELSEA_MID.playerId, { CM: 40 }));
    const figures = await figuresOf(ANN);
    expect(figures).toMatchObject({ lastSeason: 2025, thisSeason: 2026 });
    expect(byCodeOf(figures).get(CHELSEA_MID.playerId)?.lastSeasonPoints).toBe(150);
  });

  test("S04.58: mid-season, give each player's games last season beside this season's overview, a newcomer none", async () => {
    await t.run(async (ctx) => {
      await ctx.db.insert("fixtures", { fixtureId: 1, gameweek: 20, homeClubId: ARSENAL.clubId, awayClubId: CHELSEA.clubId, kickoff: Date.UTC(2027, 0, 9) });
      await insertSeasonPoints(ctx, 2025, CHELSEA_MID.playerId, { CM: 150 });
      await insertSeasonPoints(ctx, 2026, CHELSEA_MID.playerId, { CM: 40 });
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: 2025, playerId: CHELSEA_MID.playerId, stats: { appearances: 36 } });
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: 2026, playerId: CHELSEA_MID.playerId, stats: { appearances: 11 } });
    });
    const of = byCodeOf(await figuresOf(ANN));
    expect(of.get(CHELSEA_MID.playerId)).toMatchObject({ lastSeasonGames: 36, overview: { appearances: 11 } });
    expect(of.get(ARSENAL_STRIKER.playerId)).toMatchObject({ lastSeasonPoints: null, lastSeasonGames: 0 });
  });

  test("S04.58: before a season starts, give last season's games only where they are the overview's own", async () => {
    await t.run(async (ctx) => {
      await insertSeasonPoints(ctx, 2025, CHELSEA_MID.playerId, { CM: 150 });
      await ctx.db.insert("playerSeasonStats", { competition: PREMIER_LEAGUE, season: 2025, playerId: CHELSEA_MID.playerId, stats: { appearances: 36 } });
    });
    expect(byCodeOf(await figuresOf(ANN)).get(CHELSEA_MID.playerId)).toMatchObject({ lastSeasonGames: 36, overview: { appearances: 36 } });
  });

  test("S04.46: keep a man's rank where it was when he is injured", async () => {
    await t.run(async (ctx) => {
      await insertSeasonPoints(ctx, 2025, ARSENAL_MID.playerId, { CM: 120 });
      await insertSeasonPoints(ctx, 2025, CHELSEA_MID.playerId, { CM: 150 });
      await ctx.db.insert("availabilitySettings", { playerId: CHELSEA_MID.playerId, availability: "out", sidelineKind: "injury" });
    });
    const of = byCodeOf(await figuresOf(ANN));
    expect([CHELSEA_MID, ARSENAL_MID].map(({ playerId }) => of.get(playerId)?.rank)).toEqual([1, 2]);
  });

  test("give the club maximum the draft picks by: the league's before the start, the one it started under after", async () => {
    await setSquadRules({ maxPerClub: 1 });
    expect((await clubMaximumOf(ANN))).toBe(1);
    await start();
    await setSquadRules({ maxPerClub: 2 });
    expect((await clubMaximumOf(ANN))).toBe(1);
  });

  test("before the start, give the club maximum of a change waiting for the next gameweek, which the draft would start under (#1130, S04.1)", async () => {
    await holdGameweeks(t, { next: 5 });
    expect(HELD_FIRST_RULES.squad.maxPerClub).not.toBe(1);
    expect(await changeRules(t, leagueId, rulesWith({ squad: { ...HELD_FIRST_RULES.squad, maxPerClub: 1 } }))).toBe(5);

    expect((await clubMaximumOf(ANN))).toBe(1);
  });

  test("are refused to anyone outside the league", async () => {
    await expectRefused(figuresOf(OUTSIDER), refusals.notInLeague);
  });
});
