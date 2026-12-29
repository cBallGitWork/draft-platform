import type { MutationCtx } from "../_generated/server";
import { dropHandSet } from "../admin/matchStatEdits";
import { dropCommentary } from "../football/matches/matchCommentary";
import { resetScore } from "../football/matches/matchScores";
import { heldTeamSheetsOf } from "../football/matches/matchTeamSheets";
import { heldTeamStatsOf } from "../football/matches/matchTeamStats";
import { dropThresholdSteps } from "../matchup/thresholdSteps";
import { PREMIER_LEAGUE } from "../shared/competitions";
import { dropDubiousGoals, dropWaiting } from "../stats/dubiousGoalRows";
import { statusOf } from "../stats/matchRecordReads";

// An abandoned match's first game, as the match's own rows hold it (match/abandonedMatches.ts): a
// mark holds it locked with no one having played, and a replay, which alone counts, drops all that
// first game left, as it never happened (spec/05 S05.7, #4134).

/** Holds the match locked with no records from `at`, when it was over: final, with no one having
 *  played in it. One first read long after isn't locked at the read, or its gameweek would seem to
 *  have gone final then (stats/gameweekFinals.ts). */
export async function lockUnplayed(ctx: MutationCtx, fixtureCode: number, at: number): Promise<void> {
  await dropWaiting(ctx, fixtureCode);
  const status = await statusOf(ctx, fixtureCode);
  if (status === null) {
    await ctx.db.insert("matchStatsStatus", { fixtureCode, competition: PREMIER_LEAGUE, state: "locked", fullTimeAt: at, completeAt: at, lockedAt: at, lastReadAt: at });
    return;
  }
  await ctx.db.patch("matchStatsStatus", status._id, { state: "locked", completeAt: status.completeAt ?? at, lockedAt: status.lockedAt ?? at });
}

/** Deletes all the first game left besides its records: its status, so the replay is read live; its
 *  dubious goals and score; its points lines, commentary, team stats and team sheets, so no page
 *  shows them and the replay's men are named only once its own sheets are out (S10.13); and
 *  the figures the admin set by hand in it, so none is laid over the replay's. */
export async function dropFirstGame(ctx: MutationCtx, fixtureCode: number): Promise<void> {
  const status = await statusOf(ctx, fixtureCode);
  if (status !== null) await ctx.db.delete("matchStatsStatus", status._id);
  await dropDubiousGoals(ctx, fixtureCode);
  await resetScore(ctx, fixtureCode);
  await dropThresholdSteps(ctx, fixtureCode);
  await dropCommentary(ctx, fixtureCode);
  const teamStats = await heldTeamStatsOf(ctx, fixtureCode);
  if (teamStats !== null) await ctx.db.delete("matchTeamStats", teamStats._id);
  const teamSheets = await heldTeamSheetsOf(ctx, fixtureCode);
  if (teamSheets !== null) await ctx.db.delete("matchTeamSheets", teamSheets._id);
  await dropHandSet(ctx, fixtureCode);
}
