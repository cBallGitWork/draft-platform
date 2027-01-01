// What a man's team adds to his match (spec/05, Team instructions; #990): its two instructions,
// each scored on his own club's match, and its formation's back line, which reprices his clean sheet
// and goals conceded in its keeper and defence slots. scoring.ts's scoreMatch reads both.

import type { BackLineScoring } from "../lineup/presets";
import type { Area, SlotPosition } from "../lineup/pitch";
import type { ScoringRule, ScoringSet } from "./scoringSet";
import { CLEAN_SHEETS, GOALS_CONCEDED } from "./statKeys";
import { statIn, weighedCount, type MatchStats } from "./values";

/** One instruction's points in a match: each of its lines that moved him, added up. */
export interface InstructionPoints {
  /** An instruction's key (lineup/instructions.ts). */
  instruction: string;
  points: number;
  /** Each line that moved his points: what it gave, and each of its stats he made. */
  lines: { points: number; stats: { stat: string; actions: number }[] }[];
}

/** What his team adds to his match: the two instructions it picked, and its formation's back line. */
export interface TeamScoring {
  /** By key: the attacking and the defensive. */
  instructions: readonly string[];
  /** The values that replace the set's clean sheet and goals conceded for its keeper and defence
   *  slots, with the formation that holds them; null for none. */
  backLine: { formation: string; scoring: BackLineScoring } | null;
  /** For a man out of position: no instruction pays him, though one still costs him (spec/06 `S06.20`). */
  costsOnly?: true;
}

/** The slots a formation's back line scores (Craig, 9 Nov 2026, on #990: "a two-at-the-back side's
 *  keeper and defence slots"). */
const BACK_LINE_AREAS: ReadonlySet<Area> = new Set(["goalkeeper", "defence"]);

/** The back line that prices a man at a slot in `area`: the team's, in its keeper and defence
 *  slots; else null. */
export function backLineAt(team: TeamScoring | undefined, area: Area): TeamScoring["backLine"] {
  return team?.backLine != null && BACK_LINE_AREAS.has(area) ? team.backLine : null;
}

/** Some back line's values, for a caller asking only whether any back line would move his points:
 *  each prices every clean sheet and every goal conceded, so one at 1 and -1 moves them wherever any
 *  with points does (thresholdSteps.ts). Never a league's values. */
export const ANY_BACK_LINE: BackLineScoring = { cleanSheet: 1, goalConceded: -1 };

/** The rules as `team` prices them at a slot in `area`: through its back line in its keeper and
 *  defence slots (withBackLine), else as they are. */
export function rulesAt(rules: readonly ScoringRule[], team: TeamScoring | undefined, area: Area): readonly ScoringRule[] {
  const backLine = backLineAt(team, area);
  return backLine === null ? rules : withBackLine(rules, backLine.scoring);
}

/** The rules as a back line prices them, in their order: a clean sheet and each goal conceded at
 *  the formation's values, once whatever the categories (spec/05 S05.19; #1968), so the first rule
 *  on each takes them and any later one on the same stat gives nothing; each keeps its minimum
 *  minutes and points limit. Any other rule as it is. */
export function withBackLine(rules: readonly ScoringRule[], scoring: BackLineScoring): ScoringRule[] {
  const priced = new Set<string>();
  return rules.map((rule) => {
    if (rule.stat !== CLEAN_SHEETS && rule.stat !== GOALS_CONCEDED) return rule;
    const { shape: _shape, values: _values, ...kept } = rule;
    if (priced.has(rule.stat)) return { ...kept, shape: "perAction", values: { all: 0 } };
    priced.add(rule.stat);
    if (rule.stat === CLEAN_SHEETS) return { ...kept, shape: "perAction", values: { all: scoring.cleanSheet } };
    return { ...kept, shape: "perCount", values: { all: { every: 1, points: scoring.goalConceded } } };
  });
}

/** An instruction's points for this record, own stats worked out, at a slot standing for
 *  `position` (spec/05, Team instructions): each of its lines that scores the slot gives its points
 *  for each whole `every` of its weighed count, held to its most, and nothing below its minimum
 *  minutes. With `costsOnly` a line that would pay him gives nothing. Undefined when the set doesn't
 *  score it. */
export function instructionPoints(record: MatchStats, set: ScoringSet, key: string, position: SlotPosition, minutes: number, costsOnly = false): InstructionPoints | undefined {
  const scoring = set.instructions?.find((each) => each.instruction === key);
  if (scoring === undefined) return undefined;
  const lines = scoring.lines.flatMap((line) => {
    if (line.positions !== undefined && !line.positions.includes(position)) return [];
    if (line.minMinutes !== undefined && minutes < line.minMinutes) return [];
    const uncut = Math.floor(weighedCount(record, line.stats) / line.every) * line.points;
    const points = line.most === undefined ? uncut : Math.max(-line.most, Math.min(line.most, uncut));
    if (points === 0 || (costsOnly && points > 0)) return [];
    return [{ points, stats: line.stats.map(({ stat }) => ({ stat, actions: statIn(record, stat) })).filter(({ actions }) => actions !== 0) }];
  });
  return { instruction: key, points: lines.reduce((total, line) => total + line.points, 0), lines };
}
