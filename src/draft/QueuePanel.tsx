import { Link } from "@tanstack/react-router";
import { useEffect, useRef, useState, type DragEvent, type FocusEvent, type KeyboardEvent } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { SCOUTING_PATH } from "../frame/menu";
import { ARROW_DOWN_KEY, ARROW_UP_KEY } from "../shared/browserEvents";
import type { HisFlag } from "../shared/words";
import { ClubShort } from "../ui/ClubName";
import { useChange } from "../shared/useChange";
import { Loading, Panel, PanelNote, Problem, Status } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import { StatusChip } from "../ui/StatusChip";
import { DESK_ACTION } from "./deskAction";
import type { DraftList, DraftLists, DraftSeam } from "./seam";
import {
  addWholeShortlistWords,
  closeGlyph,
  DO_NOT_DRAFT_TITLE,
  doNotDraftAside,
  doNotDraftListLabel,
  dragGlyph,
  emptyQueueWords,
  foldedGlyph,
  fromShortlistWords,
  goneWords,
  loadingListsWords,
  moveLabel,
  QUEUE_TITLE,
  queueAside,
  queueListLabel,
  shortlistAddedWords,
  takenWords,
  takeOffLabel,
} from "./words";

// The draft room's queue and do-not-draft list (spec/04, The queue and the ranking; #1100), in the
// right-hand column as the approved picture has them: the queue first choice first, a row dragged
// to reorder it (or moved a place with the arrow keys on its handle), the cross taking a player
// off; the shortlist feeding it, a link to Scouting's shortlist and "Add my whole shortlist" (Craig,
// 5 Nov 2026, on #1100); and under it the do-not-draft list, the cross taking a player off. A
// player is put on either list from his panel (PickPanel.tsx; #1474). Private to the manager: nothing shows for
// someone who runs no team. A man drafted or gone shows under every man still to be had, numbered over
// those alone; the saved order keeps him where he was, so an undone pick puts him back (#5030).

type Listed = DraftLists["queue"][number];

/** A listed player auto-pick can't take: gone from the Premier League, or drafted onto a team. */
export const outOfReach = (player: Listed) => player.gone || player.ownerTeamName !== null;

/** A row's handle and its cross: the tap size on a phone, a table row's height on the desk. */
const ROW_CONTROL = "min-h-tap min-w-tap lg:min-h-row lg:min-w-row";

/** The saved place that puts `code` at `shown` among the men still to be had, the men out of reach
 *  keeping their saved places: right after the live man shown above it, or right before the live man
 *  shown first. The server counts `place` over the saved queue (convex/draft/draftLists.ts, move). */
function savedPlace(queue: readonly Listed[], code: number, shown: number): number {
  const others = queue.filter((player) => player.playerId !== code);
  const live = others.filter((player) => !outOfReach(player));
  if (live.length === 0) return 1;
  if (shown <= 1) return others.indexOf(live[0]) + 1;
  return others.indexOf(live[Math.min(shown, live.length + 1) - 2]) + 2;
}

