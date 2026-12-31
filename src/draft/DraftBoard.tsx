import { type CSSProperties, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { pickOwner } from "../../convex/draft/snakeOrder";
import { TeamLink } from "../myTeam/TeamLink";
import { PlayerCardLink } from "../playerCard/PlayerCardLink";
import { figureOrNone } from "../shared/words";
import { Panel, PanelNote } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import { ManagerName } from "../ui/ManagerName";
import { boardNamesOf } from "../ui/pitch/plateNames";
import { pickAt, pickInRoundAt, roundOf, roundsShown, runsLeftToRight } from "./board";
import { ClockLeft, type OnTheClock } from "./ClockLeft";
import { DESK_ACTION } from "./deskAction";
import type { BoardPick, DraftBoard as DraftBoardRead, DraftState } from "./seam";
import {
  BOARD_TITLE,
  heldViaWords,
  lostPlayerWords,
  noRoundsWords,
  onTheClockHead,
  onTheClockSlotWords,
  pickedWords,
  roundHead,
  roundsShownWords,
  roundWayGlyph,
  roundWayLabel,
  stateWords,
  slotWords,
  theOrderRoundsWords,
  wholeBoardWords,
  viaWords,
  yourTeamWords,
} from "./words";

// The draft board (spec/04, The draft room; the approved draft room pictures): a column a team in
// the draft order, a row a round, six rounds at a time with the whole board a button away (Craig,
// 4 Nov 2026). Each pick made shows its player; the pick on the clock is outlined in cyan. A pick
// traded before the draft names the team holding it, "via" the team it came from (#1096).
// `finished`, the Table page's Draft tab (S04.55): every round at once, each pick's points that
// season (S04.71), the team names held in view as it scrolls, and names opening their pages.

/** The finished draft's board: the league, each pick's points by pick (null: "–", none held), and
 *  the panel's aside. */
export type FinishedBoard = { leagueId: string; points: ReadonlyMap<number, number | null>; aside: string };

export function DraftBoard({
  draft,
  picks,
  tradedPicks,
  yourTeamId,
  onTheClock,
  finished,
}: {
  draft: DraftState;
  picks: readonly BoardPick[];
  tradedPicks: DraftBoardRead["tradedPicks"];
  yourTeamId: Id<"teams"> | null;
  onTheClock: OnTheClock | null;
  finished?: FinishedBoard;
}) {
  const [whole, setWhole] = useState(false);
  const { order, rounds } = draft;
  if (rounds === null) {
    return (
      <Panel title={BOARD_TITLE}>
        <PanelNote>{noRoundsWords}</PanelNote>
      </Panel>
    );
  }
  const teams = order.length;
  const current = draft.status === "over" || draft.status === "ending" ? rounds : onTheClock === null ? 1 : roundOf(onTheClock.pick, teams);
  const shown = roundsShown(rounds, current, whole || finished !== undefined);
  const first = shown[0];
  const last = shown[shown.length - 1];
  const made = new Map(picks.map((pick) => [pick.pick, pick]));
  const plates = pickNamesOf(picks);
  const names = new Map(order.map(({ teamId, name }) => [teamId, name]));
  const aside = finished ? (
    <span className="text-soft">{finished.aside}</span>
  ) : (
    <span className="flex items-center gap-3">
      <span className="text-soft">{(draft.status === "waiting" ? theOrderRoundsWords : roundsShownWords)(first, last, rounds)}</span>
      <button type="button" aria-pressed={whole} onClick={() => setWhole(!whole)} className={`${DESK_ACTION} lg:min-h-bar-control`}>
        {wholeBoardWords}
      </button>
    </span>
  );
  return (
    <Panel title={BOARD_TITLE} aside={aside}>
      <div className={finished ? "max-h-dvh overflow-auto" : "overflow-x-auto"}>
        <table className={`w-full table-fixed border-collapse ${BOARD_MIN_WIDTH}`} style={{ [BOARD_TEAMS]: teams } as CSSProperties}>
          <thead className={finished ? "sticky top-0 z-1" : undefined}>
            <tr className="bg-head text-ground">
              <th scope="col" className="w-12 px-2 text-left font-semibold">
                <abbr title={roundHead.long} className="no-underline">
                  {roundHead.short}
                </abbr>
              </th>
              {order.map(({ teamId, name, managerName }) => (
                <th key={teamId} scope="col" className={`truncate border-l border-panel-rule px-2 text-left font-semibold ${teamId === yourTeamId ? "bg-fact" : ""}`}>
                  {finished ? (
                    <TeamLink leagueId={finished.leagueId} teamId={teamId} className="text-inherit">
                      {teamId === yourTeamId ? yourTeamWords(name) : name}
                    </TeamLink>
                  ) : teamId === yourTeamId ? (
                    yourTeamWords(name)
                  ) : (
                    name
                  )}
                  <ManagerName name={managerName} onLight />
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {shown.map((round) => (
              <tr key={round} className="border-t border-panel-rule">
                <th scope="row" className="bg-head px-2 py-0.5 text-left align-top font-semibold text-ground">
                  {round}
                  <span aria-label={roundWayLabel(runsLeftToRight(round))} role="img" className="block text-muted">
                    {roundWayGlyph(runsLeftToRight(round))}
                  </span>
                </th>
                {order.map(({ teamId, name }, column) => {
                  const pick = pickAt(round, column, teams);
                  const owner = pickOwner(tradedPicks, round, teamId);
                  return (
                    <BoardCell
                      key={teamId}
                      slot={slotWords(round, pickInRoundAt(round, column, teams))}
                      traded={tradedTo(owner, teamId, name, names)}
                      made={made.get(pick)}
                      plate={plates.get(pick)}
                      onTheClock={onTheClock?.pick === pick ? onTheClock : null}
                      yours={teamId === yourTeamId}
                      finished={finished && { leagueId: finished.leagueId, points: finished.points.get(pick) ?? null }}
                    />
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** The board's least width: the round column (`w-12`) and each team's least (`board-column` in
 *  src/styles.css), the team count set on the table as `BOARD_TEAMS`. Wider screens share the width
 *  out as before; narrower, the board slides sideways in its box rather than squeezing a name off (#4522). */
const BOARD_TEAMS = "--board-teams";
const BOARD_MIN_WIDTH = "min-w-[calc(var(--spacing)*12+var(--board-teams)*var(--spacing-board-column))]";

/** Each pick's name on the board, by pick: his first initial and surname, "E.Haaland", or his whole
 *  name where he goes by it or two on the board would read the same, so a 120px column holds it on a
 *  phone (#4684, S04.57, S04.64, S04.65). */
function pickNamesOf(picks: readonly BoardPick[]): ReadonlyMap<number, string> {
  const taken = picks.flatMap(({ pick, player }) => (player === null ? [] : [{ pick, player }]));
  const plates = boardNamesOf(taken.map(({ player }) => player));
  return new Map(taken.map(({ pick }, index) => [pick, plates[index]!]));
}

/** Who holds `team`'s pick when it was traded, or null when `team` still holds it. An owner no
 *  longer in the draft order is logged and the pick shown as `team`'s, rather than breaking the board. */
function tradedTo<Team>(owner: Team, team: Team, name: string, names: ReadonlyMap<Team, string>) {
  if (owner === team) return null;
  const ownerName = names.get(owner);
  if (ownerName === undefined) {
    console.error("A traded pick's owner is not in the draft order:", owner);
    return null;
  }
  return { owner: ownerName, team: name };
}

/** One pick's cell: the player taken, the pick on the clock with its time left (standing still and
 *  muted under "Paused" while the commissioner has paused the draft; S04.42), or the slot to come.
 *  A traded pick to come shows the team holding it, "via" the team whose turn it is, as the approved
 *  picture draws it; made or on the clock, the same words take a last line. A player taken shows his
 *  board name (`plate`), his full name on hover and for screen readers; on a finished board, his
 *  name opens his card and his points that season end his last line. */
function BoardCell({
  slot,
  traded,
  made,
  plate,
  onTheClock,
  yours,
  finished,
}: {
  slot: string;
  traded: { owner: string; team: string } | null;
  made: BoardPick | undefined;
  plate: string | undefined;
  onTheClock: OnTheClock | null;
  yours: boolean;
  finished: { leagueId: string; points: number | null } | undefined;
}) {
  const className = `h-tap border-l border-panel-rule px-2 py-0.5 ${onTheClock !== null ? "bg-name-plate" : yours ? "bg-row-lit" : ""}`;
  const viaLine = traded !== null && <span className="block truncate text-muted">{heldViaWords(traded.owner, traded.team)}</span>;
  if (onTheClock !== null) {
    return (
      <td aria-current="true" className={`${className} outline-2 -outline-offset-2 outline-derived outline-solid`}>
        {onTheClock.clock.pausedAt === undefined ? (
          <span className="block font-semibold text-derived">{onTheClockHead}</span>
        ) : (
          <span className="block font-semibold text-muted">{stateWords.paused}</span>
        )}
        <span className="block text-muted">
          {onTheClockSlotWords(slot)}
          <ClockLeft onTheClock={onTheClock} />
        </span>
        {viaLine}
      </td>
    );
  }
  if (made === undefined && traded !== null) {
    return (
      <td title={slot} className={className}>
        <span className="block truncate font-semibold">{traded.owner}</span>
        <span className="block truncate text-muted">{viaWords(traded.team)}</span>
      </td>
    );
  }
  if (made === undefined) return <td className={`${className} text-muted`}>{slot}</td>;
  if (made.player === null) {
    return (
      <td className={className}>
        <span className="block text-event">{lostPlayerWords}</span>
        {viaLine}
      </td>
    );
  }
  const { name, clubShortName, position } = made.player;
  const shown = plate ?? name;
  const nameText = (
    <span title={name} aria-hidden={shown === name ? undefined : true} className="min-w-0 truncate">
      {shown}
    </span>
  );
  return (
    // `relative` holds the screen readers' full name inside the cell, so the sliding board keeps it
    // in its own box and never widens the page.
    <td className={`${className} relative`}>
      <span className="flex items-center gap-1 font-semibold">
        {position !== null && <PositionChip label={position} />}
        {finished ? (
          <PlayerCardLink leagueId={finished.leagueId} playerCode={made.player.code} className="min-w-0">
            {nameText}
          </PlayerCardLink>
        ) : (
          nameText
        )}
      </span>
      {shown !== name && <span className="sr-only">{name}</span>}
      <span className="flex justify-between gap-1 text-muted">
        {pickedWords(clubShortName, slot, made.auto)}
        {finished && <span className="font-semibold text-figure">{figureOrNone(finished.points)}</span>}
      </span>
      {viaLine}
    </td>
  );
}
