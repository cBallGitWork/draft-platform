// Whether a lineup may stand (spec/05, The pitch; #8): one pure function, the league's rules always
// an argument. Storing a lineup and rolling it over are lineups.ts's; the screen is not here.
// It judges a lineup as a manager sets it, on the positions their players hold now. A starter who
// loses a position after he was placed stays in his slot for the gameweek, only warned (spec/06,
// When positions change): the deadline, rollover and auto team must not take that outsideHisAreas
// as illegal. It is reported alone, so a caller can set it aside. A save sets it aside for a
// starter left where he stood, until the next deadline (`withUnmovedSetAside`; spec/06 `S06.7`).

import { AREAS, cellKey, cellOf, playsCell, sameCell, type Area, type Cell, type Lane } from "./pitch";
import { BACK_THREE, centreBacksIn, everyRoleOf, isRole, needsBackThree, roleIn, takesRole } from "./roles";
import { LINE_NAMES, type Line } from "../shared/lineNames";
import type { Position } from "../positions/positionTables";
import type { PlayerCode } from "../football/clubs/players";
import { gameModeOf } from "../rules/gameMode";
import { lineLimitsOf } from "../rules/firstRules";
import type { LeagueRules } from "../rules/leagueRulesShape";

/** A football side's eleven: the product's rule, not a league's. */
export const STARTER_COUNT = 11;


/** Where a starter stands. Area and lane are plain strings here because a lineup arrives from a
 *  manager's browser: this check is what refuses a cell that doesn't exist. */
export interface Placement {
  playerCode: PlayerCode;
  area: string;
  lane: string;
  /** The role he plays there (roles.ts), or none yet: the slot's first, as for a role removed
   *  from the set. */
  role?: string;
}

export interface Lineup {
  starters: readonly Placement[];
  /** In the order auto-subs use. How many sit on it isn't a rule: it is the squad's rest. */
  bench: readonly PlayerCode[];
}

export interface AreaLimit {
  minimum: number;
  maximum: number;
}

/** The league's rules this check reads: each area's minimum and maximum on the pitch (spec/03).
 *  There are no defaults; a league sets all six. */
export interface LineupRules {
  areaLimits: Record<Area, AreaLimit>;
}

/** How a lineup is judged in the game mode its league plays (../rules/gameMode.ts): on its cells,
 *  roles and area limits, or in classic mode (spec/22, The lineup) on each starter's line alone. */
export type LineupMode = { classic: false } | ({ classic: true } & ClassicLineup);

/** Classic mode's own: no formation, cell or role, only the line each player is locked to and the
 *  league's limits on each (`S22.8`, `S22.9`). Auto-subs read the bench's lines too.
 *  Null is a player with no line; one missing is one the caller never read. */
export interface ClassicLineup {
  lines: ReadonlyMap<PlayerCode, Line | null>;
  lineLimits: Record<Line, AreaLimit>;
}

/** What a lineup is judged by: the league's limits and the game mode it plays, held together so no
 *  caller can judge a classic league by the ordinary rules by leaving the mode out. */
export type RulesInMode = LineupRules & { mode: LineupMode };

/** Every league but a classic one. */
export const NOT_CLASSIC: LineupMode = { classic: false };

/** The mode a league with these rules judges lineups in, each player's line as `lines` gives it,
 *  null for one with none, whom the check names (`lineUnknown`). */
export function lineupModeOf(rules: Pick<LeagueRules, "format" | "classic" | "lineLimits">, lines: ReadonlyMap<PlayerCode, Line | null>): LineupMode {
  if (!gameModeOf(rules).classic) return NOT_CLASSIC;
  return { classic: true, lines, lineLimits: lineLimitsOf(rules) };
}

/** Each starter's positions. An unconfirmed position is passed like any other: it counts
 *  (spec/06). The bench's aren't read: where a sub may come on is the auto-subs' question. */
export type PlayerPositions = ReadonlyMap<PlayerCode, readonly Position[]>;

