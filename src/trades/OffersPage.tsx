import { useNavigate } from "@tanstack/react-router";
import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { TRADES_PATH } from "../frame/menu";
import { useRevealOnPhone } from "../shared/useRevealOnPhone";
import { NoTeam } from "../ui/NoTeam";
import { Loading, Notice, PAGE_STACK, PageSection, Panel, PanelNote } from "../ui/Panel";
import { ClosedOffers, FinishedTrades } from "./ClosedOffers";
import { shutTo } from "../../convex/trades/tradeShutWords";
import { OfferPanel } from "./OfferPanel";
import { OFFER_GROUPS, sidesOf } from "./offerSides";
import { myTeamOf } from "./offerStart";
import { OffersTable } from "./OffersTable";
import { heldInList, offerLink, wasSentHere } from "./paths";
import { ReviewPanel } from "./ReviewPanel";
import type {
  FinishedTrades as Finished,
  TradeChanges,
  TradesSeam,
  TradesView,
  TradeToReview,
} from "./seam";
import {
  noOffersWords,
  offerClosedWords,
  OFFERS_TITLE,
  shutNoticeWords,
  TRADES_TITLE,
  tradesLoadingWords,
} from "./words";

/** Trades' Offers tab (#383; docs/design/approved/trades): the trades the manager reviews To
 *  review at the top (Craig, 10 Nov 2026), then his offers grouped To you, From you and In review,
 *  and the selected one's panel on the right. `asked` opens with that one selected, as a Mail
 *  letter's link names it. A commissioner with no team sees the trades he reviews and every team's
 *  finished ones, as the letter about one links here (`S08.56`). */
export function OffersPage({
  league,
  seam,
  asked,
}: {
  league: LeagueSummary;
  seam: TradesSeam;
  asked?: Id<"tradeOffers">;
}) {
  const Page = league.teamName === null ? ReviewsOnly : Offers;
  return <Page leagueId={league.leagueId} seam={seam} asked={asked} />;
}

type PageProps = {
  leagueId: Id<"leagues">;
  seam: TradesSeam;
  asked?: Id<"tradeOffers">;
};

function Offers({ leagueId, seam, asked }: PageProps) {
  const view = seam.useTrades(leagueId);
  const reviews = seam.useReviews(leagueId);
  const finished = seam.useFinishedTrades(leagueId);
  const changes = seam.useTradeChanges();
  if (view === undefined || reviews === undefined || finished === undefined) return <StillLoading />;
  return (
    <OffersBody
      leagueId={leagueId}
      view={view}
      reviews={reviews}
      finished={finished}
      changes={changes}
      asked={asked}
      useOfferClosed={seam.useOfferClosed}
      useSquadFigures={seam.useSquadFigures}
    />
  );
}

/** A commissioner with no team of his own: the trades he reviews and those that went through, if any. */
function ReviewsOnly({ leagueId, seam, asked }: PageProps) {
  const reviews = seam.useReviews(leagueId);
  const finished = seam.useFinishedTrades(leagueId);
  const changes = seam.useTradeChanges();
  if (reviews === undefined || finished === undefined) return <StillLoading />;
  if (reviews.length === 0 && finished.rows.length === 0) {
    return <NoTeam title={TRADES_TITLE} className="max-w-4xl" />;
  }
  return (
    <OffersBody
      leagueId={leagueId}
      view={null}
      reviews={reviews}
      finished={finished}
      changes={changes}
      asked={asked}
      useOfferClosed={seam.useOfferClosed}
      useSquadFigures={seam.useSquadFigures}
    />
  );
}

function StillLoading() {
  return (
    <PageSection title={TRADES_TITLE} className="max-w-4xl bg-panel">
      <Loading className="px-3 py-2">{tradesLoadingWords}</Loading>
    </PageSection>
  );
}

