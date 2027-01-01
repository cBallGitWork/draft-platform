// Auto-subs (spec/05, Auto-subs; #12): one pure function, run again whenever a match ends, so
// its answer is provisional until every match of the gameweek is over, then final. Each sub's
// role (#458, #460) follows his `into`.
// Storing the result, scoring it and showing it are not here.

import type { Position } from "../positions/positionTables";
import { hasPosition } from "../positions/lines";
import { STARTER_COUNT, type ClassicLineup, type Lineup, type LineupMode, type LineupProblem, type Placement, type PlayerPositions, type RulesInMode } from "./lineup";
import { isWorse, linesHeLeft, standingProblems } from "./standing";
import { ALL_CELLS, AREAS, byPitchOrder, cellKey, GOALKEEPER_AREA, heldCell, LANES, LINE_OF_AREA, isOutOfPosition, mayStand, onlyFilledInBefore, onlyFillsIn, playedCellBefore, playsCell, type Area, type Cell, type Lane } from "./pitch";
import { roleIn, takesRole } from "./roles";
import { droppedStarter } from "../shared/bestRole";
import type { RoleStars } from "../shared/starsShape";
import type { PlayerCode } from "../football/clubs/players";


/** Whether a player played in the gameweek. Known only once he has: until his last match ends on
 *  0 minutes, he is still to play. */
export type GameweekPlay = "played" | "didNotPlay" | "stillToPlay";

/** One of a player's matches in the gameweek: two in a double gameweek, none in a blank one. */
export interface MatchPlayed {
  finished: boolean;
  minutes: number;
  /** Postponed and not rearranged into the gameweek: it has no kickoff time. */
  postponed: boolean;
}

/** A player who plays in either match of a double gameweek played; one whose every match ended
 *  with him on 0 minutes didn't. With no match at all he didn't play, so pass none only once his
 *  club's fixtures are known. A postponed match counts as one he didn't play, so he is subbed
 *  unless it is rearranged into the gameweek (Craig, 1 Nov 2026; #900). */
export function gameweekPlay(matches: readonly MatchPlayed[]): GameweekPlay {
  if (matches.some((match) => match.minutes > 0)) return "played";
  return matches.every((match) => match.finished || match.postponed) ? "didNotPlay" : "stillToPlay";
}

interface AutoSub {
  /** The starter who didn't play, or who left the squad and left his slot empty. */
  off: PlayerCode;
  on: PlayerCode;
  area: Area;
  lane: Lane;
  /** "theSlot": he took the empty slot and its role, or no role out of position there (`S05.103`). "hisOwnArea": no one on the bench could play
   *  the slot, so he came on elsewhere, on the role he had the most stars for there at the
   *  deadline, and the formation changed. */
  into: "theSlot" | "hisOwnArea";
}

export interface AutoSubs {
  substitutions: AutoSub[];
  /** Starters who didn't play or left the squad, and whom no one could replace legally: each one's
   *  slot scores nothing. */
  unfilled: PlayerCode[];
  /** After the substitutions: each player off sits on the bench where his sub sat, but one who left
   *  the squad is in it nowhere. No sub makes it less legal than it started, so a legal lineup stays
   *  legal. */
  lineup: Lineup;
  /** What the lineup carried in and still carries: fewer than eleven, or area limits a later rules
   *  change broke. Empty when it may stand, a starter who lost a position aside (spec/06). */
  carriedProblems: LineupProblem[];
  /** Starters with no position (in classic mode no line): they count as not playing, whatever their
   *  minutes, so each slot scores only through a sub (`S05.71`). */
  positionless: PlayerCode[];
}

/** What a saved lineup can carry into a gameweek (#392): fewer than eleven, and a later rules change
 *  isn't checked against it. Auto-subs work around both and never add a starter beyond the slots
 *  `vacated`, though a sub coming on in his own area may stand in an empty cell. Any other problem
 *  is data gone wrong, and is thrown. */
const CARRIED_KINDS: ReadonlySet<LineupProblem["kind"]> = new Set(["wrongStarterCount", "belowMinimum", "aboveMaximum", "lineBelowMinimum", "lineAboveMaximum"]);

/** A starter who left the squad plays nowhere now: only the slot he left counts. */
const NO_POSITIONS: readonly Position[] = [];