export function QueuePanel({ leagueId, seam, flags }: { leagueId: Id<"leagues">; seam: DraftSeam; flags: ReadonlyMap<number, HisFlag> }) {
  const lists = seam.useLists(leagueId);
  const changes = seam.useListChanges();
  const change = useChange();
  const [added, setAdded] = useState<string | null>(null);
  const [dragging, setDragging] = useState<number | null>(null);
  // The man last moved by key, whose handle keeps the keyboard as his row moves (#5030).
  const [held, setHeld] = useState<number | null>(null);
  if (lists === null) return null;

  const run = (make: () => Promise<string | null>) => {
    setAdded(null);
    void change.run(make);
  };
  const remove = (player: Listed, list: DraftList) => run(() => changes.remove(leagueId, player.playerId, list));
  const moveTo = (code: number, shown: number) => run(() => changes.move(leagueId, code, savedPlace(lists?.queue ?? [], code, shown)));
  const live = lists?.queue.filter((player) => !outOfReach(player)) ?? [];
  const shownQueue = [...live, ...(lists?.queue.filter(outOfReach) ?? [])];
  const addShortlist = () => {
    setAdded(null);
    void change.run(
      () => changes.addShortlist(leagueId),
      (answer) => setAdded(shortlistAddedWords(answer.added, answer.leftOut)),
    );
  };

  return (
    <Panel title={QUEUE_TITLE} aside={lists && <span className="text-soft">{queueAside(live.length, lists.queue.length)}</span>}>
      <Problem problem={change.problem} />
      {lists === undefined ? (
        <Loading className="px-3 py-2">{loadingListsWords}</Loading>
      ) : (
        <>
          {lists.queue.length === 0 ? (
            <PanelNote>{emptyQueueWords}</PanelNote>
          ) : (
            <ol aria-label={queueListLabel}>
              {shownQueue.map((player, index) => (
                <QueueRow
                  key={player.playerId}
                  player={player}
                  flag={flags.get(player.playerId)}
                  place={index + 1}
                  last={index === live.length - 1}
                  busy={change.busy}
                  held={held === player.playerId}
                  onDragStart={() => setDragging(player.playerId)}
                  onDragEnd={() => setDragging(null)}
                  onDrop={() => {
                    if (dragging !== null && dragging !== player.playerId) moveTo(dragging, Math.min(index + 1, live.length));
                    setDragging(null);
                  }}
                  onMove={(place) => {
                    setHeld(player.playerId);
                    moveTo(player.playerId, place);
                  }}
                  onLetGo={() => setHeld(null)}
                  onRemove={() => remove(player, "queue")}
                />
              ))}
            </ol>
          )}
          <div className="flex flex-wrap items-center justify-between gap-2 border-t border-panel-rule px-3 py-1">
            <Link to={SCOUTING_PATH} className="inline-flex min-h-tap items-center lg:min-h-row">
              {fromShortlistWords} {foldedGlyph}
            </Link>
            <button type="button" disabled={change.busy} onClick={addShortlist} className={`${DESK_ACTION} lg:min-h-bar-control`}>
              {addWholeShortlistWords}
            </button>
          </div>
          <Status words={added} className="px-3 py-1 text-soft" />
          <DoNotDraft players={lists.doNotDraft} flags={flags} busy={change.busy} onRemove={(player) => remove(player, "doNotDraft")} />
        </>
      )}
    </Panel>
  );
}

/** One queued player: his handle, his place, his position, name, club and mark, and the cross. A man
 *  out of reach has no place and no handle to move him by, as the places count the rest. */
function QueueRow({
  player,
  flag,
  place,
  last,
  busy,
  held,
  onDragStart,
  onDragEnd,
  onDrop,
  onMove,
  onLetGo,
  onRemove,
}: {
  player: Listed;
  flag: HisFlag | undefined;
  place: number;
  last: boolean;
  busy: boolean;
  /** Whether his handle keeps the keyboard: he was last moved by key. */
  held: boolean;
  onDragStart: () => void;
  onDragEnd: () => void;
  onDrop: () => void;
  onMove: (place: number) => void;
  /** The keyboard has gone from his handle to something else. */
  onLetGo: () => void;
  onRemove: () => void;
}) {
  const handle = useRef<HTMLButtonElement>(null);
  // Set by his arrow key until nothing is saving: his row moves as the move lands, before that.
  const moving = useRef(false);
  const out = outOfReach(player);
  // His row moves in the list once the move saves, which can drop the keyboard: give it back (#5030).
  useEffect(() => {
    if (held && document.activeElement !== handle.current) handle.current?.focus();
  }, [held, place]);
  useEffect(() => {
    if (!busy) moving.current = false;
  }, [busy]);
  const allowDrop = (event: DragEvent) => event.preventDefault();
  const drop = (event: DragEvent) => {
    event.preventDefault();
    onDrop();
  };
  const startDrag = (event: DragEvent) => {
    event.dataTransfer.effectAllowed = "move";
    event.dataTransfer.setData("text/plain", String(player.playerId));
    onDragStart();
  };
  const keyMove = (event: KeyboardEvent) => {
    // While a move saves, the places shown are the old ones: hold the key, never move him by them.
    if (busy) return;
    if (event.key === ARROW_UP_KEY && place > 1) onMove(place - 1);
    else if (event.key === ARROW_DOWN_KEY && !last) onMove(place + 1);
    else return;
    moving.current = true;
    event.preventDefault();
  };
  // Any blur lets go but his own row moving while his move saves, which sends the keyboard nowhere.
  const letGo = (event: FocusEvent) => {
    if (event.relatedTarget !== null || !moving.current) onLetGo();
  };
  return (
    <li
      draggable={!busy && !out}
      onDragStart={startDrag}
      onDragEnd={onDragEnd}
      onDragOver={allowDrop}
      onDrop={drop}
      className={`flex items-center gap-2 border-t border-panel-rule pr-1${out ? " text-muted" : ""}`}
    >
      {out ? (
        <span className={ROW_CONTROL} />
      ) : (
        <button
          ref={handle}
          type="button"
          aria-disabled={busy || undefined}
          onKeyDown={keyMove}
          onBlur={letGo}
          aria-label={moveLabel(player.name, place)}
          className={`${ROW_CONTROL} cursor-grab text-muted`}
        >
          {dragGlyph}
        </button>
      )}
      <span className="w-6 text-right text-soft">{out ? "" : place}</span>
      <ListedName player={player} flag={flag} />
      <TakeOff name={player.name} list="queue" busy={busy} onRemove={onRemove} />
    </li>
  );
}

