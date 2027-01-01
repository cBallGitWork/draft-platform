import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalAction, type MutationCtx } from "../_generated/server";
import {
  draftNotStartedLetter,
  draftOverLetter,
  draftOrderLetter,
  draftPausedLetter,
  draftPickedForLetter,
  draftPickerLetter,
  draftPutOnAutoPickLetter,
  notDraftingLetter,
  draftStartDateLetter,
  draftUndoneLetter,
  scoringStartMovedLetter,
  datedUpNextSubject,
  upNextEmailText,
  upNextEmailsStoppedLetter,
  upNextLetter,
  type PickNews,
} from "../mail/draftLetterWords";
import type { MovedStart } from "../gameweeks/scoringStart";
import { bylineOf, fileCommissionerLetter, fileLetter, runnerSender, wholeLeague, type Written } from "../mail/letters";
import { settingsLink } from "../mail/letterLinks";
import { tellIn } from "../mail/letterMoments";
import { sendEmail } from "../outbound/email";
import { startOfNextDay } from "../outbound/emailLimit";
import { takeAllOrThrow } from "../shared/cappedRead";
import { MINUTE_MS } from "../shared/time";
import { takeSwitchedEmail } from "../signIn/emailSwitches";
import { zoneOf } from "../signIn/timeZone";
import type { Clocked } from "./draftClock";
import { draftOf } from "./draftRow";

// The draft's letters (spec/04, Mail; #1102), Craig's "Up next + draft over" (4 Nov 2026): the
// manager whose pick's clock starts gets "you're up next", with no letter to everyone for every
// pick; the whole league gets one letter when the draft ends, and one when the commissioner pauses
// it, none when he resumes; and the commissioner gets one when a start date comes and the draft
// can't start, and when the draft ends after the deadline of the gameweek scoring was to start in,
// so the start moves on (#1097). The commissioner's undo and his pick for a team each send the whole league one too
// (#1095), as do his draft order, each draw of it, his start date and his "I'll pick for this one"
// (S04.31; #2149). A team with no manager has no one to tell. "You're up next" also goes
// by email when the clock is over 10 minutes (spec/11): in a live draft managers are on the draft
// page; never to a manager who switched it off on the Account page (spec/25 S25.4). It counts against the day's emails (emailLimit.ts); with none left it isn't sent, as a
// clock can't wait for tomorrow, and that is logged; the first time in a day, the whole league is
// told the emails are off until midnight UTC (S11.3).

/** How long a pick's clock must be, at the least, for "you're up next" to go by email too (spec/11:
 *  "over 10 minutes"). */
export const UP_NEXT_EMAIL_OVER_MS = 10 * MINUTE_MS;

/** Tells the manager of the team on `clocked`'s clock that he is up next, unless the draft picks for
 *  him as it starts: then there is nothing for him to do, so no letter and no email (Craig, 11 Nov
 *  2026, on #1485). While the draft is paused he is told at once with no deadline, as his clock
 *  starts only when the commissioner resumes, and resuming tells no one (Craig, 11 Nov 2026, on #1461).
 *  Once told, the clock is marked `told`, so taking control back from auto-pick tells him only if
 *  he wasn't (autoPickSwitch.ts; #4209); the caller has saved the clock first. */
export async function tellUpNext(ctx: MutationCtx, league: Doc<"leagues">, clocked: Clocked): Promise<void> {
  const to = clocked.team.managerEmail;
  if (to === undefined || clocked.atOnce) return;
  const news = { round: clocked.round, pick: clocked.pick, teamName: clocked.team.name, endsAt: clocked.paused ? null : clocked.endsAt };
  await fileLetter(ctx, league, "draft", [to], (tell) => upNextLetter(news, tell), { upNextPick: clocked.pick });
  await markTold(ctx, league, clocked.pick);
  if (clocked.endsAt - clocked.startsAt <= UP_NEXT_EMAIL_OVER_MS) return;
  const email = await takeSwitchedEmail(ctx, to, "onTheClock", `that they're up next in ${league.name}'s draft`);
  if (email === "noneLeft") await tellEmailsStopped(ctx, league);
  if (email !== "taken") return;
  const { body } = upNextLetter(news, tellIn(await zoneOf(ctx, to)));
  await ctx.scheduler.runAfter(0, internal.draft.draftLetters.sendUpNext, { to, subject: datedUpNextSubject(league.name, Date.now()), text: body });
}

