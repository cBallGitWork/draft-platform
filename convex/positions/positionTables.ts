// Football's fixed knowledge for positions (#22, spec/06-positions.md): where each place of a
// formation plays, and what a feed's own label for a player means. Both are facts
// about football and the feed, the same in every league, so they are constants here, not league
// rules. Neither guesses: a formation or a label not in these tables gives no position, and the
// sync reports it so a row can be added.

import { isLine, type Line } from "../shared/lineNames";

/** Our labels, without a side, in the order positions are listed. */
export const POSITIONS = ["GK", "CB", "FB", "WB", "CDM", "CM", "WM", "CAM", "W", "SS", "ST"] as const;
export type Position = (typeof POSITIONS)[number];

/** A position as the league it is shown in plays it: one of ours, or in a classic league his line,
 *  which on screen is his position (spec/22 `S22.22`). */
export type LeaguePosition = Position | Line;

/** `positions` as ours, where only a league that isn't classic reaches. A classic line that isn't
 *  one of ours (DEF, AM, FWD) there is a bug, so it throws rather than price him at a line. GK and
 *  CM are both, so membership of POSITIONS, never `isLine`, is the test. */
export function ourPositions(positions: readonly LeaguePosition[]): Position[] {
  const notOurs = positions.filter((position) => !(POSITIONS as readonly string[]).includes(position));
  if (notOurs.length > 0) throw new Error(`Expected our positions, got the classic line ${notOurs.join(", ")}`);
  return positions as Position[];
}

/** The stored codes a manager reads otherwise (spec/06 `S06.13`): DM and AM, never CDM and CAM.
 *  Saved data keeps the codes; only what a screen, a letter or a brief prints changes. */
const SAID_AS: Partial<Record<string, string>> = { CDM: "DM", CAM: "AM" };

/** A position's code as a manager reads it; any other code (a classic line's) as it is. */
export const shownPosition = (code: string) => SAID_AS[code] ?? code;

/** Positions in a line as a manager reads them: "DM, CM". */
export const shownPositions = (codes: readonly string[]) => codes.map(shownPosition).join(", ");

/** Every position a league can show, back to front: POSITIONS, each classic line after the ones it holds. */
const BACK_TO_FRONT: readonly LeaguePosition[] = ["GK", "CB", "FB", "WB", "DEF", "CDM", "CM", "WM", "CAM", "W", "AM", "SS", "ST", "FWD"];

/** Where a position falls back to front; none goes last. */
export const positionRank = (position: LeaguePosition | null) => (position === null ? BACK_TO_FRONT.length : BACK_TO_FRONT.indexOf(position));

/** Each formation the Premier League sent for a start in 2025/26 or 2026/27 (900 team sheets of
 *  450 matches, read 20 Oct 2026), by its label, drawn as its sheet draws it: lines from the keeper
 *  up, each from the side's right to its left (docs/pl-match-stats.md). The keeper's line is left
 *  out: it is always one GK. Wide in a back four is FB, in a back five WB; wide beside a back three
 *  is WB; wide in a flat midfield is WM; wide ahead of midfield is W. Just ahead of the defence one
 *  or two men are CDM and three CM; one man behind the forwards is CAM. A 4-2-3-1's two deepest
 *  are CDM and a 4-3-3's three are CM (spec/06). SS is never a place: the admin marks him. Where
 *  the rule leaves a choice, the labels of the men who started there decided it (docs/positions.md). */
export const FORMATION_PLACES: Readonly<Record<string, readonly (readonly Position[])[]>> = {
  "4-2-3-1": [["FB", "CB", "CB", "FB"], ["CDM", "CDM"], ["W", "CAM", "W"], ["ST"]],
  "4-3-3": [["FB", "CB", "CB", "FB"], ["CM", "CM", "CM"], ["W", "ST", "W"]],
  "4-1-4-1": [["FB", "CB", "CB", "FB"], ["CDM"], ["WM", "CM", "CM", "WM"], ["ST"]],
  "4-4-2": [["FB", "CB", "CB", "FB"], ["WM", "CM", "CM", "WM"], ["ST", "ST"]],
  "4-4-1-1": [["FB", "CB", "CB", "FB"], ["WM", "CM", "CM", "WM"], ["CAM"], ["ST"]],
  "4-3-2-1": [["FB", "CB", "CB", "FB"], ["CM", "CM", "CM"], ["CAM", "CAM"], ["ST"]],
  // The five's wide men were wingers, so W rather than WM (docs/positions.md has who).
  "4-5-1": [["FB", "CB", "CB", "FB"], ["W", "CM", "CM", "CM", "W"], ["ST"]],
  "4-2-2-2": [["FB", "CB", "CB", "FB"], ["CDM", "CDM"], ["CAM", "CAM"], ["ST", "ST"]],
  "4-1-3-2": [["FB", "CB", "CB", "FB"], ["CDM"], ["W", "CAM", "W"], ["ST", "ST"]],
  "4-3-1-2": [["FB", "CB", "CB", "FB"], ["CM", "CM", "CM"], ["CAM"], ["ST", "ST"]],
  "4-1-2-1-2": [["FB", "CB", "CB", "FB"], ["CDM"], ["CM", "CM"], ["CAM"], ["ST", "ST"]],
  // The formation names the spot, whoever fills it: the two inside behind the striker are CAM (Craig, 29 Dec 2026, #1419).
  "3-4-2-1": [["CB", "CB", "CB"], ["WB", "CM", "CM", "WB"], ["CAM", "CAM"], ["ST"]],
  "3-4-3": [["CB", "CB", "CB"], ["WB", "CM", "CM", "WB"], ["W", "ST", "W"]],
  "3-4-1-2": [["CB", "CB", "CB"], ["WB", "CM", "CM", "WB"], ["CAM"], ["ST", "ST"]],
  "3-5-2": [["CB", "CB", "CB"], ["WB", "CM", "CDM", "CM", "WB"], ["ST", "ST"]],
  "3-5-1-1": [["CB", "CB", "CB"], ["WB", "CM", "CDM", "CM", "WB"], ["CAM"], ["ST"]],
  "3-1-4-2": [["CB", "CB", "CB"], ["CDM"], ["WB", "CM", "CM", "WB"], ["ST", "ST"]],
  "5-4-1": [["WB", "CB", "CB", "CB", "WB"], ["WM", "CM", "CM", "WM"], ["ST"]],
  "5-3-2": [["WB", "CB", "CB", "CB", "WB"], ["CM", "CM", "CM"], ["ST", "ST"]],
};

