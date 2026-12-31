// A player's line in a classic league (spec/22, Lines): one of five, on top of his positions,
// which stay the same in every league (`S22.5`). He is hard-locked to it (`S22.4`): his first three
// starts settle it (`S22.28`), and only a run of starts in another line warns his manager, then
// moves him there (`S22.6`), as a run elsewhere does a position (positionChanges.ts). The admin's
// line wins (`S22.7`). A new signing no start places takes his line from his label (`S22.24`).
// Pure: the same starts, and the same line before them, always give the same line.

import { startPosition, labelPositions, SQUAD_GROUPS, type Position } from "./positionTables";
import type { Infer } from "convex/values";
import { START_WINDOW, withStart, type PositionInputs, type Start } from "./positions";
import { LINE_NAMES, type Line } from "../shared/lineNames";
import type { lineSoFar } from "../schema";

/** The positions each line holds (`S22.3`): Scouting's squad groups, the middle one named CM. */
const LINES = {
  GK: SQUAD_GROUPS.GK,
  DEF: SQUAD_GROUPS.DEF,
  CM: SQUAD_GROUPS.MID,
  AM: SQUAD_GROUPS.AM,
  FWD: SQUAD_GROUPS.FWD,
} as const satisfies Record<Line, readonly Position[]>;

/** The one line a position is in (`S22.3`). */
export const lineOfPosition = (position: Position): Line =>
  LINE_NAMES.find((line) => (LINES[line] as readonly Position[]).includes(position))!;

/** How many starts settle his line, after which only a run elsewhere or the admin moves him (`S22.28`). */
const SETTLING_STARTS = 3;

export interface PlayerLine {
  /** Null while fewer than `SETTLING_STARTS` judged starts place him, no label gives one and the admin has set none. */
  line: Line | null;
  /** "label" is unconfirmed until the admin sets his line (`S22.24`). */
  source: "starts" | "label" | "admin" | null;
  /** The line he left when a run of starts last moved him to `line`; null if none in his window has. */
  movedFrom: Line | null;
  /** His newest starts in a row in another line, once they warn his manager; null otherwise. */
  flagged: { line: Line; startsThere: number } | null;
}

/** Where his line stood after some of his starts, oldest first: the lines of his first starts to
 *  place him while fewer than `SETTLING_STARTS` have, then his line, the line a run last moved him
 *  from, and the run he is on in another line. */
type LineSoFar = Infer<typeof lineSoFar>;

/** Before any start has placed him. */
const NO_LINE_YET: LineSoFar = { settling: [], line: null, movedFrom: null, runLine: null, run: 0 };

type Thresholds = PositionInputs["thresholds"];

export type LineInputs = Pick<PositionInputs, "thresholds" | "judgedBefore"> & {
  starts: readonly Start[];
  /** Where his line stood after the starts his row no longer holds (`keptWithStart`); null for none. */
  lineBefore?: LineSoFar | null;
  /** The admin's line for him, which no start overrides; null for none. */
  adminLine: Line | null;
  /** The positions his label gives him (spec/06 `S06.4`); empty for none or a label no table knows. */
  labelPositions: readonly Position[];
};

/** His line. Only starts kicked off before `judgedBefore` count, so it changes only between
 *  gameweeks, from each league's own deadline (`S22.6`), and only his newest `START_WINDOW` of
 *  them, carrying on from where `lineBefore` left his line after his older ones. His first
 *  `SETTLING_STARTS` settle it, as the line most of them are in, a tie going to the line he
 *  started in last (`S22.5`, `S22.28`); then, oldest first, a run of `flagAfter` starts in
 *  a row in one other line flags him, and only `removeAfter` moves him there. A start that places
 *  him nowhere neither adds to a run nor ends it. Until three place him, his label gives the line
 *  most of its positions sit in ("Midfielder" CM, "Forward" FWD), unconfirmed (`S22.24`). */
export function lineOf({ starts, lineBefore, adminLine, labelPositions: fromLabel, thresholds, judgedBefore }: LineInputs): PlayerLine {
  if (adminLine !== null) return { line: adminLine, source: "admin", movedFrom: null, flagged: null };
  const judged = starts.filter((start) => judgedBefore === null || start.kickoff < judgedBefore);
  const { line, movedFrom, runLine, run } = lineAfter(lineBefore ?? NO_LINE_YET, linesOf(judged.toSorted(byKickoff).slice(-START_WINDOW)), thresholds);
  if (line === null) {
    const labelLine = mostStartedLine(fromLabel.map(lineOfPosition));
    return { line: labelLine, source: labelLine === null ? null : "label", movedFrom: null, flagged: null };
  }
  const flagged = runLine !== null && run >= thresholds.flagAfter ? { line: runLine, startsThere: run } : null;
  return { line, source: "starts", movedFrom, flagged };
}