/** Who stands in one cell: more than one is a problem. */
type CellStanding = Cell & { playerCodes: PlayerCode[] };

export type LineupProblem =
  | { kind: "wrongStarterCount"; starterCount: number }
  | { kind: "playerTwice"; playerCode: PlayerCode }
  | { kind: "noSuchCell"; playerCode: PlayerCode; area: string; lane: string }
  | ({ kind: "cellShared" } & CellStanding)
  | { kind: "positionsUnknown"; playerCode: PlayerCode }
  | { kind: "outsideHisAreas"; playerCode: PlayerCode; area: Area; lane: Lane; positions: readonly Position[] }
  | { kind: "aboveMaximum"; area: Area; starterCount: number; maximum: number }
  | { kind: "belowMinimum"; area: Area; starterCount: number; minimum: number }
  | { kind: "roleNotOffered"; playerCode: PlayerCode; area: Area; lane: Lane; role: string }
  /** A sweeper or libero with fewer than three centre-backs (spec/05 The pitch). */
  | { kind: "noBackThree"; playerCode: PlayerCode; role: string; centreBacks: number }
  /** A role his positions can't take, such as a striker's for a CAM up front (spec/05 `S05.29`). */
  | { kind: "roleNotHis"; playerCode: PlayerCode; role: string; positions: readonly Position[] }
  /** Classic mode's (spec/22): a starter with no line yet, and a line's limits missed. */
  | { kind: "lineUnknown"; playerCode: PlayerCode }
  | { kind: "lineAboveMaximum"; line: Line; starterCount: number; maximum: number }
  | { kind: "lineBelowMinimum"; line: Line; starterCount: number; minimum: number };

/** Every player the lineup names: the starters' codes in order, then the bench. */
export function namedCodes(lineup: { starters: readonly Pick<Placement, "playerCode">[]; bench: readonly PlayerCode[] }): PlayerCode[] {
  return [...lineup.starters.map(({ playerCode }) => playerCode), ...lineup.bench];
}

/** Every reason the lineup can't stand under these rules, in the league's game mode; none means it
 *  is legal. */
export function lineupProblems(lineup: Lineup, positions: PlayerPositions, { areaLimits, mode }: RulesInMode): LineupProblem[] {
  throwOnInvalidLimits(areaLimits);
  const problems: LineupProblem[] = [];
  if (lineup.starters.length !== STARTER_COUNT) {
    problems.push({ kind: "wrongStarterCount", starterCount: lineup.starters.length });
  }

  const named = new Set<PlayerCode>();
  for (const playerCode of namedCodes(lineup)) {
    if (named.has(playerCode)) problems.push({ kind: "playerTwice", playerCode });
    named.add(playerCode);
  }
  if (mode.classic) return [...problems, ...lineProblems(lineup.starters, mode)];

  const centreBacks = centreBacksIn(lineup.starters.flatMap((starter) => cellOf(starter) ?? []));
  const standing = new Map<string, CellStanding>();
  for (const starter of lineup.starters) {
    const { playerCode, role } = starter;
    const cell = cellOf(starter);
    if (cell === null) {
      problems.push({ kind: "noSuchCell", playerCode, area: starter.area, lane: starter.lane });
      continue;
    }
    const { area, lane } = cell;
    // A role no slot offers was removed from the set: he is saved on the role he'd get dropped into
    // his slot on and is never refused for it (spec/05 `S05.53`; lineups.ts). One another slot
    // offers is the manager's mistake.
    if (role !== undefined && isRole(role) && !everyRoleOf(cell).some(({ key }) => key === role)) {
      problems.push({ kind: "roleNotOffered", playerCode, area, lane, role });
    } else if (role !== undefined && needsBackThree(role) && centreBacks < BACK_THREE) {
      problems.push({ kind: "noBackThree", playerCode, role, centreBacks });
    }
    const key = cellKey(cell);
    const stood = standing.get(key) ?? { area, lane, playerCodes: [] };
    stood.playerCodes.push(playerCode);
    standing.set(key, stood);

    const playerPositions = positions.get(playerCode);
    if (playerPositions === undefined) problems.push({ kind: "positionsUnknown", playerCode });
    else if (!playsCell(playerPositions, cell)) {
      problems.push({ kind: "outsideHisAreas", playerCode, area, lane, positions: playerPositions });
    } else if (!takesRole(playerPositions, roleIn(cell, role).key)) {
      problems.push({ kind: "roleNotHis", playerCode, role: roleIn(cell, role).key, positions: playerPositions });
    }
  }
  for (const cell of standing.values()) {
    if (cell.playerCodes.length > 1) problems.push({ kind: "cellShared", ...cell });
  }

  for (const area of AREAS) {
    const starterCount = [...standing.values()]
      .filter((cell) => cell.area === area)
      .reduce((count, cell) => count + cell.playerCodes.length, 0);
    const { minimum, maximum } = areaLimits[area];
    if (starterCount > maximum) problems.push({ kind: "aboveMaximum", area, starterCount, maximum });
    if (starterCount < minimum) problems.push({ kind: "belowMinimum", area, starterCount, minimum });
  }
  return problems;
}

