import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Lineup } from "../../../convex/lineup/lineup";
import { problemWords } from "../../../convex/lineup/lineupWords";
import { lineupInGameweek, pickFirstLineupAgain } from "../../../convex/lineup/lineups";
import { setLines } from "../../support/convex/footballRows.harness";
import { lineLimitsOf } from "../../../convex/rules/firstRules";
import { tacticsOf } from "../../support/convex/screenReads.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, COMMISSIONER, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { asAdmin } from "../../support/convex/positionsSync.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { FOUR_FOUR_TWO, holdSquad, nameOf, NEXT, saved, sent, setOnLines, SQUAD_CLUB } from "../../support/convex/lineupSquad.harness";

// Saving a classic league's lineup (spec/22, The lineup): it stands on each starter's line inside
// the league's line limits alone, whatever cell he is put in (`S22.8`, `S22.9`).

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic: true, before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
  // The 4-4-2's men: GK, four DEF, four CM and two FWD.
  await t.run((ctx) => setLines(ctx));
});

const annSaves = async (lineup: Lineup) => (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: sent(lineup) });

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area);
const [defender] = inArea("defence");
const [striker] = inArea("attack");
const [oneMidfielder, otherMidfielder] = inArea("midfield");

test("S22.8 any eleven whose lines sit inside the limits stand: a defender and a striker swapped into each other's cells are saved, as no cell or position is read", async () => {
  const swapped: Lineup = {
    ...FOUR_FOUR_TWO,
    starters: FOUR_FOUR_TWO.starters.map((starter) => {
      if (starter === striker) return { ...striker, playerCode: defender.playerCode };
      if (starter === defender) return { ...defender, playerCode: striker.playerCode };
      return starter;
    }),
  };
  expect(await annSaves(swapped)).toBe(NEXT);
  expect(await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT))).toEqual(saved(setOnLines(swapped), NEXT));
});

test("S22.9, S22.21 the Tactics tab is sent each player's line, none for one without it, and the league's limits on each", async () => {
  await t.run(async (ctx) => {
    const row = await ctx.db.query("playerPositions").filter((q) => q.eq(q.field("code"), striker.playerCode)).unique();
    await ctx.db.patch("playerPositions", row!._id, { line: undefined, set: [], starts: [] });
  });
  // The club holdSquad puts every player at.
  await t.run((ctx) => ctx.db.insert("clubs", { code: 1, name: "Arsenal", shortName: "ARS" }));
  const tactics = await tacticsOf(await actingAs(t, ANN), leagueId);
  if (tactics.kind !== "open") throw new Error("expected an open gameweek");
  expect(tactics.lineLimits).toEqual(lineLimitsOf({}));
  const lineOf = new Map(tactics.squad.map(({ playerCode, line }) => [playerCode, line]));
  expect(lineOf.get(defender.playerCode)).toBe("DEF");
  expect(lineOf.get(striker.playerCode)).toBeNull();
});

test("S22.21 a new signing the admin set at ST by hand, with no starts or label, is benched when assigned to a first lineup of ten men with lines, not put into the striker's place free", async () => {
  const signing = { code: 500, name: "Signing", fullName: "New Signing", clubCode: SQUAD_CLUB.code };
  await t.run(async (ctx) => {
    // The striker and the bench gone: ten men with lines, so no eleven stands without the signing.
    for (const playerCode of [striker.playerCode, ...FOUR_FOUR_TWO.bench]) {
      const row = await ctx.db.query("squadPlayers").withIndex("by_leagueId_and_playerCode", (q) => q.eq("leagueId", leagueId).eq("playerCode", playerCode)).unique();
      await ctx.db.delete("squadPlayers", row!._id);
    }
    await ctx.db.insert("clubs", SQUAD_CLUB);
    await ctx.db.insert("players", signing);
    // Its first lineup picked afresh with every line now set: the one holdSquad picked had none, so benched everyone.
    for (const row of await ctx.db.query("lineups").collect()) await ctx.db.delete("lineups", row._id);
    await pickFirstLineupAgain(ctx, leagueId, annsTeam);
  });
  await (await asAdmin(t)).mutation(api.positions.playerPositions.setPosition, { code: signing.code, position: "ST" });
  await (await actingAs(t, COMMISSIONER)).mutation(api.squads.squads.assign, { leagueId, playerCode: signing.code, teamId: annsTeam });
  const lineup = (await t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, NEXT)))!;  expect(lineup.starters.map(({ playerCode }) => playerCode)).not.toContain(signing.code);
  expect(lineup.bench).toContain(signing.code);
});

test("S22.9 a lineup starting more of a line than its limit is refused: two midfielders moved to FWD make four up front, past the first limit of three", async () => {
  await t.run((ctx) => setLines(ctx, new Map([[oneMidfielder.playerCode, "FWD"], [otherMidfielder.playerCode, "FWD"]])));
  const reason = problemWords({ kind: "lineAboveMaximum", line: "FWD", starterCount: 4, maximum: 3 }, nameOf);
  await expectRefused(annSaves(FOUR_FOUR_TWO), reason);
});
