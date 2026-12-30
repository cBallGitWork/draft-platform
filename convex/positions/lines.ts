// A player's line in a classic league (spec/22, Lines): one of five, on top of his positions,
// which stay the same in every league (`S22.5`). He is hard-locked to it (`S22.4`): his first three
// starts settle it (`S22.28`), and only a run of starts in another line warns his manager, then
// moves him there (`S22.6`), as a run elsewhere does a position (positionChanges.ts). The admin's
// line wins (`S22.7`). A new signing no start places takes his line from his label (`S22.24`).
// Pure: the same starts always give the same line.

import { startPosition, labelPositions, SQUAD_GROUPS, type Position } from "./positionTables";
import { START_WINDOW, type PositionInputs, type Start } from "./positions";
import { LINE_NAMES, type Line } from "../shared/lineNames";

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

export type LineInputs = Pick<PositionInputs, "thresholds" | "judgedBefore"> & {
  starts: readonly Start[];
  /** The admin's line for him, which no start overrides; null for none. */
  adminLine: Line | null;
  /** The positions his label gives him (spec/06 `S06.4`); empty for none or a label no table knows. */
  labelPositions: readonly Position[];
};

/** His line. Only starts kicked off before `judgedBefore` count, so it changes only between
 *  gameweeks, from each league's own deadline (`S22.6`), and only his newest `START_WINDOW` of
 *  them. His first `SETTLING_STARTS` settle it, as the line most of them are in, a tie going to the
 *  line he started in last (`S22.5`, `S22.28`); then, oldest first, a run of `flagAfter` starts in
 *  a row in one other line flags him, and only `removeAfter` moves him there. A start that places
 *  him nowhere neither adds to a run nor ends it. Until three place him, his label gives the line
 *  most of its positions sit in ("Midfielder" CM, "Forward" FWD), unconfirmed (`S22.24`). */
export function lineOf({ starts, adminLine, labelPositions: fromLabel, thresholds, judgedBefore }: LineInputs): PlayerLine {
  if (adminLine !== null) return { line: adminLine, source: "admin", movedFrom: null, flagged: null };
  const judged = starts.filter((start) => judgedBefore === null || start.kickoff < judgedBefore);
  const lines = judged
    .toSorted((a, b) => a.kickoff - b.kickoff)
    .slice(-START_WINDOW)
    .flatMap((start) => {
      const position = startPosition(start);
      return position === null ? [] : [lineOfPosition(position)];
    });
  if (lines.length < SETTLING_STARTS) {
    const labelLine = mostStartedLine(fromLabel.map(lineOfPosition));
    return { line: labelLine, source: labelLine === null ? null : "label", movedFrom: null, flagged: null };
  }
  let line = mostStartedLine(lines.slice(0, SETTLING_STARTS))!;
  let movedFrom: Line | null = null;
  let run = 0;
  let runLine: Line = line;
  for (const playedAs of lines) {
    run = playedAs === line ? 0 : playedAs === runLine ? run + 1 : 1;
    runLine = playedAs;
    if (run < thresholds.removeAfter) continue;
    [movedFrom, line, run] = [line, playedAs, 0];
  }
  const flagged = run >= thresholds.flagAfter ? { line: runLine, startsThere: run } : null;
  return { line, source: "starts", movedFrom, flagged };
}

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
export function lineFrom(row: { starts: readonly Start[]; line?: Line; plLabel?: string }, how: Pick<PositionInputs, "thresholds" | "judgedBefore">): PlayerLine {
  const fromLabel = row.plLabel === undefined ? [] : (labelPositions(row.plLabel) ?? []);
  return lineOf({ starts: row.starts, adminLine: row.line ?? null, labelPositions: fromLabel, thresholds: how.thresholds, judgedBefore: how.judgedBefore });
}

/** The line most of `lines` (oldest first) are in, a tie going to the newest; null for none. */
function mostStartedLine(lines: readonly Line[]): Line | null {
  const count = new Map<Line, number>();
  for (const line of lines) count.set(line, (count.get(line) ?? 0) + 1);
  let most: Line | null = null;
  for (const line of lines) if (most === null || count.get(line)! >= count.get(most)!) most = line;
  return most;
}
