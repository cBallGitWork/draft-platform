// A team's points for one gameweek (spec/14, On screen; spec/05, Auto-subs; #29): one pure
// function over the lineup, each player's matches, the site's scoring set and the league's
// double-gameweek rule. Who came on for whom is an argument, decided by the auto-subs; storing
// the points, the query and the screen are not here. Each player's role adjustment is in his
// points (spec/05, #10).

import type { Lineup } from "../lineup/lineup";
import { cellKey, cellOf, isOutOfPosition, ownCellsOf, type Cell } from "../lineup/pitch";
import { roleIn } from "../lineup/roles";
import type { Position } from "../positions/positionTables";
import type { Line } from "../shared/lineNames";
import type { PlayerCode } from "../football/clubs/players";
import type { ScoringSet } from "./scoringSet";
import { inTenths, type DoubleGameweekRule, type MatchStats } from "./values";
import { countedMatches, scoreGameweek, scoreMatch, type MatchPoints, type TeamScoring } from "./scoring";


/** One of a player's matches in the gameweek: his record, null until it has arrived, and whether
 *  the match is final, which is the match's own state (spec/07, Match stats), not his record's. */
export interface PlayerMatch {
  record: MatchStats | null;
  final: boolean;
  /** A commissioner's override of his points in the match (spec/14, #32): his total there in
   *  place of the record's, its categories still shown as the record has them. */
  override?: number;
  /** The match counts as never played (abandoned, awarded, or postponed with no new date, spec/05
   *  S05.4, S05.6, S05.70): it never counts, nor is his best match. */
  neverPlayed?: true;
}

/** Each player's matches in the gameweek, one per fixture his club plays: none in a blank
 *  gameweek, two in a double. Every player the lineup names must have an entry. */
export type GameweekMatches = ReadonlyMap<PlayerCode, readonly PlayerMatch[]>;

/** A bench player who came on for a starter, or into a slot left empty, and the cell he plays: the
 *  slot's own, or his own area's when no one could take that slot and the formation changed
 *  (spec/05, Auto-subs). */
export interface Substitution {
  /** Null for a slot left empty by a starter who left the squad (spec/05, Auto-subs). */
  off: PlayerCode | null;
  on: PlayerCode;
  cell: Cell;
  /** The role he plays there: the empty slot's, into it, else none given (the slot's first). */
  role?: string;
}

export interface TeamPointsInput {
  lineup: Lineup;
  matches: GameweekMatches;
  set: ScoringSet;
  doubleGameweekRule: DoubleGameweekRule;
  /** None means every starter counts. */
  substitutions: readonly Substitution[];
  /** Starters with no position (in a classic league no line), who count as not playing (`S05.71`):
   *  a sub covers each, or his slot scores nothing. None means there are none. */
  positionless?: readonly PlayerCode[];
  /** Starters who didn't play and whom no sub could replace (autoSubs' `unfilled`): each slot scores
   *  nothing (spec/05, Auto-subs), whatever stats are left on his record, but for a commissioner's
   *  override of his points, which still counts (spec/14 `S14.2`). None means there are none. */
  unfilled?: readonly PlayerCode[];
  /** The cell each bench player's greyed points are priced at while he hasn't come on: he has no
   *  slot of his own, so the caller says which (#29, Left for later). */
  benchCells: ReadonlyMap<PlayerCode, Cell>;
  /** Its two team instructions and its formation's back line (spec/05, Team instructions; #990),
   *  which score its starters and the bench players who come on. None scores neither. */
  team?: TeamScoring;
  /** A classic league's men by the line each held at the deadline (spec/22): each is priced by his
   *  line's row whatever slot he fills (`S22.19`), with no role, instructions or back line (`S22.8`).
   *  None in any other league. */
  lines?: ReadonlyMap<PlayerCode, Line | null>;
  /** Each man's positions at the deadline: one standing where they don't play is out of position, so he
   *  scores as his own, with no role (spec/06 `S06.21`). None prices every man by his slot, as a
   *  gameweek whose deadline passed before the rule. Never read in a classic league. */
  positions?: ReadonlyMap<PlayerCode, readonly Position[]>;
}

