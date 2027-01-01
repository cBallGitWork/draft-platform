import { useState, type ReactNode } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { cellClassOf, ColumnHeads, type ColumnWords } from "../ui/ColumnHeads";
import { Panel, PanelNote } from "../ui/Panel";
import { TradedSide } from "../ui/TradedPlayer";
import { tradeSidesOf } from "./offerSides";
import type { ClosedOffer, FinishedTrades as Finished } from "./seam";
import {
  betweenWords,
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
  teamGotWords,
  thisSeasonWords,
  youWords,
} from "./words";

// Trades' Closed offers panel (#383; docs/design/approved/trades): the manager's offers that ended
// this season without going through, newest first, with why and when; Older shows the rest. Its
// Finished trades panel (`S08.43`) lists every team's that went through in a table like it, his own
// named You and lit (`S08.56`).

const CELL = cellClassOf(true);
/** How many show before Older: Claude's call, the picture drawing three. */
export const CLOSED_FIRST = 5;

/** A trade as its row shows it: who it is between, each side, then words; `yours` lights it. */
type PastRow = { key: string; name: string; sides: readonly [ReactNode, ReactNode]; cells: readonly string[]; yours?: boolean };

/** A panel of trades this season, newest first: a row each, as `rowOf` reads it; Older shows those
 *  past the first few, then says so when the read left older ones out (`more`). */
function PastTrades<Trade, Column extends string>({
  title,
  tableLabel,
  columns,
  unseen,
  none,
  trades,
  more,
  rowOf,
}: {
  title: string;
  tableLabel: string;
  columns: Readonly<Record<Column, ColumnWords>>;
  unseen?: readonly Column[];
  none: string;
  trades: readonly Trade[];
  more: boolean;
  rowOf: (trade: Trade) => PastRow;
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
            <ColumnHeads columns={columns} classOf={() => CELL} unseen={unseen} />
            <tbody>
              {shown.map(rowOf).map(({ key, name, sides, cells, yours = false }) => (
                <tr key={key} aria-current={yours || undefined} className="h-row border-t border-panel-rule aria-current:bg-row-lit aria-current:shadow-current-edge">
                  <th scope="row" className={`${CELL} font-semibold`}>
                    {name}
                  </th>
                  {[...sides, ...cells].map((cell, index) => (
                    <td key={index} className={CELL}>
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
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
      rowOf={(offer) => {
        const { otherTeamName, youGet, youGive, pickYouGet, pickYouGive } = tradeSidesOf(offer, myTeamId);
        return {
          key: offer.closedId,
          name: otherTeamName,
          sides: [<TradedSide players={youGet} pick={pickYouGet} leagueId={leagueId} />, <TradedSide players={youGive} pick={pickYouGive} leagueId={leagueId} />],
          cells: [closedWhyWords(offer, myTeamId), dateWords(offer.closedAt)],
        };
      }}
    />
  );
}

/** Every team's trades that went through this season, newest first (`S08.43`, `S08.56`): each side
 *  by who it got, the reader's own named You, first and lit. `myTeamId` is null for a commissioner
 *  with no team. */
export function FinishedTrades({ finished: { rows, more }, leagueId, myTeamId }: { leagueId: Id<"leagues">; finished: Finished; myTeamId: Id<"teams"> | null }) {
  return (
    <PastTrades
      title={FINISHED_TITLE}
      tableLabel={finishedTableLabel}
      columns={finishedColumns}
      unseen={["second"]}
      none={noFinishedWords}
      trades={rows}
      more={more}
      rowOf={(trade) => {
        const to = { teamId: trade.toTeamId, name: trade.toTeamName, players: trade.gives, pick: trade.picks?.gives ?? null };
        const from = { teamId: trade.fromTeamId, name: trade.fromTeamName, players: trade.gets, pick: trade.picks?.gets ?? null };
        const [first, second] = (to.teamId === myTeamId ? [to, from] : [from, to]).map((team) => (team.teamId === myTeamId ? { ...team, name: youWords } : team));
        const got = ({ name, players, pick }: typeof to) => (
          <span className="inline-flex items-center gap-2">
            <span className="text-soft">{teamGotWords(name)}</span>
            <TradedSide players={players} pick={pick} leagueId={leagueId} />
          </span>
        );
        return {
          key: trade.eventId,
          name: betweenWords(first!.name, second!.name),
          sides: [got(first!), got(second!)],
          cells: [dateWords(trade.at)],
          yours: first!.teamId === myTeamId,
        };
      }}
    />
  );
}