/** Each bench player's stars as they stood at the gameweek's deadline (stars/deadlineStars.ts, which
 *  works them out again where keeping them failed): none for a gameweek with no copy kept, whose
 *  subs play the slot's first role. */
export type DeadlineRatings = (playerCode: PlayerCode) => readonly RoleStars[];

const NO_DEADLINE_STARS: DeadlineRatings = () => [];

/** The substitutions for every starter who didn't play, and every slot `vacated` by one who left the
 *  squad (lineups.ts), back to front and left to right, and the lineup they leave. There is no limit
 *  on them (spec/05). */
export function autoSubs(
  lineup: Lineup,
  /** The bench's as well as the starters'. */
  positions: PlayerPositions,
  plays: ReadonlyMap<PlayerCode, GameweekPlay>,
  /** In classic mode with the bench's lines as well as the starters' and each who left's. */
  rules: RulesInMode,
  vacated: readonly Placement[],
  ratingsOf: DeadlineRatings = NO_DEADLINE_STARS,
  /** False for a gameweek whose deadline passed before a man could play out of position (spec/06
   *  `S06.20`, `S06.23`): its subs are found as they were then. */
  outOfPosition = true,
): AutoSubs {
  const { mode } = rules;
  // Each who left stands in his slot again, on 0 minutes, so it is filled and the limits weighed
  // just as if he hadn't played (spec/05, Auto-subs); he is taken out of what is handed back.
  const departed = new Set(vacated.map(({ playerCode }) => playerCode));
  const asSaved: Lineup = { starters: [...lineup.starters, ...vacated], bench: lineup.bench };
  const weighed: PlayerPositions = new Map([...positions, ...vacated.map(({ playerCode }) => [playerCode, NO_POSITIONS] as const)]);
  const corrupt = standingProblems(asSaved, weighed, rules).filter(
    (problem) => !CARRIED_KINDS.has(problem.kind) || (problem.kind === "wrongStarterCount" && problem.starterCount > STARTER_COUNT),
  );
  if (corrupt.length > 0) {
    throw new Error(`Auto-subs can't work round ${corrupt.map((problem) => problem.kind).join(", ")}`);
  }
  const holdsPosition = (playerCode: PlayerCode) => holdsPositionIn(mode, weighed, playerCode);
  // A starter who lost his only position (in classic mode his line) counts as not playing (`S05.71`).
  const positionless = lineup.starters.map(({ playerCode }) => playerCode).filter((playerCode) => !holdsPosition(playerCode));
  const playOf = (playerCode: PlayerCode): GameweekPlay => {
    if (departed.has(playerCode)) return "didNotPlay";
    const play = plays.get(playerCode);
    if (play === undefined) throw new Error(`Auto-subs need to know whether player ${playerCode} played`);
    return positionless.includes(playerCode) ? "didNotPlay" : play;
  };
  // Asked of everyone at once, so a gap in what the caller knows fails every time, not only on
  // the day a sub is needed.
  for (const starter of asSaved.starters) playOf(starter.playerCode);
  // A bench player with no position (in classic mode no line) is never brought on (`S05.69`, `S22.23`).
  const placed = new Set(
    asSaved.bench.filter((playerCode) => {
      playOf(playerCode);
      return holdsPosition(playerCode);
    }),
  );

  const absentees = asSaved.starters.filter((starter) => playOf(starter.playerCode) === "didNotPlay").sort((one, other) => byPitchOrder(heldCell(one), heldCell(other)));
  let current = asSaved;
  const substitutions: AutoSub[] = [];
  const unfilled: PlayerCode[] = [];
  for (const absentee of absentees) {
    // A sub who hasn't played yet may still: he comes on provisionally, and keeps the bench's order.
    const available = current.bench.filter((playerCode) => placed.has(playerCode) && playOf(playerCode) !== "didNotPlay");
    const sub = firstSubFor(current, absentee, available, weighed, rules, ratingsOf, outOfPosition);
    if (sub === undefined) unfilled.push(absentee.playerCode);
    else {
      substitutions.push(sub.substitution);
      current = sub.lineup;
    }
  }
  const stillInSquad: Lineup = {
    starters: current.starters.filter(({ playerCode }) => !departed.has(playerCode)),
    bench: current.bench.filter((playerCode) => !departed.has(playerCode)),
  };
  return { substitutions, unfilled, lineup: stillInSquad, carriedProblems: standingProblems(stillInSquad, positions, rules), positionless };
}

