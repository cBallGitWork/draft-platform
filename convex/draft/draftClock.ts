import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import type { MutationCtx } from "../_generated/server";
import { orTell } from "../shared/errors";
import { LEAGUE_JOB_FAILED, type LeagueJob } from "../football/feed/feedSchedule";
import { MINUTE_MS, SECOND_MS } from "../shared/time";
import { pickSecondsNow } from "./draftPickTime";
import { draftOf, turnAfter, turnNow, type Clock } from "./draftRow";
import { picksAtOnce } from "./draftTimeouts";

// The pick clock (spec/04, The picks; #1091). Each pick runs on the league's pick time. The first
// clock starts with the draft; each after waits 10 seconds from the pick before it, whoever made it
// (Craig, 4 Nov 2026, on #1091), the window a manager has to undo his own pick (pickWindow.ts
// `undoMyPick`; #1458), and the draft ends 10 seconds after its last pick. The one exception is a
// seeded bot's auto-pick on staging, after which neither waits (spec/20 S20.49). When a clock
// runs out, the draft picks for the team (draftPicks.ts `autoPick`), whether or not its manager is
// online. A team with no manager is picked for at once, as its clock starts (Craig, 4 Nov 2026, on
// #1091), and so is a team on auto-pick past its first pick there (draftTimeouts.ts; #1136). The
// commissioner can pause and resume it (draftPause.ts; #1135). A team with no manager that the
// commissioner said "I'll pick for this one" for runs its clock, and a pick his undo put back runs
// its full clock whoever's it is (draftCommissioner.ts; #1095).

/** How long after a pick the next pick's clock starts (Craig, 4 Nov 2026: "Yes, clock waits"). */
export const PICK_GAP_MS = 10 * SECOND_MS;

/** How late the draft's pick can run before the draft takes it that the site was down when its
 *  clock ran out (S04.22; #2204): a minute (Craig, 15 Nov 2026, on #2241). Convex runs a job within
 *  a second or two of its time, so one this late waited out an outage. */
export const AFTER_BREAK_LATE_MS = MINUTE_MS;

/** The pick a clock was started for: its number and round, its team, when its clock starts and
 *  runs out, `atOnce` when the draft picks for the team as it starts (`picksAtClockStart`), and
 *  `paused` when the draft is paused, so the clock waits for the commissioner to resume. */
export type Clocked = { pick: number; round: number; team: Doc<"teams">; startsAt: number; endsAt: number; atOnce: boolean; paused: boolean };

/** How a clock starts besides its time: `fullClock` for a pick the commissioner's undo put back,
 *  which the draft makes only when its clock runs out; `pausedAt` for one put on the clock while
 *  the draft is paused, which schedules nothing until he resumes (draftPause.ts; #1095), and
 *  `pausedOn` for the pick time that pause began on, when a manager's own undo puts a pick back in it, so a
 *  change of pick time in the pause still gives the full new time on resume (#4125); `upNext`
 *  for one after a manager's own pick, whose manager is told he is up next only as it starts, once
 *  the 10 seconds to undo are up; and `leftMs` for a pick a manager's own undo put back, which runs
 *  for the time his clock had left, not the pick time (Craig, 11 Nov 2026, on #1458); `afterBreak`
 *  for one whose clock ran out while the site was down, which everyone is told resumed after a
 *  break (`restartAfterBreak`; S04.22); `told` for one whose manager has had his "you're up
 *  next", kept as a resume puts the same pick back on the clock (#4209). */
export type ClockStart = { fullClock?: true; pausedAt?: number; pausedOn?: number; upNext?: true; leftMs?: number; afterBreak?: true; told?: true };

/** Puts the pick after the league's first `picksMade` on the clock, from `startsAt` for
 *  `pickSeconds`, scheduling the pick the draft makes for its team, and returns it; once every pick
 *  is made, the draft ends at `startsAt`, the last pick's 10 seconds after it (Craig, 4 Nov 2026, on
 *  #1090): the clock is a closing one until then, whose job ends it (pickWindow.ts `endDraft`), and
 *  this returns null. The caller cancels any job still waiting on the clock before: never the job
 *  running now, as cancelling it would cancel what it schedules too. */
