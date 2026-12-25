import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import { cardOpensAt } from "../../../convex/playerCard/cardPoints";
import type { Change } from "../../shared/refusal";
import { Loading, Panel, PanelNote, Problem, Status } from "../../ui/Panel";
import { DESK_ACTION } from "../../draft/deskAction";
import { playerCardPath } from "../../playerCard/paths";
import { closeGlyph } from "../../shared/controls/words";
import { useChange } from "../../shared/useChange";
import { useMinute } from "../../shared/useMinute";
import { ClubTag } from "../../ui/ClubName";
import { PositionChip } from "../../ui/PositionChip";
import { HeldBy } from "../HeldBy";
import type { QueueFromShortlist, ShortlistedPlayer, ShortlistSeam } from "./seam";
import {
  addToQueueNamedLabel,
  addToQueueWords,
  addShortlistToQueueWords,
  queuedWords,
  emptyShortlistWords,
  goneWords,
  loadingShortlistWords,
  removeNamedLabel,
  SHORTLIST_TITLE,
  shortlistAddedWords,
  shortlistCountWords,
  shortlistListLabel,
} from "./words";

const ROW_BUTTON = "min-h-tap min-w-tap shrink-0 whitespace-nowrap hover:underline lg:min-h-row lg:min-w-row";

/** The manager's own shortlist (spec/19, The shortlist), on Scouting, a slim row each (the approved
 *  picture): his position's chip, his name, opening his card, his club and where he stands, orange
 *  while he is released and the row muted once another team has him; a button putting him at the bottom of the draft queue
 *  (spec/04; Craig, 5 Nov 2026, on #1100) until the draft is over (S04.32), with one more under them for the whole list (S04.26), and a cross taking him off. A player is added from his card.
 *  Nothing shows for someone in the league who runs no team, who has none. */
export function ShortlistPanel({ leagueId, ownTeamName, seam }: { leagueId: Id<"leagues">; ownTeamName: string | null; seam: ShortlistSeam & QueueFromShortlist }) {
  const players = seam.useShortlist(leagueId);
  const changes = seam.useShortlistChanges();
  const addToQueue = seam.useAddToQueue();
  const addShortlist = seam.useAddShortlistToQueue();
  // Not while it loads either, so the button never shows for a moment after the draft (S04.32).
  const draftNotOver = seam.useDraftNotOver(leagueId) === true;
  const change = useChange();
  const [done, setDone] = useState<string | null>(null);
  if (players === null) return null;
  /** Makes the change, saying `made` once it is. */
  const run = async (make: () => Change, made: string | null) => {
    setDone(null);
    if (await change.run(make)) setDone(made);
  };
  const addAll = async () => {
    setDone(null);
    await change.run(
      () => addShortlist(leagueId),
      ({ added, leftOut }) => setDone(shortlistAddedWords(added, leftOut)),
    );
  };
  const count = players === undefined || players.length === 0 ? undefined : <span className="text-soft">{shortlistCountWords(players.length)}</span>;
  return (
    <Panel title={SHORTLIST_TITLE} aside={count}>
      <Problem problem={change.problem} />
      {players === undefined ? (
        <Loading className="px-3 py-2">{loadingShortlistWords}</Loading>
      ) : players.length === 0 ? (
        <PanelNote>{emptyShortlistWords}</PanelNote>
      ) : (
        <ul aria-label={shortlistListLabel}>
          {players.map((player) => {
            const main = cardOpensAt(player.positions);
            const taken = player.ownerTeamName !== null && player.ownerTeamName !== ownTeamName;
            return (
              <li key={player.code} className={`flex min-h-tap items-center gap-2 border-t border-panel-rule pl-3 lg:min-h-row${taken ? " text-muted" : ""}`}>
                {main !== null && <PositionChip label={main} />}
                <span className="flex min-w-0 grow flex-wrap items-center gap-x-2 wrap-anywhere">
                  <Link to={playerCardPath(leagueId, player.code)} title={player.fullName} className="inline-flex min-h-tap min-w-tap items-center font-semibold lg:min-h-0 lg:min-w-0">
                    {player.name}
                  </Link>
                  <ClubTag club={player.club} className={taken ? "" : "text-soft"} />
                  <Standing player={player} />
                </span>
                {draftNotOver && (
                  <button type="button" disabled={change.busy} onClick={() => void run(() => addToQueue(leagueId, player.code), queuedWords(player.name))} className={ROW_BUTTON} aria-label={addToQueueNamedLabel(player.name)}>
                    {addToQueueWords}
                  </button>
                )}
                <button
                  type="button"
                  disabled={change.busy}
                  onClick={() => void run(() => changes.remove(leagueId, player.code), null)}
                  className={ROW_BUTTON}
                  aria-label={removeNamedLabel(player.name)}
                  title={removeNamedLabel(player.name)}
                >
                  <span aria-hidden="true">{closeGlyph}</span>
                </button>
              </li>
            );
          })}
        </ul>
      )}
      {players !== undefined && players.length > 0 && draftNotOver && (
        <div className="flex justify-end border-t border-panel-rule px-3 py-1">
          <button type="button" disabled={change.busy} onClick={() => void addAll()} className={`${DESK_ACTION} lg:min-h-bar-control`}>
            {addShortlistToQueueWords}
          </button>
        </div>
      )}
      {players !== undefined && players.length > 0 && <Status words={done} className="px-3 py-1 text-soft" />}
    </Panel>
  );
}

/** Where he stands, at the row's far end: who holds him, orange while he is released and up for
 *  bids, or that he has left the Premier League. */
function Standing({ player }: { player: ShortlistedPlayer }) {
  const minute = useMinute();
  return (
    <span className={`ml-auto text-right${player.gone || player.onWaivers !== null ? " text-event" : ""}`}>
      {player.gone ? goneWords : <HeldBy player={player} minute={minute} />}
    </span>
  );
}