/** Where a starter at `line` and `place` of `formation` played; null for a formation the table
 *  does not know, or a place it does not draw, which the sync reports. */
export function placePosition(formation: string, line: number, place: number): Position | null {
  if (!Object.hasOwn(FORMATION_PLACES, formation)) return null;
  if (line === 0) return place === 0 ? "GK" : null;
  return FORMATION_PLACES[formation][line - 1]?.[place] ?? null;
}

/** Where a starter lined up: his side's formation, his line and his place, each null on a sheet
 *  that drew none. */
export interface FormationPlace {
  formation: string | null;
  line: number | null;
  place: number | null;
}

/** True when the sheet drew him: a formation, a line and a place, all three. */
export function isDrawn<P extends FormationPlace>(start: P): start is P & { formation: string; line: number; place: number } {
  return start.formation !== null && start.line !== null && start.place !== null;
}

/** Where a start's formation place puts him: null for a sheet that drew none and, as
 *  `placePosition`, for a formation or a place the table does not know. */
export function formationPosition(start: FormationPlace): Position | null {
  return isDrawn(start) ? placePosition(start.formation, start.line, start.place) : null;
}

/** Where a start puts him: his formation place, or else the detailed position Sportmonks sent for
 *  him in it, where that names one position (spec/06 `S06.2`); null where neither does. */
export function startPosition(start: FormationPlace & { detailedPosition?: string | null }): Position | null {
  const placed = formationPosition(start);
  if (placed !== null || !start.detailedPosition) return placed;
  const named = labelPositions(start.detailedPosition);
  return named?.length === 1 ? named[0] : null;
}

/** Sportmonks' names for its positions, broad and detailed, as ours, without a side. A clear one
 *  maps straight across; a vague one gives every position it could mean (spec/06 `S06.4`:
 *  "Defender" is CB and FB). */
const SPORTMONKS_LABEL_POSITIONS: Readonly<Record<string, readonly Position[]>> = {
  Goalkeeper: ["GK"],
  "Centre Back": ["CB"],
  "Left Back": ["FB"],
  "Right Back": ["FB"],
  "Defensive Midfield": ["CDM"],
  "Central Midfield": ["CM"],
  "Left Midfield": ["WM"],
  "Right Midfield": ["WM"],
  "Attacking Midfield": ["CAM"],
  "Left Wing": ["W"],
  "Right Wing": ["W"],
  "Secondary Striker": ["SS"],
  "Centre Forward": ["ST"],
  Defender: ["CB", "FB"],
  Midfielder: ["CDM", "CM", "WM", "CAM"],
  Attacker: ["W", "SS", "ST"],
};

/** The positions Sportmonks' label for a player gives, or null for a label this table does not know,
 *  which the sync reports. */
export function labelPositions(label: string): Position[] | null {
  return Object.hasOwn(SPORTMONKS_LABEL_POSITIONS, label) ? [...SPORTMONKS_LABEL_POSITIONS[label]] : null;
}

/** A club page's Squad tab's groups (scouting/clubSquad.ts), in order, and the positions each takes: FM's split (Craig, 12 Nov 2026:
 *  "GK DEF MID AM FWD"). A player goes in the group of his first position, back to front. */
export const SQUAD_GROUPS = {
  GK: ["GK"],
  DEF: ["CB", "FB", "WB"],
  MID: ["CDM", "CM", "WM"],
  AM: ["CAM", "W"],
  FWD: ["SS", "ST"],
} as const satisfies Record<string, readonly Position[]>;
export type SquadGroup = keyof typeof SQUAD_GROUPS;

/** The group each classic line is, by our positions: our MID holds its CM. */
const GROUP_OF_LINE: Record<Line, SquadGroup> = { GK: "GK", DEF: "DEF", CM: "MID", AM: "AM", FWD: "FWD" };

/** His group: the one of his first position, back to front; null with no position, at the bottom. */
export function squadGroupOf(positions: readonly LeaguePosition[]): SquadGroup | null {
  const first = positions.toSorted((one, other) => positionRank(one) - positionRank(other))[0];
  if (first === undefined) return null;
  if (isLine(first)) return GROUP_OF_LINE[first];
  return (Object.keys(SQUAD_GROUPS) as SquadGroup[]).find((group) => (SQUAD_GROUPS[group] as readonly Position[]).includes(first))!;
}

/** His positions as his league shows them (`S22.22`): his line alone in a classic one, none while he
 *  has none (`S22.21`), else `positions`. `line` is undefined in a league that isn't classic
 *  (playerLines.ts `cardLinesIn`). */
export const leaguePositions = (positions: readonly Position[], line: Line | null | undefined): LeaguePosition[] =>
  line === undefined ? [...positions] : line === null ? [] : [line];
