import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Lineup } from "../../../convex/lineup/lineup";
import { problemWords } from "../../../convex/lineup/lineupWords";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import { setLines } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, freshLeague, lettersTo, type TestConvex } from "../../support/convex/leagues.harness";
import { CENTRE_BACK, HOLDING, played, times } from "../../support/convex/positionStarts.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { availabilityIs, FOUR_FOUR_TWO, holdSquad, lineInFourFourTwo, nameOf, NEXT, passNextDeadline, REVERSED_BENCH, saved, sent, setOnLines } from "../../support/convex/lineupSquad.harness";

// A classic league's starter whose line changes (spec/22 `S22.6`) works as a position change does
// (spec/06, When positions change, `S06.7`): he stays where he stands, a line count out only because
// of him never stops the rest saving that gameweek, nor makes the eleven illegal at its deadline;
// a limit the manager breaks himself is still refused (#4442).

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area).map(({ playerId }) => playerId);
const [MOVER, MADE_DEFENDER] = inArea("midfield");
const [STRIKER] = inArea("attack");
const [BENCH_DEFENDER] = FOUR_FOUR_TWO.bench;
/** `count` at DEF, past the first limit of five. */
const defendersPastLimit = (count: number) => problemWords({ kind: "lineAboveMaximum", line: "DEF", starterCount: count, maximum: 5 }, nameOf);

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic: true, before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
  // Five DEF, three CM and two FWD: DEF on its limit of five.
  await t.run((ctx) => setLines(ctx, new Map([[MADE_DEFENDER, "DEF"], [BENCH_DEFENDER, "DEF"]])));
  expect(await annSaves(FOUR_FOUR_TWO)).toBe(NEXT);
  // Ten starts at CM, then six in a row at DEF: he moves to DEF.
  await t.run(async (ctx) => {
    const row = (await ctx.db.query("playerPositions").collect()).find(({ playerId }) => playerId === MOVER)!;
    await ctx.db.patch("playerPositions", row._id, { line: undefined, starts: played(...times(HOLDING, 10), ...times(CENTRE_BACK, 6)) });
  });
});

const annSaves = async (lineup: Lineup) => (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: sent(lineup) });
const heldFor = (gameweek: number) => t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek));
const rowFor = (gameweek: number) => t.run(async (ctx) => (await ctx.db.query("lineups").collect()).find((row) => row.teamId === annsTeam && row.fromGameweek === gameweek));
/** A striker swapped for the bench's defender: the manager's own sixth DEF. */
const BENCH_DEFENDER_ON: Lineup = {
  starters: FOUR_FOUR_TWO.starters.map((starter) => (starter.playerId === STRIKER ? { ...starter, playerId: BENCH_DEFENDER } : starter)),
  bench: FOUR_FOUR_TWO.bench.map((code) => (code === BENCH_DEFENDER ? STRIKER : code)),
};

describe("S22.6 S06.7 a starter moved to another line, left where he stands", () => {
  test("S22.6 S06.7 doesn't stop a bench reorder saving, though his line is now past its limit", async () => {
    expect(await annSaves(REVERSED_BENCH)).toBe(NEXT);
    expect((await rowFor(NEXT))?.keptOutOfPosition).toEqual([MOVER]);
  });

  test("S22.6 S06.7 never makes the eleven illegal at the deadline: the same eleven stands, an out striker left to the auto-subs, and no letter goes out", async () => {
    // Out, so a lineup the deadline took as illegal would be picked again without him.
    await availabilityIs(t, STRIKER, "out");
    const lettersBefore = await lettersTo(t, ANN);
    await passNextDeadline(t);
    vi.advanceTimersByTime(0);
    await t.finishInProgressScheduledFunctions();
    // He is still set on CM, the line he stood on as she saved it (#4496).
    expect(await heldFor(NEXT)).toEqual(saved(setOnLines(FOUR_FOUR_TWO, (code) => (code === MADE_DEFENDER ? "DEF" : lineInFourFourTwo(code))), NEXT));
    expect(await lettersTo(t, ANN)).toEqual(lettersBefore);
  });

  test("S22.6 S06.7 a sixth DEF the manager brings on himself is still refused", async () => {
    await expectRefused(annSaves(BENCH_DEFENDER_ON), defendersPastLimit(7));
  });

  test("S22.6 S06.7 must be moved once the deadline after a save that kept him has passed", async () => {
    await annSaves(REVERSED_BENCH);
    await passNextDeadline(t);
    await expectRefused(annSaves(FOUR_FOUR_TWO), defendersPastLimit(6));
  });
});