export async function startClock(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  picksMade: number,
  startsAt: number,
  pickSeconds: number,
  { fullClock, pausedAt, pausedOn, upNext, leftMs, afterBreak, told }: ClockStart = {},
): Promise<Clocked | null> {
  const draft = await draftOf(ctx, leagueId);
  if (draft?.started === undefined) throw new Error(`League ${leagueId}'s draft hasn't started, so no pick can be put on the clock`);
  const paused = pausedAt === undefined ? undefined : { at: pausedAt, pickSeconds: pausedOn ?? pickSeconds };
  const turn = turnAfter(draft, picksMade);
  if (turn === null) {
    const closing = { pick: picksMade + 1, startsAt, endsAt: startsAt, closing: true as const };
    const job = paused === undefined ? await runClockJob(ctx, "draftEnd", startsAt, leagueId, closing.pick) : undefined;
    await ctx.db.patch("drafts", draft._id, { clock: { ...closing, job, paused } });
    return null;
  }
  const team = await ctx.db.get("teams", turn.team);
  if (team === null) throw new Error(`League ${leagueId}'s draft names team ${turn.team}, which doesn't exist`);
  const endsAt = startsAt + (leftMs ?? pickSeconds * SECOND_MS);
  const clock = { pick: turn.pick, startsAt, endsAt, ...(fullClock && { fullClock }), ...(upNext && { upNext }), ...(afterBreak && { afterBreak }), ...(told && { told }) };
  if (paused !== undefined) {
    await ctx.db.patch("drafts", draft._id, { clock: { ...clock, paused } });
  } else {
    await scheduleAutoPick(ctx, draft, clock, team);
  }
  return { pick: turn.pick, round: turn.round, team, startsAt, endsAt, atOnce: picksAtClockStart(draft, clock, team), paused: paused !== undefined };
}

/** The jobs a draft's clock runs, each pausing the draft when it fails (S04.36). */
export type DraftJob = Extract<LeagueJob, "autoPick" | "pickClock" | "draftEnd">;

/** What runs once each has failed. */
const jobFailed = {
  autoPick: internal.draft.draftPause.autoPickFailed,
  pickClock: internal.draft.draftPause.clockStartFailed,
  draftEnd: internal.draft.draftPause.draftEndFailed,
};

/** How long after a clock's job is due its check looks whether it died (draftPause.ts `checkClockJob`;
 *  S04.36, #4982): a few seconds, so the draft pauses soon after. The check reads the job's own state,
 *  so a healthy job running late is never taken for a dead one. */
export const CLOCK_CHECK_MS = 5 * SECOND_MS;

/** Schedules the league's draft `job` at `pick` for `at`, and its check `CLOCK_CHECK_MS` after:
 *  a job Convex stops whole, on its time, reads or writes, takes its own catch (`orPause`) with it,
 *  so only a check outside it can pause the draft then (#4982). Returns the job. */
async function runClockJob(ctx: MutationCtx, job: DraftJob, at: number, leagueId: Id<"leagues">, pick: number): Promise<Id<"_scheduled_functions">> {
  const jobId =
    job === "draftEnd"
      ? await ctx.scheduler.runAt(at, internal.draft.pickWindow.endDraft, { leagueId })
      : await ctx.scheduler.runAt(at, job === "autoPick" ? internal.draft.draftPicks.autoPick : internal.draft.pickWindow.clockStarts, { leagueId, pick });
  await ctx.scheduler.runAt(at + CLOCK_CHECK_MS, internal.draft.draftPause.checkClockJob, { leagueId, job, jobId });
  return jobId;
}

/** Runs `work`, the league's draft `job` at `pick`: one that fails on an error pauses the draft
 *  (draftPause.ts `pauseOnFailure`; S04.36), in another job (errors.ts `orTell`). One Convex stops
 *  whole skips this, and its check pauses the draft instead (`runClockJob`). */
export async function orPause(ctx: MutationCtx, job: DraftJob, leagueId: Id<"leagues">, pick: number, work: () => Promise<null>): Promise<void> {
  await orTell(`League ${leagueId}'s draft, pick ${pick}: ${LEAGUE_JOB_FAILED[job]}`, work, (error) =>
    ctx.scheduler.runAfter(0, jobFailed[job], { leagueId, pick, error }),
  );
}

/** Cancels the job waiting on `clock`, if there is a clock and it has one. Never pass the clock of
 *  the job running now: cancelling it would cancel what it schedules too. */
export async function cancelClockJob(ctx: MutationCtx, clock: Pick<Clock, "job"> | undefined): Promise<void> {
  if (clock?.job !== undefined) await ctx.scheduler.cancel(clock.job);
}

/** The pick `clock` holds, in the started `draft`, as `startClock` returned it. */
export async function clockedOf(ctx: MutationCtx, draft: Doc<"drafts">, clock: Clock): Promise<Clocked> {
  const turn = turnAfter(draft, clock.pick - 1);
  if (turn === null) throw new Error(`League ${draft.leagueId}'s clock holds pick ${clock.pick}, which its draft doesn't have`);
  const team = await ctx.db.get("teams", turn.team);
  if (team === null) throw new Error(`League ${draft.leagueId}'s draft names team ${turn.team}, which doesn't exist`);
  const { startsAt, endsAt } = clock;
  return { pick: turn.pick, round: turn.round, team, startsAt, endsAt, atOnce: picksAtClockStart(draft, clock, team), paused: clock.paused !== undefined };
}

