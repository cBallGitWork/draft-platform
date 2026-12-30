import { internal } from "../_generated/api";
import type { MutationCtx } from "../_generated/server";
import { firstKickoffs, gameweekStartsOf } from "../gameweeks/gameweekStarts";
import { scheduledMatches } from "../gameweeks/leagueDeadlines";
import { seasonStartYear } from "../shared/time";
import { isWaiting, siteDeadline, siteVersions } from "./siteVersions";

// A waiting patch follows its gameweek's first kickoff (Craig, 1 Nov 2026, on #901: when the first
// kickoff of the patch's gameweek moves later, "yes", the patch's start moves with it; 9 Nov 2026,
// on #1304: "earlier" too). A patch is announced from a gameweek and takes effect at its site
// deadline, 15 minutes before its first kickoff (siteVersions.ts's `patchGameweeks`, #902), so if
// that kickoff moves, a patch left where it was would land mid-week for stars and the banner or,
// moved earlier, miss the gameweek's first match. The football sync, the only writer of kickoffs,
// calls this after each write that can move one.

/** Schedules what is worked out again under the set in force once a version takes effect at `at`:
 *  stars price every match under today's scoring, so everyone is rated again (stars/starsRefresh.ts,
 *  #11), and past seasons' points are priced under the set as it stands (spec/19; seasonPoints.ts's
 *  `rebuildPast`). Run again at an older moment, each
 *  works under the set then in force, which is no harm. */
export async function repriceAt(ctx: MutationCtx, at: number): Promise<void> {
  await ctx.scheduler.runAt(at, internal.stars.starsRefresh.refreshAll, { cursor: null });
  await ctx.scheduler.runAt(at, internal.stats.seasonPoints.rebuildEveryPast, {});
}

/** Moves each patch still waiting at `now` to its gameweek's site deadline, later or earlier, where
 *  that is in the same season and the gameweek hasn't begun; never past the version after it nor
 *  before the one before it, so versions keep their order, though patches from
 *  the same gameweek move together. A patch a fix was made ahead of (spec/14 `S14.48`) stays after it. A patch from `reopened`, the gameweek the admin's move taken
 *  back has opened again, follows too though its moment has passed: the move pulled it back
 *  (#4583), and stars rated under it since are rated again under the set before it. Returns how
 *  many it moved. */
export async function followKickoffs(ctx: MutationCtx, now: number, reopened: number | null = null): Promise<number> {
  const history = await siteVersions(ctx);
  const follows = (row: (typeof history)[number]) => row.gameweek !== undefined && (isWaiting(row, now) || row.gameweek === reopened);
  if (!history.some(follows)) return 0;
  const matches = await scheduledMatches(ctx);
  const begun = await gameweekStartsOf(ctx, matches);
  const kickoffs = firstKickoffs(matches);
  // Each version's moment as this pass leaves it, so a patch is never held back by a moment just changed.
  const moments = history.map((row) => row.takesEffectAt);
  let moved = 0;
  for (const [index, row] of history.entries()) {
    if (row.gameweek === undefined || !follows(row) || begun.has(row.gameweek)) continue;
    const kickoff = kickoffs.get(row.gameweek);
    if (kickoff === undefined || seasonStartYear(kickoff) !== row.season) continue;
    // Left where it is: no kickoff for the gameweek (its fixtures dropped) or it falls in another
    // season (a stale gameweek number). The bounds below keep versions in order.
    const deadline = siteDeadline(kickoff);
    // At one moment the version made first comes first (siteVersions.ts's index), so a patch lands
    // just after a fix made since it, never level with it: the fix would undo the patch.
    const before = history[index - 1];
    const notBefore = before === undefined ? -Infinity : moments[index - 1] + (before._creationTime > row._creationTime ? 1 : 0);
    const notAfter = history.slice(index + 1).find((later) => later.gameweek !== row.gameweek)?.takesEffectAt ?? Infinity;
    const takesEffectAt = Math.max(notBefore, Math.min(deadline, notAfter));
    if (takesEffectAt === row.takesEffectAt) continue;
    await ctx.db.patch("siteScoring", row._id, { takesEffectAt });
    await repriceAt(ctx, takesEffectAt);
    if (!isWaiting(row, now) && takesEffectAt > now) await repriceAt(ctx, now);
    moments[index] = takesEffectAt;
    moved += 1;
  }
  return moved;
}
