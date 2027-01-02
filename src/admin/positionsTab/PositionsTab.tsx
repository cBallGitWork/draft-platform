import { useState } from "react";
import { useChange } from "../../shared/useChange";
import { useChoiceAmong } from "../../shared/useChoiceAmong";
import { useLastLoaded } from "../../shared/useLastLoaded";
import { noneFoundWords } from "../../shared/words";
import { ColumnHeads, DESK_ONLY_CELL } from "../../ui/ColumnHeads";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { Loading, PAGE_STACK, PANEL_BODY, Panel, PanelNote, Problem } from "../../ui/Panel";
import { subTabClasses } from "../../ui/SectionTabs";
import { LIST_AND_PANEL } from "../fields";
import { PickButton, PickRow } from "../../ui/PickRow";
import type { AdminSeam, FoundPlayerPositions, PositionsQueue } from "../seam";
import { loadingWords, searchingWords } from "../words";
import { HeldChips } from "./HeldChips";
import { PlayerPanel } from "./PlayerPanel";
import { rowOf, WAITING_KINDS, waitingRows, type PlayerRow, type WaitingKind } from "./waitingRows";
import {
  allWords,
  approveClubAsked,
  approveClubWords,
  clubLabel,
  clubTitle,
  clubWaitingWords,
  filtersLabel,
  filterWords,
  findAnyWords,
  kindWords,
  nothingWaitingWords,
  openPlayerLabel,
  waitingColumns,
  waitingTitle,
} from "./words";

// The dashboard's Positions tab, its first (spec/06 The admin oversees them; spec/15 The admin;
// docs/design/approved/admin/1440.png): everyone waiting for the admin in one list, the picked one's
// positions beside it, any other player a search away; and approving a club whole. Managers asking to
// be commissioner (spec/01 S01.3) wait here too until a league votes on it (#3179).

/** The row open, picked or opened for him, and where it is in the list: once it is dealt with and
 *  gone, the one that takes its place opens. */
type Picked = { key: string; index: number };

export function PositionsTab({ seam }: { seam: AdminSeam }) {
  const queue = seam.useQueue();
  const [text, setText] = useState("");
  const [kind, setKind] = useState<WaitingKind | null>(null);
  const [picked, pick] = useState<Picked | null>(null);
  const searching = text.trim() !== "";
  const found = useLastLoaded(seam.useFoundPlayers(text), searching);
  if (queue === undefined) {
    return (
      <div className={PAGE_STACK}>
        <Loading>{loadingWords}</Loading>
      </div>
    );
  }
  const waiting = waitingRows(queue);
  const rows = searching ? found?.map((player) => foundRow(player, waiting)) : waiting.filter((row) => kind === null || row.kind === kind);
  const stillAt = rows?.findIndex((row) => row.key === picked?.key) ?? -1;
  const index = stillAt === -1 ? Math.min(picked?.index ?? 0, (rows?.length ?? 0) - 1) : stillAt;
  const open = rows?.[index];
  // Held, so a player arriving above never swaps the one he is reading up on (as Dubious goals does).
  if (open !== undefined && (picked?.key !== open.key || picked.index !== index)) pick({ key: open.key, index });
  const clubNames = new Map(queue.clubs.map((club) => [club.clubId, club.name]));
  const clubOf = (row: PlayerRow) => clubNames.get(row.clubId) ?? "";
  return (
    <div className={PAGE_STACK}>
      <div className={LIST_AND_PANEL}>
        <Panel
          title={waitingTitle}
          className="lg:col-span-2"
          aside={
            <input
              type="search"
              aria-label={findAnyWords}
              placeholder={findAnyWords}
              value={text}
              onChange={(event) => {
                setText(event.target.value);
                pick(null);
              }}
              className="text-box w-44 lg:min-h-bar-control lg:w-72"
            />
          }
        >
          {!searching && (
            <Filters
              waiting={waiting}
              kind={kind}
              show={(next) => {
                setKind(next);
                pick(null);
              }}
            />
          )}
          {rows === undefined ? (
            <Loading className="p-3">{searchingWords}</Loading>
          ) : rows.length === 0 ? (
            <PanelNote>{searching ? noneFoundWords : nothingWaitingWords}</PanelNote>
          ) : (
            <table aria-label={waitingTitle} className="w-full border-collapse">
              <ColumnHeads columns={waitingColumns} classOf={(column) => `px-3 text-left${column === "kind" ? ` ${DESK_ONLY_CELL}` : ""}`} />
              <tbody>
                {rows.map((row, index) => (
                  <PickRow key={row.key} picked={row === open}>
                    <td className="px-3">
                      <HeldChips positions={row.positions} />
                    </td>
                    <th scope="row" className="px-3 text-left font-normal">
                      <PickButton picked={row === open} label={openPlayerLabel(row.fullName, clubOf(row))} onPick={() => pick({ key: row.key, index })}>
                        <span className="font-semibold">{row.fullName}</span> <span className="text-soft">{clubOf(row)}</span>
                      </PickButton>
                    </th>
                    <td className={`px-3 ${DESK_ONLY_CELL} ${row.kind === null ? "" : KIND_CLASSES[row.kind]}`}>{row.kind !== null && kindWords[row.kind]}</td>
                    <td className="px-3 text-soft">{row.what}</td>
                  </PickRow>
                ))}
              </tbody>
            </table>
          )}
        </Panel>
        <div className="flex flex-col gap-2">
          {/* Keyed on the row, so another player's panel starts afresh. */}
          {open !== undefined && <PlayerPanel key={open.key} row={open} club={clubOf(open)} thresholds={queue.thresholds} seam={seam} />}
          <ApproveClub queue={queue} waiting={waiting} seam={seam} />
        </div>
      </div>
    </div>
  );
}