function OffersBody({
  leagueId,
  view,
  reviews,
  finished,
  changes,
  asked,
  useOfferClosed,
  useSquadFigures,
}: {
  leagueId: Id<"leagues">;
  /** The manager's own offers; null for a commissioner with no team. */
  view: TradesView | null;
  reviews: readonly TradeToReview[];
  finished: Finished;
  changes: TradeChanges;
  asked?: Id<"tradeOffers">;
  useOfferClosed: TradesSeam["useOfferClosed"];
  useSquadFigures: TradesSeam["useSquadFigures"];
}) {
  const listed = [...reviews.map((trade) => trade.offerId), ...(view?.offers.map((offer) => offer.offerId) ?? [])];
  const isOpen = (offerId: Id<"tradeOffers">) => listed.includes(offerId);
  // An offer sent here is spared the closed line only until the list has held it once (#4713).
  listed.forEach(heldInList);
  const [chosen, choose] = useState<Id<"tradeOffers"> | null>(asked ?? null);
  // An address naming an offer already closed (an old Mail letter's link) says so and opens no
  // other offer in its place until a row is picked (#4465); one that closes while selected moves on.
  // One just sent here is never called closed, though the list may not have it yet (#4515). One his
  // lists leave out is asked of the server, which still holds a trade in review he can't act on and
  // another league's offer left in the address after a switch, neither of them closed (#4634).
  const [closedAsk, markClosedAsk] = useState(false);
  // The page stays up as the address names another offer (Continue), so each newly named one is
  // selected; `followed` is the one last settled, null before the first.
  const [followed, follow] = useState<Id<"tradeOffers"> | undefined | null>(null);
  const unseen = asked !== undefined && followed !== asked && !isOpen(asked) && !wasSentHere(asked);
  const closedOnServer = useOfferClosed(leagueId, unseen ? asked : undefined);
  const settling = unseen && closedOnServer === undefined;
  // On a phone the picked one's panel is under every list, so it is scrolled to, as is one the
  // address names, on opening or from Continue (#4837); one open by default isn't.
  const [panel, reveal] = useRevealOnPhone<HTMLDivElement>();
  if (followed !== asked && !settling) {
    follow(asked);
    if (asked !== undefined) choose(asked);
    if (asked !== undefined && !(unseen && closedOnServer === true)) reveal();
    markClosedAsk(unseen && closedOnServer === true);
  }
  // A row picked here puts its offer in the address too, so Continue naming the offer the address
  // named before still changes it and selects that one again (#4304).
  const navigate = useNavigate();
  const pick = (offerId: Id<"tradeOffers">) => {
    choose(offerId);
    markClosedAsk(false);
    reveal();
    void navigate({ ...offerLink(offerId), replace: true, resetScroll: false });
  };
  if (settling) return <StillLoading />;
  const rows =
    view === null
      ? []
      : view.offers.map((offer) => ({
          offer,
          sides: sidesOf(offer, view.myTeamId),
        }));
  const ordered = OFFER_GROUPS.flatMap((group) =>
    rows.filter((row) => row.sides.group === group),
  );
  const chosenReview = reviews.find((trade) => trade.offerId === chosen);
  const chosenRow = ordered.find((row) => row.offer.offerId === chosen);
  // Nothing chosen, or the chosen one has gone: the first in the table, To review first.
  const review = closedAsk
    ? undefined
    : (chosenReview ?? (chosenRow === undefined ? reviews[0] : undefined));
  const selected =
    closedAsk || review !== undefined ? null : (chosenRow ?? ordered[0] ?? null);
  return (
    <PageSection title={TRADES_TITLE} tabCounts={{ [TRADES_PATH]: rows.length + reviews.length }} className={PAGE_STACK}>
      {view?.shut != null && <Notice>{shutNoticeWords(view.shut, myTeamOf(view).picks.length > 0)}</Notice>}
      {closedAsk && <Notice>{offerClosedWords}</Notice>}
      <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-news">
        <div className="flex flex-col gap-2">
          <Panel title={OFFERS_TITLE} titleShown={false}>
            {rows.length === 0 && reviews.length === 0 ? (
              <PanelNote>{noOffersWords}</PanelNote>
            ) : (
              <OffersTable
                leagueId={leagueId}
                reviews={reviews}
                rows={ordered}
                selected={review?.offerId ?? selected?.offer.offerId ?? null}
                select={pick}
              />
            )}
          </Panel>
          {view !== null && <ClosedOffers leagueId={leagueId} closed={view.closed} more={view.closedMore} myTeamId={view.myTeamId} />}
          <FinishedTrades leagueId={leagueId} finished={finished} myTeamId={view?.myTeamId ?? null} />
        </div>
        <div ref={panel} className="min-w-0">
          {review !== undefined && (
            <ReviewPanel
              key={review.offerId}
              leagueId={leagueId}
              trade={review}
              changes={changes}
              useSquadFigures={useSquadFigures}
            />
          )}
          {view !== null && selected !== null && (
            <OfferPanel
              key={selected.offer.offerId}
              leagueId={leagueId}
              offer={selected.offer}
              sides={selected.sides}
              squadCount={myTeamOf(view).players.length}
              squadMaximum={view.squadMaximum}
              open={!shutTo(view.shut, selected.offer.pickTerms !== null)}
              changes={changes}
              myTeamId={view.myTeamId}
              useSquadFigures={useSquadFigures}
            />
          )}
        </div>
      </div>
    </PageSection>
  );
}