/** Whether he holds a position, in classic mode a line: a starter without one counts as not playing
 *  (`S05.71`), and a bench player without one never comes on (`S05.69`, `S22.23`). */
export function holdsPositionIn(mode: LineupMode, positions: PlayerPositions, playerCode: PlayerCode): boolean {
  return hasPosition(mode.classic ? { positions: NO_POSITIONS, line: lineOf(mode.lines, playerCode) } : { positions: positionsOf(positions, playerCode), line: null }, mode.classic);
}

/** The first of `available`, in their order, who can come on for the absentee, and the lineup he
 *  leaves, the absentee on the bench where he sat; undefined if none can legally. Auto-subs pick this
 *  way, and so does a man signed for a starter who can't take his slot (shared/signedIn.ts, `S05.76`). */
export function firstSubFor(
  lineup: Lineup,
  absentee: Placement,
  available: readonly PlayerCode[],
  positions: PlayerPositions,
  rules: RulesInMode,
  ratingsOf: DeadlineRatings,
  outOfPosition = true,
): { substitution: AutoSub; lineup: Lineup } | undefined {
  return rules.mode.classic ? firstValidSub(lineup, absentee, available, positions, rules, rules.mode) : firstLegalSub(lineup, absentee, available, positions, rules, ratingsOf, outOfPosition);
}

/** Classic mode's (spec/22): the first on the bench, in bench order, who keeps the lineup valid
 *  takes the slot (`S22.11`), whatever his line; if none does, it stays empty (`S22.12`). There is
 *  no slot to play, role or own area: only each line's limits, and a keeper is replaced only by a
 *  keeper, whatever GK's limits (`S05.5`). */
function firstValidSub(lineup: Lineup, absentee: Placement, available: readonly PlayerCode[], positions: PlayerPositions, rules: RulesInMode, mode: ClassicLineup) {
  const slot = heldCell(absentee);
  const isKeeper = (playerCode: PlayerCode) => mode.lines.get(playerCode) === KEEPERS_LINE;
  const readings = linesHeLeft(absentee, standingProblems(lineup, positions, rules), mode);
  for (const playerCode of available) {
    for (const { line, before } of readings) {
      if (isKeeper(playerCode) !== (line === KEEPERS_LINE)) continue;
      const tried = legalSubstitution(lineup, absentee, { playerCode, ...slot }, "theSlot", positions, rules, before);
      if (tried) return tried;
    }
  }
  return undefined;
}

const KEEPERS_LINE = LINE_OF_AREA[GOALKEEPER_AREA];

/** The first on the bench who can play the slot takes it. If none can, the first who keeps the
 *  area limits legal comes on in his own area; if nobody can do that either, the first who may stand
 *  in the slot out of position takes it rather than leave it empty, with no role (`S05.103`). */
function firstLegalSub(
  lineup: Lineup,
  absentee: Placement,
  available: readonly PlayerCode[],
  positions: PlayerPositions,
  rules: RulesInMode,
  ratingsOf: DeadlineRatings,
  outOfPosition: boolean,
): { substitution: AutoSub; lineup: Lineup } | undefined {
  const plays = outOfPosition ? playsCell : playedCellBefore;
  const fillsInOnly = outOfPosition ? onlyFillsIn : onlyFilledInBefore;
  const slot = heldCell(absentee);
  // The hard rule (spec/05): a wing back plays only the wide lanes of a midfield row, so "can play
  // the slot's area" means can stand in the slot's own cell.
  const formationNow = lineup.starters.map(heldCell);
  const roleless = outOfPosition && isOutOfPosition(positionsOf(positions, absentee.playerCode), slot);
  for (const playerCode of available) {
    const playerPositions = positionsOf(positions, playerCode);
    if (!plays(playerPositions, slot)) continue;
    // He takes the slot's role, or, where he can't take it (a striker's for a CAM, spec/05 `S05.29`) or
    // it has none, its man out of position, the one he'd be dropped on.
    const sub = !roleless && takesRole(playerPositions, roleIn(slot, absentee.role).key)
      ? { playerCode, ...slot, ...(absentee.role !== undefined && { role: absentee.role }) }
      : droppedStarter(playerCode, slot, formationNow, ratingsOf(playerCode), playerPositions, plays);
    const tried = legalSubstitution(lineup, absentee, sub, "theSlot", positions, rules);
    if (tried) return tried;
  }
  // Only a keeper plays in goal and he plays only there, so he is replaced only by a keeper and
  // never comes on for anyone else (spec/05).
  if (slot.area === GOALKEEPER_AREA) return undefined;

  const freeCells = freeCellsNearest(lineup, absentee);
  for (const playerCode of available) {
    const playerPositions = positionsOf(positions, playerCode);
    const his = freeCells.filter((free) => plays(playerPositions, free));
    const fillsIn = ({ area }: Cell) => fillsInOnly(playerPositions, area);
    // His own areas first, however near one he only fills in is (spec/06 `S06.23`).
    for (const cell of [...his.filter((free) => !fillsIn(free)), ...his.filter(fillsIn)]) {
      const formation = [...lineup.starters.filter((starter) => starter !== absentee).map(heldCell), cell];
      const tried = legalSubstitution(lineup, absentee, droppedStarter(playerCode, cell, formation, ratingsOf(playerCode), playerPositions, plays), "hisOwnArea", positions, rules);
      if (tried) return tried;
    }
  }

  if (!outOfPosition) return undefined;
  for (const playerCode of available) {
    if (!mayStand(positionsOf(positions, playerCode), slot)) continue;
    const tried = legalSubstitution(lineup, absentee, { playerCode, ...slot }, "theSlot", positions, rules);
    if (tried) return tried;
  }
  return undefined;
}

