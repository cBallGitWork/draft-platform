import { type ReactNode, useMemo, useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { AREA_OF_POSITION, areasOf, type Area } from "../../convex/lineup/pitch";
import { cardOpensAt } from "../../convex/playerCard/cardPoints";
import type { Position } from "../../convex/positions/positionTables";
import { isLine } from "../../convex/shared/lineNames";
import type { ListedPlayer } from "../scouting/seam";
import { useKeptView } from "../shared/keptView";
import { AutoPickPanel } from "./AutoPickPanel";
import { pickInRoundOf } from "./board";
import { clockStartOf, pausedAtOf, type OnTheClock } from "./ClockLeft";
import { DraftPlayers, type WhyNot } from "./DraftPlayers";
import { PickPanel, type YourSquad, type YourTurn, type YourUndo } from "./PickPanel";
import { outOfReach, QueuePanel } from "./QueuePanel";
import type { DraftBoard, DraftSeam, DraftState } from "./seam";
import { slotWords } from "./words";

// Under the board (the approved draft room picture; #1099): the players list, and beside it the
// right-hand column, the selected player's panel on top, where the reader makes his pick while he
// is on the clock, then his queue, do-not-draft list and auto-pick until the draft is over (#1100).
// The column keeps its width with no player selected, so the list doesn't move; the commissioner's
// panel, passed in as `children`, sits at its foot (#1101), its Pick for taking the selected player
// for the team on the clock (#1475).

/** Below the desk the column wraps under the whole list, hundreds of rows down, so there the selected
 *  player's panel sits along the foot of the screen, its Draft and Undo where the tap was (#4072);
 *  on the desk it stays at the column's top, as drawn. It scrolls past its most, and while it is up
 *  the page leaves that much room under the list, so the last rows scroll clear of it. */
const PHONE_SHEET =
  "max-lg:fixed max-lg:inset-x-0 max-lg:bottom-0 max-lg:z-10 max-lg:max-h-phone-sheet max-lg:overflow-y-auto max-lg:bg-panel-solid max-lg:shadow-bevel-panel";
const UNDER_PHONE_SHEET = "max-lg:pb-phone-sheet";

/** On the desk the column stays beside the list under the pinned title bar (S04.47; pinnedHead.ts),
 *  the selected player's panel still at its top while the rest scrolls under it when the window is
 *  too short for them all. The row never wraps there: from 1024 the list gives up width so the
 *  column, and its Draft button, stay beside it, never under hundreds of rows (#4803). */
const PINNED_COLUMN = "lg:sticky lg:top-(--pinned-head) lg:max-h-[calc(100dvh-var(--pinned-head))] lg:overflow-y-auto";
const PINNED_PANEL = "lg:sticky lg:top-0 lg:z-1 lg:bg-panel-solid";

/** The reader's turn; null off the clock, before the start and once every pick is made. */
function yourTurn(draft: DraftState, board: DraftBoard, onTheClock: OnTheClock | null): YourTurn | null {
  if (draft.status !== "live" || onTheClock === null) return null;
  if (board.yourTeamId === null || draft.onTheClock.teamId !== board.yourTeamId) return null;
  if (pausedAtOf(draft) !== undefined) return { kind: "paused", onTheClock };
  return { kind: "yours", slot: slotWords(draft.onTheClock.round, pickInRoundOf(draft.onTheClock.pick, draft.order.length)), onTheClock };
}

/** The 10 seconds the reader has to undo the last pick, made by him himself (#1458): until the
 *  next clock starts or, after the last pick, the draft ends, with the man it takes back, the
 *  board's last pick (#4521); null for no such pick. */
function yourUndo(draft: DraftState, board: DraftBoard): YourUndo | null {
  if (board.yourTeamId === null || (draft.status !== "live" && draft.status !== "ending") || draft.ownPickBy !== board.yourTeamId) return null;
  const name = board.picks.at(-1)?.player?.name ?? null;
  if (draft.status === "ending") return { until: draft.endsAt, pausedAt: draft.pausedAt, name };
  return { ...clockStartOf(draft.clock), name };
}

/** The team whose manager made the last pick himself, so can still undo it while the next clock
 *  waits (S04.80); null for none. */
function waitOnOf(draft: DraftState): string | null {
  if (draft.status !== "live" || draft.ownPickBy === null) return null;
  return draft.order.find(({ teamId }) => teamId === draft.ownPickBy)?.name ?? null;
}

/** How many players the reader's picks so far hold, of `player`'s main position and of his club too,
 *  and which of the areas his squad still needs `player` plays (S04.48), a classic league's lines
 *  none, as it has no minimums; and whether he is an attacking midfielder while it needs
 *  midfielders (S04.83), never a classic league's AM line, which has no eleven to lack. */
function yourSquad(board: DraftBoard, player: ListedPlayer): YourSquad {
  if (board.yourTeamId === null) return null;
  const yours = board.picks.flatMap(({ teamId, player: picked }) => (teamId === board.yourTeamId && picked !== null ? [picked] : []));
  const main = cardOpensAt(player.positions);
  const his = areasOf(player.positions.filter((position): position is Position => !isLine(position)));
  return {
    size: yours.length,
    atPosition: yours.filter(({ position }) => position === main).length,
    atClub: yours.filter(({ clubShortName }) => clubShortName === player.club.shortName).length,
    maxPerClub: board.maxPerClub,
    countsAs: board.stillNeed.flatMap(({ area }) => (his.includes(area) ? [area] : [])),
    notAMidfielder: player.positions.includes("CAM") && !his.includes(MIDFIELD) && shortOfMidfielders(board),
  };
}

const MIDFIELD = "midfield" satisfies Area;

/** Whether his squad is short of midfielders, for its minimum or its eleven (S04.83). */
function shortOfMidfielders(board: DraftBoard): boolean {
  return board.stillNeed.some(({ area }) => area === MIDFIELD) || board.stillNeedForEleven.some(({ position }) => AREA_OF_POSITION[position] === MIDFIELD);
}

/** The selected player as he stands now: the row he was selected from, on the team that has since
 *  drafted him, so his panel and Pick for say "On <team>" and refuse him rather than offer a pick
 *  the server turns down (#1560). His row leaves the list once he is drafted, but his panel stays
 *  up, for the Undo after the reader's own pick (#1458). */
function selectedNow(selected: ListedPlayer, draft: DraftState, board: DraftBoard): ListedPlayer {
  if (selected.ownerTeamName !== null) return selected;
  const teamId = board.picks.find(({ player }) => player?.code === selected.code)?.teamId;
  const team = draft.order.find((each) => each.teamId === teamId);
  return team === undefined ? selected : { ...selected, ownerTeamName: team.name };
}

export function PickRoom({
  leagueId,
  seam,
  draft,
  board,
  onTheClock,
  children,
}: {
  leagueId: Id<"leagues">;
  seam: DraftSeam;
  draft: DraftState;
  board: DraftBoard;
  onTheClock: OnTheClock | null;
  /** The column's foot: the commissioner's panel, for whoever runs the league, given the selected
   *  player, whom his Pick for takes, and what to do once he is picked: let him go and empty Find. */
  children?: (selected: ListedPlayer | null, unselect: () => void) => ReactNode;
}) {
  const greyed = seam.useGreyedOut(leagueId);
  const figures = seam.useFigures(leagueId);
  const flags = seam.useFlags(leagueId);
  const lists = seam.useLists(leagueId);
  const changes = seam.useDraftChanges();
  const listChanges = seam.useListChanges();
  // The man he had selected when he left for a player's card, when he comes Back (#4462): his row
  // as it read then, so one drafted since says "On <team>" (`selectedNow`).
  const { kept, keep } = useKeptView<ListedPlayer | null>("draftSelected", leagueId);
  const [chosen, setSelected] = useState<ListedPlayer | null>(kept ?? null);
  keep(chosen);
  const selected = chosen === null ? null : selectedNow(chosen, draft, board);
  // Each pick made here, his own or the commissioner's Pick for, empties Find, whose name has gone (#4526).
  const [picksMade, setPicksMade] = useState(0);
  const picked = () => setPicksMade((made) => made + 1);
  const whyNot: WhyNot = useMemo(() => new Map((greyed ?? []).map(({ code, reason }) => [code, reason])), [greyed]);
  // Numbered over the men still to be had, as the queue panel numbers them (#5030).
  const queue = useMemo(() => (lists?.queue ?? []).filter((player) => !outOfReach(player)).map(({ code }) => code), [lists]);
  const figureOf = useMemo(() => new Map((figures?.players ?? []).map((figure) => [figure.code, figure])), [figures]);
  return (
    <div className={`flex flex-wrap items-start gap-2 lg:flex-nowrap${selected === null ? "" : ` ${UNDER_PHONE_SHEET}`}`}>
      <DraftPlayers
        leagueId={leagueId}
        usePlayersList={seam.usePlayersList}
        figures={figures}
        flags={flags}
        started={draft.status !== "waiting"}
        whyNot={whyNot}
        queue={queue}
        selected={selected}
        select={setSelected}
        picksMade={picksMade}
      />
      <div className={`flex min-w-0 grow basis-draft-widgets flex-col gap-2 lg:shrink-0 lg:grow-0 ${PINNED_COLUMN}`}>
        {selected !== null && (
          <div className={`${PHONE_SHEET} ${PINNED_PANEL}`}>
            <PickPanel
              key={selected.code}
              leagueId={leagueId}
              player={selected}
              flag={flags.get(selected.code)}
              figure={figureOf.get(selected.code) ?? null}
              lastSeason={figures?.lastSeason ?? null}
              thisSeason={figures?.thisSeason ?? null}
              statsSeason={figures?.statsSeason ?? null}
              squad={yourSquad(board, selected)}
              whyNot={whyNot.get(selected.code)}
              turn={yourTurn(draft, board, onTheClock)}
              undo={yourUndo(draft, board)}
              waitOn={waitOnOf(draft)}
              changes={changes}
              lists={draft.status === "over" ? null : lists}
              listChanges={listChanges}
              close={() => setSelected(null)}
              picked={picked}
            />
          </div>
        )}
        {draft.status !== "over" && (
          <>
            <QueuePanel leagueId={leagueId} seam={seam} flags={flags} />
            <AutoPickPanel leagueId={leagueId} board={board} seam={seam} />
          </>
        )}
        {children?.(selected, () => {
          setSelected(null);
          picked();
        })}
      </div>
    </div>
  );
}
