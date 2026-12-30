import { datedSubject, siteUrl } from "../outbound/email";
import type { TellMoment } from "./letterMoments";
import type { Words } from "./letterShape";

// What the draft's Mail letters say (spec/04, Mail; #1102): split from letterWords.ts, as waivers'
// and trades' are. ../draft/draftLetters.ts files them.

/** The subject of the draft's "You're up next" letter. */
export const UP_NEXT_SUBJECT = "You're up next in the draft";

/** The subject of the draft's letter once it is over. */
export const DRAFT_OVER_SUBJECT = "The draft is over";

/** The subject of the letter when it is paused, which the draft room's Draft button says too. */
export const DRAFT_PAUSED_SUBJECT = "The draft is paused";

/** To the whole league the first time in a day that a "you're up next" email is held back as the
 *  day's emails have gone (S11.3): they start again at `backAt`, told with `tell` in the reader's zone. */
export function upNextEmailsStoppedLetter(backAt: number, tell: TellMoment): Words {
  return {
    subject: "Up-next emails are off",
    body: `The site has used up today's emails, so "you're up next" emails are off until ${tell(backAt)}. You'll still get a letter here in Mail when you're up. Keep an eye on the draft room.`,
  };
}

/** "You're up next" to the manager whose pick's clock starts, its deadline told with `tell`, in the
 *  reader's zone; its body is also the email's when the clock is long (upNextEmailText). `endsAt`
 *  is null while the draft is paused: his clock starts when it resumes (#1461). */
export function upNextLetter({ round, pick, teamName, endsAt }: { round: number; pick: number; teamName: string; endsAt: number | null }, tell: TellMoment): Words {
  const subject = UP_NEXT_SUBJECT;
  if (endsAt === null) {
    return { subject, body: `You're up next for ${teamName}: round ${round}, pick ${pick}. The draft is paused; your clock starts when it resumes.` };
  }
  return { subject, body: `You're on the clock for ${teamName}: round ${round}, pick ${pick}. Make your pick by ${tell(endsAt)}, or the draft picks for you.` };
}

/** How the "You're up next" email's subject starts, naming the league, as a manager in two drafts
 *  can't tell them apart by his team's name (#4457). */
export const upNextEmailSubject = (leagueName: string) => `You're up next in the ${leagueName} draft`;

/** The "You're up next" email's subject, ending with `sentAt` (datedSubject), as the waiver results
 *  email's does. */
export const datedUpNextSubject = (leagueName: string, sentAt: number) => datedSubject(upNextEmailSubject(leagueName), sentAt);

/** The email's text: the letter's `body`, then the site's address. */
export const upNextEmailText = (body: string) => [body, "", siteUrl()].join("\n");

/** To the whole league once the last pick is made. */
export function draftOverLetter(picks: number): Words {
  return { subject: DRAFT_OVER_SUBJECT, body: `All ${picks} picks are made.` };
}

/** "Scoring starts in gameweek 9": the subject of every letter that sets or moves the scoring start. */
export const scoringStartsInWords = (gameweek: number) => `Scoring starts in gameweek ${gameweek}`;

/** To the commissioner when the draft ends after the deadline of the gameweek scoring was to start
 *  in, `from`, so it starts in `to` (spec/04, After the draft; #1097). */
export function scoringStartMovedLetter({ from, to }: { from: number; to: number }): Words {
  return {
    subject: scoringStartsInWords(to),
    body: `The draft finished after gameweek ${from}'s deadline, so scoring starts in gameweek ${to} instead. Squads and line-ups count from its deadline.`,
  };
}

/** To the whole league when the commissioner, `who`, pauses the draft. Resuming files none. */
export function draftPausedLetter(who: string): Words {
  return { subject: DRAFT_PAUSED_SUBJECT, body: `${who} paused the draft.` };
}

/** To the commissioner when auto-pick fails on an error at `pick`, for `teamName`, so the draft is
 *  paused (S04.36). */
export function autoPickFailedLetter(pick: number, teamName: string): Words {
  return {
    subject: "Auto-pick failed, so the draft is paused",
    body: `Auto-pick couldn't make pick ${pick} for ${teamName}. Pick for them and resume the draft, or just resume it and auto-pick will try again.`,
  };
}

/** To the commissioner when the clock of `pick`, `teamName`'s, can't start on an error, so the draft
 *  is paused (S04.36). */
