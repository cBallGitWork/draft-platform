// The team instructions' live lines (spec/10, The commentary; spec/05, Team instructions; #990):
// "instruction moves get live lines like a role's, worded with the instruction's name" (Craig,
// 9 Nov 2026, on #990), such as "~71' Rice: Get stuck in", +1, just above the line that moved it.
// Pure: vidiprinter.ts prices every line, and asks this for the instructions' own.

import { positionOfSlot } from "../lineup/pitch";
import { scoredRecord } from "../scoring/scoring";
import type { ScoringSet } from "../scoring/scoringSet";
import { instructionPoints } from "../scoring/teamScoring";
import { inTenths, statIn, type MatchStats } from "../scoring/values";
import { signedWords } from "../shared/numberWords";
import type { PlayerCode } from "../football/clubs/players";
import { MINUTES_STAT } from "../stats/matchRecords";
import type { TeamInGameweek } from "../gameweekScorer/teamGameweek";
import type { PricedLine, VidiprinterPlayer, VidiprinterTeam } from "./vidiprinter";


/** A lineup's instructions as its men's lines price them: undefined for a team with none. None pays a
 *  man out of position (spec/06 `S06.20`), as his slot's points have it. */
export function vidiprinterTeam({ scoring, instructions }: Pick<TeamInGameweek, "scoring" | "instructions">, outOfPosition: boolean): VidiprinterTeam | undefined {
  return scoring === undefined ? undefined : { scoring: outOfPosition ? { ...scoring, costsOnly: true } : scoring, instructions };
}

/** Where an instruction's lines go: the line that moved it, by its key, and its minute. */
interface MovedBy {
  key: string;
  when: string;
  fixtureCode: number;
  playerCode: PlayerCode;
}

/** His record before and after a line's move. */
export interface Moved {
  before: MatchStats;
  after: MatchStats;
}

/** What moving his record from `before` to `after` moves each of his team's instructions by, in
 *  the team's order: one line each that moved, worded with its name. `key` is the line's that moved
 *  it, which each of these extends; `when` is how the line says the minute ("~71' ", or none). */
export function instructionLines({ before, after }: Moved, line: MovedBy, player: Pick<VidiprinterPlayer, "name" | "cell" | "team">, set: ScoringSet): PricedLine[] {
  return instructionStep({ before: scoredRecord(before, set), after: scoredRecord(after, set) }, line, player, set);
}

/** `instructionLines` for records already worked out as a set scores them: a threshold step's, his
 *  running record before and after it, whose own stats move by their own steps (vidiprinter.ts). */
export function instructionStep(
  { before, after }: Moved,
  { key, when, fixtureCode, playerCode }: MovedBy,
  player: Pick<VidiprinterPlayer, "name" | "cell" | "team">,
  set: ScoringSet,
): PricedLine[] {
  const { team } = player;
  if (team === undefined) return [];
  const position = positionOfSlot(player.cell);
  const pointsOf = (record: MatchStats, instruction: string) => instructionPoints(record, set, instruction, position, statIn(record, MINUTES_STAT), team.scoring.costsOnly)?.points ?? 0;
  return team.scoring.instructions.flatMap((instruction) => {
    const points = inTenths(pointsOf(after, instruction) - pointsOf(before, instruction));
    if (points === 0) return [];
    const named = team.instructions.find((each) => each.key === instruction);
    if (named === undefined) throw new Error(`the league's instructions hold no ${JSON.stringify(instruction)}, which a lineup plays`);
    return [
      {
        key: `${key}:${instruction}`,
        text: `${when}${player.name}: ${named.name}`,
        points: signedWords(points),
        priced: { fixtureCode, about: [playerCode], moves: [{ playerCode, points }] },
      },
    ];
  });
}
