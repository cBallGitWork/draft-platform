import { beforeEach, describe, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { slotsSetIn, STARTER_COUNT, type Lineup } from "../../../convex/lineup/lineup";
import { lineupInGameweek, saveFirstLineup } from "../../../convex/lineup/lineups";
import { problemWords } from "../../../convex/lineup/lineupWords";
import { GOALKEEPER_AREA, sameCell } from "../../../convex/lineup/pitch";
import { backLineOf, presetNameOf } from "../../../convex/lineup/presets";
import { FIRST_RULES } from "../../../convex/rules/firstRules";
import { KEEPER } from "../../support/convex/autoSubs.harness";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, COMMISSIONER, freshLeague, lettersTo, type TestConvex } from "../../support/convex/leagues.harness";
import { FIRST_SUB, KEEPER_CELL, presetCells, presetNamed } from "../../support/convex/lineup.harness";
import { availabilityIs, FOUR_FOUR_TWO, holdPlayers, playOnlyIn, holdSquad, NEXT, passNextDeadline, sent, SQUAD, squadMoves } from "../../support/convex/lineupSquad.harness";
import { elapse, expectRefused } from "../../support/convex/test.harness";
import type { Position } from "../../../convex/positions/positionTables";

// Saving a lineup with a slot nobody can fill (spec/05 `S05.49`, `S05.94`; #4114): it stays empty, scores
// nothing and never makes the lineup illegal, so every other change still saves. One a spare man
// on the bench could fill is refused, as ever.

const MIDFIELDER = FOUR_FOUR_TWO.starters.find(({ area }) => area === "midfield")!.playerCode;
/** Ann's 4-4-2 with the keeper gone, the rest where they stood. */
const NO_KEEPER: Lineup = { starters: FOUR_FOUR_TWO.starters.filter(({ playerCode }) => playerCode !== KEEPER), bench: FOUR_FOUR_TWO.bench };
/** The refusal of a lineup `starting` men with nobody in goal, under the first rules. */
const refusedWords = (starting: number) =>
  [
    problemWords({ kind: "wrongStarterCount", starterCount: starting }, String),
    problemWords({ kind: "belowMinimum", area: GOALKEEPER_AREA, starterCount: 0, minimum: FIRST_RULES.areaLimits[GOALKEEPER_AREA].minimum }, String),
  ].join(" ");

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
beforeEach(async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);
});

const annSaves = async (lineup: Lineup) => (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: sent(lineup) });
const annsLineup = (gameweek: number) => t.run((ctx) => lineupInGameweek(ctx, leagueId, annsTeam, gameweek));
/** Ann's 4-4-2 saved, then her only keeper released. */
const keeperReleased = async () => {
  await holdSquad(t, leagueId, annsTeam);
  await annSaves(FOUR_FOUR_TWO);
  await (await squadMoves(t, leagueId, COMMISSIONER)).release(KEEPER);
};
const SPARE_KEEPER = 500;
/** A keeper signed by Ann, who joins the end of her bench. */
const spareKeeperSigned = async () => {
  await holdPlayers(t, [SPARE_KEEPER]);
  await playOnlyIn(t, [SPARE_KEEPER], ["GK"]);
  await (await squadMoves(t, leagueId, COMMISSIONER)).assign(SPARE_KEEPER, annsTeam);
};

describe("with the only keeper released", () => {
  test("S05.49 a new bench order saves, the keeper's slot left empty", async () => {
    await keeperReleased();
    const reordered = { ...NO_KEEPER, bench: NO_KEEPER.bench.toReversed() };
    expect(await annSaves(reordered)).toBe(NEXT);

    const { starters, bench } = await annsLineup(NEXT);
    expect({ starters, bench }).toEqual(reordered);
  });

  test("S05.49 a swap in another position saves", async () => {
    await keeperReleased();
    const swapped: Lineup = {
      starters: NO_KEEPER.starters.map((starter) => (starter.playerCode === MIDFIELDER ? { ...starter, playerCode: FIRST_SUB } : starter)),
      bench: [MIDFIELDER, ...NO_KEEPER.bench.filter((code) => code !== FIRST_SUB)],
    };
    expect(await annSaves(swapped)).toBe(NEXT);
    expect((await annsLineup(NEXT)).starters).toEqual(swapped.starters);
  });

  test("S05.49 S05.94 is refused with a spare keeper among the subs, who could fill the slot", async () => {
    await keeperReleased();
    await spareKeeperSigned();

    await expectRefused(annSaves({ ...NO_KEEPER, bench: [...NO_KEEPER.bench, SPARE_KEEPER] }), refusedWords(STARTER_COUNT - 1));
  });

  test("S05.49 a man benched beside the gap, who could fill it, is refused", async () => {
    await keeperReleased();
    const benched: Lineup = { starters: NO_KEEPER.starters.filter(({ playerCode }) => playerCode !== MIDFIELDER), bench: [...NO_KEEPER.bench, MIDFIELDER] };
    await expectRefused(annSaves(benched), refusedWords(STARTER_COUNT - 2));
  });

  test("S05.94 a saved gap doesn't switch the auto team on at the deadline", async () => {
    await keeperReleased();
    await annSaves(NO_KEEPER);
    await availabilityIs(t, MIDFIELDER, "out");
    await passNextDeadline(t);
    await elapse(t, 0);

    const { starters } = await annsLineup(NEXT);
    expect(starters).toEqual(NO_KEEPER.starters);
    expect((await lettersTo(t, ANN)).map(({ subject }) => subject).filter((subject) => subject.startsWith("Away mode set"))).toEqual([]);
  });

  test("S05.49 the slot saved empty stays in the lineup, for Tactics to mark and Best XI to fill", async () => {
    await keeperReleased();
    await annSaves({ ...NO_KEEPER, bench: NO_KEEPER.bench.toReversed() });

    const { vacated } = await annsLineup(NEXT);
    expect(vacated.map(({ area, lane }) => ({ area, lane }))).toEqual([KEEPER_CELL]);
  });

  test("S05.94 a keeper signed after the slot was saved empty goes in at the deadline", async () => {
    await keeperReleased();
    await annSaves({ ...NO_KEEPER, bench: NO_KEEPER.bench.toReversed() });
    await spareKeeperSigned();
    await passNextDeadline(t);
    await elapse(t, 0);

    const { starters } = await annsLineup(NEXT);
    expect(starters.find((starter) => sameCell(starter, KEEPER_CELL))?.playerCode).toBe(SPARE_KEEPER);
  });

  test("S05.49 a 2-3-5 saved with nobody in goal still stands in the 2-3-5, so its back line's points count", async () => {
    await keeperReleased();
    const outfield = NO_KEEPER.starters.map(({ playerCode }) => playerCode);
    await playOnlyIn(t, outfield, ["CB", "CM", "ST", "W"]);
    const cells = presetCells("2-3-5").filter(({ area }) => area !== GOALKEEPER_AREA);
    await annSaves({ starters: cells.map((cell, index) => ({ playerCode: outfield[index], ...cell })), bench: NO_KEEPER.bench });

    const slots = slotsSetIn(await annsLineup(NEXT));
    expect(presetNameOf(slots, FIRST_RULES.presets)).toBe("2-3-5");
    expect(backLineOf(slots, FIRST_RULES.presets)).toEqual(presetNamed("2-3-5").backLine);
  });
});