/** The most "you're up next" letters one pick can have in Mail: one, as a clock tells its manager once. */
const UP_NEXT_LETTERS_MOST = 10;

/** Takes the "you're up next" letter for `pick` from Mail now the pick is made, by its manager, the
 *  commissioner or auto-pick, so none is left once the draft ends; an undo that puts him back on the
 *  clock files a new one (S04.77). Found by the pick, not by reading his Mail. The email sent stays
 *  sent, and the draft's other letters stay. */
export async function dropUpNext(ctx: MutationCtx, leagueId: Id<"leagues">, pick: number): Promise<void> {
  const query = ctx.db.query("letters").withIndex("by_leagueId_and_upNextPick", (q) => q.eq("leagueId", leagueId).eq("upNextPick", pick));
  const tooMany = `League ${leagueId} holds over ${UP_NEXT_LETTERS_MOST} "you're up next" letters for pick ${pick}`;
  for (const letter of await takeAllOrThrow(query, UP_NEXT_LETTERS_MOST, tooMany)) await ctx.db.delete("letters", letter._id);
}

/** Marks `league`'s clock, holding `pick`, as told its manager he is up next. */
async function markTold(ctx: MutationCtx, league: Doc<"leagues">, pick: number): Promise<void> {
  const draft = await draftOf(ctx, league._id);
  const clock = draft?.clock;
  if (draft === null || clock?.pick !== pick) throw new Error(`League ${league._id}'s clock doesn't hold pick ${pick}, whose manager was just told he is up next`);
  await ctx.db.patch("drafts", draft._id, { clock: { ...clock, told: true } });
}

/** Tells the whole league, the first time today, that "you're up next" emails are off until midnight
 *  UTC, as the day's are gone, and marks the draft so the draft room says so till then (S11.3). */
async function tellEmailsStopped(ctx: MutationCtx, league: Doc<"leagues">): Promise<void> {
  const draft = await draftOf(ctx, league._id);
  if (draft === null) throw new Error(`League ${league._id} has no draft, though its up-next email was just held back`);
  const now = Date.now();
  if (draft.upNextEmailsBackAt !== undefined && draft.upNextEmailsBackAt > now) return;
  const backAt = startOfNextDay(now);
  await ctx.db.patch("drafts", draft._id, { upNextEmailsBackAt: backAt });
  await fileLetter(ctx, league, "draft", await wholeLeague(ctx, league), (tell) => upNextEmailsStoppedLetter(backAt, tell));
}

/** Tells the whole league the draft is over, after its `picks` picks, the letter opening the draft
 *  report where the draft's other letters open the draft room (S16.12, S04.84). */
export async function tellDraftOver(ctx: MutationCtx, league: Doc<"leagues">, picks: number): Promise<void> {
  await fileLetter(ctx, league, "draft", await wholeLeague(ctx, league), draftOverLetter(picks), { link: { to: "draftReport" } });
}

/** Tells the commissioner (with none, everyone: `fileCommissionerLetter`) the draft's end moved the league's scoring start (scoringStart.ts). */
export async function tellScoringStartMoved(ctx: MutationCtx, league: Doc<"leagues">, moved: MovedStart): Promise<void> {
  await fileCommissionerLetter(ctx, league, "draft", scoringStartMovedLetter(moved), settingsLink(league));
}

/** Files `letter`, about what `by`, the commissioner, did to the draft, to the whole league, from
 *  him (Craig, 10 Dec 2026, on #2969: "Ann, the commissioner" on those she did). */
async function tellFrom(ctx: MutationCtx, league: Doc<"leagues">, by: string, letter: Written): Promise<void> {
  await fileLetter(ctx, league, "draft", await wholeLeague(ctx, league), letter, { readBy: by, sender: runnerSender(league, by) });
}