/** The substitution of `sub` for the absentee, if it leaves the lineup no less legal than it was
 *  (`before`, where a classic starter with no line is read on the line he left). `sub` is where he
 *  comes on and his role: into the absentee's own slot he takes its role too (spec/05 Auto-subs);
 *  elsewhere, his best-star one there at the deadline. */
function legalSubstitution(
  lineup: Lineup,
  absentee: Placement,
  sub: Cell & { playerCode: PlayerCode; role?: string },
  into: AutoSub["into"],
  positions: PlayerPositions,
  rules: RulesInMode,
  before: LineupProblem[] = standingProblems(lineup, positions, rules),
): { substitution: AutoSub; lineup: Lineup } | undefined {
  const after: Lineup = {
    starters: lineup.starters.map((starter) => (starter === absentee ? sub : starter)),
    bench: lineup.bench.map((benched) => (benched === sub.playerCode ? absentee.playerCode : benched)),
  };
  if (isWorse(standingProblems(after, positions, rules), before)) return undefined;
  return { substitution: { off: absentee.playerCode, on: sub.playerCode, area: sub.area, lane: sub.lane, into }, lineup: after };
}

/** Every outfield cell no other starter stands in, nearest the absentee's first: the fewest areas away,
 *  then the fewest lanes, then the further back and the further left. */
function freeCellsNearest(lineup: Lineup, absentee: Placement): Cell[] {
  const [slotArea, slotLane] = pitchOrder(heldCell(absentee));
  const taken = new Set(lineup.starters.filter((starter) => starter !== absentee).map(heldCell).map(cellKey));
  const distance = (cell: Cell): number[] => {
    const [area, lane] = pitchOrder(cell);
    return [Math.abs(area - slotArea), Math.abs(lane - slotLane), area, lane];
  };
  return ALL_CELLS.filter((cell) => cell.area !== GOALKEEPER_AREA && !taken.has(cellKey(cell)))
    .sort((one, other) => compareInOrder(distance(one), distance(other)));
}

/** A cell's area and lane as indexes, back to front, then left to right: for a distance. */
const pitchOrder = ({ area, lane }: Cell): [number, number] => [AREAS.indexOf(area), LANES.indexOf(lane)];

function compareInOrder(one: number[], other: number[]): number {
  const differing = one.findIndex((value, index) => value !== other[index]);
  return differing === -1 ? 0 : one[differing] - other[differing];
}

function positionsOf(positions: PlayerPositions, playerCode: PlayerCode) {
  const playerPositions = positions.get(playerCode);
  if (playerPositions === undefined) throw new Error(`Auto-subs need player ${playerCode}'s positions`);
  return playerPositions;
}

/** His line, null for a player who has none (`S22.23`): one the caller never gave is a slip of its
 *  own, never read as none (#3301). */
function lineOf(lines: ClassicLineup["lines"], playerCode: PlayerCode) {
  const line = lines.get(playerCode);
  if (line === undefined) throw new Error(`Auto-subs need player ${playerCode}'s line`);
  return line;
}
