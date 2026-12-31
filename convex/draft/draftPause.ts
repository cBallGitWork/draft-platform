import { type ObjectType, v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { autoPickFailedLetter, draftEndFailedLetter, draftStoppedLetter, pickClockFailedLetter } from "../mail/draftLetterWords";
import type { Words } from "../mail/letterShape";
import { logFailure } from "../shared/errors";
import { refuse, runnerOf } from "../shared/leagueAccess";
import { emailLeagueJobFailed } from "../shared/leagueJobFailures";
import { SECOND_MS } from "../shared/time";
import { cancelClockJob, CLOCK_CHECK_MS, clockedOf, type DraftJob, startClock } from "./draftClock";
import { tellJobFailed, tellPaused } from "./draftLetters";
import { pickSecondsNow } from "./draftPickTime";
import { pickRefusals } from "./draftPicks";
import { draftOf, isLive, type Clock } from "./draftRow";

// Pausing and resuming the draft (spec/04, The commissioner; #1135). The commissioner pauses and
// resumes it by hand, as often and for as long as he likes (Craig, 2 Nov 2026). A pause keeps the
// time left on the clock, and the 10 seconds before the next clock starts freeze too (Craig, 4 Nov
// 2026, on #1091: "ok"): no pick is made, by a manager or the draft, until he resumes. If the
// league's pick time has changed while it was paused, the pick on the clock restarts on the full
// new time when it resumes (Craig, 4 Nov 2026, on #1135: "90s with 30s left, changed to 60s: it
// resumes on 60s"). A pause sends the whole league a letter, a resume none (Craig, 4 Nov 2026, on
// #1102; draftLetters.ts). Deleting the league pauses its live draft too, with no letter, and
// undoing the deletion leaves it paused for the commissioner to resume (Craig, 11 Nov 2026, on
// #1486: "Accept all"; leagueDeletion.ts). Auto-pick failing on an error pauses it as well, and the
// commissioner is told (Craig, 22 Dec 2026: "Pause and tell the commissioner"; S04.36), as does a
// pick's clock that can't start or a draft that can't end, which would stop it just as silently.

/** Why a pause or a resume is refused, in the words the commissioner is shown. */
export const pauseRefusals = {
  notStarted: pickRefusals.notStarted,
  over: pickRefusals.over,
  alreadyPaused: "The draft is already paused.",
  notPaused: "The draft isn't paused.",
};

/** The league's live draft and its clock, or the refusal: it hasn't started, or it is over. Undo
 *  refuses the same way (draftCommissioner.ts). */
export async function liveClock(ctx: QueryCtx, leagueId: Id<"leagues">): Promise<{ draft: Doc<"drafts">; clock: Clock }> {
  const draft = await draftOf(ctx, leagueId);
  if (draft?.started === undefined) refuse(pauseRefusals.notStarted);
  if (!(await isLive(ctx, draft)) || draft.clock === undefined) refuse(pauseRefusals.over);
  return { draft, clock: draft.clock };
}

/** Stops `clock`: its job cancelled, the time it has left kept until a resume. */
async function stopClock(ctx: MutationCtx, leagueId: Id<"leagues">, draft: Doc<"drafts">, clock: Clock): Promise<void> {
  await cancelClockJob(ctx, clock);
  const paused = { at: Date.now(), pickSeconds: await pickSecondsNow(ctx, leagueId) };
  await ctx.db.patch("drafts", draft._id, { clock: { ...clock, job: undefined, paused } });
}

/** The league's draft paused as the league is deleted, if it is live and running, telling no one:
 *  nothing is picked, by a manager or the draft, while the league is frozen (#1486). */
export async function pauseForDeletion(ctx: MutationCtx, leagueId: Id<"leagues">): Promise<void> {
  const draft = await draftOf(ctx, leagueId);
  const clock = draft?.clock;
  if (draft === null || clock === undefined || clock.paused !== undefined || !(await isLive(ctx, draft))) return;
  await stopClock(ctx, leagueId, draft, clock);
}

/** What a failed job passes on: the pick on the clock and why it failed. */
const failedArgs = { leagueId: v.id("leagues"), pick: v.number(), error: v.string() };

/** What the commissioner's letter and the admin's email say of `job` failing on `error`. The end of
 *  the draft names no pick or team, as every pick is made, and a pick whose team can't be read
 *  names no team. */
async function failureWords(ctx: MutationCtx, job: DraftJob, draft: Doc<"drafts">, clock: Clock, error: string): Promise<{ letter: Words; failure: string }> {
  if (job === "draftEnd") return { letter: draftEndFailedLetter(), failure: error };
  let clocked;
  try {
    clocked = await clockedOf(ctx, draft, clock);
  } catch (unread: unknown) {
    // The pause matters more than whose pick it is: failing here too would stop the draft in silence.
    const why = logFailure(`League ${draft.leagueId}'s draft, pick ${clock.pick}: whose pick it is couldn't be read`, unread);
    return { letter: draftStoppedLetter(clock.pick), failure: `Pick ${clock.pick}: ${error} (whose pick it is couldn't be read: ${why})` };
  }
  const { pick, team } = clocked;
  const letter = job === "autoPick" ? autoPickFailedLetter(pick, team.name) : pickClockFailedLetter(pick, team.name);
  return { letter, failure: `Pick ${pick}, for ${team.name}: ${error}` };
}

/** One of the draft's own jobs failed at `pick`, on `error` (draftClock.ts `orPause`): the draft
 *  pauses on it, the commissioner is told so he can resume, which tries it again, or pick for the
 *  team (S04.36), and the admin is emailed why (S15.15). Does nothing once `pick` is off the clock
 *  or the draft is paused already. */
async function pauseOnFailure(ctx: MutationCtx, job: DraftJob, { leagueId, pick, error }: ObjectType<typeof failedArgs>): Promise<null> {
  const [league, draft] = await Promise.all([ctx.db.get("leagues", leagueId), draftOf(ctx, leagueId)]);
  const clock = draft?.clock;
  if (league === null || draft === null || clock?.pick !== pick || clock.paused !== undefined) return null;
  const { letter, failure } = await failureWords(ctx, job, draft, clock, error);
  await stopClock(ctx, leagueId, draft, clock);
  await tellJobFailed(ctx, league, letter);
  await emailLeagueJobFailed(ctx, job, league, { at: Date.now(), failure, note: "The draft is paused until its commissioner resumes it." });
  return null;
}

/** Auto-pick failed (draftPicks.ts `autoPick`). */
export const autoPickFailed = internalMutation({ args: failedArgs, returns: v.null(), handler: (ctx, args) => pauseOnFailure(ctx, "autoPick", args) });

/** The pick's clock couldn't start (pickWindow.ts `clockStarts`). */
export const clockStartFailed = internalMutation({ args: failedArgs, returns: v.null(), handler: (ctx, args) => pauseOnFailure(ctx, "pickClock", args) });

/** The draft couldn't end (pickWindow.ts `endDraft`). */
export const draftEndFailed = internalMutation({ args: failedArgs, returns: v.null(), handler: (ctx, args) => pauseOnFailure(ctx, "draftEnd", args) });

/** Why the draft paused when its check finds its job died whole (`checkClockJob`). */
const JOB_DIED = "The job stopped before it finished, past one of Convex's limits (time, reads or writes), so its own catch never ran";

/** The clock's `job`, `jobId`, due `CLOCK_CHECK_MS` ago (draftClock.ts `runClockJob`; #4982): if it
 *  died whole, its own catch gone with it, and the clock still waits on it, the draft pauses on it
 *  and the commissioner is told, as for any failure (S04.36). Does nothing once the clock has moved
 *  on, been paused or holds another job: the pick was made, by hand or the draft, or undone. A job
 *  not yet finished, running late or the site down (S04.22), is looked at again `CLOCK_CHECK_MS` on. */
export const checkClockJob = internalMutation({
  args: { leagueId: v.id("leagues"), job: v.union(v.literal("autoPick"), v.literal("pickClock"), v.literal("draftEnd")), jobId: v.id("_scheduled_functions") },
  returns: v.null(),
  handler: async (ctx, { leagueId, job, jobId }) => {
    const clock = (await draftOf(ctx, leagueId))?.clock;
    if (clock?.job !== jobId || clock.paused !== undefined) return null;
    const state = (await ctx.db.system.get("_scheduled_functions", jobId))?.state.kind;
    if (state === "pending" || state === "inProgress") {
      await ctx.scheduler.runAfter(CLOCK_CHECK_MS, internal.draft.draftPause.checkClockJob, { leagueId, job, jobId });
      return null;
    }
    if (state === "failed") await pauseOnFailure(ctx, job, { leagueId, pick: clock.pick, error: JOB_DIED });
    return null;
  },
});

/** The commissioner pauses the draft: the pick on the clock keeps its time left, and nothing is
 *  picked until he resumes. Refused to anyone who doesn't run the league, before the draft starts,
 *  once it is over and while it is already paused. */
export const pause = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { email, league } = await runnerOf(ctx, leagueId);
    const { draft, clock } = await liveClock(ctx, leagueId);
    if (clock.paused !== undefined) refuse(pauseRefusals.alreadyPaused);
    await stopClock(ctx, leagueId, draft, clock);
    await tellPaused(ctx, league, email);
    return null;
  },
});

