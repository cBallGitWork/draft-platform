import type { MutationCtx } from "../_generated/server";
import { followKickoffs } from "../scoring/patchKickoffs";
import { gameweekFixtures } from "../shared/fixtures";
import { refuse } from "../shared/leagueAccess";
import { MINUTE_MS } from "../shared/time";
import { DEFAULT_DEADLINE_RULE } from "./deadline";
import { recordPassedDeadlines } from "./deadlineRecorder";
import { keepGameweekKickoffs } from "./gameweekKickoffs";
import { seasonGameweekCount } from "./seasonGameweeks";
import { isGameweek, noKickoffRefusal, noSuchGameweek } from "./usedGameweeks";

// Setting a gameweek's deadline by moving its kickoffs, for test mode's panel on staging (spec/20
// S20.26; #3081; admin/testMode.ts).

/** Sets gameweek `gameweek`'s deadline to `deadline`: the default 15-minute one, so the gameweek's
 *  first kickoff moves to 15 minutes after it, and each league's own deadline moves with it
 *  (Craig, 10 Dec 2026, on #3081). Every kickoff of the gameweek shifts by the same amount, so their
 *  order stays; a deadline already passed stays where it fell (S05.25), recorded first as every
 *  kickoff writer does (deadlineRecorder.ts, #150). */
export async function setGameweekDeadline(ctx: MutationCtx, gameweek: number, deadline: number): Promise<void> {
  const count = await seasonGameweekCount(ctx);
  if (!isGameweek(gameweek, count)) refuse(noSuchGameweek(gameweek, count));
  const matches = (await gameweekFixtures(ctx, gameweek, "some would keep their kickoff")).flatMap(({ _id, kickoff }) =>
    kickoff === null ? [] : [{ _id, kickoff }],
  );
  if (matches.length === 0) refuse(noKickoffRefusal(gameweek, "when its first match kicks off"));
  await recordPassedDeadlines(ctx);
  const firstKickoff = Math.min(...matches.map(({ kickoff }) => kickoff));
  const shift = deadline + DEFAULT_DEADLINE_RULE.minutesBeforeFirstKickoff * MINUTE_MS - firstKickoff;
  for (const match of matches) await ctx.db.patch("fixtures", match._id, { kickoff: match.kickoff + shift });
  await keepGameweekKickoffs(ctx, [gameweek]);
  // A waiting patch follows its gameweek's first kickoff (patchKickoffs.ts, #901).
  await followKickoffs(ctx, Date.now());
  // Recorded again, so the deadline alarm is set for the new deadline, or it is recorded now where
  // it is already past.
  await recordPassedDeadlines(ctx);
}
