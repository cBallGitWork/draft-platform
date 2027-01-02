import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { delayedFrom, type StoredCommentary } from "../football/matches/matchCommentary";
import { heldWithGoalAnswers } from "../football/matches/movedGoalLines";
import type { HeldCommentary } from "../matchup/matchupShape";
import { thresholdStepsOf } from "../matchup/thresholdSteps";
import { shownLine, storedLineKey, vidiprinter, type VidiprinterPlayer } from "../matchup/vidiprinter";
import type { ScoringSet } from "../scoring/scoringSet";
import { logFailure } from "../shared/errors";
import { handSetOf } from "../stats/matchRecordReads";
import type { PlayerId } from "../football/clubs/players";

// The match page's commentary (spec/10, The commentary), read for matchPage.ts.

/** The match's stored lines, newest first, priced for the `players` once the gameweek has begun;
 *  or why they can't be read, while the rest still shows. Delayed from the moment the match's held
 *  `score` gives (`delayedFrom`). With them the lines as stored, the admin's goal answers laid
 *  over them (`S07.18`, football/matches/movedGoalLines.ts), which the scorers' line reads
 *  (matchScorers.ts); none while they can't be read. */
export async function commentaryOf(
  ctx: QueryCtx,
  fixture: Doc<"fixtures">,
  set: ScoringSet | null,
  players: ReadonlyMap<PlayerId, VidiprinterPlayer>,
  score: Doc<"matchScores"> | null,
): Promise<{ commentary: HeldCommentary; lines: StoredCommentary["lines"] }> {
  try {
    const row = await heldWithGoalAnswers(ctx, fixture.fixtureId);
    if (row === null) return { commentary: { kind: "read", lines: [], delayedFrom: null }, lines: [] };
    const lines =
      set === null
        ? row.lines.map((line) => ({ key: storedLineKey(fixture.fixtureId, line.sourceId), text: line.text, points: null }))
        : vidiprinter(
            [{ fixtureId: fixture.fixtureId, kickoff: fixture.kickoff, lines: row.lines, steps: await thresholdStepsOf(ctx, fixture.fixtureId), handSet: await handSetOf(ctx, fixture.fixtureId) }],
            players,
            set,
          ).map(shownLine);
    return { commentary: { kind: "read", lines, delayedFrom: delayedFrom(row, score) }, lines: row.lines };
  } catch (error) {
    return { commentary: { kind: "unread", reason: logFailure(`Match ${fixture.fixtureId}'s commentary can't be read`, error) }, lines: [] };
  }
}
