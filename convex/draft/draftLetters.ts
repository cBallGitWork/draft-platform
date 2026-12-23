import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc } from "../_generated/dataModel";
import { internalAction, type MutationCtx } from "../_generated/server";
import {
  autoPickFailedLetter,
  draftNotStartedLetter,
  draftOverLetter,
  draftOrderLetter,
  draftPausedLetter,
  draftPickedForLetter,
  draftPickerLetter,
  draftStartDateLetter,
  draftUndoneLetter,
  scoringStartMovedLetter,
  upNextLetter,
  type PickNews,
} from "../mail/draftLetterWords";
import type { MovedStart } from "../gameweeks/scoringStart";
import { bylineOf, fileCommissionerLetter, fileLetter, runnerSender, wholeLeague, type Written } from "../mail/letters";
import { settingsLink } from "../mail/letterLinks";
import { tellIn } from "../mail/letterMoments";
import { sendEmail } from "../outbound/email";
import { takeTodaysEmail } from "../outbound/emailLimit";
import { MINUTE_MS } from "../shared/time";
import { emailOn } from "../signIn/emailSwitches";
import { zoneOf } from "../signIn/timeZone";
import type { Clocked } from "./draftClock";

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
// clock can't wait for tomorrow, and that is logged.

/** How long a pick's clock must be, at the least, for "you're up next" to go by email too (spec/11:
 *  "over 10 minutes"). */
export const UP_NEXT_EMAIL_OVER_MS = 10 * MINUTE_MS;

/** Tells the manager of the team on `clocked`'s clock that he is up next, unless the draft picks for
 *  him as it starts: then there is nothing for him to do, so no letter and no email (Craig, 11 Nov
 *  2026, on #1485). While the draft is paused he is told at once with no deadline, as his clock
 *  starts only when the commissioner resumes, and resuming tells no one (Craig, 11 Nov 2026, on #1461). */
export async function tellUpNext(ctx: MutationCtx, league: Doc<"leagues">, clocked: Clocked): Promise<void> {
  const to = clocked.team.managerEmail;
  if (to === undefined || clocked.atOnce) return;
  const news = { round: clocked.round, pick: clocked.pick, teamName: clocked.team.name, endsAt: clocked.paused ? null : clocked.endsAt };
  await fileLetter(ctx, league, "draft", [to], (tell) => upNextLetter(news, tell));
  if (clocked.endsAt - clocked.startsAt <= UP_NEXT_EMAIL_OVER_MS || !(await emailOn(ctx, to, "onTheClock"))) return;
  if (!(await takeTodaysEmail(ctx))) {
    console.warn(`${to} wasn't emailed that they're up next in ${league.name}'s draft: the day's emails are all gone`);
    return;
  }
  const { subject, body } = upNextLetter(news, tellIn(await zoneOf(ctx, to)));
  await ctx.scheduler.runAfter(0, internal.draft.draftLetters.sendUpNext, { to, subject, text: body });
}

/** Tells the whole league the draft is over, after its `picks` picks. */
export async function tellDraftOver(ctx: MutationCtx, league: Doc<"leagues">, picks: number): Promise<void> {
  await fileLetter(ctx, league, "draft", await wholeLeague(ctx, league), draftOverLetter(picks));
}

/** Tells the commissioner (with none, everyone: `fileCommissionerLetter`) the draft's end moved the league's scoring start (scoringStart.ts). */
export async function tellScoringStartMoved(ctx: MutationCtx, league: Doc<"leagues">, moved: MovedStart): Promise<void> {
  await fileCommissionerLetter(ctx, league, "draft", scoringStartMovedLetter(moved), settingsLink(league));
}

/** Files `letter`, about what `by`, the commissioner, did to the draft, to the whole league, from
 *  him (Craig, 10 Dec 2026, on #2969: "Ann, the commissioner" on those she did). */
async function tellFrom(ctx: MutationCtx, league: Doc<"leagues">, by: string, letter: Written): Promise<void> {
  await fileLetter(ctx, league, "draft", await wholeLeague(ctx, league), letter, by, undefined, { sender: runnerSender(league, by) });
}

/** Tells the whole league `by`, the commissioner, paused the draft. */
export async function tellPaused(ctx: MutationCtx, league: Doc<"leagues">, by: string): Promise<void> {
  await tellFrom(ctx, league, by, draftPausedLetter(bylineOf(by)));
}

/** Tells the commissioner (with none, everyone) auto-pick failed at `pick`, for `teamName`, so the draft is paused (S04.36). */
export async function tellAutoPickFailed(ctx: MutationCtx, league: Doc<"leagues">, pick: number, teamName: string): Promise<void> {
  await fileCommissionerLetter(ctx, league, "draft", autoPickFailedLetter(pick, teamName));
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

/** Tells the commissioner (with none, everyone) the draft didn't start at its date, `startsAt`, for `refusal`. */
export async function tellNotStarted(ctx: MutationCtx, league: Doc<"leagues">, startsAt: number, refusal: string): Promise<void> {
  await fileCommissionerLetter(ctx, league, "draft", (tell) => draftNotStartedLetter(startsAt, refusal, tell), settingsLink(league));
}

/** Sends the "you're up next" email, already counted; a refusal is logged. */
export const sendUpNext = internalAction({
  args: { to: v.string(), subject: v.string(), text: v.string() },
  returns: v.null(),
  handler: async (_ctx, { to, ...words }) => {
    try {
      await sendEmail(to, words);
    } catch (error) {
      console.error(`The email saying ${to} is up next in the draft wasn't sent:`, error);
    }
    return null;
  },
});
