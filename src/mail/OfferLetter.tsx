import type { Id } from "../../convex/_generated/dataModel";
import { countdownWords } from "../shared/when/words";
import { useNowEachMinute } from "../shared/useMinute";
import { Fact, noTimeYet, OfferSide } from "../trades/OfferParts";
import { closesOf, tradeSidesOf } from "../trades/offerSides";
import { closesWords, noteWords, reviewRuleWords, reviewWords, youGetWords, youGiveWords } from "../trades/words";
import type { MailSeam } from "./seam";

/** A letter's own text, its lines kept. */
export const LetterText = ({ body }: { body: string }) => <p className="whitespace-pre-line wrap-anywhere">{body}</p>;

/** A trade offer letter's text (docs/design/approved/mail, The open letter; #2970): while the offer
 *  is open, laid out as Trades lays it out, You get and You give, the one-line note, when it closes
 *  with its countdown, and how it is reviewed, that row only when the league reviews trades; once it
 *  is answered, closed or in review, or while it loads, the letter's own `body`. */
export function OfferLetter({ letterId, body, useOffer }: { letterId: Id<"letters">; body: string; useOffer: MailSeam["useOffer"] }) {
  const offer = useOffer(letterId);
  const now = useNowEachMinute();
  if (offer === undefined || offer === null) return <LetterText body={body} />;
  const sides = tradeSidesOf(offer, offer.myTeamId);
  const closes = closesOf({ reviewEndsAt: null, closes: offer.closes });
  const closesAt = offer.closes?.at ?? null;
  return (
    <div>
      <OfferSide label={youGetWords} players={sides.youGet} pick={sides.pickYouGet} />
      <OfferSide label={youGiveWords} players={sides.youGive} pick={sides.pickYouGive} />
      {offer.note !== null && <p className="border-b border-panel-rule px-3 py-2 italic">{noteWords(offer.note)}</p>}
      <dl className="grid grid-cols-facts">
        <Fact label={closesWords}>
          {closes === null ? noTimeYet : closes.panel}
          {closesAt !== null && closesAt > now && <span className="text-derived"> {countdownWords(closesAt - now)}</span>}
        </Fact>
        {offer.reviewer !== null && <Fact label={reviewWords}>{reviewRuleWords(offer.reviewer, offer.toTeamId === offer.myTeamId)}</Fact>}
      </dl>
    </div>
  );
}
