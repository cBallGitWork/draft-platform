import { beforeEach, expect, test } from "vitest";
import { api } from "../../../convex/_generated/api";
import type { Id } from "../../../convex/_generated/dataModel";
import { recordPassedDeadlines } from "../../../convex/gameweeks/deadlineRecorder";
import { FIRST_INSTRUCTIONS, offeredOn, SIDES, type InstructionPair } from "../../../convex/lineup/instructions";
import { pairRefusalWords } from "../../../convex/lineup/instructionsWords";
import { heldCell, positionOfSlot, sameCell, WIDE_LANES, type Cell } from "../../../convex/lineup/pitch";
import { FIRST_PRESETS, type Preset } from "../../../convex/lineup/presets";
import { holdGameweeks } from "../../support/convex/leagueRules.harness";
import { actingAs, ANN, freshLeague, type TestConvex } from "../../support/convex/leagues.harness";
import { filledLineup, presetNamed } from "../../support/convex/lineup.harness";
import { holdSquad, NEXT, playOnlyIn, sent } from "../../support/convex/lineupSquad.harness";
import { elapse, expectRefused } from "../../support/convex/test.harness";

// The save offers the instructions the whole formation allows, its empty places included (spec/05,
// Team instructions: "the shape decides the list"; `S05.49`, an empty place stays in the shape;
// #4983), as Tactics does: a 4-2-3-1 a man short out wide still gets it wide.

let t: TestConvex;
let leagueId: Id<"leagues">;
let annsTeam: Id<"teams">;
/** A league of Ann's alone, gameweek NEXT to come. */
const annsLeague = async () => {
  ({ t, leagueId, teams: [annsTeam] } = await freshLeague({ managers: [ANN], before: (t) => holdGameweeks(t, { next: NEXT }) }));
  await t.run((ctx) => recordPassedDeadlines(ctx));
  await elapse(t, 0);
};
beforeEach(annsLeague);

const ANY_SHAPE: InstructionPair = { attacking: "playOutFromTheBack", defensive: "keepItTightEarly" };

/** Ann's squad standing in `preset` but for the men in `empty`, each starter playing only his
 *  slot's position and the rest with none, so nobody can fill an empty place. Returns her save of
 *  it with `instructions`, the empty places sent as Tactics sends them. */
const squadShortIn = async (preset: Preset, empty: readonly Cell[]) => {
  const { lineup } = filledLineup(preset);
  const starters = lineup.starters.filter((starter) => !empty.some((cell) => sameCell(cell, starter)));
  const bench = [...lineup.bench, ...lineup.starters.filter((starter) => !starters.includes(starter)).map(({ playerCode }) => playerCode)];
  await holdSquad(t, leagueId, annsTeam, [...starters.map(({ playerCode }) => playerCode), ...bench]);
  for (const starter of starters) await playOnlyIn(t, [starter.playerCode], [positionOfSlot(heldCell(starter))]);
  await playOnlyIn(t, bench, []);
  const ann = await actingAs(t, ANN);
  return (instructions: InstructionPair) =>
    ann.mutation(api.lineup.lineups.save, { leagueId, lineup: { ...sent({ starters, bench }), empty: empty.map(({ area, lane }) => ({ area, lane })), instructions } });
};

test("S05.49 a 4-2-3-1 with both wide places empty saves with Get it wide", async () => {
  const preset = presetNamed("4-2-3-1");
  const save = await squadShortIn(preset, preset.cells.filter((cell) => cell.area === "attackingMidfield" && WIDE_LANES.includes(cell.lane)));

  expect(await save({ ...ANY_SHAPE, attacking: "getItWide" })).toBe(NEXT);
});

test("S05.49 five at the back with one defender missing saves with Park the bus", async () => {
  const preset = presetNamed("5-3-2");
  const save = await squadShortIn(preset, [preset.cells.find((cell) => cell.area === "defence")!]);

  expect(await save({ ...ANY_SHAPE, defensive: "parkTheBus" })).toBe(NEXT);
});

test("S05.49 a 4-4-2 still can't save Park the bus", async () => {
  const save = await squadShortIn(presetNamed("4-4-2"), []);

  await expectRefused(save({ ...ANY_SHAPE, defensive: "parkTheBus" }), pairRefusalWords({ side: "defensive", key: "parkTheBus", blockedBy: "fiveAtTheBack" }, FIRST_INSTRUCTIONS));});

/** What `cells` offer, both sides, by key. */
const offeredKeys = (cells: readonly Cell[]) => SIDES.flatMap((side) => offeredOn(side, cells, FIRST_INSTRUCTIONS).map(({ key }) => key));
/** The preset's place whose empty slot, were it not counted, would change what it offers; its last
 *  place where none would. */
const placeThatCounts = (preset: Preset): Cell =>
  preset.cells.find((place) => offeredKeys(preset.cells.filter((cell) => cell !== place)).join() !== offeredKeys(preset.cells).join()) ?? preset.cells.at(-1)!;

test("S05.49 for every preset with one place empty, the save takes each instruction Tactics offers and refuses each it doesn't", async () => {
  for (const preset of FIRST_PRESETS) {
    await annsLeague();
    const place = placeThatCounts(preset);
    const save = await squadShortIn(preset, [place]);
    for (const { key, side } of FIRST_INSTRUCTIONS) {
      const saved = await save({ ...ANY_SHAPE, [side]: key }).then(() => true, () => false);
      expect([preset.name, key, saved]).toEqual([preset.name, key, offeredKeys(preset.cells).includes(key)]);
    }
  }
}, 30_000);
