import { unreadCount } from "../../mail/words";
import { letterLink } from "../../mail/paths";
import { offerLink } from "../../trades/paths";
import type { LetterSummary } from "../../../convex/mail/mail";
import { offerOf } from "../../../convex/mail/letterShape";
import { DRAFT_PATH, MAIL_PATH, MY_TEAM_PATH } from "../menu";
import { menuWords } from "../../shared/words";
import { answerOfferJob, makePickJob, setLineupJob } from "../words";

// What the top bar tells a signed-in manager: Mail's unread count, and the next job and where it is.
// Mail (#26) feeds the count (src/mail/liveMail.ts); the server says whether his lineup is due
// (convex/lineup/lineupDue.ts, #526), which of the league's letters wait on him (Mail's Needs
// you, convex/mail/mail.ts `latest`) and which of his starters are doubtful or out (Home's and
// Mail's Needs you, src/home/liveHome.ts); liveTopBar.tsx puts them together.

/** The next job: where it is (`path`, `search`, the screen `place`), and what it is (`job`, the
 *  button's words). */
export type NextStep = { path: string; search?: Record<string, unknown>; job: string; place: string };
export type TopBarState = {
  unreadMail: number;
  next: NextStep | null;
  /** The manager's pending waiver claims, which My team's Transactions tab counts while there are
   *  any (#1200; Craig, 8 Nov 2026: "Yes 1 and 2"); none where not said. */
  pendingClaims?: number;
};

/** A letter waiting on the manager, as the next-job button needs it: what it is and where it opens. */
export type WaitingLetter = Pick<LetterSummary, "letterId" | "subject" | "link">;

/** The next job: his pick, while it is on the clock in the draft, in the draft room, ahead of
 *  everything (S12.67); then walking Mail's Needs you (spec/12 S12.21, S16.3): a lineup before the
 *  deadline (his Tactics tab, My team's own page), then the newest letter waiting on him, by its
 *  link (S16.2: an offer is answered in Offers) or, with none, opened in Mail under its subject;
 *  then his first doubtful or out starter (`starter`, "Saka doubtful"; S16.7), after
 *  the letters because he may mean to start him, and that must not hide an offer; then an unread
 *  letter; with none, nowhere. */
export function nextStep({ pickNow, unreadMail, lineupDue, waiting, starter }: { pickNow: boolean; unreadMail: number; lineupDue: boolean; waiting: WaitingLetter | null; starter: string | null }): NextStep | null {
  if (pickNow) return { path: DRAFT_PATH, job: makePickJob, place: menuWords.draft };
  if (lineupDue) return { path: MY_TEAM_PATH, job: setLineupJob, place: menuWords.tactics };
  if (waiting !== null) {
    const offer = offerOf(waiting.link);
    if (offer === undefined) {
      const { to, search } = letterLink(waiting.letterId);
      return { path: to, search, job: waiting.subject, place: menuWords.mail };
    }
    const { to, search } = offerLink(offer);
    return { path: to, search, job: answerOfferJob, place: menuWords.offers };
  }
  if (starter !== null) return { path: MY_TEAM_PATH, job: starter, place: menuWords.tactics };
  if (unreadMail > 0) return { path: MAIL_PATH, job: unreadCount(unreadMail), place: menuWords.mail };
  return null;
}
