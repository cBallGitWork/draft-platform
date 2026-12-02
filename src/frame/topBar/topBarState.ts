import { unreadCount } from "../../mail/words";
import { letterLink } from "../../mail/paths";
import { offerLink } from "../../trades/paths";
import type { LetterSummary } from "../../../convex/mail/mail";
import { offerOf } from "../../../convex/mail/letterShape";
import { MAIL_PATH, MY_TEAM_PATH } from "../menu";
import { menuWords } from "../../shared/words";

// What the top bar tells a signed-in manager: Mail's unread count, and where Continue goes.
// Mail (#26) feeds the count (src/mail/liveMail.ts); the server says whether his lineup is due
// (convex/lineup/lineupDue.ts, #526) and which of the league's letters wait on him (Mail's Needs
// you, convex/mail/mail.ts `latest`); liveTopBar.tsx puts them together.

export type NextStep = { path: string; search?: Record<string, unknown>; reason: string };
export type TopBarState = {
  unreadMail: number;
  next: NextStep | null;
  /** The manager's pending waiver claims, which My team's Transactions tab counts while there are
   *  any (#1200; Craig, 8 Nov 2026: "Yes 1 and 2"); none where not said. */
  pendingClaims?: number;
};

/** A letter waiting on the manager, as Continue needs it: what it is and where it opens. */
export type WaitingLetter = Pick<LetterSummary, "letterId" | "subject" | "link">;

/** Where Continue goes, walking Mail's Needs you first (spec/12 S12.21, S16.3): a lineup before the
 *  deadline (his Tactics tab, My team's own page), then the newest letter waiting on him, by its
 *  link (S16.2) or, with none, opened in Mail; then an unread letter; with none, nowhere. */
export function nextStep({ unreadMail, lineupDue, waiting }: { unreadMail: number; lineupDue: boolean; waiting: WaitingLetter | null }): NextStep | null {
  if (lineupDue) return { path: MY_TEAM_PATH, reason: menuWords.tactics };
  if (waiting !== null) {
    const offer = offerOf(waiting.link);
    const { to, search } = offer === undefined ? letterLink(waiting.letterId) : offerLink(offer);
    return { path: to, search, reason: waiting.subject };
  }
  if (unreadMail > 0) return { path: MAIL_PATH, reason: unreadCount(unreadMail) };
  return null;
}