/** Each kind's colour: what needs him in the event colour, what has already gone muted. */
const KIND_CLASSES: Record<WaitingKind, string> = { newSigning: "text-event", unplaced: "text-event", starts: "", flagged: "text-event", removed: "text-muted" };

/** A player found by name: his first row in the queue if he waits, else one saying nothing waits. */
function foundRow(player: FoundPlayerPositions, waiting: readonly PlayerRow[]): PlayerRow {
  return waiting.find((row) => row.playerId === player.playerId) ?? rowOf({ ...player, positions: player.positions.map((each) => each.position) });
}

/** All, then each kind, with how many wait. */
function Filters({ waiting, kind, show }: { waiting: readonly PlayerRow[]; kind: WaitingKind | null; show: (kind: WaitingKind | null) => void }) {
  return (
    <div role="group" aria-label={filtersLabel} className="flex flex-wrap border-b border-panel-rule">
      {[null, ...WAITING_KINDS].map((each) => (
        <button key={each} type="button" aria-pressed={each === kind} onClick={() => show(each)} className={subTabClasses}>
          {each === null ? allWords : filterWords[each]} {each === null ? waiting.length : waiting.filter((row) => row.kind === each).length}
        </button>
      ))}
    </div>
  );
}

/** Approves everyone waiting at one club, the clubs with most waiting first: a new signing's label
 *  and positions from starts are what an approval settles. */
function ApproveClub({ queue, waiting, seam }: { queue: PositionsQueue; waiting: readonly PlayerRow[]; seam: AdminSeam }) {
  const change = useChange();
  const approvable = waiting.filter((row) => row.kind === "newSigning" || row.kind === "starts");
  const clubs = queue.clubs
    .map((club) => ({ ...club, count: new Set(approvable.filter((row) => row.clubId === club.clubId).map((row) => row.playerId)).size }))
    .sort((a, b) => b.count - a.count);
  const [clubId, choose] = useChoiceAmong(clubs.map((club) => club.clubId));
  const chosen = clubs.find((club) => club.clubId === clubId);
  return (
    <Panel title={clubTitle}>
      <div className={PANEL_BODY}>
        <span className="flex flex-wrap items-center gap-2">
          <select aria-label={clubLabel} value={clubId} onChange={(event) => choose(Number(event.target.value))} className="text-box min-w-0 flex-1">
            {clubs.map((club) => (
              <option key={club.clubId} value={club.clubId}>
                {clubWaitingWords(club.name, club.count)}
              </option>
            ))}
          </select>
          {chosen && (
            <ConfirmButton
              key={chosen.clubId}
              label={approveClubWords}
              asked={approveClubAsked(chosen.name)}
              disabled={change.busy}
              onYes={() => void change.run(() => seam.approveClub(chosen.clubId))}
              plain
            />
          )}
        </span>
        <Problem problem={change.problem} />
      </div>
    </Panel>
  );
}
