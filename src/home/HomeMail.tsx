import { useId, useState } from "react";
import { Link } from "@tanstack/react-router";
import type { LetterSummary } from "../../convex/mail/mail";
import { MY_TEAM_PATH } from "../frame/menu";
import { MailLine, MailWidget } from "../myTeam/squad/MailWidget";
import type { LatestMail } from "../myTeam/squad/seam";
import { MAIL_TABS, mailTabWords, noUnreadWords, nothingNeedsYouWords, startersNeedingYou, type MailTab } from "../shared/words";
import { Choice } from "../ui/Choice";
import { PanelNote } from "../ui/Panel";
import type { LeagueHome } from "./seam";
import { MAIL_TITLE, mailViewLabel } from "./words";

type LineupNow = NonNullable<LeagueHome["yours"]>["lineup"];

/** Overview's Mail, top of the left column, split All | Needs you | Unread as Mail is (S16.3) and
 *  open on Needs you (S12.15): what waits on the manager, his doubtful or out starters first, each
 *  opening Tactics (S16.7), then the letters waiting on him, each opening in Mail; All is the
 *  newest letters, Unread the newest unread. While the letters load, Needs you lists only his
 *  starters, and with none the widget says Mail is loading. */
export function HomeMail({ mail, lineup }: { mail: LatestMail | null | undefined; lineup: LineupNow }) {
  const [view, setView] = useState<MailTab>("needsYou");
  const name = useId();
  const starters = startersNeedingYou(lineup?.flagged ?? []);
  const letters = mail?.needsYou ?? [];
  const waiting = starters.length + letters.length;
  const controls = (
    <div className="px-3 py-2">
      <Choice label={mailViewLabel} name={name} options={MAIL_TABS} words={mailTabWords(mail?.unread ?? 0, waiting)} chosen={view} onChoose={setView} labelShown={false} />
    </div>
  );
  let shown;
  if (view === "unread" && mail) shown = <Letters letters={mail.unreadLetters} none={noUnreadWords} />;
  else if (view === "needsYou" && waiting > 0) {
    shown = (
      <ol>
        {starters.map(({ playerCode, words }) => (
          <li key={playerCode} className="border-b border-panel-rule">
            <Link to={MY_TEAM_PATH} className="flex min-h-tap items-center px-3 py-1 font-semibold lg:min-h-0 shadow-event-edge hover:bg-stepper">
              {words}
            </Link>
          </li>
        ))}
        {letters.map((letter) => (
          <MailLine key={letter.letterId} letter={letter} />
        ))}
      </ol>
    );
  } else if (view === "needsYou" && mail !== undefined) shown = <PanelNote>{nothingNeedsYouWords}</PanelNote>;
  return (
    <MailWidget mail={mail} title={MAIL_TITLE} controls={controls}>
      {shown}
    </MailWidget>
  );
}

/** Some of the newest letters, each opening in Mail, or `none` when there are none. */
function Letters({ letters, none }: { letters: readonly LetterSummary[]; none: string }) {
  if (letters.length === 0) return <PanelNote>{none}</PanelNote>;
  return (
    <ol>
      {letters.map((letter) => (
        <MailLine key={letter.letterId} letter={letter} />
      ))}
    </ol>
  );
}