/** Tells the whole league `by`, the commissioner, paused the draft. */
export async function tellPaused(ctx: MutationCtx, league: Doc<"leagues">, by: string): Promise<void> {
  await tellFrom(ctx, league, by, draftPausedLetter(bylineOf(by)));
}

/** Tells the commissioner (with none, everyone) one of the draft's own jobs failed, so it is paused: `letter` says which (S04.36). */
export async function tellJobFailed(ctx: MutationCtx, league: Doc<"leagues">, letter: Written): Promise<void> {
  await fileCommissionerLetter(ctx, league, "draft", letter);
}

/** Tells the whole league `by`, the commissioner, made a team's pick for it. */
export async function tellPickedFor(ctx: MutationCtx, league: Doc<"leagues">, by: string, news: PickNews): Promise<void> {
  await tellFrom(ctx, league, by, draftPickedForLetter(bylineOf(by), news));
}

/** Tells the whole league `by`, the commissioner, undid a pick. */
export async function tellUndone(ctx: MutationCtx, league: Doc<"leagues">, by: string, news: PickNews): Promise<void> {
  await tellFrom(ctx, league, by, draftUndoneLetter(bylineOf(by), news));
}

/** Tells the whole league `by`, the commissioner, set the draft order to `teamNames`, first pick
 *  first, drawing it at random when `drawn` (S04.31). */
export async function tellDraftOrder(ctx: MutationCtx, league: Doc<"leagues">, by: string, teamNames: readonly string[], drawn: boolean): Promise<void> {
  await tellFrom(ctx, league, by, draftOrderLetter(bylineOf(by), teamNames, drawn));
}

/** Tells the whole league `by`, the commissioner, set the draft's start to `startsAt`, or cleared it
 *  with null (S04.31). */
export async function tellStartDate(ctx: MutationCtx, league: Doc<"leagues">, by: string, startsAt: number | null): Promise<void> {
  await tellFrom(ctx, league, by, (tell) => draftStartDateLetter(bylineOf(by), startsAt, tell));
}

/** Tells the whole league `by`, the commissioner, marked `teamName` for him to pick for, or
 *  unmarked it (S04.31). */
export async function tellPicker(ctx: MutationCtx, league: Doc<"leagues">, by: string, teamName: string, marked: boolean): Promise<void> {
  await tellFrom(ctx, league, by, draftPickerLetter(bylineOf(by), teamName, marked));
}

/** Tells the whole league `by`, the commissioner, pressed "We're not drafting" (S04.54). */
export async function tellNotDrafting(ctx: MutationCtx, league: Doc<"leagues">, by: string): Promise<void> {
  await tellFrom(ctx, league, by, notDraftingLetter(bylineOf(by)));
}

/** Tells the whole league `by`, the commissioner, put `teamName` on auto-pick (S04.45). */
export async function tellPutOnAutoPick(ctx: MutationCtx, league: Doc<"leagues">, by: string, teamName: string): Promise<void> {
  await tellFrom(ctx, league, by, draftPutOnAutoPickLetter(bylineOf(by), teamName));
}

/** Tells the commissioner (with none, everyone) the draft didn't start at its date, `startsAt`, for `refusal`. */
export async function tellNotStarted(ctx: MutationCtx, league: Doc<"leagues">, startsAt: number, refusal: string): Promise<void> {
  await fileCommissionerLetter(ctx, league, "draft", (tell) => draftNotStartedLetter(startsAt, refusal, tell));
}

/** Sends the "you're up next" email, already counted, its `text` the letter's body, which the site's
 *  address ends here, so a deployment without one logs it rather than undoing the pick; a refusal is
 *  logged too. */
export const sendUpNext = internalAction({
  args: { to: v.string(), subject: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (_ctx, { to, subject, text }) => {
    try {
      await sendEmail(to, { subject, text: upNextEmailText(text) });
    } catch (error) {
      console.error(`The email saying ${to} is up next in the draft wasn't sent:`, error);
    }
    return null;
  },
});
