import { Link } from "@tanstack/react-router";
import { useId, useState, type FormEvent } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { COMMISSIONER_SETTINGS_PATH } from "../frame/menu";
import { SETTINGS_DRAFT_HASH } from "../leagueSettings/paths";
import { toSeconds, type PickClockUnit } from "../leagueSettings/pickClock";
import type { ListedPlayer } from "../scouting/seam";
import type { Change } from "../shared/refusal";
import { useChange } from "../shared/useChange";
import { useLastLoaded } from "../shared/useLastLoaded";
import { Loading, PANEL_BODY, Panel, Problem } from "../ui/Panel";
import { ClubShort } from "../ui/ClubName";
import { AutoPickBox } from "./AutoPickBox";
import { isSlowDraft, pickInRoundOf, roundOf } from "./board";
import { clockStartOf, useCountdown } from "./ClockLeft";
import { DESK_ACTION, DESK_ACTION_IDLE } from "./deskAction";
import { whyNotOf } from "./DraftPlayers";
import type { CommissionerView, DraftBoard, DraftSeam, DraftState } from "./seam";
import { stillToDraft } from "./stillToDraft";
import {
  badPickTimeWords,
  changeStartWords,
  COMMISSIONER_TITLE,
  lastPickWords,
  loadingWords,
  onAutoPickTeamsWords,
  lostPlayerWords,
  lostTeamWords,
  onlyYouWords,
  pauseWords,
  pickForNobodyWords,
  pickForTeamWords,
  pickForWhyNotWords,
  pickForWords,
  pickTimeLabel,
  pickTimeWords,
  resumeWords,
  slotWords,
  startNowWords,
  stopPickingForWords,
  undoLastWords,
  unmanagedWords,
  waitWords,
  whilePausedWords,
  youPickForWords,
} from "./words";

// The draft room's commissioner panel (spec/04, Starting it and The commissioner; #1101), built to
// the approved pictures (docs/design/approved/draft-room/), seen only by whoever runs the league.
// Before the start: start the draft now, "Change the start", which opens League settings' draft
// panel, the start date's one home (Craig, 11 Nov 2026, on #1476), "I'll pick for" each team with
// no manager, and the pick time, which changes League settings' (Craig, 5 Nov 2026, on #1101).
// While it runs: pause or resume, undo the last pick, "Pick for <team>", which takes the player
// selected in the players list for the team on the clock, managed or not (#1475), and the pick
// time, changed only while paused.

type Waiting = Extract<DraftState, { status: "waiting" }>;
/** A draft running, or in the 10 seconds after its last pick, when nothing is on the clock (#1458). */
type Live = Extract<DraftState, { status: "live" | "ending" }>;

export function CommissionerPanel({
  leagueId,
  seam,
  draft,
  paused,
  board,
  selected,
  unselect,
}: {
  leagueId: Id<"leagues">;
  seam: DraftSeam;
  draft: Waiting | Live;
  /** The commissioner has paused the draft (`pausedAtOf`, ClockLeft.tsx). */
  paused: boolean;
  board: DraftBoard;
  /** The player selected in the room's players list, whom Pick for takes. */
  selected: ListedPlayer | null;
  unselect: () => void;
}) {
  // The last answer stays up while the next loads, so a half-typed pick time survives a reload (#1531).
  const view = useLastLoaded(seam.useCommissioner(leagueId), leagueId);
  const changes = seam.useCommissionerChanges();
  const changing = useChange();
  const aside = <span className="text-soft">{onlyYouWords}</span>;
  if (view === undefined) {
    return (
      <Panel title={COMMISSIONER_TITLE} aside={aside}>
        <Loading className="p-3">{loadingWords}</Loading>
      </Panel>
    );
  }
  const run = (change: () => Change) => void changing.run(change);
  return (
    <Panel title={COMMISSIONER_TITLE} aside={aside}>
      <div className={PANEL_BODY}>
        {draft.status === "waiting" ? (
          <>
            <div className="flex flex-wrap gap-2">
              <Action disabled={changing.busy} onClick={() => run(() => changes.start(leagueId))}>
                {startNowWords}
              </Action>
              <Link to={COMMISSIONER_SETTINGS_PATH} hash={SETTINGS_DRAFT_HASH} className={DESK_ACTION}>
                {changeStartWords}
              </Link>
              {view.unmanaged.map(({ teamId, name, marked }) => (
                <Action key={teamId} disabled={changing.busy} onClick={() => run(() => changes.markForCommissioner(leagueId, teamId, !marked))}>
                  {marked ? stopPickingForWords(name) : pickForTeamWords(name)}
                </Action>
              ))}
            </div>
            {view.unmanaged.map(({ teamId, name, marked }) => (
              <p key={teamId} className="text-soft">
                {marked ? youPickForWords(name) : unmanagedWords(name)}
              </p>
            ))}
          </>
        ) : (
          <LiveActions
            leagueId={leagueId}
            seam={seam}
            draft={draft}
            board={board}
            selected={selected}
            busy={changing.busy}
            paused={paused}
            pause={() => run(() => (paused ? changes.resume(leagueId) : changes.pause(leagueId)))}
            undo={(pick) => run(() => changes.undo(leagueId, pick))}
            view={view}
            putOnAutoPick={(teamId) => run(() => changes.putOnAutoPick(leagueId, teamId))}
            pickFor={(code) => draft.status === "live" && void changing.run(() => changes.pickFor(leagueId, draft.onTheClock.teamId, draft.onTheClock.pick, code)).then((made) => made && unselect())}
          />
        )}
        <PickTime
          seconds={view.pickSeconds}
          open={draft.status === "waiting" || paused}
          busy={changing.busy}
          save={(pickSeconds) => changing.run(() => changes.setPickTime(leagueId, pickSeconds))}
        />
        <Problem problem={changing.problem} />
      </div>
    </Panel>
  );
}

