// Each match's score and clock as a feed's read gives it (#49, #50). A read that does not give a
// match's score is a problem for the run row, never a score: the held one stands until a read gives
// one (matchScores.ts).

import type { Infer } from "convex/values";
import type { scoreProblem, scoreRead } from "../../schema";

export type ScoreRead = Infer<typeof scoreRead>;
export type ScoreProblem = Infer<typeof scoreProblem>;

/** What one feed's read gives: a score for each match it could read, a problem for each it could not. */
export interface ScoreReads {
  reads: ScoreRead[];
  problems: ScoreProblem[];
}

/** Each match's score from one read, by `read`; one that throws becomes a problem, the rest go on. */
export function readEach<Match>(matches: Match[], codeOf: (match: Match) => number, read: (match: Match) => ScoreRead): ScoreReads {
  const scores: ScoreReads = { reads: [], problems: [] };
  for (const match of matches) {
    try {
      scores.reads.push(read(match));
    } catch (error: unknown) {
      if (!(error instanceof Error)) throw error;
      scores.problems.push({ fixtureCode: codeOf(match), problem: error.message });
    }
  }
  return scores;
}