/** Classic mode's (spec/22): any eleven whose lines are each inside the league's limits stand
 *  (`S22.8`, `S22.9`), wherever they are placed and on whatever role. */
function lineProblems(starters: readonly Placement[], { lines, lineLimits }: ClassicLineup): LineupProblem[] {
  throwOnInvalidLimits(lineLimits);
  const problems: LineupProblem[] = [];
  const counts = new Map<Line, number>();
  for (const { playerCode } of starters) {
    const line = lines.get(playerCode) ?? null;
    if (line === null) problems.push({ kind: "lineUnknown", playerCode });
    else counts.set(line, (counts.get(line) ?? 0) + 1);
  }
  for (const line of LINE_NAMES) {
    const starterCount = counts.get(line) ?? 0;
    const { minimum, maximum } = lineLimits[line];
    if (starterCount > maximum) problems.push({ kind: "lineAboveMaximum", line, starterCount, maximum });
    if (starterCount < minimum) problems.push({ kind: "lineBelowMinimum", line, starterCount, minimum });
  }
  return problems;
}

/** A starter out of his positions: what losing one leaves (spec/06, When positions change). */
export const OUT_OF_POSITION: readonly LineupProblem["kind"][] = ["outsideHisAreas", "roleNotHis"];

/** The lineup in force before a save: its gameweek, its starters, and who it was saved with out of
 *  position. */
interface LineupInForce {
  fromGameweek: number;
  starters: readonly Placement[];
  keptOutOfPosition?: readonly PlayerCode[];
}

/** A save's problems with each starter left out of position where he stood set aside (spec/06,
 *  When positions change, `S06.7`).
 *  Left means in the cell and role he holds in the lineup in force; one placed anew is refused.
 *  He is set aside until the deadline after a save first keeps him: `kept` names him for the row
 *  saved, and a lineup in force from an earlier gameweek that kept him refuses him. A manager who
 *  saves nothing in the gameweek he lost it gets it from his first save after. One who lost his
 *  last position is never set aside. */
export function withUnmovedSetAside(
  problems: readonly LineupProblem[],
  starters: readonly Placement[],
  inForce: LineupInForce | null,
  gameweek: number,
): { problems: LineupProblem[]; kept: PlayerCode[] } {
  const kept: PlayerCode[] = [];
  const left = problems.filter((problem) => {
    if (!OUT_OF_POSITION.includes(problem.kind) || !("playerCode" in problem) || inForce === null) return true;
    // One left with no position at all can't be started (spec/05 `S05.69`).
    if ("positions" in problem && problem.positions.length === 0) return true;
    const { playerCode } = problem;
    if (inForce.fromGameweek < gameweek && inForce.keptOutOfPosition?.includes(playerCode)) return true;
    if (!standsWhereHeWas(playerCode, starters, inForce.starters)) return true;
    kept.push(playerCode);
    return false;
  });
  return { problems: left, kept };
}

