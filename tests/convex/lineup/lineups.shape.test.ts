import { beforeEach, describe, expect, test } from "vitest";
import type { Lineup } from "../../../convex/lineup/lineup";
import { lineupRefusals } from "../../../convex/lineup/lineupWords";
import { cellsOf, heldCell } from "../../../convex/lineup/pitch";
import { FIRST_PRESETS, inLawfulShape } from "../../../convex/lineup/presets";
import { expectRefused } from "../../support/convex/test.harness";
import { ANN } from "../../support/convex/leagues.harness";
import { presetCells } from "../../support/convex/lineup.harness";
import { FOUR_FOUR_TWO, lineupsLeague, type LineupsLeague, NEXT, REVERSED_BENCH, saved } from "../../support/convex/lineupSquad.harness";

// A lineup's shape always comes from a preset or a classic formation (spec/05 `S05.38`), or is the
// one its lineup already stands in after a man came on for one who left (`S05.76`; #4152).

/** 2-1-2-3-2: two at the back in a shape no formation has, which would score two at the back's
 *  values (`S05.19`). */
const MADE_UP = [
  ...cellsOf("goalkeeper", ["centre"]),
  ...cellsOf("defence", ["leftCentre", "rightCentre"]),
  ...cellsOf("defensiveMidfield", ["centre"]),
  ...cellsOf("midfield", ["leftCentre", "rightCentre"]),
  ...cellsOf("attackingMidfield", ["left", "centre", "right"]),
  ...cellsOf("attack", ["leftCentre", "rightCentre"]),
];

describe("the shape a lineup stands in (S05.38)", () => {
  test("S05.38: every preset is a lawful shape, and a made-up one isn't", () => {
    for (const { cells } of FIRST_PRESETS) expect(inLawfulShape(cells, FIRST_PRESETS, [])).toBe(true);
    expect(inLawfulShape(MADE_UP, FIRST_PRESETS, [])).toBe(false);
  });

  test("S05.76: the shape the lineup already stands in is lawful, though no preset has it", () => {
    expect(inLawfulShape(MADE_UP, FIRST_PRESETS, MADE_UP)).toBe(true);
  });

  test("S05.49: a preset with a slot left empty is still its shape", () => {
    expect(inLawfulShape(presetCells("4-4-2").slice(1), FIRST_PRESETS, [])).toBe(true);
  });
});

/** The 4-4-2 with its strike pair moved to centre and right-centre: a shape no preset has. */
const [leftStriker, rightStriker] = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "attack");
const SHIFTED: Lineup = {
  ...FOUR_FOUR_TWO,
  starters: FOUR_FOUR_TWO.starters.map((starter) => (starter === leftStriker ? { ...starter, lane: "centre" } : starter)),
};

let t: LineupsLeague["t"];
let annsTeam: LineupsLeague["annsTeam"];
let as: LineupsLeague["as"];
beforeEach(async () => {
  ({ t, annsTeam, as } = await lineupsLeague());
});

describe("a lineup saved (S05.38)", () => {
  test("S05.38: is refused in a shape no preset or classic formation has", async () => {
    const ann = await as(ANN);
    expect(rightStriker.lane).toBe("rightCentre");
    await expectRefused(ann.save(SHIFTED), lineupRefusals.notAFormation);
    expect(await ann.save(FOUR_FOUR_TWO)).toBe(NEXT);
  });

  test("S05.76: saves a bench change in the shape a sub left it in, though no preset has it", async () => {
    const ann = await as(ANN);
    await ann.save(FOUR_FOUR_TWO);
    // As a man signed for a dropped starter might leave it: stored straight, as signedIn.ts writes it.
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("lineups").collect()).find((each) => each.teamId === annsTeam)!;
      await ctx.db.patch("lineups", row._id, { starters: SHIFTED.starters.map(({ playerCode, ...cell }) => ({ playerCode, ...heldCell(cell) })) });
    });
    const benchChanged: Lineup = { ...SHIFTED, bench: REVERSED_BENCH.bench };
    expect(await ann.save(benchChanged)).toBe(NEXT);
    expect(await ann.mine(NEXT)).toEqual(saved(benchChanged, NEXT));
  });

  test("S05.76: Undo back to the shape a sub left it in saves after a preset was saved over it (#4296)", async () => {
    const ann = await as(ANN);
    await ann.save(FOUR_FOUR_TWO);
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("lineups").collect()).find((each) => each.teamId === annsTeam)!;
      await ctx.db.patch("lineups", row._id, { starters: SHIFTED.starters.map(({ playerCode, ...cell }) => ({ playerCode, ...heldCell(cell) })) });
    });
    expect(await ann.save(FOUR_FOUR_TWO)).toBe(NEXT);
    expect(await ann.save(SHIFTED)).toBe(NEXT);
    expect(await ann.mine(NEXT)).toEqual(saved(SHIFTED, NEXT));
  });

  test("S05.38: a made-up shape the lineup never stood in is still refused after Undo's saves", async () => {
    const ann = await as(ANN);
    await ann.save(FOUR_FOUR_TWO);
    await t.run(async (ctx) => {
      const row = (await ctx.db.query("lineups").collect()).find((each) => each.teamId === annsTeam)!;
      await ctx.db.patch("lineups", row._id, { starters: SHIFTED.starters.map(({ playerCode, ...cell }) => ({ playerCode, ...heldCell(cell) })) });
    });
    await ann.save(FOUR_FOUR_TWO);
    const otherWay: Lineup = { ...FOUR_FOUR_TWO, starters: FOUR_FOUR_TWO.starters.map((starter) => (starter === rightStriker ? { ...starter, lane: "centre" } : starter)) };
    await expectRefused(ann.save(otherWay), lineupRefusals.notAFormation);
  });
});
