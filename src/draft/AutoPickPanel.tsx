import type { Id } from "../../convex/_generated/dataModel";
import { useChange } from "../shared/useChange";
import { Panel, PANEL_BODY, Problem } from "../ui/Panel";
import { pickInRoundOf, roundOf } from "./board";
import { DESK_ACTION } from "./deskAction";
import type { DraftBoard, DraftSeam } from "./seam";
import {
  AUTO_PICK_TITLE,
  autoPickAside,
  missedPicksHead,
  missedPicksWords,
  onAutoPickWords,
  slotWords,
  takeControlBackWords,
  turnOnAutoPickWords,
  type OnAutoPick,
} from "./words";

// The draft room's auto-pick (spec/04, Auto-pick; #1100). Off it, the panel under the queue, as the
// approved picture has it: his missed picks against the league's limit, and "Turn auto-pick on", which
// he can press before the draft or during it, his picks then made at once (Craig, 5 Nov 2026, on
// #1100). On it, the panel goes and a notice under the title bar says so, whether his next pick is
// still his, and the last one made for him, with "Take control back" (S04.29; #4669).
// Nothing shows for someone who runs no team.

/** Why he is on auto-pick, for the notice: with his full clock still to come, it was missed picks
 *  that put him there, or the commissioner when they are under the limit, as nothing else can
 *  (S04.45); else his picks are made at once. Null while he isn't on it or runs no team. */
export function onAutoPickOf(board: DraftBoard, teams: number, onTheClockNow: boolean): OnAutoPick | null {
  const { yourAutoPick, yourTeamId } = board;
  if (yourAutoPick === null || yourTeamId === null || !yourAutoPick.on) return null;
  const { timeouts, limit } = yourAutoPick;
  if (yourAutoPick.fullClock === true) {
    return limit !== null && timeouts >= limit ? { kind: "missed", missed: timeouts, thisOne: onTheClockNow } : { kind: "commissioner", thisOne: onTheClockNow };
  }
  const last = board.picks.filter(({ teamId }) => teamId === yourTeamId).at(-1);
  return { kind: "atOnce", lastAutoSlot: last?.auto ? slotWords(roundOf(last.pick, teams), pickInRoundOf(last.pick, teams)) : null };
}

/** The button that takes him off auto-pick or puts him on it, and why the last press was refused. */
function useSwitch(leagueId: Id<"leagues">, seam: DraftSeam) {
  const changes = seam.useListChanges();
  const change = useChange();
  return { change, press: (on: boolean) => void change.run(() => (on ? changes.takeControlBack(leagueId) : changes.turnOnAutoPick(leagueId))) };
}

/** Under the title bar while he is on auto-pick: why, what comes next, and Take control back straight
 *  after its words. */
export function AutoPickNotice({ leagueId, on, seam }: { leagueId: Id<"leagues">; on: OnAutoPick; seam: DraftSeam }) {
  const { change, press } = useSwitch(leagueId, seam);
  const { lead, rest } = onAutoPickWords(on);
  return (
    <div role="status" className="alert-strip flex flex-wrap items-center gap-x-3 gap-y-1">
      <p>
        <span className="font-bold">{lead}</span> <span className="text-fact">{rest}</span>
      </p>
      <button type="button" disabled={change.busy} onClick={() => press(true)} className={DESK_ACTION}>
        {takeControlBackWords}
      </button>
      <Problem problem={change.problem} className="basis-full" />
    </div>
  );
}

/** Under the queue while he is off auto-pick: his missed picks, and Turn auto-pick on. */
export function AutoPickPanel({ leagueId, board, seam }: { leagueId: Id<"leagues">; board: DraftBoard; seam: DraftSeam }) {
  const { change, press } = useSwitch(leagueId, seam);
  const { yourAutoPick, yourTeamId } = board;
  if (yourAutoPick === null || yourTeamId === null || yourAutoPick.on) return null;
  const { timeouts, limit } = yourAutoPick;
  return (
    <Panel title={AUTO_PICK_TITLE} aside={<span className="text-soft">{autoPickAside}</span>}>
      <Problem problem={change.problem} />
      <div className={PANEL_BODY}>
        <p>
          {missedPicksHead} <span className="font-bold text-figure">{timeouts}</span>
          {limit !== null && ` of ${limit}`}. {missedPicksWords(limit)}
        </p>
        <div>
          <button type="button" disabled={change.busy} onClick={() => press(false)} className={DESK_ACTION}>
            {turnOnAutoPickWords}
          </button>
        </div>
      </div>
    </Panel>
  );
}