/** One player's gameweek in the team. */
export interface SlotPoints {
  playerCode: PlayerCode;
  /** The cell he is priced at: his slot, the one he came on in, or his bench cell. A man out of
   *  position only stands in it: see `pricedCells`. */
  cell: Cell;
  /** Only for a man out of position (spec/06 `S06.21`): the cell each of `matches` is priced at, his
   *  own position's slot, the one of his positions that pays him most in that match. */
  pricedCells?: Cell[];
  /** The role he is priced in at `cell`: the one he was given, else the slot's first (spec/05
   *  Roles). None out of position, nor at a cell off the pitch, which has no roles. In a classic league, which scores no
   *  roles (spec/22 `S22.8`), it is only the slot's, for the screens that name it. */
  role?: string;
  /** The line he is priced by in a classic league (`S22.19`), in place of `cell`. */
  line?: Line;
  /** Whether his points count in the total: a starter not subbed off, or a sub who came on. A
   *  bench player who didn't is shown greyed (spec/14, On screen); so is a starter subbed off. */
  counts: boolean;
  /** Each match's points by category, in the order his matches came. */
  matches: MatchPoints[];
  /** Whether his points include each of `matches`, under the double-gameweek rule: under best
   *  match, only his highest-scoring (scoring.ts's countedMatches). */
  matchesCounted: boolean[];
  /** His gameweek under the double-gameweek rule; null ("—") while none of his records has arrived. */
  points: number | null;
  /** While any of his records hasn't arrived or any of his matches isn't final. */
  provisional: boolean;
}

export interface TeamPoints {
  /** In the lineup's order. */
  starters: SlotPoints[];
  /** In the bench order. */
  bench: SlotPoints[];
  /** What counts, added up: the points of the records that have arrived. */
  total: number;
  /** While anyone who counts is provisional. */
  provisional: boolean;
}

/**
 * A team's gameweek. Starters count unless subbed off; bench players count only once subbed on,
 * and their points are shown either way. A substitution naming a non-starter, a non-bench player,
 * a player twice, or a cell someone who counts already stands in throws, as does a player with no
 * entry in `matches` or a bench player with no cell: never a silent 0. Fewer than eleven starters is
 * no refusal: a stored lineup leaves a cell empty when its player leaves the squad, and it scores
 * nothing unless a sub comes on into it.
 */
export function scoreTeam(input: TeamPointsInput): TeamPoints {
  const { lineup, substitutions, benchCells, positionless = [] } = input;
  const substituted = substitutionsByPlayer(lineup, substitutions);

  const starters = lineup.starters.map((starter) => {
    const cell = { area: starter.area, lane: starter.lane } as Cell;
    const counts = !substituted.subbedOff.has(starter.playerCode) && !positionless.includes(starter.playerCode);
    return slotPoints(input, starter.playerCode, cell, counts, starter.role, input.team);
  });
  const bench = lineup.bench.map((playerCode) => {
    const substitution = substituted.subbedOn.get(playerCode);
    if (substitution !== undefined) return slotPoints(input, playerCode, substitution.cell, true, substitution.role, input.team);
    const cell = benchCells.get(playerCode);
    if (cell === undefined) throw new Error(`bench player ${playerCode} has no cell to price his points at`);
    return slotPoints(input, playerCode, cell, false);
  });

  const counting = [...starters, ...bench].filter((slot) => slot.counts);
  throwOnSharedCell(counting);
  return {
    starters,
    bench,
    total: inTenths(counting.reduce((total, slot) => total + (slot.points ?? 0), 0)),
    provisional: counting.some((slot) => slot.provisional),
  };
}

/** His points at `cell`, his role adjustment included: the role he was given, or the slot's first
 *  (spec/05 Roles). Out of position he scores as his own position, with no role and no instruction
 *  that pays (spec/06 `S06.20`, `S06.21`): the one place a slot becomes a price. A bench player who hasn't come on is priced the same way, greyed, but without
 *  the team's instructions and back line, which score starters and those who come on (spec/05). */
function slotPoints(input: TeamPointsInput, playerCode: PlayerCode, cell: Cell, counts: boolean, role?: string, team?: TeamScoring): SlotPoints {
  // A cell off the pitch has no roles: scoreMatch refuses it, with the reason.
  const playing = cellOf(cell) === null ? undefined : roleIn(cell, role).key;
  if (input.lines !== undefined) return { ...classicSlotPoints(input, input.lines, playerCode, cell, counts), role: playing };
  const positions = input.positions?.get(playerCode) ?? [];
  if (isOutOfPosition(positions, cell)) return pricedAt(input, playerCode, cell, ownCellsOf(positions), counts, undefined, team && { ...team, costsOnly: true });
  return { ...pricedAt(input, playerCode, cell, cell, counts, playing, team), role: playing };
}

/** His points in a classic league: by his line's row, with no role or team scoring (`S22.8`,
 *  `S22.19`). A man with no line never counts (`S22.23`: he never comes on, and a starter counts as
 *  not playing, `S05.71`; `autoSubs` works both out from the same deadline lines), so one on the bench is
 *  greyed at his bench cell; one who counts without a line throws, never a guess. */
