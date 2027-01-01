import { beforeEach, describe, expect, test, vi } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { WEEK_MS } from "../../../convex/shared/time";
import type { Area, Lane } from "../../../convex/lineup/pitch";
import type { Lineup } from "../../../convex/lineup/lineup";
import { problemWords } from "../../../convex/lineup/lineupWords";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { expectRefused } from "../../support/convex/test.harness";
import { actingAs, type TestConvex, ANN, freshLeague } from "../../support/convex/leagues.harness";
import { BENCH_POSITION, FOUR_FOUR_TWO, holdSquad, nameOf, NEXT, passNextDeadline, playOnlyIn, REVERSED_BENCH, sent } from "../../support/convex/lineupSquad.harness";

// A starter who loses a position stays where he stands (spec/06, When positions change), and the
// rest of his manager's lineup still saves for that gameweek; after its deadline he must be moved
// (Craig, 11 Nov 2026, on #1589).

/** The 4-4-2's first centre-back, who loses CB and plays only the bench's position: at the back nobody
 *  stands out of position (spec/06 `S06.20`), as he could in midfield or attack. */
const LOSES_HIS = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "defence")[1].playerCode;
const NEXT_TO_HIM = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "defence")[2].playerCode;
/** A central midfielder who also plays centre-back, and so can take his place. */
const COVER = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "midfield")[2].playerCode;
/** A midfielder the first bench player, a CM, can stand in for. */
const OUT_MIDFIELDER = FOUR_FOUR_TWO.starters.find(({ area }) => area === "midfield")!.playerCode;
const stoodAt = FOUR_FOUR_TWO.starters.find(({ playerCode }) => playerCode === LOSES_HIS)!;

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await holdSquad(t, leagueId, annsTeam);
  await playOnlyIn(t, [COVER], [BENCH_POSITION, "CB"]);
  await save(FOUR_FOUR_TWO);
  await t.run(async (ctx) => {
    const row = (await ctx.db.query("playerPositions").collect()).find(({ code }) => code === LOSES_HIS)!;
    await ctx.db.patch("playerPositions", row._id, { set: [BENCH_POSITION], removed: ["CB"] });
  });
});

const save = async (lineup: Lineup) => (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: sent(lineup) });
/** The eleven with these two in each other's cells. */
const swapping = (one: number, other: number): Lineup["starters"] => {
  const cellOf = (playerCode: number) => FOUR_FOUR_TWO.starters.find((starter) => starter.playerCode === playerCode)!;
  return FOUR_FOUR_TWO.starters.map((starter) =>
    starter.playerCode === one ? { ...cellOf(other), playerCode: one } : starter.playerCode === other ? { ...cellOf(one), playerCode: other } : starter,
  );
};
/** The two centre-backs swapped: the one who lost CB moved to the other's cell. */
const SWAPPED: Lineup = { ...FOUR_FOUR_TWO, starters: swapping(LOSES_HIS, NEXT_TO_HIM) };
const outOfPosition = (lineup: Lineup) => {
  const { area, lane } = lineup.starters.find(({ playerCode }) => playerCode === LOSES_HIS)!;
  return problemWords({ kind: "outsideHisAreas", playerCode: LOSES_HIS, area: area as Area, lane: lane as Lane, positions: [BENCH_POSITION] }, nameOf);
};
/** Runs the jobs due now, the auto team's among them. */
const runDue = async () => {
  vi.advanceTimersByTime(0);
  await t.finishInProgressScheduledFunctions();
};
const rowFor = (gameweek: number) => t.run(async (ctx) => (await ctx.db.query("lineups").collect()).find((row) => row.teamId === annsTeam && row.fromGameweek === gameweek));

