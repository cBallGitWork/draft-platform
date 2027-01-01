// What the Mail screen says, in one place for Craig to change. Why the server refused a letter is
// in convex/mail/mail.ts (`mailRefusals`), and reaches the screen as is. What the letters about a
// league's events say is in convex/mail/letterWords.ts.

import { LEAGUES_SHOWN } from "../../convex/leagues/leagueLimits";
import type { LetterKind, LetterPlace } from "../../convex/mail/letterShape";
import type { LetterSummary } from "../../convex/mail/mail";
import { PRODUCT_NAME } from "../../convex/shared/product";
import { doubtKindWords, failedWords, menuWords, notHeldLabel, noUnreadWords, nothingNeedsYouWords, readDraftReportLink, readRecapLink, unreadFigure, type MailTab } from "../shared/words";
import { countdownWords, dateWords, dayWords, timeOfDayWords } from "../shared/when/words";

export { MAIL_TITLE, doubtKindWords } from "../shared/words";
export const noLettersWords = "No letters yet.";
export const loadingWords = "Loading your Mail…";
export const unreadWords = "Unread";
/** The button at the foot of the letters that opens the next page of older ones, worded as in the approved picture. */
export const olderLettersWords = "Older ›";
/** Under the letters shown, when the older ones Older opened couldn't be read, beside a button to ask again. */
export const olderFailedWords = "Older letters didn't load. Check your connection.";
export const tryAgainWords = "Try again";

export { unreadFigure } from "../shared/words";
export const unreadCount = (unread: number) => `${unreadFigure(unread)} unread`;
/** A menu tab with unread letters, as a screen reader names it: "Mail, 3 unread". */
export const unreadTabLabel = (label: string, unread: number) => `${label}, ${unreadCount(unread)}`;

/** Who sent a letter nobody wrote (S16.13): a scout's report, and the rest the league files. */
export const scoutSenderWords = "Your scout";
export const leagueSenderWords = "The league";
/** Who a letter is from, as the approved picture names them (S16.13): "Kroos Control", "Ann, the
 *  commissioner" (the runner's part as `RUNNER_PARTS` names it), "Your scout", "The league", and
 *  the site's name for the site and its admin. */
export function senderWords(sender: LetterSummary["sender"]): string {
  switch (sender.by) {
    case "team":
      return sender.name;
    case "person":
      if (sender.part === "admin") return PRODUCT_NAME;
      return sender.part === null ? sender.name : `${sender.name}, the ${sender.part}`;
    case "scout":
      return scoutSenderWords;
    case "site":
      return PRODUCT_NAME;
    case "league":
      return leagueSenderWords;
  }
}
/** The open letter's plate: "From Kroos Control", "From the league", "From your scout". */
export function fromWords(sender: LetterSummary["sender"]): string {
  const words = senderWords(sender);
  return `From ${sender.by === "league" || sender.by === "scout" ? words.charAt(0).toLowerCase() + words.slice(1) : words}`;
}
/** The open letter's one link, its last line (S16.2; approved/mail, The one link). */
export const openOfferWords = "Open the offer in Trades";

/** When a letter was filed, in the reader's own time: "20 Oct" and "9am"; the day its group in
 *  the list stands under, "Tue 10 Nov"; and when the open letter came, "Tue 10 Nov, 8.12am". */
export const letterDay = dayWords;
export const letterTime = timeOfDayWords;
export const letterDate = dateWords;
export const letterWhen = (at: number) => `${dateWords(at)}, ${timeOfDayWords(at)}`;

/** The tabs on Mail's plate (S16.3), the words Home's Mail panel says too. */
export { MAIL_TABS, mailTabWords, type MailTab } from "../shared/words";
export const mailTabsLabel = "Which letters";
export const LETTERS_TITLE = "Letters";
/** What Mail's list says with no letter in its tab. */
export const noneInTabWords: Record<MailTab, string> = { all: noLettersWords, needsYou: nothingNeedsYouWords, unread: noUnreadWords };
export const noLetterOpenWords = "No letter open.";
/** A letter's kind chip (the approved picture's Trade, Waivers, Commissioner). */
export const letterKindWords = {
  trade: "Trade",
  waivers: "Moves", // bids, signings and drops alike
  assigned: "Assigned",
  commissioner: "Commissioner",
  league: "League",
  draft: "Draft",
  lineup: "Line-up", // literal-ok: a Mail kind, not the matchup panel's title
  deadline: "Deadline",
  doubt: doubtKindWords,
  positions: "Positions",
  scout: "Scout",
  recap: "Recap",
  result: "Result",
  colours: "Colours",
  patch: "Scoring",
} as const satisfies Record<LetterKind, string>;
/** A letter's one link to a place, its last line (S16.2, S16.10), worded as the approved picture's
 *  `openOfferWords`. */
export const letterLinkWords = {
  trades: "Open it in Trades",
  transactions: `Open your ${menuWords.transactions}`,
  tactics: "Open your Tactics",
  squad: "Open your Squad",
  scouting: "Open Scouting",
  table: "Open the table",
  draft: "Open the draft room",
  teamSettings: "Open your Team settings",
  patchNotes: "Read the scoring changes",
  leagues: "Open Your leagues",
  news: "Open League news",
  report: "Read the report",
  draftReport: readDraftReportLink,
  recap: readRecapLink,
  matchup: "Open your matchup",
  settings: "Open the league's rules",
} as const satisfies Record<LetterPlace | "report" | "draftReport" | "recap" | "matchup" | "settings", string>;
/** Under a deadline letter's subject while the deadline is to come (S16.4): "Deadline in 1d 2h".
 *  The Glossary says "deadline", never "locks", for the moment itself. */
export const deadlineInWords =(left: number) => `Deadline ${countdownWords(left)}`;
/** The kind chip's placeholder, on a letter filed before letters held their kind. */
export const kindPlaceholderLabel = notHeldLabel("Move");

/** A letter asking for a vote on an ask to be commissioner (spec/01 S01.8): its two buttons, and
 *  once voted, the reader's own vote, never the count. */
export const askVoteWords = { for: "For", against: "Against" } as const;
export const askVoteLabel = "Your vote";
export const votedWords = (choice: keyof typeof askVoteWords) => `You voted ${askVoteWords[choice]}. You can change it until the vote ends.`;

export const WRITE_TITLE = "Write to the league";
export const writeHint = "Nobody can reply.";
export const writeLabels = { league: "League", subject: "Subject", body: "Letter" } as const;
export const sendToWords = (leagueName: string) => `Send to ${leagueName}`;
/** When the person's leagues stop short (#297), so one they run may be missing from the letter's. */
export const leaguesCutFromWords = `You can write to your first ${LEAGUES_SHOWN} leagues from here.`;
export const sentWords = (leagueName: string) => `Sent to everyone in ${leagueName}.`;
/** When sending failed before the server could say why: the connection, or the server itself. */
export const sendFailedWords = failedWords("the letter wasn't sent");