/** A listed player's position chip, name, club and the players list's mark when he is out or
 *  doubtful (#5030); one who has left the Premier League (S04.25) or been drafted (#4448) dimmed and
 *  saying so, as auto-pick skips him. `quiet` mutes the name, on the do-not-draft list. */
function ListedName({ player, flag, quiet = false }: { player: Listed; flag: HisFlag | undefined; quiet?: boolean }) {
  const dimmed = outOfReach(player);
  return (
    <span className="flex min-w-0 flex-1 flex-wrap items-center gap-x-2">
      {player.position !== null && <PositionChip label={player.position} dimmed={dimmed} />}
      <span className={`truncate ${quiet || dimmed ? "text-muted" : "font-semibold"}`} title={player.name}>
        {player.name}
      </span>
      <ClubShort club={player.club} className="text-muted" />
      <StatusChip flag={flag} className="size-3" />
      {player.gone && <span className="basis-full">{goneWords}</span>}
      {!player.gone && player.ownerTeamName !== null && <span className="basis-full">{takenWords(player.ownerTeamName)}</span>}
    </span>
  );
}

function TakeOff({ name, list, busy, onRemove }: { name: string; list: DraftList; busy: boolean; onRemove: () => void }) {
  return (
    <button type="button" disabled={busy} onClick={onRemove} aria-label={takeOffLabel(name, list)} className={`${ROW_CONTROL} text-soft`}>
      {closeGlyph}
    </button>
  );
}

/** The do-not-draft list, by name, under the queue: auto-pick never takes from it. */
function DoNotDraft({
  players,
  flags,
  busy,
  onRemove,
}: {
  players: readonly Listed[];
  flags: ReadonlyMap<number, HisFlag>;
  busy: boolean;
  onRemove: (player: Listed) => void;
}) {
  return (
    <section aria-label={DO_NOT_DRAFT_TITLE}>
      <h3 className="flex items-baseline justify-between bg-ground px-3 py-1">
        <span className="font-semibold">{DO_NOT_DRAFT_TITLE}</span>
        <span className="text-soft">{doNotDraftAside(players.length)}</span>
      </h3>
      {players.length > 0 && (
        <ul aria-label={doNotDraftListLabel}>
          {players.map((player) => (
            <li key={player.playerId} className="flex items-center gap-2 border-t border-panel-rule pr-1 pl-12">
              <ListedName player={player} flag={flags.get(player.playerId)} quiet />
              <TakeOff name={player.name} list="doNotDraft" busy={busy} onRemove={() => onRemove(player)} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
