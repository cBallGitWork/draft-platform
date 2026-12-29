import { Fragment, type ReactNode } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { TERM_ENTRIES } from "../guide/paths";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { reviewClosesWords } from "../shared/trade/words";
import { GuideTerm } from "../ui/GuideTerm";
import { noTimeYet } from "../ui/OfferParts";
import { TradedSide } from "../ui/TradedPlayer";
import { closesOf, OFFER_GROUPS, type OfferSides } from "./offerSides";
import type { ScreenOffer, TradeToReview } from "./seam";
import {
  betweenWords,
  groupWords,
  inReviewGroupWords,
  offersColumns,
  offersTableLabel,
  reviewerWords,
  teamGetsWords,
  toReviewWords,
  youWords,
} from "./words";

// The Offers tab's table (#383; docs/design/approved/trades): the trades the manager checks first
// (Craig, 10 Nov 2026), then his offers in Your reply, Sent and With the commissioner (or With the
// league, under a league vote). Split from
// OffersPage.tsx.

type Column = keyof typeof offersColumns;
const COLUMNS = Object.keys(offersColumns) as Column[];
const CELL = cellClassOf(true);
export type Row = { offer: ScreenOffer; sides: OfferSides };
type Select = (offerId: Id<"tradeOffers">) => void;

export function OffersTable({
  leagueId,
  reviews,
  rows,
  selected,
  select,
}: {
  leagueId: Id<"leagues">;
  reviews: readonly TradeToReview[];
  rows: readonly Row[];
  selected: Id<"tradeOffers"> | null;
  select: Select;
}) {
  return (
    <div className="overflow-x-auto">
      <table aria-label={offersTableLabel} className="w-full border-collapse">
        <ColumnHeads
          columns={offersColumns}
          shown={COLUMNS}
          classOf={() => CELL}
        />
        <tbody>
          {reviews.length > 0 && (
            <>
              <GroupHead>{toReviewWords}</GroupHead>
              {reviews.map((trade) => (
                <ReviewRow
                  key={trade.offerId}
                  leagueId={leagueId}
                  trade={trade}
                  selected={trade.offerId === selected}
                  select={select}
                />
              ))}
            </>
          )}
          {OFFER_GROUPS.map((group) => {
            const inGroup = rows.filter((row) => row.sides.group === group);
            if (inGroup.length === 0) return null;
            return (
              <Fragment key={group}>
                <GroupHead>
                  {group === "inReview" ? (
                    <GuideTerm entry={TERM_ENTRIES.tradeReview} className="text-inherit">
                      {inReviewGroupWords(inGroup[0].offer.reviewer)}
                    </GuideTerm>
                  ) : (
                    groupWords[group]
                  )}
                </GroupHead>
                {inGroup.map((row) => (
                  <OfferRow
                    key={row.offer.offerId}
                    leagueId={leagueId}
                    row={row}
                    selected={row.offer.offerId === selected}
                    select={select}
                  />
                ))}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

function GroupHead({ children }: { children: ReactNode }) {
  return (
    <tr className="border-t border-panel-rule bg-row-lit">
      <th
        scope="colgroup"
        colSpan={COLUMNS.length}
        className={`${CELL} h-row font-bold`}
      >
        {children}
      </th>
    </tr>
  );
}

/** A row: its first cell names what it is with and selects it; the selected one is edged. */
function OffersRow({
  offerId,
  name,
  selected,
  select,
  children,
}: {
  offerId: Id<"tradeOffers">;
  name: string;
  selected: boolean;
  select: Select;
  children: ReactNode;
}) {
  return (
    <tr
      className={`h-row border-t border-panel-rule${selected ? " bg-row-picked shadow-current-edge" : ""}`}
    >
      <th scope="row" className={CELL}>
        <button
          type="button"
          aria-current={selected ? "true" : undefined}
          onClick={() => select(offerId)}
          className="min-h-tap min-w-tap font-semibold text-align-inherit lg:min-h-0 lg:min-w-0"
        >
          {name}
        </button>
      </th>
      {children}
    </tr>
  );
}

/** A trade the manager reviews: the two teams, each side read as what that team gets, waiting on
 *  him until the review ends. */
function ReviewRow({
  leagueId,
  trade,
  selected,
  select,
}: {
  leagueId: Id<"leagues">;
  trade: TradeToReview;
  selected: boolean;
  select: Select;
}) {
  return (
    <OffersRow
      offerId={trade.offerId}
      name={betweenWords(trade.fromTeamName, trade.toTeamName)}
      selected={selected}
      select={select}
    >
      <td className={CELL}>
        <span className="inline-flex items-center gap-2">
          <span className="text-soft">{teamGetsWords(trade.fromTeamName)}</span>
          <TradedSide players={trade.gets} pick={trade.picks?.gets ?? null} leagueId={leagueId} />
        </span>
      </td>
      <td className={CELL}>
        <span className="inline-flex items-center gap-2">
          <span className="text-soft">{teamGetsWords(trade.toTeamName)}</span>
          <TradedSide players={trade.gives} pick={trade.picks?.gives ?? null} leagueId={leagueId} />
        </span>
      </td>
      <td className={CELL}>{youWords}</td>
      <td className={`${CELL} text-derived`}>
        {reviewClosesWords(trade.reviewEndsAt, trade.draft).row}
      </td>
    </OffersRow>
  );
}

function OfferRow({
  leagueId,
  row: { offer, sides },
  selected,
  select,
}: {
  leagueId: Id<"leagues">;
  row: Row;
  selected: boolean;
  select: Select;
}) {
  const waitingOn =
    sides.group === "toYou"
      ? youWords
      : sides.group === "fromYou"
        ? sides.otherTeamName
        : offer.reviewer === null
          ? null
          : reviewerWords[offer.reviewer];
  const closes = closesOf(offer);
  return (
    <OffersRow
      offerId={offer.offerId}
      name={sides.otherTeamName}
      selected={selected}
      select={select}
    >
      <td className={CELL}>
        <TradedSide players={sides.youGet} pick={sides.pickYouGet} leagueId={leagueId} />
      </td>
      <td className={CELL}>
        <TradedSide players={sides.youGive} pick={sides.pickYouGive} leagueId={leagueId} />
      </td>
      <td className={CELL}>{waitingOn}</td>
      <td className={`${CELL} text-derived`}>
        {closes === null ? noTimeYet : closes.row}
      </td>
    </OffersRow>
  );
}
