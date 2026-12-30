import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, mutation, type MutationCtx } from "../_generated/server";
import { startAfterDraft } from "../gameweeks/scoringStart";
import { saveFirstLineup } from "../lineup/lineups";
import { takeOutUndonePick } from "../lineup/draftPickLineup";
import { fileEvent } from "../mail/letters";
import { refuse, managerOf, teamIn, teamsOf } from "../shared/leagueAccess";
import { heldPlayerByCode } from "../football/clubs/players";
import { placeOf } from "../squads/squadPlace";
import { cancelClockJob, type Clocked, type ClockStart, clockedOf, orPause, ranOutInBreak, restartAfterBreak, scheduleAutoPick, startClock } from "./draftClock";
import { tellDraftOver, tellScoringStartMoved, tellUpNext } from "./draftLetters";
import { draftRulesNow, pickSecondsNow } from "./draftPickTime";
import { pickRefusals } from "./draftPicks";
import { draftOf, lastPickIn, undoWindowOpen } from "./draftRow";

// The 10 seconds after each pick (spec/04, The draft room; #1458). Every pick's next clock waits 10
// seconds (draftClock.ts, which has the one exception, on staging), and in them the manager who
// made the pick himself can undo it, a pause freezing them (Craig, 4 Nov 2026, on #1090 and #1091):
// his pick goes back on the clock with the time it had left, telling no one. The next manager is
// told he is up next only once they are up, and after the last pick the draft ends only then
// (Craig, 11 Nov 2026, on #1458: "After his own undo he gets the time he had left. The next
// manager's "you're up next" waits until the 10 seconds end; his own undo sends no letter; it works
// while paused, with the window frozen"). The commissioner's undo (draftCommissioner.ts) takes a
// pick back the same way.

/** The draft's last pick taken back: its player leaves the squad, free to pick again, filed as
 *  undone by `by`, and its team's lineup lets go of him (`takeOutUndonePick`). Returns its team and player. The
 *  caller puts the pick back on the clock. */
export async function takeBackPick(ctx: MutationCtx, leagueId: Id<"leagues">, last: Doc<"draftPicks">, by: string): Promise<{ team: Doc<"teams">; player: Doc<"players"> }> {
  const team = await teamIn(ctx, leagueId, last.teamId);
  const player = await heldPlayerByCode(ctx, last.playerCode, `Player ${last.playerCode}, drafted at pick ${last.pick}, isn't in the football data`);
  const place = await placeOf(ctx, leagueId, last.playerCode);
  if (place?.teamId !== last.teamId) throw new Error(`League ${leagueId}'s pick ${last.pick} put player ${last.playerCode} on team ${last.teamId}, but he isn't in its squad`);
  await ctx.db.delete("squadPlayers", place._id);
  await ctx.db.delete("draftPicks", last._id);
  await fileEvent(ctx, leagueId, by, { kind: "pickUndone", playerCode: player.code, playerName: player.name, teamId: team._id, teamName: team.name });
  await takeOutUndonePick(ctx, leagueId, team._id, last.playerCode);
  return { team, player };
}

/** An undone `last` pick back on the clock from `now`, for the draft's pick time now or as `how`
 *  says: the job waiting on the draft's `clock` cancelled, and, while the draft is paused, the
 *  clock paused too, starting when the commissioner resumes. A manager's own undo, giving back
 *  `leftMs`, keeps the pause on the pick time it began on, so a change of it in the pause gives the
 *  full new time then (#4125); any other saves the pick time its clock was built on, so it resumes
 *  on the pick time in force then (S04.43; #4206). Both undos run it, the commissioner's
 *  (draftCommissioner.ts) and the manager's own; returns the pick back on the clock. */
export async function putBackOnClock(
  ctx: MutationCtx,
  leagueId: Id<"leagues">,
  clock: Doc<"drafts">["clock"],
  last: Doc<"draftPicks">,
  now: number,
  how: Omit<ClockStart, "pausedAt" | "pausedOn">,
): Promise<Clocked> {
  await cancelClockJob(ctx, clock);
  const paused = clock?.paused === undefined ? {} : { pausedAt: now, ...(how.leftMs !== undefined && { pausedOn: clock.paused.pickSeconds }) };
  const clocked = await startClock(ctx, leagueId, last.pick - 1, now, await pickSecondsNow(ctx, leagueId), { ...how, ...paused });
  if (clocked === null) throw new Error(`League ${leagueId}'s pick ${last.pick} was undone, but it can't be put back on the clock`);
  return clocked;
}

/** The manager undoes his own pick in its 10 seconds: its player leaves his squad, and his pick is
 *  back on the clock at once with the time it had left when he made it, telling no one, still the
 *  full clock auto-pick waits out if the commissioner's undo had given it one (#4125). While the
 *  draft is paused it stays paused, his clock starting when the commissioner resumes. Refused
 *  before the draft starts, when the last pick isn't one he made himself, an auto-pick or the
 *  commissioner's among them, and once its 10 seconds are up. */