/** Who `inForce` kept out of position and `starters` still has in the same slot: a lineup the auto
 *  team sets carries them on, so its gameweek gives him no second gameweek's grace (#1789; Craig,
 *  11 Nov 2026). */
export function stillKept(inForce: LineupInForce, starters: readonly Placement[]): PlayerCode[] {
  return (inForce.keptOutOfPosition ?? []).filter((playerCode) => standsWhereHeWas(playerCode, starters, inForce.starters));
}

/** He starts in both lineups, in the same slot. */
function standsWhereHeWas(playerCode: PlayerCode, starters: readonly Placement[], before: readonly Placement[]): boolean {
  const nowAt = starters.find((starter) => starter.playerCode === playerCode);
  const beforeAt = before.find((starter) => starter.playerCode === playerCode);
  return nowAt !== undefined && beforeAt !== undefined && sameSlot(nowAt, beforeAt);
}

/** The same cell and the same role in it: a role removed from the set reads as the slot's first. */
function sameSlot(now: Placement, before: Placement): boolean {
  const cell = cellOf(now);
  if (cell === null || !sameCell(now, before)) return false;
  return roleIn(cell, now.role).key === roleIn(cell, before.role).key;
}

/** A lineup read against the squad (spec/05, The deadline and Auto-subs): the server's for a saved
 *  one (lineups.ts), and the Tactics screen's for the manager's edit, so the two never differ. */
interface Reconciled<Starter extends Pick<Placement, "playerCode">> {
  lineup: { starters: Starter[]; bench: PlayerCode[] };
  /** Who dropped out of it for leaving the squad, starters and bench alike. */
  leftSquad: PlayerCode[];
  /** Who joined the squad since and was put at the end of the bench. */
  joinedBench: PlayerCode[];
  /** The starters who left, each in the slot he left empty: the bench fills it as auto-subs fill
   *  a starter who didn't play (autoSubs.ts). */
  vacated: Starter[];
}

/** Who has left drops out, leaving his cell empty, and who has joined goes to the end of the bench,
 *  in the order he joined, until the manager moves him. */
export function reconciled<Starter extends Pick<Placement, "playerCode">>(
  lineup: { starters: readonly Starter[]; bench: readonly PlayerCode[] },
  squadCodes: readonly PlayerCode[],
): Reconciled<Starter> {
  const inSquad = new Set(squadCodes);
  const named = new Set(namedCodes(lineup));
  const joinedBench = squadCodes.filter((playerCode) => !named.has(playerCode));
  return {
    lineup: {
      starters: lineup.starters.filter(({ playerCode }) => inSquad.has(playerCode)),
      bench: [...lineup.bench.filter((playerCode) => inSquad.has(playerCode)), ...joinedBench],
    },
    leftSquad: [...named].filter((playerCode) => !inSquad.has(playerCode)),
    joinedBench,
    vacated: lineup.starters.filter(({ playerCode }) => !inSquad.has(playerCode)),
  };
}

/** The slots the lineup was set in: its starters', and each left empty by one gone from the squad.
 *  Losing a man changes neither its shape nor the instructions that shape offers, so the scorer and
 *  the Tactics tab both read these. */
export const slotsSetIn = <Slot>({ starters, vacated = [] }: { starters: readonly Slot[]; vacated?: readonly Slot[] }): Slot[] => [...starters, ...vacated];

/** An invalid limit, an area's or in classic mode a line's, is the league's mistake, not the
 *  manager's: it is thrown, never reported as a problem with their lineup. leagueRulesCheck.ts
 *  refuses it when the league sets it (#25). */
function throwOnInvalidLimits(limits: Readonly<Record<string, AreaLimit>>): void {
  for (const [key, { minimum, maximum }] of Object.entries(limits)) {
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < 0 || maximum < minimum) {
      throw new Error(`A limit on the pitch is whole numbers, 0 ≤ minimum ≤ maximum, not ${key} ${minimum}–${maximum}`);
    }
  }
}
