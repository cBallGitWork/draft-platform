import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { mutation, type MutationCtx } from "../_generated/server";
import { managerOf, refuse } from "../shared/leagueAccess";
import { clockedOf, picksAtClockStart, rescheduleIfOnTheClock } from "./draftClock";
import { tellUpNext } from "./draftLetters";
import { pickRefusals } from "./draftPicks";
import { draftOf, isOver, liveClockOf, turnNow } from "./draftRow";
import { afterChoosing, afterTakeBack, isOnAutoPick } from "./draftTimeouts";

// A manager's own auto-pick switch (spec/04, Auto-pick): he turns it on himself (#1100), or takes
// control back from it (#1094). The draft's timeouts hold which teams are on it (draftTimeouts.ts),
// and draftPicks.ts `autoPick` makes their picks.

/** A manager turns auto-pick on himself (Craig, 5 Nov 2026, on #1100): before the draft starts or
 *  while it runs. Every pick of his is then made at once, the one on the clock now too (as its clock
 *  starts, if it is still in the 10 seconds before), and his timeout count stays as it is. While
 *  the draft is paused his pick waits for the resume, and a pick the commissioner's undo put back
 *  still runs its full clock. Refused once the draft is over, and to a manager already on it. */
export const turnOn = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { team } = await managerOf(ctx, leagueId);
    const draft = await draftOf(ctx, leagueId);
    if (await isOver(ctx, draft)) refuse(pickRefusals.over);
    if (draft !== null && isOnAutoPick(draft.timeouts, team._id)) refuse(pickRefusals.onAutoPick);
    await putOnAutoPick(ctx, leagueId, draft, team);
    return null;
  },
});

/** `team` goes on auto-pick in `draft`, its league's (null while it has none), by its manager's
 *  choice: his own switch above, and a test league's bots (e2e/testLeague.ts). */
export async function putOnAutoPick(ctx: MutationCtx, leagueId: Id<"leagues">, draft: Doc<"drafts"> | null, team: Doc<"teams">): Promise<void> {
  const timeouts = afterChoosing(draft?.timeouts, team._id);
  if (draft === null) {
    await ctx.db.insert("drafts", { leagueId, timeouts });
    return;
  }
  await ctx.db.patch("drafts", draft._id, { timeouts });
  await rescheduleIfOnTheClock(ctx, { ...draft, timeouts }, team);
}

/** A manager on auto-pick takes control back (spec/04, Auto-pick; #1094): his team is off it and
 *  his timeout count is 0 again. A pick of his already on the clock then runs to the clock's end,
 *  not made at once (draftPicks.ts `autoPick`), and he is told he is up next if he wasn't, as the
 *  draft was to pick for him (#4126). Refused to anyone not on auto-pick. */
export const takeControlBack = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { league, team } = await managerOf(ctx, leagueId);
    const draft = await draftOf(ctx, leagueId);
    if (draft === null || !isOnAutoPick(draft.timeouts, team._id)) refuse(pickRefusals.notOnAutoPick);
    await takeBackFromAutoPick(ctx, league, draft, team);
    return null;
  },
});

/** `team` comes off auto-pick in `draft` with its timeout count at 0: its manager takes control back,
 *  or a new manager takes it over (leagues/teams.ts `putOnTeam`; spec/04, Auto-pick). `team` is the
 *  row as it was, without the new manager on a team taken over. Its manager is then told he is up
 *  next if its pick is on the clock and nobody was: the draft was to pick for it at once, or it had
 *  no manager (#4126, #4210). While paused he is told with no deadline (`tellUpNext`). */
export async function takeBackFromAutoPick(ctx: MutationCtx, league: Doc<"leagues">, draft: Doc<"drafts">, team: Doc<"teams">): Promise<void> {
  const after = { ...draft, timeouts: afterTakeBack(draft.timeouts, team._id) };
  await ctx.db.patch("drafts", draft._id, { timeouts: after.timeouts });
  if (await upNextUntold(ctx, draft, team)) await tellUpNext(ctx, league, await clockedOf(ctx, after, liveClockOf(after)));
}

/** Whether `team`'s pick is on `draft`'s clock with no manager told he is up next: the draft was to
 *  pick for it as the clock starts, or it had no manager, so `tellUpNext` skipped it. Its manager
 *  told already, before he went on auto-pick, isn't told again (#4209); a clock marked `told` for
 *  the manager who left a team now taken over still tells the new one (#4210). A clock that tells
 *  him only as it starts (pickWindow.ts `clockStarts`) hasn't told him yet, and will. */
async function upNextUntold(ctx: MutationCtx, draft: Doc<"drafts">, team: Doc<"teams">): Promise<boolean> {
  const clock = draft.clock;
  if (clock === undefined || clock.closing === true || clock.upNext !== undefined) return false;
  if (team.managerEmail !== undefined && (clock.told === true || !picksAtClockStart(draft, clock, team))) return false;
  const turn = await turnNow(ctx, draft);
  return turn?.pick === clock.pick && turn.team === team._id;
}
