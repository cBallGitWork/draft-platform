import { useId, useState } from "react";
import type { LetterSummary } from "../../convex/mail/mail";
import { HomeMailLine, MailWidget, StarterLine } from "../myTeam/squad/MailWidget";
import type { LatestMail } from "../myTeam/squad/seam";
import { MAIL_TABS, mailTabWords, noUnreadWords, nothingNeedsYouWords, startersNeedingYou, type MailTab } from "../shared/words";
import { Choice } from "../ui/Choice";
import { PanelNote } from "../ui/Panel";
import type { FlaggedStarter } from "../../convex/home/yourGameweek";
import { MAIL_TITLE, mailViewLabel } from "./words";

/** Overview's Mail, top of the left column, split All | Needs you | Unread as Mail is (S16.3) and
 *  open on Needs you (S12.15): what waits on the manager, his doubtful or out starters first, each
 *  opening Tactics (S16.7), then the letters waiting on him, each opening in Mail, and last his unread ones saying a bid of his
 *  failed or an offer closed, which the tab's count leaves out, so with nothing else there it says so above them (S16.27); All is the
 *  newest letters, Unread the newest unread. While the letters load, Needs you lists only his
 *  starters, and with none the widget says Mail is loading. */
export function HomeMail({ mail, flagged }: { mail: LatestMail | null | undefined; flagged: readonly FlaggedStarter[] }) {
  const [view, setView] = useState<MailTab>("needsYou");
  const name = useId();
  const starters = startersNeedingYou(flagged);
  const letters = mail?.needsYou ?? [];
  const cameToNothing = mail?.cameToNothing ?? [];
  const waiting = starters.length + letters.length;
  const controls = <Choice label={mailViewLabel} name={name} options={MAIL_TABS} words={mailTabWords(mail?.unread ?? 0, waiting)} chosen={view} onChoose={setView} labelShown={false} onPlate />;
  let shown;
  if (view === "unread" && mail) shown = <Letters letters={mail.unreadLetters} none={noUnreadWords} />;
  else if (view === "needsYou" && waiting + cameToNothing.length > 0) {
    shown = (
      <>
        {waiting === 0 && <PanelNote>{nothingNeedsYouWords}</PanelNote>}
        <ol>
          {starters.map(({ playerCode, words }) => (
            <StarterLine key={playerCode} words={words} />
          ))}
          {[...letters, ...cameToNothing].map((letter) => (
            <HomeMailLine key={letter.letterId} letter={letter} />
          ))}
        </ol>
      </>
    );
  } else if (view === "needsYou" && mail !== undefined) shown = <PanelNote>{nothingNeedsYouWords}</PanelNote>;
  return (
    <MailWidget mail={mail} title={MAIL_TITLE} controls={controls} Line={HomeMailLine}>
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
        <HomeMailLine key={letter.letterId} letter={letter} />
      ))}
    </ol>
  );
}