/** While the draft runs: pause or resume it, undo the last pick, and pick for the team on the clock
 *  with the selected player, greyed by that team's squad rules, not his own (Craig, 5 Nov 2026, on
 *  #1101), saying why when that team can't take him; then the last pick; then a team box and "Put
 *  on auto-pick", for any team, on the clock or not, when it has a manager, isn't on it already
 *  and isn't his own, which has its Auto-pick panel (S04.45; #4702), and under them the teams he
 *  has on it (#4786). */
function LiveActions({
  leagueId,
  seam,
  draft,
  board,
  view,
  selected,
  busy,
  paused,
  pause,
  undo,
  putOnAutoPick,
  pickFor,
}: {
  leagueId: Id<"leagues">;
  seam: DraftSeam;
  draft: Live;
  board: DraftBoard;
  view: CommissionerView;
  selected: ListedPlayer | null;
  busy: boolean;
  paused: boolean;
  pause: () => void;
  undo: (pick: number) => void;
  putOnAutoPick: (teamId: Id<"teams">) => void;
  pickFor: (playerId: number) => void;
}) {
  const greyed = seam.useGreyedOnTheClock(leagueId);
  // No team is on the clock in the 10 seconds after the last pick, so there is no one to pick for.
  const onTheClock = draft.status === "live" ? draft.onTheClock : null;
  const team = onTheClock?.name ?? null;
  // Pick for waits, counting down, while the last pick can still be undone (S04.60).
  const waitLeft = useCountdown(draft.status === "live" ? clockStartOf(draft.clock) : null);
  const managed = draft.order.filter(({ teamId }) => teamId !== board.yourTeamId && !view.unmanaged.some((each) => each.teamId === teamId));
  // None once the last pick is in, as the draft is over.
  const forAutoPick = onTheClock === null ? [] : managed.filter(({ teamId }) => !view.onAutoPick.includes(teamId));
  const onAutoPick = managed.filter(({ teamId }) => view.onAutoPick.includes(teamId));
  const last = board.picks.at(-1);
  // Why the team on the clock can't take him (whyNotOf).
  const whyNot = selected === null ? null : whyNotOf(selected, greyed?.find(({ playerId }) => playerId === selected.playerId)?.reason);
  return (
    <>
      <div className="flex flex-wrap gap-2">
        <Action disabled={busy} onClick={pause}>
          {paused ? resumeWords : pauseWords}
        </Action>
        <Action disabled={busy || last === undefined} onClick={() => last !== undefined && undo(last.pick)}>
          {undoLastWords}
        </Action>
        {team !== null && (
          <Action
            disabled={busy || selected === null || greyed === undefined || whyNot !== null || waitLeft !== null}
            onClick={() => selected !== null && pickFor(selected.playerId)}
          >
            {waitLeft === null ? pickForWords(team) : waitWords(pickForWords(team), waitLeft)}
          </Action>
        )}
      </div>
      {team !== null && selected === null && <p className="text-soft">{pickForNobodyWords}</p>}
      {team !== null && selected !== null && whyNot !== null && <p className="text-soft">{pickForWhyNotWords(selected.name, team, whyNot, stillToDraft(view.onTheClockNeeds, selected.positions))}</p>}
      <LastPick draft={draft} board={board} />
      {forAutoPick.length > 0 && <AutoPickBox teams={forAutoPick} busy={busy} putOnAutoPick={putOnAutoPick} />}
      {onAutoPick.length > 0 && <p className="text-soft">{onAutoPickTeamsWords(onAutoPick.map(({ name }) => name))}</p>}
    </>
  );
}

