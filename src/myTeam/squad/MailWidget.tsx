import type { ComponentType, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { LetterSummary } from "../../../convex/mail/mail";
import { MAIL_PATH, MY_TEAM_PATH } from "../../frame/menu";
import { letterLink } from "../../mail/paths";
import { kindPlaceholderLabel, leagueSenderWords, letterDay, letterKindWords, senderWords, unreadCount, unreadWords } from "../../mail/words";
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
 *  passes its own `title`, its All | Needs you | Unread switch as `controls`, which count the unread
 *  themselves and so stand on the plate in the count's place (Craig, 1 Jan 2027), and, while Needs you or
 *  Unread is chosen, its list in place of the letters as `children`; its rows are drawn its own way, `Line`. */
export function MailWidget({
  mail,
  title = MAIL_WIDGET_TITLE,
  controls,
  children,
  Line = MailLine,
}: {
  mail: LatestMail | null | undefined;
  title?: string;
  controls?: ReactNode;
  children?: ReactNode;
  Line?: ComponentType<{ letter: LetterSummary }>;
}) {
  return (
    <Panel title={title} aside={controls ?? (mail ? <span>{unreadCount(mail.unread)}</span> : undefined)}>
      {children !== undefined ? (
        children
      ) : mail === undefined ? (
        <Loading className="px-3 py-2">{mailLoadingWords}</Loading>
      ) : mail === null || mail.letters.length === 0 ? (
        <PanelNote>{noMailWords}</PanelNote>
      ) : (
        <ol>
          {mail.letters.map((letter) => (
            <Line key={letter.letterId} letter={letter} />
          ))}
        </ol>
      )}
      <MoreLink to={MAIL_PATH} className="px-3 lg:min-h-0 lg:py-1">
        {allMailWords}
      </MoreLink>
    </Panel>
  );
}

/** A letter on the Squad tab, as its picture draws it: its subject and day, then its first words. */
function MailLine({ letter }: { letter: LetterSummary }) {
  return (
    <li className="border-b border-panel-rule">
      <Link {...letterLink(letter.letterId)} className={`flex flex-col px-3 py-1 hover:bg-stepper ${letter.read ? "" : "shadow-event-edge"}`}>
        <span className="flex items-baseline justify-between gap-2">
          <span className={`truncate ${letter.read ? "text-muted" : "font-semibold"}`}>
            {!letter.read && <span className="sr-only">{unreadWords}: </span>}
            {letter.subject}
          </span>
          <time dateTime={new Date(letter.at).toISOString()} className="shrink-0 text-muted">
            {letterDay(letter.at)}
          </time>
        </span>
        <span className="truncate text-muted">{letter.body}</span>
      </Link>
    </li>
  );
}

/** League home's row, as its own picture draws it (docs/design/approved/home/1440.png): who it is from and its kind, then what it says and when, with Mail's orange edge while
 *  it waits; the letter's text is Mail's. */
function HomeRow({ link, waits, sender, chip, subject, when }: { link: { to: string; search?: Record<string, unknown> }; waits: boolean; sender: string; chip: ReactNode; subject: ReactNode; when?: ReactNode }) {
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
export function HomeMailLine({ letter: { letterId, sender, kind, subject, at, read } }: { letter: LetterSummary }) {
  const now = useMinute();
  return (
    <HomeRow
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
  return <HomeRow link={{ to: MY_TEAM_PATH }} waits sender={leagueSenderWords} chip={<KindChip>{letterKindWords.lineup}</KindChip>} subject={words} />;
}
