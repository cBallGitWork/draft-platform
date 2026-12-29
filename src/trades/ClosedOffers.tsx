import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { cellClassOf, ColumnHeads, type ColumnWords } from "../ui/ColumnHeads";
import { Panel, PanelNote } from "../ui/Panel";
import { TradedSide } from "../ui/TradedPlayer";
import { tradeSidesOf } from "./offerSides";
import type { ClosedOffer, FinishedTrade } from "./seam";
import {
  CLOSED_TITLE,
  closedColumns,
  closedTableLabel,
  closedWhyWords,
  dateWords,
  FINISHED_TITLE,
  finishedColumns,
  finishedTableLabel,
  noClosedWords,
  noFinishedWords,
  olderLeftOutWords,
  olderWords,
  thisSeasonWords,
} from "./words";

// Trades' Closed offers panel (#383; docs/design/approved/trades): the manager's offers that ended
// this season without going through, newest first, with why and when; Older shows the rest. Its
// Finished trades panel (`S08.43`) lists those that went through in the same table.

const CELL = cellClassOf(true);
/** How many show before Older: Claude's call, the picture drawing three. */
export const CLOSED_FIRST = 5;

/** Whether the manager's own team is the one that closed it: a rejection or a counter is the other
 *  team's answer, a withdrawal the offering team's. */
const youActed = (offer: ClosedOffer, myTeamId: Id<"teams">) =>
  offer.why === "withdrawn" ? offer.fromTeamId === myTeamId : offer.toTeamId === myTeamId;

type PastTrade = Pick<ClosedOffer, "fromTeamId" | "fromTeamName" | "toTeamId" | "toTeamName" | "gives" | "gets" | "picks">;

/** A panel of trades this season, newest first, from the manager's side: who with, what he got
 *  and gave, then `cellsOf`'s cells; Older shows those past the first few, then says so when the
 *  read left older ones out (`more`). */
function PastTrades<Trade extends PastTrade>({
  title,
  tableLabel,
  columns,
  none,
  trades,
  more,
  keyOf,
  cellsOf,
  leagueId,
  myTeamId,
}: {
  title: string;
  tableLabel: string;
  columns: Readonly<Record<string, ColumnWords>>;
  none: string;
  trades: readonly Trade[];
  more: boolean;
  keyOf: (trade: Trade) => string;
  cellsOf: (trade: Trade) => readonly string[];
  leagueId: Id<"leagues">;
  myTeamId: Id<"teams">;
}) {
  const [older, showOlder] = useState(false);
  const shown = older ? trades : trades.slice(0, CLOSED_FIRST);
  return (
    <Panel title={title} aside={<span className="text-soft">{thisSeasonWords}</span>}>
      {trades.length === 0 ? (
        <PanelNote>{none}</PanelNote>
      ) : (
        <div className="overflow-x-auto">
          <table aria-label={tableLabel} className="w-full border-collapse">
            <ColumnHeads columns={columns} classOf={() => CELL} />
            <tbody>
              {shown.map((trade) => {
                const sides = tradeSidesOf(trade, myTeamId);
                return (
                  <tr key={keyOf(trade)} className="h-row border-t border-panel-rule">
                    <th scope="row" className={`${CELL} font-semibold`}>
                      {sides.otherTeamName}
                    </th>
                    <td className={CELL}>
                      <TradedSide players={sides.youGet} pick={sides.pickYouGet} leagueId={leagueId} />
                    </td>
                    <td className={CELL}>
                      <TradedSide players={sides.youGive} pick={sides.pickYouGive} leagueId={leagueId} />
                    </td>
                    {cellsOf(trade).map((cell, index) => (
                      <td key={index} className={CELL}>
                        {cell}
                      </td>
                    ))}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
      {!older && trades.length > CLOSED_FIRST && (
        <button
          type="button"
          onClick={() => showOlder(true)}
          className="min-h-tap px-3 py-2 text-align-inherit lg:min-h-0"
        >
          {olderWords}
        </button>
      )}
      {older && more && <PanelNote>{olderLeftOutWords}</PanelNote>}
    </Panel>
  );
}

export function ClosedOffers({
  closed,
  more,
  leagueId,
  myTeamId,
}: {
  leagueId: Id<"leagues">;
  closed: readonly ClosedOffer[];
  more: boolean;
  myTeamId: Id<"teams">;
}) {
  return (
    <PastTrades
      title={CLOSED_TITLE}
      tableLabel={closedTableLabel}
      columns={closedColumns}
      none={noClosedWords}
      trades={closed}
      more={more}
      keyOf={(offer) => offer.closedId}
      cellsOf={(offer) => [closedWhyWords(offer.why, youActed(offer, myTeamId)), dateWords(offer.closedAt)]}
      leagueId={leagueId}
      myTeamId={myTeamId}
    />
  );
}

/** The trades that went through this season, newest first (`S08.43`). */
export function FinishedTrades({
  finished,
  more,
  leagueId,
  myTeamId,
}: {
  leagueId: Id<"leagues">;
  finished: readonly FinishedTrade[];
  more: boolean;
  myTeamId: Id<"teams">;
}) {
  return (
    <PastTrades
      title={FINISHED_TITLE}
      tableLabel={finishedTableLabel}
      columns={finishedColumns}
      none={noFinishedWords}
      trades={finished}
      more={more}
      keyOf={(trade) => trade.eventId}
      cellsOf={(trade) => [dateWords(trade.at)]}
      leagueId={leagueId}
      myTeamId={myTeamId}
    />
  );
}
