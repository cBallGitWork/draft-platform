// The seam for Mail (#26): what the screens know of it and can ask of it. Convex fills it in live
// (liveMail.ts); the preview and the tests hand the screens their own.

import type { Id } from "../../convex/_generated/dataModel";
import type { LetterOffer } from "../../convex/trades/letterOffer";
import type { LetterSummary } from "../../convex/mail/mail";
import type { AskVote } from "../../convex/leagues/commissionerAsks";
import type { Change } from "../shared/refusal";

type LeagueLetter = { leagueId: Id<"leagues">; subject: string; body: string };

/** Mail's letters as far down as it has read, newest first, and `older`, which reads the next page
 *  under them (the picture's Older); null when there is none. `tryAgain`, there only when the page
 *  Older opened couldn't be read, asks for it again. `waiting` is every letter in the league still
 *  waiting on them, however old, as Home's Needs you holds them (S16.25), so Needs you lists one on
 *  a page not opened yet; empty while it loads, and with no league picked. */
type MailLetters = { letters: readonly LetterSummary[]; older: (() => void) | null; tryAgain?: () => void; waiting: readonly LetterSummary[] };

export type MailSeam = {
  /** The signed-in person's letters in a league, the one picked in the top bar (S16.1), with the
   *  site's; in none, every league's. Newest first, a page at a time, live (a hook): undefined
   *  while they load. Only Mail calls it, so no other screen holds the letters' query open: each
   *  letter filed re-sends them all (#211). */
  useLetters(leagueId: Id<"leagues"> | null): MailLetters | undefined;
  /** The open trade offer a letter links to, from the reader's side (#2970), live (a hook):
   *  undefined while it loads, null once the offer is answered, closed or in review. */
  useOffer(letterId: Id<"letters">): LetterOffer | null | undefined;
  /** Marks a letter read. It never rejects: a failure is logged, and the letter stays unread. */
  open(letterId: Id<"letters">): Promise<void>;
  /** Sends the commissioner's letter to the whole league. */
  writeToLeague(letter: LeagueLetter): Change;
  /** Asks to be the commissioner of a league with none, which starts a vote of its other managers
   *  (spec/01 S01.3, S01.6). */
  askToBeCommissioner(leagueId: Id<"leagues">): Change;
  /** Votes For or Against the ask to be commissioner the league is voting on, or changes the vote
   *  (S01.8). */
  voteOnAsk(leagueId: Id<"leagues">, choice: NonNullable<AskVote["mine"]>): Change;
};
