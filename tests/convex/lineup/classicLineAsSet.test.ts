import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import type { Lineup } from "../../../convex/lineup/lineup";
import { problemWords } from "../../../convex/lineup/lineupWords";
import { lineupInGameweek } from "../../../convex/lineup/lineups";
import type { Start } from "../../../convex/positions/positions";
import type { Line } from "../../../convex/shared/lineNames";
import { setLines } from "../../support/convex/footballRows.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, COMMISSIONER, freshLeague, lettersTo, type TestConvex } from "../../support/convex/leagues.harness";
import { CENTRE_BACK, HOLDING, LEFT_WINGER, played, times, type Place } from "../../support/convex/positionStarts.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { availabilityIs, FOUR_FOUR_TWO, holdSquad, nameOf, NEXT, passNextDeadline, REVERSED_BENCH, sent, squadMoves } from "../../support/convex/lineupSquad.harness";

// A classic league's line count is weighed on the line each starter left in place was set on, and
// a man coming on on his line today (spec/22 `S22.6`, `S22.11`, `S22.12`; #4496): a bench man
// once moved off DEF never fills a DEF gap, and a starter whose line changed by any route, his
// first starts after a label or a flip in his most-started line, never costs his manager the eleven.

const inArea = (area: string) => FOUR_FOUR_TWO.starters.filter((starter) => starter.area === area).map(({ playerCode }) => playerCode);
const [DROPPED_DEFENDER, , , MADE_MIDFIELDER] = inArea("defence");
const [SIGNING, MADE_MIDFIELD_STRIKER] = inArea("attack");
/** First on the bench: ten starts at DEF, then six in a row at CM, so a run moved him to CM. */
const [MOVED_OFF_DEFENCE, BENCH_DEFENDER] = FOUR_FOUR_TWO.bench;
/** A striker's place on a 4-2-3-1 sheet: its line 4. */
const CENTRE_FORWARD: Place = { formation: "4-2-3-1", line: 4, place: 0 };

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], classic: true, before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
});

const annSaves = async (lineup: Lineup) => (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: sent(lineup) });
const heldFor = (gameweek: number) => t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek));
const startersOf = async (gameweek: number) => (await heldFor(gameweek)).starters.map(({ playerCode }) => playerCode);
/** His positions row as the feed and the admin leave it: no admin line, these starts, this label. */
const asFed = (playerCode: number, starts: Start[], plLabel?: string) =>
  t.run(async (ctx) => {
    const row = (await ctx.db.query("playerPositions").collect()).find(({ code }) => code === playerCode)!;
    await ctx.db.patch("playerPositions", row._id, { line: undefined, starts, plLabel });
  });
const deadlinePasses = async () => {
  await passNextDeadline(t);
  vi.advanceTimersByTime(0);
  await t.finishInProgressScheduledFunctions();
};

describe("S22.11 S22.6 a bench man a run moved off DEF, with three DEF starting, the fewest allowed", () => {
  const setUp = async (benchDefender: Line) => {
    // GK, three DEF, five CM and two FWD.
    await t.run((ctx) => setLines(ctx, new Map<number, Line>([[MADE_MIDFIELDER, "CM"], [BENCH_DEFENDER, benchDefender]])));
    await asFed(MOVED_OFF_DEFENCE, played(...times(CENTRE_BACK, 10), ...times(HOLDING, 6)));
    expect(await annSaves(FOUR_FOUR_TWO)).toBe(NEXT);
  };

  test("S22.11 S05.79 a defender dropped brings on the next man in bench order, a DEF, never the man moved off DEF", async () => {
    await setUp("DEF");
    await (await squadMoves(t, leagueId, COMMISSIONER)).release(DROPPED_DEFENDER);
    const starters = await startersOf(NEXT);
    expect(starters).toContain(BENCH_DEFENDER);
    expect(starters).not.toContain(MOVED_OFF_DEFENCE);
  });

  test("S22.11 at the deadline in Away mode a defender out is swapped for the DEF behind him, never the man moved off DEF", async () => {
    await setUp("DEF");
    await (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on: true });
    await availabilityIs(t, DROPPED_DEFENDER, "out");
    await deadlinePasses();
    const starters = await startersOf(NEXT);
    expect(starters).toContain(BENCH_DEFENDER);
    expect(starters).not.toContain(MOVED_OFF_DEFENCE);
  });

  test("S22.12 with only the man moved off DEF able to come on, the dropped defender's slot stays empty", async () => {
    await setUp("CM");
    await (await squadMoves(t, leagueId, COMMISSIONER)).release(DROPPED_DEFENDER);
    const held = await heldFor(NEXT);
    expect(held.starters.map(({ playerCode }) => playerCode)).not.toContain(MOVED_OFF_DEFENCE);
    expect(held.vacated.map(({ playerCode }) => playerCode)).toEqual([DROPPED_DEFENDER]);
  });
});

// Four DEF, five CM and the signing the only FWD, FWD's fewest allowed being one; he then turns AM.
const changes = [
  ["a FWD by his label ('Attacker') who turns AM after his first start on the wing", [], played(LEFT_WINGER), "Attacker"],
  ["a man with one start up front and then one on the wing, his most-started line flipping to the newest", played(CENTRE_FORWARD), played(CENTRE_FORWARD, LEFT_WINGER), undefined],
] as const;

describe.each(changes)("S22.6 S22.24 S06.7 the only FWD, %s, left in place", (_, startsAtSave, startsAfter, plLabel) => {
  beforeEach(async () => {
    await t.run((ctx) => setLines(ctx, new Map<number, Line>([[MADE_MIDFIELD_STRIKER, "CM"]])));
    await asFed(SIGNING, [...startsAtSave], plLabel);
    expect(await annSaves(FOUR_FOUR_TWO)).toBe(NEXT);
    await asFed(SIGNING, [...startsAfter], plLabel);
  });

  test("S22.6 S06.7 doesn't stop a bench reorder saving, though FWD is now short", async () => {
    expect(await annSaves(REVERSED_BENCH)).toBe(NEXT);
  });

  test("S22.6 S06.7 never makes the eleven illegal at the deadline: the same eleven stands, an out midfielder left to the auto-subs, and no letter goes out", async () => {
    // Out, so a lineup the deadline took as illegal would be picked again without him.
    await availabilityIs(t, inArea("midfield")[0], "out");
    const lettersBefore = await lettersTo(t, ANN);
    await deadlinePasses();
    expect(await startersOf(NEXT)).toEqual(FOUR_FOUR_TWO.starters.map(({ playerCode }) => playerCode));
    expect(await lettersTo(t, ANN)).toEqual(lettersBefore);
  });

  test("S22.6 S06.7 a sixth CM the manager brings on for a defender himself is still refused", async () => {
    const [benchMidfielder] = FOUR_FOUR_TWO.bench;
    const sixthMidfielder: Lineup = {
      starters: FOUR_FOUR_TWO.starters.map((starter) => (starter.playerCode === DROPPED_DEFENDER ? { ...starter, playerCode: benchMidfielder } : starter)),
      bench: FOUR_FOUR_TWO.bench.map((code) => (code === benchMidfielder ? DROPPED_DEFENDER : code)),
    };
    const refusal = [
      problemWords({ kind: "lineAboveMaximum", line: "CM", starterCount: 6, maximum: 5 }, nameOf),
      problemWords({ kind: "lineBelowMinimum", line: "FWD", starterCount: 0, minimum: 1 }, nameOf),
    ].join(" ");
    await expectRefused(annSaves(sixthMidfielder), refusal);
  });
});