export function pickClockFailedLetter(pick: number, teamName: string): Words {
  return {
    subject: "The pick clock didn't start, so the draft is paused",
    body: `The clock didn't start on pick ${pick} for ${teamName}. Resume the draft to try again, or pick for them first and then resume.`,
  };
}

/** To the commissioner when the draft can't end on an error once every pick is made, so it is
 *  paused (S04.36). */
export function draftEndFailedLetter(): Words {
  return { subject: "The draft couldn't finish, so it's paused", body: "Every pick is made, but the draft couldn't finish. Resume it to try again." };
}

/** To the commissioner when the draft is paused on an error at `pick` and whose pick it is can't be
 *  read either (S04.36). */
export function draftStoppedLetter(pick: number): Words {
  return { subject: "The draft is paused after a fault", body: `The draft stopped at pick ${pick}. Resume it to try again.` };
}

/** A pick as the commissioner's letters name it: its number, the player and his team. */
export type PickNews = { pick: number; playerName: string; teamName: string };

/** To the whole league when the commissioner, `who`, makes a team's pick for it (#1095). */
export function draftPickedForLetter(who: string, { pick, playerName, teamName }: PickNews): Words {
  return { subject: `${playerName} was picked for ${teamName}`, body: `${who} picked ${playerName} for ${teamName} at pick ${pick}.` };
}

/** To the whole league when the commissioner, `who`, undoes a pick (#1095). */
export function draftUndoneLetter(who: string, { pick, playerName, teamName }: PickNews): Words {
  return {
    subject: `Pick ${pick} was undone`,
    body: `${who} undid pick ${pick}, ${playerName} to ${teamName}. ${playerName} can be picked again and ${teamName} is back on the clock.`,
  };
}

/** To the whole league when the commissioner, `who`, puts the teams in draft order, or draws it at
 *  random when `drawn`: the order, first pick first (S04.31; #2149). */
export function draftOrderLetter(who: string, teamNames: readonly string[], drawn: boolean): Words {
  const how = drawn ? "drew the draft order at random" : "set the draft order";
  return { subject: "The draft order is set", body: `${who} ${how}: ${teamNames.map((name, at) => `${at + 1}. ${name}`).join(", ")}.` };
}

/** To the whole league when the commissioner, `who`, sets the draft's start, told with `tell`, or
 *  clears it with null, so the draft waits for him to press start (S04.31; #2149). */
export function draftStartDateLetter(who: string, startsAt: number | null, tell: TellMoment): Words {
  if (startsAt === null) return { subject: "The draft has no start date", body: `${who} cleared the draft's start date. The draft starts when the commissioner presses start.` };
  return { subject: `The draft starts on ${tell(startsAt)}`, body: `${who} set the draft to start on ${tell(startsAt)}.` };
}

/** To the whole league when the commissioner, `who`, marks a team with no manager "I'll pick for
 *  this one", or unmarks it, so the draft picks for it (S04.31; #2149). */
export function draftPickerLetter(who: string, teamName: string, marked: boolean): Words {
  if (marked) return { subject: `The commissioner picks for ${teamName}`, body: `${who} will make ${teamName}'s picks in the draft.` };
  return { subject: `The draft picks for ${teamName}`, body: `${who} no longer picks for ${teamName}. Auto-pick makes its picks now.` };
}

/** To the whole league when the commissioner, `who`, puts a team with a manager on auto-pick
 *  (S04.45): its manager can take control back. */
export function draftPutOnAutoPickLetter(who: string, teamName: string): Words {
  return {
    subject: `${teamName} is on auto-pick`,
    body: `${who} put ${teamName} on auto-pick. Its manager can take control back in the draft room.`,
  };
}

/** The not-drafting letter's subject, which League settings' Draft tab names its row too (S04.54). */
export const NO_DRAFT_SUBJECT = "No draft";

/** To the whole league when the commissioner, `who`, presses "We're not drafting" in a league whose
 *  squads were filled by hand (S04.54). */
export function notDraftingLetter(who: string): Words {
  return {
    subject: NO_DRAFT_SUBJECT,
    body: `${who} says the league won't draft, so squads stay as they are. You can now trade, sign free agents and bid for released players.`,
  };
}

/** To the commissioner when the draft's start date, `startsAt`, comes and it can't start, for
 *  `refusal` (draftStart.ts `draftStartRefusals`). */
export function draftNotStartedLetter(startsAt: number, refusal: string, tell: TellMoment): Words {
  return {
    subject: "The draft didn't start",
    body: `The draft was due to start on ${tell(startsAt)} but couldn't. ${refusal} Press start or set a new date.`,
  };
}
