import type { Id } from "../../convex/_generated/dataModel";
import { closesWords, offerClosesWords, reviewRuleWords, reviewWords, youGetWords, youGiveWords } from "../shared/trade/words";
import { countdownWords } from "../shared/when/words";
import { useNowEachMinute } from "../shared/useMinute";
import { Fact, noTimeYet, OfferNote, OfferSide } from "../ui/OfferParts";
import type { MailSeam } from "./seam";

/** A letter's own text, its lines kept. */
export const LetterText = ({ body }: { body: string }) => <p className="whitespace-pre-line wrap-anywhere">{body}</p>;

/** A trade offer letter's text (docs/design/approved/mail, The open letter; #2970): while the offer
 *  is open, laid out as Trades lays it out, You get and You give, each name opening his card, the one-line note, when it closes
 *  with its countdown, and how it is reviewed, that row only when the league reviews trades; once it
 *  is answered, closed or in review, or while it loads, the letter's own `body`. */
export function OfferLetter({ letterId, body, useOffer }: { letterId: Id<"letters">; body: string; useOffer: MailSeam["useOffer"] }) {
  const offer = useOffer(letterId);
  const now = useNowEachMinute();
  if (offer === undefined || offer === null) return <LetterText body={body} />;
  const closes = offerClosesWords(offer.closes);
  const closesAt = offer.closes === null ? null : "draftStartsAt" in offer.closes ? offer.closes.draftStartsAt : offer.closes.at;
  return (
    <div className="-mx-3">
      <OfferSide label={youGetWords} players={offer.youGet} pick={offer.pickYouGet} leagueId={offer.leagueId} />
      <OfferSide label={youGiveWords} players={offer.youGive} pick={offer.pickYouGive} leagueId={offer.leagueId} />
      {offer.note !== null && <OfferNote note={offer.note} />}
      <dl className="grid grid-cols-facts">
        <Fact label={closesWords}>
          {closes === null ? noTimeYet : closes.panel}
          {closesAt !== null && closesAt > now && <span className="text-derived"> {countdownWords(closesAt - now)}</span>}
        </Fact>
        {offer.reviewer !== null && <Fact label={reviewWords}>{reviewRuleWords(offer.reviewer, offer.toYou)}</Fact>}
      </dl>
    </div>
  );
}