export const undoMyPick = mutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const { email, team } = await managerOf(ctx, leagueId);
    const draft = await draftOf(ctx, leagueId);
    if (draft?.started === undefined) refuse(pickRefusals.notStarted);
    const last = await lastPickIn(ctx, leagueId);
    if (last?.own === undefined || last.teamId !== team._id) refuse(pickRefusals.noOwnPick);
    const now = Date.now();
    if (!undoWindowOpen(draft, last, now)) refuse(pickRefusals.undoOver);
    await takeBackPick(ctx, leagueId, last, email);
    await putBackOnClock(ctx, leagueId, draft.clock, last, now, { leftMs: last.own.leftMs, fullClock: last.own.fullClock });
    return null;
  },
});

/** Tells the manager of the pick on the clock that he is up next as its clock starts, the 10
 *  seconds to undo the pick before it up, then schedules the pick the draft makes for his team
 *  (draftClock.ts `scheduleAutoPick`). When that clock has already run out, the site down
 *  (`S04.22`), it restarts first, so the letter gives its new deadline. Does nothing once `pick` is no longer on the clock, or while
 *  the draft is paused: an undo or a resume starts the clock again. One that fails on an error
 *  pauses the draft (draftClock.ts `orPause`; S04.36). */
export const clockStarts = internalMutation({
  args: { leagueId: v.id("leagues"), pick: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, pick }) => {
    await orPause(ctx, "pickClock", leagueId, pick, () => ctx.runMutation(internal.draft.pickWindow.makeClockStart, { leagueId, pick }));
    return null;
  },
});

/** The start `clockStarts` makes, whole or not at all. */
export const makeClockStart = internalMutation({
  args: { leagueId: v.id("leagues"), pick: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, pick }) => {
    const [league, draft] = await Promise.all([ctx.db.get("leagues", leagueId), draftOf(ctx, leagueId)]);
    const clock = draft?.clock;
    if (league === null || draft === null || clock?.pick !== pick || clock.upNext === undefined || clock.paused !== undefined) return null;
    // This job is the clock's own, so the clock goes on without it: cancelling it would cancel the next too.
    const { job: _job, upNext, ...started } = clock;
    const clocked = await clockedOf(ctx, draft, started);
    if (Date.now() < clock.startsAt) {
      await scheduleAutoPick(ctx, draft, { ...started, upNext }, clocked.team);
      return null;
    }
    if (ranOutInBreak(draft, started, clocked.team)) {
      await tellUpNext(ctx, league, await restartAfterBreak(ctx, leagueId, started));
      return null;
    }
    // The clock is saved before he is told, so it keeps the mark that he was (#4209).
    await scheduleAutoPick(ctx, draft, started, clocked.team);
    await tellUpNext(ctx, league, clocked);
    return null;
  },
});

/** The draft ends, its last pick's 10 seconds up (draftClock.ts's closing clock): each team's
 *  lineup is saved as its picks left it (lineups.ts `saveFirstLineup`; #1040), the league's scoring
 *  start is set (scoringStart.ts `startAfterDraft`; #1097), the players nobody drafted go on waivers
 *  for the next run if its draft setting says so (#1197), in a job of their own so this stays clear
 *  of Convex's read limit (#1532), nobody signing or bidding on one until it has run
 *  (S08.38), and the whole league is told the draft is over (draftLetters.ts), the commissioner too
 *  when the start moved. Does nothing while paused, once an
 *  undo has put a pick back on the clock, and once the league is gone. One that fails on an error
 *  pauses the draft, so a resume tries it again (draftClock.ts `orPause`; S04.36). */
export const endDraft = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const clock = (await draftOf(ctx, leagueId))?.clock;
    if (clock === undefined) return null;
    await orPause(ctx, "draftEnd", leagueId, clock.pick, () => ctx.runMutation(internal.draft.pickWindow.makeDraftEnd, { leagueId }));
    return null;
  },
});

/** The end `endDraft` makes, whole or not at all. */
export const makeDraftEnd = internalMutation({
  args: { leagueId: v.id("leagues") },
  returns: v.null(),
  handler: async (ctx, { leagueId }) => {
    const [league, draft] = await Promise.all([ctx.db.get("leagues", leagueId), draftOf(ctx, leagueId)]);
    const clock = draft?.clock;
    const now = Date.now();
    if (league === null || draft === null || clock?.closing !== true || clock.paused !== undefined || now < clock.startsAt) return null;
    const toWaivers = (await draftRulesNow(ctx, leagueId)).undrafted === "waivers";
    await ctx.db.patch("drafts", draft._id, { clock: undefined, ...(toWaivers ? { undraftedDue: now } : { freeAgentsFrom: now }) });
    for (const drafted of await teamsOf(ctx, leagueId)) await saveFirstLineup(ctx, leagueId, drafted._id);
    if (toWaivers) await ctx.scheduler.runAfter(0, internal.draft.undrafted.putUndraftedOnWaivers, { leagueId, claimableFrom: now });
    const moved = await startAfterDraft(ctx, league, now);
    await tellDraftOver(ctx, league, clock.pick - 1);
    if (moved !== null) await tellScoringStartMoved(ctx, league, moved);
    return null;
  },
});
