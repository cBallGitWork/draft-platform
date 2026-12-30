import { Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { LetterSummary } from "../../convex/mail/mail";
import { leagueOpens } from "../../convex/leagues/leagueOpens";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import type { Session } from "../signIn/seam";
import { Loading, PAGE_STACK, PageSection, Panel, PanelNote } from "../ui/Panel";
import { PlateTabs } from "../ui/PlateTabs";
import { KindChip } from "../ui/KindChip";
import { runs } from "../leagues/access";
import type { MailSeam } from "./seam";
import { foldedGlyph } from "../shared/controls/words";
import { letterLinkTarget } from "./letterLinks";
import { EMPTY_DRAFT, WriteToLeague, type Draft } from "./WriteToLeague";
import { ManagerName } from "../ui/ManagerName";
import { LetterText, OfferLetter } from "./OfferLetter";
import { AskToRun } from "../ui/AskToRun";
import { AskVote } from "./AskVote";
import { LettersFoot } from "./LettersFoot";
import { useNowEachMinute } from "../shared/useMinute";
import type { StarterNeedingYou } from "../shared/words";
import { MAIL_PATH } from "../frame/menu";
import { Letters } from "./Letters";
import { letterLink } from "./paths";
import {
  LETTERS_TITLE,
  MAIL_TABS,
  MAIL_TITLE,
  WRITE_TITLE,
  deadlineInWords,
  fromWords,
  letterKindWords,
  letterWhen,
  loadingWords,
  mailTabWords,
  mailTabsLabel,
  noLetterOpenWords,
  type MailTab,
} from "./words";

/** The leagues a letter to the whole league can go from: those the person runs, or, for the
 *  admin, every league, but only one that opens (`leagueOpens`). The server checks again. */
export function leaguesToWriteFrom(session: Session): readonly LeagueSummary[] {
  if (!session.signedIn) return [];
  return session.leagues.filter((league) => leagueOpens(league) && runs(league));
}

/** What the right-hand panel shows: a letter, the letter being written to the league, or nothing. */
type Reading = { letter: Id<"letters"> } | "writing" | null;

/** Mail (spec/16; docs/design/approved/mail/): the letters of the league picked in the top bar
 *  (S16.1), with the site's, down the left under their days, newest first, Older at their foot
 *  opening the next page, split All | Needs you | Unread (S16.3), Needs you opening on the manager's doubtful or out `starters`, each opening Tactics
 *  (S16.7); the one selected open on the right, which marks it read; and, for whoever runs a league, Write
 *  to the league on the plate, opening the letter to write there. `opened` is a letter the address
 *  names, opened whenever the address changes to it (a screen's Mail widget and the top bar's next
 *  job link to one). */
export function MailPage({
  mail,
  leagueId,
  writableLeagues,
  leaguesCut,
  inLeague,
  opened,
  starters,
}: {
  mail: MailSeam;
  /** The league picked in the top bar; null for someone in none, who reads every letter. */
  leagueId: Id<"leagues"> | null;
  writableLeagues: readonly LeagueSummary[];
  /** The person's leagues stop short, so `writableLeagues` may miss one they run (#297). */
  leaguesCut: boolean;
  /** Whether the person is in this league, so can open its settings, read-only or not (S03.12). */
  inLeague: (leagueId: Id<"leagues">) => boolean;
  opened?: Id<"letters">;
  /** The manager's starters flagged doubtful or out, Needs you letters too (S16.7). */
  starters: readonly StarterNeedingYou[];
}) {
  const [tab, choose] = useState<MailTab>("all");
  const [reading, read] = useState<Reading>(opened === undefined ? null : { letter: opened });
  // Kept here, not in the form, so a letter opened part-way through loses nothing (#4147).
  const [draft, setDraft] = useState<Draft>(EMPTY_DRAFT);
  // The page stays up as the address changes letter, so each newly named one is opened as it comes.
  const [followed, follow] = useState(opened);
  if (followed !== opened) {
    follow(opened);
    if (opened !== undefined) read({ letter: opened });
  }
  const pages = mail.useLetters(leagueId);
  const letters = pages?.letters;
  const openId = reading !== null && reading !== "writing" ? reading.letter : null;
  // The letter the address opened is marked read once the letters arrive, as selecting it would be.
  const unreadOpened = opened !== undefined && (letters?.some((letter) => letter.letterId === opened && !letter.read) ?? false);
  useEffect(() => {
    if (unreadOpened && opened !== undefined) void mail.open(opened);
  }, [unreadOpened, opened, mail]);

  const unread = letters?.filter((letter) => !letter.read).length ?? 0;
  const waiting = starters.length + (letters?.filter((letter) => letter.needsYou).length ?? 0);
  // Unread keeps the letter opened there, now read, until another is.
  const inTab: Record<MailTab, (letter: LetterSummary) => boolean> = {
    all: () => true,
    needsYou: (letter) => letter.needsYou,
    unread: (letter) => !letter.read || letter.letterId === openId,
  };
  // A letter opened here, or Write, puts itself in the address too, so Continue naming the letter the
  // address named before still changes it and opens that one again (#4304). The address marks it read.
  const navigate = useNavigate();
  const open = (letter: LetterSummary) => {
    read({ letter: letter.letterId });
    void navigate({ ...letterLink(letter.letterId), replace: true, resetScroll: false });
  };
  const write = () => {
    read("writing");
    void navigate({ to: MAIL_PATH, search: {}, replace: true, resetScroll: false });
  };
  const plate = (
    <>
      <PlateTabs label={mailTabsLabel} tabs={MAIL_TABS} words={mailTabWords(unread, waiting)} chosen={tab} choose={choose} />
      {writableLeagues.length > 0 && (
        <button type="button" aria-pressed={reading === "writing"} onClick={write} className="secondary-action self-center aria-pressed:bg-stepper lg:min-h-bar-control">
          {WRITE_TITLE}
        </button>
      )}
    </>
  );
  const openLetter = letters?.find((letter) => letter.letterId === openId);
  return (
    <PageSection title={MAIL_TITLE} aside={plate} className={PAGE_STACK}>
      <div className="grid items-start gap-2 lg:grid-cols-mail">
        <Panel title={LETTERS_TITLE} className="min-w-0">
          {pages === undefined ? (
            <Loading className="px-3 py-2">{loadingWords}</Loading>
          ) : (
            <>
              <Letters letters={pages.letters.filter(inTab[tab])} starters={tab === "needsYou" ? starters : []} tab={tab} openId={openId} open={open} />
              <LettersFoot pages={pages} />
            </>
          )}
        </Panel>
        {reading === "writing" ? (
          <WriteToLeague leagues={writableLeagues} picked={leagueId} cut={leaguesCut} draft={draft} setDraft={setDraft} writeToLeague={mail.writeToLeague} />
        ) : openLetter ? (
          <OpenLetter letter={openLetter} inLeague={inLeague} mail={mail} />
        ) : (
          <div className="bg-panel">
            <PanelNote>{noLetterOpenWords}</PanelNote>
          </div>
        )}
      </div>
    </PageSection>
  );
}

/** A deadline letter's countdown to the deadline it `locks` at (S16.4), gone once it passes. */
function Countdown({ locks }: { locks: number }) {
  const now = useNowEachMinute();
  return locks > now ? <p className="text-derived">{deadlineInWords(locks - now)}</p> : null;
}

/** The open letter: its kind, who it's from and when on the plate, then its subject over its text,
 *  a deadline letter's countdown between them, and last its one link, where the reader can open it
 *  (S16.2), or the ask to be commissioner (`AskToRun`), or the vote on one (`AskVote`). On a phone
 *  the sender gives way, cut short, so the kind and the whole date stay on the plate (#4532). */
function OpenLetter({ letter, inLeague, mail }: { letter: LetterSummary; inLeague: (leagueId: Id<"leagues">) => boolean; mail: MailSeam }) {
  const link = letter.link === null ? null : letterLinkTarget(letter.link, inLeague);
  const from = (
    <span className="flex min-w-0 items-baseline gap-1.5">
      <span className="truncate">{fromWords(letter.sender)}</span> {letter.sender.by === "team" && <span className="min-w-0"><ManagerName name={letter.sender.manager} /></span>}
    </span>
  );
  const title = letter.kind === null ? from : (
    <span className="flex min-w-0 items-center gap-2">
      <span className="shrink-0"><KindChip>{letterKindWords[letter.kind]}</KindChip></span>
      {from}
    </span>);
  const when = <time dateTime={new Date(letter.at).toISOString()} className="shrink-0 whitespace-nowrap">{letterWhen(letter.at)}</time>;
  return (
    <Panel title={title} aside={when} className="min-w-0">
      <article className="flex flex-col gap-3 p-3">
        <h3 className="text-heading font-bold text-fact">{letter.subject}</h3>
        {letter.locks !== null && <Countdown locks={letter.locks} />}
        {letter.link !== null && "offer" in letter.link ? (
          <OfferLetter letterId={letter.letterId} body={letter.body} useOffer={mail.useOffer} />
        ) : (
          <LetterText body={letter.body} />
        )}
        {link !== null && (
          <Link {...link.target} className="secondary-action self-start">
            {link.words} {foldedGlyph}
          </Link>
        )}
        {letter.askToRun !== null && <AskToRun {...letter.askToRun} ask={mail.askToBeCommissioner} />}
        {letter.askVote !== null && <AskVote {...letter.askVote} vote={mail.voteOnAsk} />}
      </article>
    </Panel>
  );
}
