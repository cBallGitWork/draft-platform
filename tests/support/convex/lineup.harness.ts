// The lineup tests' shared setup: limits, and a lineup filled from a preset with players who fit.

import { NOT_CLASSIC, type AreaLimit, type Lineup, type PlayerPositions, type RulesInMode } from "../../../convex/lineup/lineup";
import { AREAS, LANES, type Area } from "../../../convex/lineup/pitch";
import type { Position } from "../../../convex/positions/positionTables";
import { FIRST_PRESETS, type Preset } from "../../../convex/lineup/presets";
import { FIRST_CLASSIC_FORMATIONS } from "../../../convex/lineup/classicFormations";

/** Every area from none to a full row: limits that refuse nothing, in a league that isn't classic. */
export function openLimits(overrides: Partial<Record<Area, AreaLimit>> = {}): RulesInMode {
  const open = Object.fromEntries(AREAS.map((area) => [area, { minimum: 0, maximum: LANES.length }]));
  return { areaLimits: { ...(open as Record<Area, AreaLimit>), ...overrides }, mode: NOT_CLASSIC };
}

/** Players by code, each with his positions, in the order they were picked: a first lineup's input. */
export const pickedInOrder =(...players: [number, Position[]][]) => ({
  order: players.map(([code]) => code),
  positions: new Map(players),
});

/** The most usual position for each area, so a filled preset needs no utility men. */
const USUAL_POSITION: Record<Area, Position> = {
  goalkeeper: "GK",
  defence: "CB",
  defensiveMidfield: "CDM",
  midfield: "CM",
  attackingMidfield: "CAM",
  attack: "ST",
};

/** A role key no slot offers, as one removed from the set would be (#841). */
export const REMOVED_ROLE = "attackingFullBack";

/** The first on the bench, whose code follows no starter's. */
export const FIRST_SUB = 101;
const BENCH_SIZE = 4;

/** The keeper's one cell, in goal's centre lane. */
export const KEEPER_CELL = { area: "goalkeeper", lane: "centre" } as const;

/** Keegan's Newcastle, one of the classic formations every league starts with. */
export const KEEGANS = FIRST_CLASSIC_FORMATIONS.find(({ name }) => name === "Keegan's Newcastle")!;

export function presetNamed(name: string): Preset {
  const found = FIRST_PRESETS.find((preset) => preset.name === name);
  if (!found) throw new Error(`No default preset is named ${name}`);
  return found;
}

/** The cells of the default preset with that name. */
export const presetCells = (name: string) => presetNamed(name).cells;

/** A lineup standing in the preset's cells, starter n with code n from 1 and each playing his
 *  cell's usual position, and a bench; and the starters' positions. */
export function filledLineup(preset: Preset): { lineup: Lineup; positions: PlayerPositions } {
  const starters = preset.cells.map((cell, index) => ({ playerCode: index + 1, ...cell }));
  const bench = Array.from({ length: BENCH_SIZE }, (_, index) => FIRST_SUB + index);
  const positions = new Map<number, Position[]>(
    starters.map(({ playerCode, area }) => [playerCode, [USUAL_POSITION[area]]]),
  );
  return { lineup: { starters, bench }, positions };
}

/** The positions with one player's swapped for `labels`. */
export function withPositions(positions: PlayerPositions, playerCode: number, labels: Position[]) {
  return new Map(positions).set(playerCode, labels);
}