// The third playtest (#5050): Ann's 4-3-3 with its central midfield slot empty, her two central
// midfielders either side of it. Nobody on her bench plays CM, though her CAM fits a slot of
// another formation the ten stand in; the slot she sends empty is the one that counts.
describe("a 4-3-3 with its central midfield slot sent empty", () => {
  const CENTRAL = { area: "midfield", lane: "centre" } as const;
  const [WIDE_LEFT, LEFT_CM, RIGHT_CM, WIDE_RIGHT] = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "midfield").map(({ playerCode }) => playerCode);
  const STRIKER = FOUR_FOUR_TWO.starters.find(({ area }) => area === "attack")!.playerCode;
  const OTHER_STRIKER = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "attack")[1].playerCode;
  const BACK_FIVE = FOUR_FOUR_TWO.starters.filter(({ area }) => area === "goalkeeper" || area === "defence").map(({ playerCode }) => playerCode);
  // The 4-3-3's cells in order: keeper, back four, central three, wide pair, lone striker.
  const codes = [...BACK_FIVE, LEFT_CM, RIGHT_CM, WIDE_LEFT, WIDE_RIGHT, STRIKER];
  const TEN: Lineup = {
    starters: presetCells("4-3-3").filter((cell) => !sameCell(cell, CENTRAL)).map((cell, index) => ({ playerCode: codes[index], ...cell })),
    bench: [OTHER_STRIKER, ...FOUR_FOUR_TWO.bench],
  };
  const tenWithBench = async (benchPositions: Position[][]) => {
    await holdSquad(t, leagueId, annsTeam);
    await playOnlyIn(t, [WIDE_LEFT, WIDE_RIGHT], ["W"]);
    for (const [index, positions] of benchPositions.entries()) await playOnlyIn(t, [FOUR_FOUR_TWO.bench[index]], positions);
  };
  const saveTen = async () => (await actingAs(t, ANN)).mutation(api.lineup.lineups.save, { leagueId, lineup: { ...sent(TEN), empty: [CENTRAL] } });

  test("S05.94 saves with nobody on the bench who plays CM, and stays ten at the deadline with the auto team off", async () => {
    await tenWithBench([["CAM"], ["GK"], ["CB"], ["FB"]]);
    expect(await saveTen()).toBe(NEXT);
    await passNextDeadline(t);
    await elapse(t, 0);

    const { starters } = await annsLineup(NEXT);
    expect(starters).toEqual(TEN.starters);
    expect((await lettersTo(t, ANN)).map(({ subject }) => subject).filter((subject) => subject.startsWith("Away mode set"))).toEqual([]);
  });

  test("S05.94 is refused with a CM on the bench, who could fill it", async () => {
    await tenWithBench([["CM"], ["GK"], ["CB"], ["FB"]]);
    await expectRefused(saveTen(), problemWords({ kind: "wrongStarterCount", starterCount: STARTER_COUNT - 1 }, String));
  });
});

test("S05.49 a first lineup with a slot empty saves again unchanged", async () => {
  await holdSquad(t, leagueId, annsTeam, SQUAD.filter((code) => code !== KEEPER));
  await t.run((ctx) => saveFirstLineup(ctx, leagueId, annsTeam));
  const { starters, bench } = await annsLineup(NEXT);
  expect(starters).toHaveLength(STARTER_COUNT - 1);

  expect(await annSaves({ starters, bench })).toBe(NEXT);
});
