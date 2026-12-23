import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import { refuse, runnerOf } from "../shared/leagueAccess";
import { emailLeagueJobFailed } from "../shared/leagueJobFailures";
import { SECOND_MS } from "../shared/time";
import { cancelClockJob, clockedOf, startClock } from "./draftClock";
import { tellAutoPickFailed, tellPaused } from "./draftLetters";
import { pickSecondsNow } from "./draftPickTime";
import { pickRefusals } from "./draftPicks";
import { draftOf, draftIsLive, type Clock } from "./draftRow";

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
// commissioner is told (Craig, 22 Dec 2026: "Pause and tell the commissioner"; S04.36).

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
  if (!(await draftIsLive(ctx, leagueId)) || draft.clock === undefined) refuse(pauseRefusals.over);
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
  if (draft === null || clock === undefined || clock.paused !== undefined || !(await draftIsLive(ctx, leagueId))) return;
  await stopClock(ctx, leagueId, draft, clock);
}

/** Auto-pick failed at `pick`, on `error`: the draft pauses on it, the commissioner is told so he can
 *  pick for the team or resume (S04.36), and the admin is emailed why (S15.15). Does nothing once
 *  `pick` is off the clock or the draft is paused already. */
export const autoPickFailed = internalMutation({
  args: { leagueId: v.id("leagues"), pick: v.number(), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { leagueId, pick, error }) => {
    const [league, draft] = await Promise.all([ctx.db.get("leagues", leagueId), draftOf(ctx, leagueId)]);
    const clock = draft?.clock;
    if (league === null || draft === null || clock?.pick !== pick || clock.paused !== undefined) return null;
    const { team } = await clockedOf(ctx, draft, clock);
    await stopClock(ctx, leagueId, draft, clock);
    await tellAutoPickFailed(ctx, league, pick, team.name);
    await emailLeagueJobFailed(ctx, "autoPick", league, {
      at: Date.now(),
      failure: `Pick ${pick}, for ${team.name}: ${error}`,
      note: "The draft is paused until its commissioner resumes it.",
    });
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
    // a manager's own pick still holds his "you're up next" for the clock's start (#1458).
    const how = { fullClock: clock.fullClock, upNext: clock.upNext };
    if (pickSeconds === clock.paused.pickSeconds) {
      await startClock(ctx, leagueId, clock.pick - 1, startsAt, (clock.endsAt - clock.startsAt) / SECOND_MS, how);
    } else {
      await startClock(ctx, leagueId, clock.pick - 1, Math.max(startsAt, now), pickSeconds, how);
    }
    return null;
  },
});
