import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { LetterSummary } from "../../../convex/mail/mail";
import { MAIL_PATH, MY_TEAM_PATH } from "../../frame/menu";
import { letterLink } from "../../mail/paths";
import { kindPlaceholderLabel, leagueSenderWords, letterKindWords, senderWords, unreadCount, unreadWords } from "../../mail/words";
import { useMinute } from "../../shared/useMinute";
import { lastSeenWords } from "../../shared/when/words";
import { KindChip } from "../../ui/KindChip";
import { MoreLink } from "../../ui/MoreLink";
import { Loading, Panel, PanelNote } from "../../ui/Panel";
import { Placeholder } from "../../ui/Placeholder";
import type { LatestMail } from "./seam";
import { allMailWords, MAIL_WIDGET_TITLE, mailLoadingWords, noMailWords } from "./words";

// The Squad tab's Mail and news (its approved picture): the newest letters, unread ones with
// Mail's orange edge (plate.md, Marks: Unread); a letter opens it in Mail, and All mail opens Mail.

/** `mail` is undefined while it loads, and null for someone signed out, who has none. League home
 *  passes its own `title`, its All | Needs you | Unread switch as `controls`, and, while Needs you or
 *  Unread is chosen, its list in place of the letters as `children`. */
export function MailWidget({
  mail,
  title = MAIL_WIDGET_TITLE,
  controls,
  children,
}: {
  mail: LatestMail | null | undefined;
  title?: string;
  controls?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Panel title={title} aside={mail ? <span>{unreadCount(mail.unread)}</span> : undefined}>
      {controls}
      {children !== undefined ? (
        children
      ) : mail === undefined ? (
        <Loading className="px-3 py-2">{mailLoadingWords}</Loading>
      ) : mail === null || mail.letters.length === 0 ? (
        <PanelNote>{noMailWords}</PanelNote>
      ) : (
        <ol>
          {mail.letters.map((letter) => (
            <MailLine key={letter.letterId} letter={letter} />
          ))}
        </ol>
      )}
      <MoreLink to={MAIL_PATH} className="px-3 lg:min-h-0 lg:py-1">
        {allMailWords}
      </MoreLink>
    </Panel>
  );
}

/** One row: who it is from and its kind, then what it says and when, with Mail's orange edge while
 *  it waits (docs/design/approved/home/1440.png); the letter's text is Mail's. */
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
