// What My team's Squad tab reads besides the squad and the lineup: the newest letters for its Mail
// widget. My team's seam holds it (../seam.ts); Convex fills it in live (../liveMyTeam.ts).

import type { Id } from "../../../convex/_generated/dataModel";
import type { LetterSummary } from "../../../convex/mail/mail";

export type LatestMail = { letters: readonly LetterSummary[]; unread: number; unreadLetters: readonly LetterSummary[]; needsYou: readonly LetterSummary[]; cameToNothing: readonly LetterSummary[] };

export type SquadSeam = {
  /** The signed-in person's newest letters in the league (S16.1), at most LATEST_LETTERS, how many
   *  of Mail's there are unread, the newest of those, at most LATEST_LETTERS too, those waiting
   *  on them (S16.3), and the unread ones saying a bid failed or an offer closed (S16.27), live (a hook): undefined while they load, null for someone signed out. */
  useLatestMail(leagueId: Id<"leagues">): LatestMail | null | undefined;
};