/** When the draft picks for `team`, whose pick is `clock`'s: as the clock starts for a team it picks
 *  for at once (draftTimeouts.ts `picksAtOnce`), unless the commissioner's undo put the pick back on
 *  its full clock, and when the clock runs out otherwise. */
export function autoPickAt(draft: Doc<"drafts">, clock: Clock, team: Doc<"teams">): number {
  return picksAtClockStart(draft, clock, team) ? clock.startsAt : clock.endsAt;
}

/** Whether the draft picks for `team` as `clock` starts rather than when it runs out: such a pick
 *  is no timeout. Claude's reading of spec/04-the-draft.md, Auto-pick: a timeout is "when his
 *  clock runs out", and a pick made at once has no clock run out (#1460). */
export function picksAtClockStart(draft: Doc<"drafts">, clock: Clock, team: Doc<"teams">): boolean {
  return picksAtOnce(draft.timeouts, team) && !clock.fullClock;
}

/** Schedules the pick the draft makes for `team`, whose pick is `clock`'s, at `autoPickAt`, and
 *  saves the job on the clock; for a clock whose manager is told he is up next only as it starts,
 *  that telling instead, as it starts, which schedules the pick then (pickWindow.ts `clockStarts`).
 *  Cancels `clock`'s job first, so a caller running as that job passes the clock without it. A
 *  paused clock schedules nothing until the commissioner resumes it. */
export async function scheduleAutoPick(ctx: MutationCtx, draft: Doc<"drafts">, clock: Clock, team: Doc<"teams">): Promise<void> {
  if (clock.paused !== undefined) return;
  await cancelClockJob(ctx, clock);
  const job = clock.upNext
    ? await runClockJob(ctx, "pickClock", clock.startsAt, draft.leagueId, clock.pick)
    : await runClockJob(ctx, "autoPick", autoPickAt(draft, clock, team), draft.leagueId, clock.pick);
  await ctx.db.patch("drafts", draft._id, { clock: { ...clock, job } });
}

/** Whether the draft's pick for `team`, whose pick is `clock`'s, is running `AFTER_BREAK_LATE_MS` or
 *  more past its time: its clock ran out while the site was down (S04.22). A pick made as its clock
 *  starts never is: no clock ran out, and one rescheduled at once on a clock begun long ago, as its
 *  manager leaves or turns auto-pick on (`rescheduleIfOnTheClock`), would otherwise read as late (#2236). */
export function ranOutInBreak(draft: Doc<"drafts">, clock: Clock, team: Doc<"teams">): boolean {
  return !picksAtClockStart(draft, clock, team) && Date.now() - clock.endsAt >= AFTER_BREAK_LATE_MS;
}

/** The site is back after its clock ran out while it was down (Craig, 14 Nov 2026, grill batch 2,
 *  on #2204; S04.22): no pick is made and no timeout counted, and the pick on the clock gets its
 *  full clock at the league's pick time from now, as after a resume, marked `afterBreak` so everyone
 *  sees the draft resumed after a break; like a resume, it sends no letter (S04.14; #2275). A pick the commissioner's undo put back still waits out its
 *  clock. The caller is the clock's own job, so the clock goes without it. Returns the pick back on
 *  the clock. */
export async function restartAfterBreak(ctx: MutationCtx, leagueId: Id<"leagues">, clock: Clock): Promise<Clocked> {
  console.warn(`League ${leagueId}'s pick ${clock.pick} ran out while the site was down, so it is back on its full clock`);
  const clocked = await startClock(ctx, leagueId, clock.pick - 1, Date.now(), await pickSecondsNow(ctx, leagueId), { fullClock: clock.fullClock, afterBreak: true });
  if (clocked === null) throw new Error(`League ${leagueId}'s clock holds pick ${clock.pick}, which its draft doesn't have`);
  return clocked;
}

/** When `team`'s pick is on the clock in its league's draft, schedules its auto-pick again, for a
 *  team whose rule just changed: its manager turned auto-pick on (autoPickSwitch.ts; #1100), or it
 *  lost its manager, when nobody can pick for it and the draft picks at once (Craig, 8 Nov 2026:
 *  "Auto-pick at once"; #1334). `draft` is the row as it is now, timeouts included. */
export async function rescheduleIfOnTheClock(ctx: MutationCtx, draft: Doc<"drafts">, team: Doc<"teams">): Promise<void> {
  const clock = draft.clock;
  if (clock === undefined) return;
  const turn = await turnNow(ctx, draft);
  if (turn?.pick !== clock.pick || turn.team !== team._id) return;
  await scheduleAutoPick(ctx, draft, clock, team);
}
