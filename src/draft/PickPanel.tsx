import { Link } from "@tanstack/react-router";
import { useEffect, useId, useRef } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { Area } from "../../convex/lineup/pitch";
import { cardOpensAt } from "../../convex/playerCard/cardPoints";
import { playerCardPath } from "../playerCard/paths";
import { ClubShort } from "../ui/ClubName";
import type { ListedPlayer } from "../scouting/seam";
import { figureWords, noFigureWords } from "../scouting/words";
import { flagWords, placeWords, type HisFlag } from "../shared/words";
import { useChange } from "../shared/useChange";
import { useJustChanged } from "../shared/useJustChanged";
import { CloseButton, PANEL_BODY, Panel, Problem } from "../ui/Panel";
import { PositionChips } from "../ui/PositionChip";
import { StatusLine } from "../ui/StatusLine";
import { ClockLeft, clockStartOf, type Countdown, type OnTheClock, useCountdown } from "./ClockLeft";
import { DESK_ACTION, DESK_ACTION_IDLE } from "./deskAction";
import { whyNotWords } from "./DraftPlayers";
import type { StillNeeds } from "./stillToDraft";
import type { DraftChanges, DraftList, DraftListChanges, DraftLists, GreyedPlayer, RoomFigure } from "./seam";
import {
  addToQueueWords,
  closePanelLabel,
  countsAsWords,
  notAMidfielderWords,
  DO_NOT_DRAFT_TITLE,
  draftPlayerWords,
  emptySquadWords,
  foldedGlyph,
  inGamesWords,
  lastSeasonPointsColumn,
  leftSuffixWords,
  newcomerWords,
  pausedPickWords,
  pickLeftWords,
  playerCardWords,
  playsHead,
  pointsInSeasonColumn,
  rankHead,
  takenWords,
  timeLeftWords,
  undoMyPickWords,
  undoStillOpenWords,
  waitWords,
  yourUndoOpenWords,
  yourSquadHead,
  yourSquadWords,
} from "./words";

// The selected player's panel on the draft room (the approved picture's right column, on top;
// #1099): the big Draft button, only while the reader is on the clock (off it, a player
// drafted since says by whom in its place, as his row has left the list), where he plays, his place on the site's ranking, last season's points (and this season's mid-season, S04.58), how many of his position and his
// club the reader's squad holds, and his card a link away. "Add to queue" and "Do not draft" put him
// on either of the reader's lists, taking him off the other (spec/04, The queue and the ranking;
// #1474), while the draft isn't over and only for a reader who runs a team; the one for the list he
// is already on is off. For the 10 seconds after the reader's own pick, the Draft button is Undo,
// naming the man it takes back whichever man's panel is open (#4521), with the time left (the
// picture's interaction notes; spec/04, The draft room; #1458), so the panel stays open once he
// picks. Where his next pick is straight after, the next man's Draft waits beside it, counting down
// (S04.87). As either button takes the other's place it can't be pressed for a moment, so a second
// press on Draft never undoes the pick. While another's last pick can still be undone, the reader's
// Draft is off and counts down to his clock's start (S04.60), the line under it saying whose undo
// it waits on (S04.80). Once his own undo is up, a drafted man's panel closes, and one opened on a
// man already drafted says whose he is with no Draft button, on the clock too (S04.81). Under the
// button, a man injured, suspended or doubtful says so, which warns and never blocks (S04.85); no
// game and a booking stay on his row.

/** The reader's 10 seconds to undo his own last pick, and the man it takes back (null when the
 *  football data has lost him). */
export type YourUndo = Countdown & { name: string | null };

/** The reader's turn, on the clock at `slot`, or with the draft paused on it. */
export type YourTurn = { kind: "yours"; slot: string; onTheClock: OnTheClock } | { kind: "paused"; onTheClock: OnTheClock };

/** How many players the reader's squad holds, of the player's main position and of his club
 *  too, the most of one club it may (null for no limit), and the areas it is still short in that
 *  he'd fill (S04.48), and whether he's an attacking midfielder it can't count as one it needs
 *  (S04.83); null for a reader who runs no team. */
export type YourSquad = { size: number; atPosition: number; atClub: number; maxPerClub: number | null; countsAs: readonly Area[]; notAMidfielder: boolean } | null;

const LIST_BUTTONS: readonly { list: DraftList; words: string }[] = [
  { list: "queue", words: addToQueueWords },
  { list: "doNotDraft", words: DO_NOT_DRAFT_TITLE },
];

