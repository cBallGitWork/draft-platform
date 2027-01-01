import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { reviewClosesWords } from "../shared/trade/words";
import { useChange } from "../shared/useChange";
import { Confirm } from "../ui/Confirm";
import { Panel, PANEL_BODY, Problem } from "../ui/Panel";
import { Fact, OfferNote } from "../ui/OfferParts";
import { FiguredSide } from "./FiguredSide";
import type { TradeChanges, TradesSeam, TradeToReview } from "./seam";
import {
  againstWords,
  blockNoWords,
  blockQuestion,
  blockWords,
  blockYesWords,
  leagueChecksWords,
  reviewEndsWords,
  reviewWords,
  takeBackWords,
  teamGetsWords,
  tradeBetweenTitle,
  votedAgainstWords,
  yourReviewWords,
} from "./words";

/** The selected trade the manager reviews (#383; Craig, 10 Nov 2026): both sides with each man's
 *  figures (`S08.53`), the note, the
 *  review's end and what he may do. Under a veto, Block behind a confirm; under a vote, Against, or
 *  once he has voted, his own vote and Take back until the review ends. */
export function ReviewPanel({
  leagueId,
  trade,
  changes,
  useSquadFigures,
}: {
  leagueId: Id<"leagues">;
  trade: TradeToReview;
  changes: TradeChanges;
  useSquadFigures: TradesSeam["useSquadFigures"];
}) {
  const { busy, problem, run } = useChange();
  const [blocking, setBlocking] = useState(false);
  const { fromTeamName: from, toTeamName: to } = trade;
  // Each side's men come from the other team's squad (S08.53); a pick for a pick reads neither.
  const playerTrade = trade.picks === null;
  const fromFigures = useSquadFigures(leagueId, playerTrade ? trade.fromTeamId : null);
  const toFigures = useSquadFigures(leagueId, playerTrade ? trade.toTeamId : null);
  return (
    <Panel title={tradeBetweenTitle(from, to)}>
      <FiguredSide
        label={teamGetsWords(from)}
        players={trade.gets}
        leagueId={leagueId}
        pick={trade.picks?.gets ?? null}
        figures={toFigures}
      />
      <FiguredSide
        label={teamGetsWords(to)}
        players={trade.gives}
        leagueId={leagueId}
        pick={trade.picks?.gives ?? null}
        figures={fromFigures}
      />
      {trade.note !== null && <OfferNote note={trade.note} />}
      <dl className="grid grid-cols-facts">
        <Fact label={reviewWords}>{yourReviewWords[trade.yours]}</Fact>
        <Fact label={reviewEndsWords} derived>
          {reviewClosesWords(trade.reviewEndsAt, trade.draft).panel}
        </Fact>
      </dl>
      <div className={PANEL_BODY}>
        <Problem problem={problem} />
        {trade.yours === "block" &&
          (blocking ? (
            <Confirm
              question={blockQuestion(from, to)}
              yes={blockYesWords}
              no={blockNoWords}
              busy={busy}
              onYes={() =>
                void run(() => changes.block(leagueId, trade.offerId))
              }
              onNo={() => setBlocking(false)}
            />
          ) : (
            <span>
              <button
                type="button"
                onClick={() => setBlocking(true)}
                className="danger-action"
              >
                {blockWords}
              </button>{" "}
              <span className="text-soft">{leagueChecksWords}</span>
            </span>
          ))}
        {trade.yours === "against" && (
          <span>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(() => changes.against(leagueId, trade.offerId))
              }
              className="action"
            >
              {againstWords}
            </button>
          </span>
        )}
        {trade.yours === "takeBack" && (
          <span className="flex flex-wrap items-center gap-3">
            <span className="font-semibold">{votedAgainstWords}</span>
            <button
              type="button"
              disabled={busy}
              onClick={() =>
                void run(() => changes.takeBack(leagueId, trade.offerId))
              }
              className="secondary-action"
            >
              {takeBackWords}
            </button>
          </span>
        )}
      </div>
    </Panel>
  );
}
