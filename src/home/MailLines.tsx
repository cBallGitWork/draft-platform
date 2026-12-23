// League home's Mail rows (docs/design/approved/home/1440.png): who a letter is from and its kind, then
// what it says and when. The Squad tab's own picture draws its rows another way (src/myTeam/squad/MailWidget.tsx).

import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { LetterSummary } from "../../convex/mail/mail";
import { MY_TEAM_PATH } from "../frame/menu";
import { letterLink } from "../mail/paths";
import { kindPlaceholderLabel, leagueSenderWords, letterKindWords, senderWords, unreadWords } from "../mail/words";
import { useMinute } from "../shared/useMinute";
import { lastSeenWords } from "../shared/when/words";
import { KindChip } from "../ui/KindChip";
import { Placeholder } from "../ui/Placeholder";

/** One row: who it is from and its kind, then what it says and when, with Mail's orange edge while
 *  it waits; the letter's text is Mail's. */
function MailRow({ link, waits, sender, chip, subject, when }: { link: { to: string; search?: Record<string, unknown> }; waits: boolean; sender: string; chip: ReactNode; subject: ReactNode; when?: ReactNode }) {
  return (
    <li className="border-b border-panel-rule">
      <Link {...link} className={`flex min-h-tap flex-col justify-center gap-0.5 px-3 py-1 hover:bg-stepper ${waits ? "shadow-event-edge" : ""}`}>
        <span className="flex items-center justify-between gap-2">
          <span className="truncate text-muted">{sender}</span> <span className="shrink-0">{chip}</span>
        </span>
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate ${waits ? "font-semibold" : "text-soft"}`}>{subject}</span> {when}
        </span>
      </Link>
    </li>
  );
}

/** A letter, opening in Mail. */
export function MailLine({ letter: { letterId, sender, kind, subject, at, read } }: { letter: LetterSummary }) {
  const now = useMinute();
  return (
    <MailRow
      link={letterLink(letterId)}
      waits={!read}
      sender={senderWords(sender)}
      chip={kind === null ? <Placeholder label={kindPlaceholderLabel} className="h-4 w-12" /> : <KindChip>{letterKindWords[kind]}</KindChip>}
      subject={
        <>
          {!read && <span className="sr-only">{unreadWords}: </span>}
          {subject}
        </>
      }
      when={
        <time dateTime={new Date(at).toISOString()} className="shrink-0 text-muted">
          {lastSeenWords(at, now)}
        </time>
      }
    />
  );
}

/** A doubtful or out starter, which waits on the manager like a letter, opening Tactics (S16.7). */
export function StarterLine({ words }: { words: string }) {
  return <MailRow link={{ to: MY_TEAM_PATH }} waits sender={leagueSenderWords} chip={<KindChip>{letterKindWords.lineup}</KindChip>} subject={words} />;
}
