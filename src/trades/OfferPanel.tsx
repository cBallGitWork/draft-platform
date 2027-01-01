import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import { useChange } from "../shared/useChange";
import { Confirm } from "../ui/Confirm";
import { Notice, Panel, PANEL_BODY, Problem } from "../ui/Panel";
import { Fact, noTimeYet, OfferNote } from "../ui/OfferParts";
import { FiguredSide } from "./FiguredSide";
import { closesOf, type OfferSides } from "./offerSides";
import { counterLink } from "./paths";
import type { ScreenOffer, TradeChanges, TradesSeam } from "./seam";
import {
  acceptNoWords,
  acceptQuestion,
  acceptWords,
  acceptYesWords,
  afterItWords,
  closesWords,
  counterWords,
  offerToYouTitle,
  rejectNoWords,
  rejectQuestion,
  rejectWords,
  rejectYesWords,
  reviewEndsWords,
  reviewerWords,
  reviewRuleWords,
  reviewWords,
  squadAfterWords,
  tradeWithTitle,
  waitingOnWords,
  warningWords,
  whenWords,
  withdrawWords,
  youGetWords,
  youGiveWords,
  yourOfferToTitle,
  yourSquadWords,
} from "./words";

const TITLES = {
  toYou: offerToYouTitle,
  fromYou: yourOfferToTitle,
  inReview: tradeWithTitle,
} as const;

/** One side's names for Accept's question (`S08.42`): its players, or its pick. */
const sideNames = (players: OfferSides["youGet"], pick: string | null) =>
  pick === null ? players.map(({ name }) => name) : [pick];

/** The selected offer's panel (docs/design/approved/trades): both sides with each man's figures
 *  (`S08.53`), the note, the manager's
 *  squad after it, how it is reviewed and when it closes, with what he can do: Accept and Reject
 *  an offer to him, each behind a confirm (`S08.42`), and Counter it, Withdraw his own until it is accepted, nothing once it is in review. */
export function OfferPanel({
  leagueId,
  offer,
  sides,
  squadCount,
  squadMaximum,
  open,
  changes,
  myTeamId,
  useSquadFigures,
}: {
  leagueId: Id<"leagues">;
  offer: ScreenOffer;
  sides: OfferSides;
  squadCount: number;
  squadMaximum: number | null;
  /** Trades are open: an offer can be accepted or countered. */
  open: boolean;
  changes: TradeChanges;
  myTeamId: Id<"teams">;
  useSquadFigures: TradesSeam["useSquadFigures"];
}) {
  const { busy, problem, run } = useChange();
  const [question, ask] = useState<"accept" | "reject" | null>(null);
  // Accepted into review, the offer keeps its id and so this panel: the question goes once it isn't to him.
  const asking = sides.group === "toYou" ? question : null;
  const after = squadCount - sides.youGive.length + sides.youGet.length;
  const closes = closesOf(offer);
  // Its two squads' figures (S08.53), read only for this offer, and for neither in a pick for a pick.
  const playerTrade = sides.pickYouGet === null;
  const myFigures = useSquadFigures(leagueId, playerTrade ? myTeamId : null);
  const theirFigures = useSquadFigures(leagueId, playerTrade ? sides.otherTeamId : null);
  return (
    <Panel
      title={TITLES[sides.group](sides.otherTeamName)}
      aside={<span className="text-soft">{whenWords(offer.madeAt)}</span>}
    >
      <FiguredSide
        label={youGetWords}
        players={sides.youGet}
        leagueId={leagueId}
        pick={sides.pickYouGet}
        figures={theirFigures}
      />
      <FiguredSide
        label={youGiveWords}
        players={sides.youGive}
        leagueId={leagueId}
        pick={sides.pickYouGive}
        figures={myFigures}
      />
      {offer.note !== null && <OfferNote note={offer.note} />}
      <dl className="grid grid-cols-facts">
        {sides.group !== "fromYou" && (
          <Fact label={yourSquadWords}>
            {squadAfterWords(after, squadMaximum)}
          </Fact>
        )}
        {sides.group === "fromYou" && (
          <Fact label={waitingOnWords}>{sides.otherTeamName}</Fact>
        )}
        {sides.group === "inReview" ? (
          <>
            <Fact label={reviewWords}>
              {offer.reviewer === null ? null : reviewerWords[offer.reviewer]}
            </Fact>
            <Fact label={reviewEndsWords} derived>
              {closes === null ? noTimeYet : closes.panel}
            </Fact>
          </>
        ) : (
          <>
            <Fact label={reviewWords}>
              {reviewRuleWords(offer.reviewer, sides.group === "toYou")}
            </Fact>
            <Fact label={closesWords} derived>
              {closes === null ? noTimeYet : closes.panel}
            </Fact>
          </>
        )}
      </dl>
      {offer.warnings.map((warning) => (
        <Notice key={warningWords(warning)}>
          {afterItWords(warningWords(warning))}
        </Notice>
      ))}
      <div className={PANEL_BODY}>
        <Problem problem={problem} />
        {sides.group === "toYou" && asking === null && (
          <span className="flex flex-wrap gap-2">
            {open && (
              <button
                type="button"
                disabled={busy}
                onClick={() => ask("accept")}
                className="action"
              >
                {acceptWords}
              </button>
            )}
            {open && (
              <Link
                {...counterLink(offer.offerId)}
                className="secondary-action"
              >
                {counterWords}
              </Link>
            )}
            <button
              type="button"
              disabled={busy}
              onClick={() => ask("reject")}
              className="danger-action"
            >
              {rejectWords}
            </button>
          </span>
        )}
        {asking === "accept" && (
          <Confirm
            question={acceptQuestion(
              sides.otherTeamName,
              sideNames(sides.youGet, sides.pickYouGet),
              sideNames(sides.youGive, sides.pickYouGive),
            )}
            yes={acceptYesWords}
            no={acceptNoWords}
            busy={busy}
            plain
            onYes={() =>
              void run(() => changes.accept(leagueId, offer.offerId))
            }
            onNo={() => ask(null)}
          />
        )}
        {asking === "reject" && (
          <Confirm
            question={rejectQuestion(sides.otherTeamName)}
            yes={rejectYesWords}
            no={rejectNoWords}
            busy={busy}
            onYes={() =>
              void run(() => changes.reject(leagueId, offer.offerId))
            }
            onNo={() => ask(null)}
          />
        )}
        {sides.group === "fromYou" && (
          <span>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(() => changes.withdraw(leagueId, offer.offerId))
              }
              className="secondary-action"
            >
              {withdrawWords}
            </button>
          </span>
        )}
      </div>
    </Panel>
  );
}