/** His starts with `start` among them, as his row keeps them (positions.ts `withStart`), and, once
 *  that drops his oldest out of the window, where his line stood after them, so the three that
 *  settled it go on settling it (`S22.28`). Starts drop out in the order they are filed, oldest
 *  first as the positions read files them; `thresholds` are the admin's as they drop. */
export function keptWithStart(row: { starts: Start[]; lineBefore?: LineSoFar }, start: Start, thresholds: Thresholds): { starts: Start[]; lineBefore?: LineSoFar } {
  const starts = withStart(row.starts, start);
  const kept = new Set(starts.map((held) => held.fixtureCode));
  const dropped = [...row.starts.filter((held) => held.fixtureCode !== start.fixtureCode), start].filter((held) => !kept.has(held.fixtureCode));
  if (dropped.length === 0) return { starts };
  return { starts, lineBefore: lineAfter(row.lineBefore ?? NO_LINE_YET, linesOf(dropped.toSorted(byKickoff)), thresholds) };
}

/** Where his line stands after `lines`, oldest first, from where it stood (`lineOf`). */
function lineAfter(before: LineSoFar, lines: readonly Line[], thresholds: Thresholds): LineSoFar {
  let { settling, line, movedFrom, runLine, run } = before;
  const play = (playedAs: Line, held: Line) => {
    run = playedAs === held ? 0 : playedAs === runLine ? run + 1 : 1;
    runLine = playedAs;
    if (run >= thresholds.removeAfter) [movedFrom, line, run] = [held, playedAs, 0];
  };
  for (const playedAs of lines) {
    if (line !== null) {
      play(playedAs, line);
      continue;
    }
    settling = [...settling, playedAs];
    if (settling.length < SETTLING_STARTS) continue;
    // Settled: his first three count towards a run, as every start after them does.
    line = mostStartedLine(settling)!;
    runLine = line;
    for (const settled of settling) play(settled, line);
    settling = [];
  }
  return { settling, line, movedFrom, runLine, run };
}

/** The line each start placed him in, in their order; a start that places him nowhere gives none. */
function linesOf(starts: readonly Start[]): Line[] {
  return starts.flatMap((start) => {
    const position = startPosition(start);
    return position === null ? [] : [lineOfPosition(position)];
  });
}

const byKickoff = (a: Start, b: Start) => a.kickoff - b.kickoff;

/** A player's line now, by his code: null while he has none. */
export type LineNow = (code: number) => Promise<Line | null>;

/** Whether he has a position, in the league's own terms (`S05.69`, `S22.24`): in a classic league his
 *  line, in any other at least one position (playerPositions.ts `playerPositionsNow` reads both).
 *  The admin's area for an unplaced player (`S06.1`) never counts. One without may sit on a bench
 *  but is never started or brought on. */
export function hasPosition({ positions, line }: { positions: readonly Position[]; line: Line | null }, classic: boolean): boolean {
  return classic ? line !== null : positions.length > 0;
}

/** His line from his positions row, as `how` judges his starts; his label is the one his positions
 *  read (`S06.4`). */
export function lineFrom(
  row: { starts: readonly Start[]; lineBefore?: LineSoFar; line?: Line; plLabel?: string },
  how: Pick<PositionInputs, "thresholds" | "judgedBefore">,
): PlayerLine {
  const fromLabel = row.plLabel === undefined ? [] : (labelPositions(row.plLabel) ?? []);
  return lineOf({ starts: row.starts, lineBefore: row.lineBefore, adminLine: row.line ?? null, labelPositions: fromLabel, thresholds: how.thresholds, judgedBefore: how.judgedBefore });
}

/** The line most of `lines` (oldest first) are in, a tie going to the newest; null for none. */
function mostStartedLine(lines: readonly Line[]): Line | null {
  const count = new Map<Line, number>();
  for (const line of lines) count.set(line, (count.get(line) ?? 0) + 1);
  let most: Line | null = null;
  for (const line of lines) if (most === null || count.get(line)! >= count.get(most)!) most = line;
  return most;
}
