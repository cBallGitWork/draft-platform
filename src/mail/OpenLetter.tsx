import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { LetterSummary } from "../../convex/mail/mail";
import { Panel } from "../ui/Panel";
import { KindChip } from "../ui/KindChip";
import { ManagerName } from "../ui/ManagerName";
import { AskToRun } from "../ui/AskToRun";
import { foldedGlyph } from "../shared/controls/words";
import { useNowEachMinute } from "../shared/useMinute";
import type { MailSeam } from "./seam";
import { letterLinkTarget } from "./letterLinks";
import { LetterText, OfferLetter } from "./OfferLetter";
import { AskVote } from "./AskVote";
import { deadlineInWords, fromWords, letterKindWords, letterWhen } from "./words";

/** A deadline letter's countdown to the deadline it `locks` at (S16.4), gone once it passes. */
function Countdown({ locks }: { locks: number }) {
  const now = useNowEachMinute();
  return locks > now ? <p className="text-derived">{deadlineInWords(locks - now)}</p> : null;
}

/** The open letter: its kind, who it's from and when on the plate, then its subject over its text,
 *  a deadline letter's countdown between them, and last its one link, where the reader can open it
 *  (S16.2), or the ask to be commissioner (`AskToRun`), or the vote on one (`AskVote`). On a phone
 *  the sender gives way, cut short, so the kind and the whole date stay on the plate (#4532). */
export function OpenLetter({ letter, inLeague, mail }: { letter: LetterSummary; inLeague: (leagueId: Id<"leagues">) => boolean; mail: MailSeam }) {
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
