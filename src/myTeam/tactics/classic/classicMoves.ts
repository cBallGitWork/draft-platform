// The moves of a classic league's Tactics tab (spec/22, The lineup): who may come on for whom, by
// each player's line and the league's limits on each alone (S22.8, S22.9). A lineup still holds a
// cell for each starter, which nothing in classic reads: a man coming on takes the one he fills.
// Pure, so the screen only says what was asked; whether a lineup stands is the server's
// (convex/lineup/lineup.ts), told as each move saves.

import type { AreaLimit } from "../../../../convex/lineup/lineup";
import { STARTER_COUNT } from "../../../../convex/lineup/lineup";
import { ALL_CELLS, byPitchOrder, cellKey, sameCell, type Area, type Cell } from "../../../../convex/lineup/pitch";
import { limitsBreached } from "../../../../convex/lineup/pitchLimits";
import { LINE_NAMES, type Line } from "../../../../convex/shared/lineNames";
import { starts, type EditedLineup, type SquadMember, type Starter } from "../lineupEdits";

export type LineLimits = Readonly<Record<Line, AreaLimit>>;
/** What a move is judged by: each squad player's line, null for one with none yet, and the limits. */
export interface ClassicRules {
  lineLimits: LineLimits;
  lineOf(playerCode: number): Line | null;
}

/** Each squad player's line as the squad holds it. */
export const linesIn =
  (squad: ReadonlyMap<number, Pick<SquadMember, "line">>): ClassicRules["lineOf"] =>
  (playerCode) =>
    squad.get(playerCode)?.line ?? null;

/** Where a man with no line stands on the pitch, one whose line went while he started: his cell's row. */
const LINE_OF_AREA: Record<Area, Line> = { goalkeeper: "GK", defence: "DEF", defensiveMidfield: "CM", midfield: "CM", attackingMidfield: "AM", attack: "FWD" };
/** The row a starter stands in. */
export const rowOf = (starter: Starter, lineOf: ClassicRules["lineOf"]): Line => lineOf(starter.playerCode) ?? LINE_OF_AREA[starter.area];

/** The eleven back to front by line, left to right in each: the order the Selection table lists. */
export const classicOrder = (draft: EditedLineup, lineOf: ClassicRules["lineOf"]): Starter[] => {
  const order = draft.starters.toSorted(byPitchOrder);
  return LINE_NAMES.flatMap((line) => order.filter((starter) => rowOf(starter, lineOf) === line));
};

/** How many start in each line, with how far that is outside its limits. */
export function lineCounts(draft: EditedLineup, { lineLimits, lineOf }: ClassicRules) {
  const counts = new Map<Line, number>();
  for (const { playerCode } of draft.starters) {
    const line = lineOf(playerCode);
    if (line !== null) counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  return limitsBreached(counts, lineLimits);
}

/** Why a player can't come on: he has no line yet, or a line would end up outside its limits. */
export type ClassicRefusal = { kind: "noLine"; playerCode: number } | { kind: "tooFew" | "tooMany"; line: Line; limit: number };

/** Why `after`, with `on` just come on, is refused; null where it may be: no line further outside
 *  its limits than before, so a move that mends one the league's changed limits broke is allowed. */
function refusalOf(before: EditedLineup, after: EditedLineup, on: number, rules: ClassicRules): ClassicRefusal | null {
  if (rules.lineOf(on) === null) return { kind: "noLine", playerCode: on };
  const [was, now] = [lineCounts(before, rules), lineCounts(after, rules)];
  const tooFew = LINE_NAMES.find((line) => now[line].below > was[line].below);
  if (tooFew !== undefined) return { kind: "tooFew", line: tooFew, limit: rules.lineLimits[tooFew].minimum };
  const tooMany = LINE_NAMES.find((line) => now[line].above > was[line].above);
  return tooMany === undefined ? null : { kind: "tooMany", line: tooMany, limit: rules.lineLimits[tooMany].maximum };
}

/** Who comes on and who goes off when the two are swapped, whichever was picked up; null for two on
 *  the pitch or two on the bench, which is no swap in classic. */
export function swapOf(draft: EditedLineup, one: number, other: number): { on: number; off: number } | null {
  if (starts(draft, one) === starts(draft, other)) return null;
  return starts(draft, one) ? { on: other, off: one } : { on: one, off: other };
}

/** The bench player on in the starter's place, the starter taking his in the bench order. */
export const classicSwapped = (draft: EditedLineup, { on, off }: { on: number; off: number }): EditedLineup => ({
  ...draft,
  starters: draft.starters.map((starter) => (starter.playerCode === off ? { playerCode: on, area: starter.area, lane: starter.lane } : starter)),
  bench: draft.bench.map((playerCode) => (playerCode === on ? off : playerCode)),
});

export const swapRefusal = (draft: EditedLineup, swap: { on: number; off: number }, rules: ClassicRules): ClassicRefusal | null =>
  refusalOf(draft, classicSwapped(draft, swap), swap.on, rules);

/** The bench player on in a place nobody holds, with the eleven a man short: one left by a player
 *  gone from the squad, else any free. Null with eleven starting. */
export function broughtOn(draft: EditedLineup, playerCode: number): EditedLineup | null {
  if (draft.starters.length >= STARTER_COUNT) return null;
  const free = (cell: Cell) => !draft.starters.some((starter) => sameCell(starter, cell));
  const place = [...(draft.vacated ?? []), ...ALL_CELLS].find(free);
  if (place === undefined) throw new Error(`No free place on the pitch with ${draft.starters.length} starting`);
  const vacated = (draft.vacated ?? []).filter((cell) => cellKey(cell) !== cellKey(place));
  const { vacated: _held, ...rest } = draft;
  return {
    ...rest,
    starters: [...draft.starters, { playerCode, area: place.area, lane: place.lane }],
    bench: draft.bench.filter((code) => code !== playerCode),
    ...(vacated.length > 0 && { vacated }),
  };
}

/** Whether the player in hand may take an empty place on the pitch. */
export function canComeOn(draft: EditedLineup, playerCode: number, rules: ClassicRules): boolean {
  const after = starts(draft, playerCode) ? null : broughtOn(draft, playerCode);
  return after !== null && refusalOf(draft, after, playerCode, rules) === null;
}

/** Everyone the player picked up can swap with, on the pitch or the bench. */
export function classicReach(draft: EditedLineup, playerCode: number, rules: ClassicRules): ReadonlySet<number> {
  const others = starts(draft, playerCode) ? draft.bench : draft.starters.map((starter) => starter.playerCode);
  return new Set(
    others.filter((other) => {
      const swap = swapOf(draft, playerCode, other);
      return swap !== null && swapRefusal(draft, swap, rules) === null;
    }),
  );
}
