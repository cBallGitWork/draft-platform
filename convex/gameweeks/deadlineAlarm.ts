import { internal } from "../_generated/api";
import type { MutationCtx } from "../_generated/server";
import type { Id } from "../_generated/dataModel";
import { nextDeadline } from "./deadline";
import { leagueDeadlinesIn, scheduledMatches } from "./leagueDeadlines";

// The one alarm, `recordDueDeadlines`, that records every league's deadlines as they pass and with
// them runs the auto team (deadlineRecorder.ts). Each recording sets it for the soonest deadline to
// come; a commissioner's change of deadline brings it forward with no kickoff moving (#4143).

/** Leaves exactly one alarm pending, at `at`, or none when no deadline is to come. Every sync and
 *  every alarm records, so without this each would start a chain of its own. The pending alarm's
 *  id is kept in `deadlineAlarms` (#1329), so this reads one row and one scheduled function, never
 *  the whole `_scheduled_functions` table, which grows with every league. An alarm that has
 *  already run, or is the one running this, is left alone and replaced. */
export async function setDeadlineAlarm(ctx: MutationCtx, at: number | null): Promise<void> {
  const row = await ctx.db.query("deadlineAlarms").first();
  if (row !== null) {
    const job = await ctx.db.system.get("_scheduled_functions", row.scheduledId);
    const pending = job?.state.kind === "pending";
    if (pending && row.at === at) return;
    if (pending) await ctx.scheduler.cancel(row.scheduledId);
  }
  if (at === null) {
    if (row !== null) await ctx.db.delete("deadlineAlarms", row._id);
    return;
  }
  const scheduledId = await ctx.scheduler.runAt(at, internal.gameweeks.deadlineRecorder.recordDueDeadlines, {});
  if (row === null) await ctx.db.insert("deadlineAlarms", { scheduledId, at });
  else await ctx.db.patch("deadlineAlarms", row._id, { scheduledId, at });
}

/** Brings the alarm forward to the league's next deadline when that comes before the alarm
 *  pending. The alarm, firing, records every league and sets the next, so one set early does no
 *  harm. */
export async function deadlineAlarmBy(ctx: MutationCtx, leagueId: Id<"leagues">, now = Date.now()): Promise<void> {
  const next = nextDeadline(await leagueDeadlinesIn(ctx, leagueId, await scheduledMatches(ctx)), now);
  if (next === null) return;
  const row = await ctx.db.query("deadlineAlarms").first();
  const job = row === null ? null : await ctx.db.system.get("_scheduled_functions", row.scheduledId);
  if (row !== null && job?.state.kind === "pending" && row.at <= next.at) return;
  await setDeadlineAlarm(ctx, next.at);
}