function classicSlotPoints(input: TeamPointsInput, lines: ReadonlyMap<PlayerCode, Line | null>, playerCode: PlayerCode, cell: Cell, counts: boolean): Omit<SlotPoints, "role"> {
  const line = lines.get(playerCode) ?? null;
  if (line === null && counts) throw new Error(`player ${playerCode} counts in a classic league but held no line at the deadline`);
  return { ...pricedAt(input, playerCode, cell, line ?? cell, counts), ...(line !== null && { line }) };
}

const isCells = (at: Cell | Line | readonly Cell[]): at is readonly Cell[] => Array.isArray(at);

/** A record with nothing on it. */
const NOTHING: MatchStats = {};

/** A match's points at whichever of `cells` gives him most, the first on a tie, with that cell. */
function bestOf(cells: readonly Cell[], scoredAt: (cell: Cell) => MatchPoints): { points: MatchPoints; cell: Cell } {
  return cells.map((cell) => ({ cell, points: scoredAt(cell) })).reduce((best, each) => ((each.points.total ?? 0) > (best.points.total ?? 0) ? each : best));
}

/** His points priced `at` a cell or a line, or at the best for him in each match of several cells,
 *  standing in `cell`. */
function pricedAt(input: TeamPointsInput, playerCode: PlayerCode, cell: Cell, at: Cell | Line | readonly Cell[], counts: boolean, playing?: string, team?: TeamScoring): SlotPoints {
  const playerMatches = input.matches.get(playerCode);
  if (playerMatches === undefined) throw new Error(`player ${playerCode} has no entry in the gameweek's matches`);
  const unreplaced = input.unfilled?.includes(playerCode) ?? false;
  const pricedCells: Cell[] = [];
  const matches = playerMatches.map((match) => {
    // An unreplaced starter's slot scores nothing but an override: his record is priced as empty.
    const record = unreplaced && match.override === undefined && match.record !== null ? NOTHING : match.record;
    const scoredAt = (where: Cell | Line) => scoreMatch(record, input.set, where, playing, team);
    const best = isCells(at) ? bestOf(at, scoredAt) : null;
    if (best !== null) pricedCells.push(best.cell);
    const scored = { ...(best?.points ?? scoredAt(at as Cell | Line)), ...(match.neverPlayed && { neverPlayed: true as const }) };
    // An override is the match's whole score: no role or instruction line shows beside a total it isn't in.
    if (match.override === undefined) return scored;
    const { role: _overridden, instructions: _alsoOverridden, ...rest } = scored;
    return { ...rest, total: match.override };
  });
  const gameweek = scoreGameweek(matches, input.doubleGameweekRule);
  const provisional = gameweek.provisional || playerMatches.some((match) => !match.final);
  return {
    playerCode,
    cell,
    ...(isCells(at) && { pricedCells }),
    counts,
    matches,
    matchesCounted: countedMatches(matches, input.doubleGameweekRule),
    points: gameweek.points,
    provisional,
  };
}

interface SubstitutionsByPlayer {
  subbedOff: Set<PlayerCode>;
  subbedOn: Map<PlayerCode, Substitution>;
}

function substitutionsByPlayer(lineup: Lineup, substitutions: readonly Substitution[]): SubstitutionsByPlayer {
  const starters = new Set(lineup.starters.map((starter) => starter.playerCode));
  const bench = new Set(lineup.bench);
  const subbedOff = new Set<PlayerCode>();
  const subbedOn = new Map<PlayerCode, Substitution>();
  for (const substitution of substitutions) {
    const { off, on } = substitution;
    if (off !== null) {
      if (!starters.has(off)) throw new Error(`player ${off} is subbed off but isn't a starter`);
      if (subbedOff.has(off)) throw new Error(`player ${off} is subbed off twice`);
      subbedOff.add(off);
    }
    if (!bench.has(on)) throw new Error(`player ${on} comes on but isn't on the bench`);
    if (subbedOn.has(on)) throw new Error(`player ${on} comes on twice`);
    subbedOn.set(on, substitution);
  }
  return { subbedOff, subbedOn };
}

/** Two who count in one cell is a substitution into a slot still filled. */
function throwOnSharedCell(counting: readonly SlotPoints[]): void {
  const standing = new Map<string, PlayerCode>();
  for (const { playerCode, cell } of counting) {
    const key = cellKey(cell);
    const other = standing.get(key);
    if (other !== undefined) throw new Error(`players ${other} and ${playerCode} both count in ${key}`);
    standing.set(key, playerCode);
  }
}