// Other changes still save for that gameweek only (`S06.7`).
describe("a starter who lost a position, left where he stands", () => {
  test("doesn't stop another change saving, again and again before the deadline", async () => {
    expect(await save(REVERSED_BENCH)).toBe(NEXT);
    expect(await save(FOUR_FOUR_TWO)).toBe(NEXT);

    const row = await rowFor(NEXT);
    expect(row?.starters.find(({ playerCode }) => playerCode === LOSES_HIS)).toMatchObject({ area: stoodAt.area, lane: stoodAt.lane });
    expect(row?.keptOutOfPosition).toEqual([LOSES_HIS]);
  });

  test("is refused once moved to another cell he doesn't play", async () => {
    await expectRefused(save(SWAPPED), outOfPosition(SWAPPED));
  });

  test("is refused in words once moved with no positions row at all (#1757)", async () => {
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").collect()).find(({ code }) => code === LOSES_HIS)!;
      await ctx.db.delete("playerPositions", row._id);
    });
    await expectRefused(save(SWAPPED), `${nameOf(LOSES_HIS)} has no positions, so he can't play right-centre in defence.`);
  });

  test("must be moved once the deadline has passed, and the lineup saves once he is", async () => {
    await save(REVERSED_BENCH);
    await passNextDeadline(t);

    await expectRefused(save(FOUR_FOUR_TWO), outOfPosition(FOUR_FOUR_TWO));
    // He and the midfielder who covers for him swapped: he stands in midfield, which his CM plays.
    const moved: Lineup = { ...FOUR_FOUR_TWO, starters: swapping(LOSES_HIS, COVER) };
    expect(await save(moved)).toBe(NEXT + 1);
    expect((await rowFor(NEXT + 1))?.keptOutOfPosition).toBeUndefined();
  });

  // Craig, 11 Nov 2026, on #1789: the auto team picking the gameweek between gives no grace back.
  test("must still be moved after the auto team set the gameweek between and left him there", async () => {
    await save(REVERSED_BENCH);
    await passNextDeadline(t);
    await runDue();
    await (await actingAs(t, ANN)).mutation(api.lineup.autoTeam.set, { leagueId, teamId: annsTeam, on: true });
    // An out midfielder, so the auto team sets gameweek NEXT + 1's lineup, the centre-back where he stands.
    await t.run(async (ctx) => {
      const player = (await ctx.db.query("players").withIndex("by_code", (q) => q.eq("code", OUT_MIDFIELDER)).unique())!;
      await ctx.db.patch("players", player._id, { availability: "out" });
    });
    vi.advanceTimersByTime(WEEK_MS);
    await t.run((ctx) => recordPassedDeadlines(ctx));
    await runDue();
    const autoRow = await rowFor(NEXT + 1);
    expect(autoRow?.starters.map(({ playerCode }) => playerCode)).not.toContain(OUT_MIDFIELDER);
    expect(autoRow?.keptOutOfPosition).toEqual([LOSES_HIS]);

    await expectRefused(save(FOUR_FOUR_TWO), outOfPosition(FOUR_FOUR_TWO));
  });

  test("still saves after the deadline when no save kept him before it", async () => {
    await passNextDeadline(t);
    expect(await save(REVERSED_BENCH)).toBe(NEXT + 1);
  });

  test("S05.69 is refused even where he stands once he has lost his last position, and saves once benched", async () => {
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("playerPositions").collect()).find(({ code }) => code === LOSES_HIS)!;
      await ctx.db.patch("playerPositions", row._id, { set: [], approved: [], starts: [], removed: ["CB", BENCH_POSITION] });
    });
    const words = problemWords({ kind: "outsideHisAreas", playerCode: LOSES_HIS, area: stoodAt.area as Area, lane: stoodAt.lane as Lane, positions: [] }, nameOf);
    await expectRefused(save(FOUR_FOUR_TWO), words);

    // Benched for the first bench player, a CM, who takes the place of the midfielder covering at the back.
    const [sub, ...rest] = FOUR_FOUR_TWO.bench;
    const benched: Lineup = {
      starters: swapping(LOSES_HIS, COVER).map((starter) => (starter.playerCode === LOSES_HIS ? { ...starter, playerCode: sub } : starter)),
      bench: [LOSES_HIS, ...rest],
    };
    expect(await save(benched)).toBe(NEXT);
  });
});
