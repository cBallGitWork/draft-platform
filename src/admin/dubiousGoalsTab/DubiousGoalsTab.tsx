import { useEffect, useRef, useState, type RefObject } from "react";
import { useChange } from "../../shared/useChange";
import { useNowEachMinute } from "../../shared/useMinute";
import { ColumnHeads, DESK_ONLY_CELL } from "../../ui/ColumnHeads";
import { ClubShort } from "../../ui/ClubName";
import { Loading, PAGE_STACK, Panel, PanelNote, Problem, Status } from "../../ui/Panel";
import { PickButton, PickRow } from "../../ui/PickRow";
import type { AdminSeam } from "../seam";
import { loadingWords, moreAsksWords } from "../words";
import { GoalPanel } from "./GoalPanel";
import type { DubiousGoal, DubiousGoalsSeam } from "./seam";
import {
  countsUntilWords,
  goalMinuteWords,
  goneWords,
  locksShort,
  betweenWords,
  noneWaitingWords,
  openGoalLabel,
  pickWords,
  refusedWords,
  scorerWords,
  settledWords,
  waitingColumns,
  waitingTitle,
} from "./words";

// The dashboard's Dubious goals tab (spec/24 S24.19 to S24.29, #2814;
// docs/design/approved/admin/1440-dubious-goals.png): the goals whose assist the rules can't be sure
// of, soonest to lock first, and the open one beside them to settle, once for every league.

const keyOf = ({ fixtureCode, eventId }: DubiousGoal) => `${fixtureCode}-${eventId}`;

export function DubiousGoalsTab({ seam }: { seam: AdminSeam }) {
  const held = seam.dubiousGoals.useWaiting();
  return <div className={PAGE_STACK}>{held === undefined ? <Loading>{loadingWords}</Loading> : <WaitingGoals {...held} settle={seam.dubiousGoals.settle} />}</div>;
}

/** The goal open, and where it was in the list: once it has gone, the one that takes its place opens. */
type Opened = { goal: DubiousGoal; index: number };

function WaitingGoals({ goals, more, settle }: { goals: readonly DubiousGoal[]; more: boolean; settle: DubiousGoalsSeam["settle"] }) {
  const now = useNowEachMinute();
  const change = useChange();
  const [opened, open] = useState<Opened | null>(null);
  /** The goal he last asked to settle, which a refusal is about. */
  const [asked, ask] = useState<DubiousGoal | null>(null);
  const [outcome, say] = useState<string | null>(null);

  const stillAt = opened === null ? -1 : goals.findIndex((goal) => keyOf(goal) === keyOf(opened.goal));
  const index = stillAt === -1 ? Math.min(opened?.index ?? 0, goals.length - 1) : stillAt;
  const goal = goals[index];
  // Held, so a goal moving up the list never swaps the one he is about to settle.
  if (goal !== undefined && (opened === null || stillAt === -1 || opened.index !== index)) open({ goal, index });
  if (goal === undefined && opened !== null) open(null);
  // Not of one he asked to settle: what came of that is said as its answer lands.
  if (opened !== null && stillAt === -1 && (asked === null || keyOf(asked) !== keyOf(opened.goal))) say(goneWords(opened.goal));

  const goalKey = goal === undefined ? null : keyOf(goal);
  const landing = useFocusKept(goalKey);
  /** How many times he has opened a goal from the list, each bringing its panel into sight: on a phone it sits under the list. */
  const [picks, setPicks] = useState(0);
  useEffect(() => {
    if (picks > 0) landing.current?.closest("section")?.scrollIntoView({ block: "nearest" });
  }, [picks, landing]);
  const refusedHere = asked !== null && keyOf(asked) === goalKey;

  function show(next: Opened) {
    open(next);
    setPicks(picks + 1);
    say(null);
    if (change.busy) return;
    change.clear();
    ask(null);
  }
  async function settleIt(answered: DubiousGoal, assister: DubiousGoal["pick"]["assister"]) {
    if (change.busy) return;
    ask(answered);
    say(null);
    const { fixtureCode, eventId } = answered;
    if (await change.run(() => settle({ fixtureCode, eventId, assisterId: assister?.playerId ?? null }))) say(settledWords(answered, assister?.name ?? null));
  }

  return (
    <div className="grid items-start gap-2 xl:grid-cols-5">
      <Panel title={waitingTitle} aside={goals.length > 0 && <span className="text-soft">{countsUntilWords}</span>} className="xl:col-span-2">
        {goal === undefined ? (
          <p ref={landing} tabIndex={-1} className="px-3 py-2 text-muted">
            {noneWaitingWords}
          </p>
        ) : (
          <GoalsTable goals={goals} open={goal} show={show} now={now} />
        )}
        {more && <PanelNote>{moreAsksWords}</PanelNote>}
        <Status words={outcome} className="px-3 py-2 text-soft" />
        {asked !== null && !refusedHere && <Problem problem={change.problem === null ? null : refusedWords(asked, change.problem)} />}
      </Panel>
      {goal !== undefined && (
        // Keyed on the goal, so the next one starts from its own rules' pick.
        <GoalPanel
          key={goalKey}
          goal={goal}
          now={now}
          titleRef={landing}
          busy={change.busy}
          problem={refusedHere ? change.problem : null}
          settle={(assister) => void settleIt(goal, assister)}
          className="xl:col-span-3"
        />
      )}
    </div>
  );
}

/** Where the keyboard lands when the goal that held it leaves the list and another opens, or none
 *  does (S12.14): only where its going left the focus nowhere. */
function useFocusKept(goalKey: string | null): RefObject<(HTMLElement & HTMLParagraphElement) | null> {
  const landing = useRef<HTMLElement & HTMLParagraphElement>(null);
  const before = useRef(goalKey);
  useEffect(() => {
    const changed = before.current !== null && before.current !== goalKey;
    before.current = goalKey;
    if (changed && document.activeElement === document.body) landing.current?.focus();
  }, [goalKey]);
  return landing;
}

const cell = (column: keyof typeof waitingColumns) => `px-3 py-1 text-left${column === "club" || column === "match" ? ` ${DESK_ONLY_CELL}` : ""}`;

function GoalsTable({ goals, open, show, now }: { goals: readonly DubiousGoal[]; open: DubiousGoal; show: (next: Opened) => void; now: number }) {
  return (
    <table aria-label={waitingTitle} className="w-full border-collapse">
      <ColumnHeads columns={waitingColumns} classOf={cell} />
      <tbody>
        {goals.map((goal, index) => (
          <PickRow key={keyOf(goal)} picked={goal === open}>
            <th scope="row" className={`${cell("goal")} font-normal`}>
              <span className="flex items-baseline gap-1.5">
                <span className="w-5 shrink-0 text-right text-muted">{goal.scorer?.number}</span>
                <PickButton picked={goal === open} label={openGoalLabel(goal)} onPick={() => show({ goal, index })}>
                  <span className="font-semibold">{scorerWords(goal)}</span> <span className="whitespace-nowrap text-soft">{goalMinuteWords(goal)}</span>
                </PickButton>
              </span>
            </th>
            <td className={`${cell("club")} text-soft`}>{goal.club}</td>
            <td className={`${cell("match")} whitespace-nowrap text-soft`}><ClubShort club={goal.home} /> {betweenWords(goal)} <ClubShort club={goal.away} /></td>
            <td className={cell("pick")}>{pickWords(goal)}</td>
            <td className={`${cell("locks")} text-soft`}>{locksShort(goal.closesAt, now)}</td>
          </PickRow>
        ))}
      </tbody>
    </table>
  );
}
