import type { ComponentType, ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { LetterSummary } from "../../../convex/mail/mail";
import { MAIL_PATH } from "../../frame/menu";
import { letterLink } from "../../mail/paths";
import { letterDay, unreadCount, unreadWords } from "../../mail/words";
import { MoreLink } from "../../ui/MoreLink";
import { Loading, Panel, PanelNote } from "../../ui/Panel";
import type { LatestMail } from "./seam";
import { allMailWords, MAIL_WIDGET_TITLE, mailLoadingWords, noMailWords } from "./words";

// The Squad tab's Mail and news (its approved picture): the newest letters, unread ones with
// Mail's orange edge (plate.md, Marks: Unread); a letter opens it in Mail, and All mail opens Mail.

/** `mail` is undefined while it loads, and null for someone signed out, who has none. League home
 *  passes its own `title`, its All | Needs you | Unread switch as `controls`, and, while Needs you or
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