/** Draft and Undo, sharing the row where both show. */
const PICK_BUTTON = "action min-w-0 grow basis-0 flex-col justify-center py-3";

export function PickPanel({
  leagueId,
  player,
  flag,
  figure,
  lastSeason,
  thisSeason,
  statsSeason,
  squad,
  whyNot,
  needs,
  turn,
  undo,
  waitOn,
  changes,
  lists,
  listChanges,
  close,
  picked,
}: {
  leagueId: Id<"leagues">;
  player: ListedPlayer;
  /** His flag, for one out or doubtful; undefined for one with none. */
  flag: HisFlag | undefined;
  figure: RoomFigure | null;
  lastSeason: number | null;
  /** This season once any of its matches is priced, so the panel gives its points too (S04.58). */
  thisSeason: number | null;
  statsSeason: number | null;
  squad: YourSquad;
  whyNot: GreyedPlayer["reason"] | undefined;
  /** What the reader's squad must still draft. */
  needs: StillNeeds;
  /** Null off the clock, which shows no Draft button. */
  turn: YourTurn | null;
  /** The 10 seconds to undo the reader's own last pick, and the man it takes back (null when the
   *  football data has lost him); null when he has none to undo. */
  undo: YourUndo | null;
  /** The team whose manager can still undo the last pick while the next clock waits (S04.80);
   *  null when no one can. */
  waitOn: string | null;
  changes: DraftChanges;
  /** The reader's queue and do-not-draft list; null for no buttons (no team, or the draft over),
   *  undefined while they load. */
  lists: DraftLists | null | undefined;
  listChanges: DraftListChanges;
  close: () => void;
  /** Called once the server has made his pick, never when it refuses it. */
  picked: () => void;
}) {
  const change = useChange();
  const lineId = useId();
  const undoLineId = useId();
  const blocked = whyNotWords(player, whyNot, needs);
  const undoLeft = useCountdown(undo);
  // Until the next clock starts, his Draft is off and counts down to it (S04.60).
  const waitLeft = useCountdown(turn === null ? null : clockStartOf(turn.onTheClock.clock));
  const swapped = useJustChanged(undoLeft !== null);
  useClosedAfterUndo(undo !== null && undoLeft === null, player.ownerTeamName !== null, close);
  const held = change.busy || swapped;
  const canPick = turn?.kind === "yours" && blocked === null && waitLeft === null && !held;
  const main = cardOpensAt(player.positions);
  const yourSquad = squad === null || main === null ? null : yourSquadWords(main, squad.atPosition, squad.atClub, squad.maxPerClub);
  const title = (
    <>
      {player.name}
      <ClubShort club={player.club} className="ml-2 font-normal text-soft" />
    </>
  );
  // The pick's line sits inside each button, under his name, as drawn; the button is named by his
  // name alone and described by the line.
  const undoButton = undoLeft === null ? null : (
    <button
      type="button"
      aria-describedby={undoLineId}
      disabled={held}
      onClick={() => void change.run(() => changes.undoMyPick(leagueId))}
      className={PICK_BUTTON}
    >
      <span className="text-title font-bold">{undoMyPickWords(undo?.name ?? null)}</span>
      <span id={undoLineId} className="font-normal">
        <span className="tabular-nums">{timeLeftWords(undoLeft)}</span>
        {leftSuffixWords}
      </span>
    </button>
  );
  // With the reader's next pick straight after, the next man's Draft waits beside the Undo (S04.87).
  const draftButton = turn === null || player.ownerTeamName !== null ? null : (
    <button
      type="button"
      aria-label={draftPlayerWords(player.name)}
      aria-describedby={lineId}
      disabled={!canPick}
      onClick={() => turn.kind === "yours" && void change.run(() => changes.makePick(leagueId, turn.onTheClock.pick, player.playerId)).then((made) => made && picked())}
      className={PICK_BUTTON}
    >
      <span className="text-title font-bold">
        {waitLeft === null ? draftPlayerWords(player.name) : waitWords(draftPlayerWords(player.name), waitLeft)}
      </span>
      <span id={lineId} className="font-normal">
        {blocked ??
          (waitLeft !== null && waitOn !== null ? (
            undoLeft === null ? undoStillOpenWords(waitOn) : yourUndoOpenWords
          ) : turn.kind === "yours" ? (
            <>
              {pickLeftWords(turn.slot)}
              <ClockLeft onTheClock={turn.onTheClock} />
              {leftSuffixWords}
            </>
          ) : (
            pausedPickWords
          ))}
      </span>
    </button>
  );
  return (
    <Panel
      title={title}
      aside={<CloseButton label={closePanelLabel} close={close} className="text-title leading-none lg:-my-1 lg:-mr-2 lg:min-h-8 lg:min-w-8 lg:text-lead" />}
    >
      <div className={PANEL_BODY}>
        {(undoButton !== null || draftButton !== null) && (
          <div className="flex gap-2">
            {draftButton}
            {undoButton}
          </div>
        )}
        {undoButton === null && player.ownerTeamName !== null && <p className="text-soft">{takenWords(player.ownerTeamName)}</p>}
        {flag !== undefined && flagWords(flag) !== null && <StatusLine player={flag} className="" />}
        <Problem problem={change.problem} />
        <dl className="grid grid-cols-facts gap-x-3 gap-y-1">
          <dt className="text-soft">{playsHead}</dt>
          <dd className="flex gap-1">
            <PositionChips positions={player.positions} />
          </dd>
          {figure !== null && (
            <>
              <dt className="text-soft">{rankHead}</dt>
              <dd>
                <span className="font-bold text-figure">{placeWords(figure.rank)}</span>
              </dd>
              <SeasonPoints head={lastSeasonPointsColumn(lastSeason).short} points={figure.lastSeasonPoints} games={figure.lastSeasonGames} none={newcomerWords} />
              {/* Mid-season, this season's after last season's (S04.58); the overview's games are
                  this season's while its stats are. */}
              {thisSeason !== null && (
                <SeasonPoints
                  head={pointsInSeasonColumn(thisSeason).short}
                  points={player.seasonPoints}
                  games={statsSeason === thisSeason ? figure.overview.appearances : null}
                  none={noFigureWords}
                />
              )}
            </>
          )}
          {squad !== null && yourSquad !== null && (
            <>
              <dt className="text-soft">{yourSquadHead}</dt>
              <dd>
                {squad.size === 0 ? (
                  emptySquadWords
                ) : (
                  <>
                    {yourSquad.toClub}
                    <ClubShort club={player.club} />
                    {yourSquad.after}
                  </>
                )}
                {squad.countsAs.length > 0 && countsAsWords(squad.countsAs)}
                {squad.notAMidfielder && notAMidfielderWords}
              </dd>
            </>
          )}
        </dl>
        <div className="-mx-3 flex flex-wrap items-center gap-2 border-t border-panel-rule px-3 pt-2">
          {lists !== null &&
            LIST_BUTTONS.map(({ list, words }) => {
              // On it already: the action with nothing to do, outlined grey (plate.md, Colour roles).
              const on = lists?.[list].some(({ playerId }) => playerId === player.playerId) ?? false;
              return (
                <button
                  key={list}
                  type="button"
                  disabled={lists === undefined || change.busy || on}
                  onClick={() => void change.run(() => listChanges.add(leagueId, player.playerId, list))}
                  className={on ? DESK_ACTION_IDLE : DESK_ACTION}
                >
                  {words}
                </button>
              );
            })}
          <Link to={playerCardPath(leagueId, player.playerId)} className="ml-auto inline-flex min-h-tap items-center font-semibold lg:min-h-8">
            {playerCardWords} {foldedGlyph}
          </Link>
        </div>
      </div>
    </Panel>
  );
}

/** Closes the panel of a drafted man as the reader's own undo runs out (S04.81): once `undoUp`
 *  turns true, never when he undoes the pick, which takes his undo away instead. */
function useClosedAfterUndo(undoUp: boolean, drafted: boolean, close: () => void) {
  const wasUp = useRef(undoUp);
  useEffect(() => {
    const turnedUp = undoUp && !wasUp.current;
    wasUp.current = undoUp;
    if (turnedUp && drafted) close();
  }, [undoUp, drafted, close]);
}

/** A season's points in the panel, under its head: "164 in 36 games", the games left off where they
 *  aren't held, and `none` where he has no points that season. */
function SeasonPoints({ head, points, games, none }: { head: string; points: number | null; games: number | null; none: string }) {
  return (
    <>
      <dt className="text-soft">{head}</dt>
      <dd>
        {points === null ? (
          <span className="text-muted">{none}</span>
        ) : (
          <>
            <span className="font-bold text-figure">{figureWords(points)}</span>
            {games !== null && <span className="text-muted">{inGamesWords(games)}</span>}
          </>
        )}
      </dd>
    </>
  );
}