/** The commissioner resumes the draft: the clock runs on from where he paused it, every moment it
 *  had left moved on by the pause, or, if the league's pick time changed while it was paused, the
 *  pick on the clock restarts on the full new time once any of its 10 seconds' wait still left has
 *  run. Refused to anyone who doesn't run the league, and while the draft isn't paused. */
export const resume = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    await runnerOf(ctx, leagueId);
    const { clock } = await liveClock(ctx, leagueId);
    if (clock.paused === undefined) refuse(pauseRefusals.notPaused);
    const now = Date.now();
    const pickSeconds = await pickSecondsNow(ctx, leagueId);
    const moved = now - clock.paused.at;
    const startsAt = clock.startsAt + moved;
    // A pick the commissioner's undo put back still runs its full clock (draftCommissioner.ts), and
    // a manager's own pick still holds his "you're up next" for the clock's start (#1458), and one
    // told he is up next isn't told again (#4209).
    const how = { fullClock: clock.fullClock, upNext: clock.upNext, told: clock.told };
    if (pickSeconds === clock.paused.pickSeconds) {
      await startClock(ctx, leagueId, clock.pick - 1, startsAt, (clock.endsAt - clock.startsAt) / SECOND_MS, how);
    } else {
      await startClock(ctx, leagueId, clock.pick - 1, Math.max(startsAt, now), pickSeconds, how);
    }
    return null;
  },
});