function Action({ disabled, onClick, children }: { disabled: boolean; onClick: () => void; children: string }) {
  return (
    // Greyed, the action with nothing to do (plate.md, Colour roles), as the pick panel's are.
    <button type="button" disabled={disabled} onClick={onClick} className={disabled ? DESK_ACTION_IDLE : DESK_ACTION}>
      {children}
    </button>
  );
}

/** Who made the last pick, whom they took, and its slot: "Last pick: Show Me Your Moyes took Gordon NEW, 4.02",
 *  and in a slow draft when. */
function LastPick({ draft, board }: { draft: Live; board: DraftBoard }) {
  const last = board.picks.at(-1);
  if (last === undefined) return null;
  const team = draft.order.find((each) => each.teamId === last.teamId)?.name ?? lostTeamWords;
  const teams = draft.order.length;
  const { player } = last;
  const at = isSlowDraft(board.pickSeconds) ? board.lastPickAt : null;
  const { toPlayer, after } = lastPickWords(team, player?.name ?? lostPlayerWords, slotWords(roundOf(last.pick, teams), pickInRoundOf(last.pick, teams)), at);
  return (
    <p className="text-soft">
      {toPlayer}
      {player !== null && (
        <>
          {" "}
          <ClubShort club={{ name: player.clubName, shortName: player.clubShortName }} />
        </>
      )}
      {after}
    </p>
  );
}

const UNITS: Record<string, PickClockUnit> = { "": "seconds", s: "seconds", m: "minutes", h: "hours" };

/** A typed pick time in whole seconds, "90s", "2m", "8h" or a bare 90; null for anything else. */
function secondsFrom(typed: string): number | null {
  const found = /^\s*(\d+(?:\.\d+)?)\s*([smh]?)\s*$/i.exec(typed);
  return found === null ? null : Math.round(toSeconds(Number(found[1]), UNITS[found[2].toLowerCase()]));
}

/** The pick time's box: typed as "90s", "2m" or "8h" and saved on Enter or on leaving it, where
 *  `open`; otherwise greyed, to be changed while paused. */
function PickTime({ seconds, open, busy, save }: { seconds: number; open: boolean; busy: boolean; save: (seconds: number) => Promise<boolean> }) {
  const id = useId();
  const shown = pickTimeWords(seconds);
  const [typed, setTyped] = useState(shown);
  const [held, setHeld] = useState(shown);
  const [bad, setBad] = useState(false);
  // The time last sent, so leaving the box after Enter doesn't send it again.
  const [sent, setSent] = useState(seconds);
  if (held !== shown) {
    setHeld(shown);
    setTyped(shown);
    setSent(seconds);
  }
  function submit(event?: FormEvent) {
    event?.preventDefault();
    const next = secondsFrom(typed);
    setBad(next === null);
    if (next === null || next === sent) return;
    setSent(next);
    void save(next).then((saved) => {
      if (saved) return;
      setTyped(shown);
      setSent(seconds);
    });
  }
  return (
    <form onSubmit={submit} className="flex flex-col gap-1">
      <div className="flex items-center gap-3">
        <label htmlFor={id} className="text-soft">
          {pickTimeLabel}
        </label>
        <input
          id={id}
          value={typed}
          disabled={!open || busy}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={() => submit()}
          className="text-box w-number-box disabled:border-muted disabled:text-muted lg:min-h-row lg:text-data"
        />
        {!open && <span className="text-soft">{whilePausedWords}</span>}
      </div>
      <Problem problem={bad ? badPickTimeWords : null} />
    </form>
  );
}
