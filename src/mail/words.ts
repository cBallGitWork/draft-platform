// What the Mail screen says, in one place for Craig to change. Why the server refused a letter is
// in convex/mail/mail.ts (`mailRefusals`), and reaches the screen as is. What the letters about a
// league's events say is in convex/mail/letterWords.ts.

import { LEAGUES_SHOWN } from "../../convex/leagues/leagueLimits";
import { LETTERS_SHOWN, UNREAD_COUNTED } from "../../convex/mail/mailLimits";
import type { LetterKind } from "../../convex/mail/letterShape";
import { failedWords } from "../shared/words";
import { dateWords, dayWords, timeOfDayWords } from "../shared/when/words";

export { MAIL_TITLE } from "../shared/words";
export const noLettersWords = "No letters yet.";
export const loadingWords = "Fetching your Mail…";
export const unreadWords = "Unread";
export const onlyLatestWords = `Only your latest ${LETTERS_SHOWN} letters are shown.`;

/** The menu's and the plate's count: past UNREAD_COUNTED, that number and a "+". */
export const unreadFigure = (unread: number) => (unread > UNREAD_COUNTED ? `${UNREAD_COUNTED}+` : `${unread}`);
export const unreadCount = (unread: number) => `${unreadFigure(unread)} unread`;
/** A menu tab with unread letters, as a screen reader names it: "Mail, 3 unread". */
export const unreadTabLabel = (label: string, unread: number) => `${label}, ${unreadCount(unread)}`;

/** Who a letter is from: whoever wrote it, or else its league, or the site for a letter from it. */
export const senderWords = (leagueName: string, from: string | null) => from ?? leagueName;
/** The open letter's plate: "From Kroos Control". */
export const fromWords = (sender: string) => `From ${sender}`;
/** The open letter's one link, its last line (S16.2; approved/mail, The one link). */
export const openOfferWords = "Open the offer in Trades";

/** When a letter was filed, in the reader's own time: "20 Oct" and "09:00"; the day its group in
 *  the list stands under, "Tue 10 Nov"; and when the open letter came, "Tue 10 Nov, 08:12". */
export const letterDay = dayWords;
export const letterTime = timeOfDayWords;
export const letterDate = dateWords;
export const letterWhen = (at: number) => `${dateWords(at)}, ${timeOfDayWords(at)}`;

/** The tabs on Mail's plate and Home's Mail panel, All | Needs you | Unread (S16.3), Needs you and
 *  Unread with their counts. */
export const MAIL_TABS = ["all", "needsYou", "unread"] as const;
export type MailTab = (typeof MAIL_TABS)[number];
export const mailTabsLabel = "Which letters";
export const allWords = "All";
export const needsYouWords = "Needs you";
export const needsYouCountWords = (count: number) => `${needsYouWords} (${count})`;
export const unreadCountWords = (unread: number) => `${unreadWords} (${unreadFigure(unread)})`;
export const mailTabWords = (unread: number, needsYou: number): Record<MailTab, string> => ({
  all: allWords,
  needsYou: needsYouCountWords(needsYou),
  unread: unreadCountWords(unread),
});
export const LETTERS_TITLE = "Letters";
export const noUnreadWords = "No unread letters.";
export const nothingNeedsYouWords = "Nothing waits on you.";
/** What Mail's list says with no letter in its tab. */
export const noneInTabWords: Record<MailTab, string> = { all: noLettersWords, needsYou: nothingNeedsYouWords, unread: noUnreadWords };
export const noLetterOpenWords = "No letter open.";
/** A letter's kind chip (the approved picture's Trade, Waivers, Commissioner). */
export const letterKindWords = {
  trade: "Trade",
  waivers: "Waivers",
  assigned: "Assigned",
  commissioner: "Commissioner",
  league: "League",
  draft: "Draft",
  lineup: "Lineup",
  positions: "Positions",
  scout: "Scout",
  recap: "Recap",
  patch: "Patch",
} as const satisfies Record<LetterKind, string>;
/** The kind chip's placeholder, on a letter filed before letters held their kind. */
export const kindPlaceholderLabel = "Kind: not held yet";

export const WRITE_TITLE = "Write to the league";
export const writeHint = "No one can reply: there is no chat.";
export const writeLabels = { league: "League", subject: "Subject", body: "Letter" } as const;
export const sendToWords = (leagueName: string) => `Send to ${leagueName}`;
/** When the person's leagues stop short (#297), so one they run may be missing from the letter's. */
export const leaguesCutFromWords = `Only the first ${LEAGUES_SHOWN} of your leagues can be written from here.`;
export const sentWords = (leagueName: string) => `Sent to everyone in ${leagueName}.`;
/** When sending failed before the server could say why: the connection, or the server itself. */
export const sendFailedWords = failedWords("the letter wasn't sent");
