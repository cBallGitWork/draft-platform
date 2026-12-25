import { useId, useState } from "react";
import { useChange } from "../../shared/useChange";
import { Panel, Problem } from "../../ui/Panel";
import { PositionChip } from "../../ui/PositionChip";
import { TickBox } from "../../ui/TickBox";
import type { AdminSeam, PlayedMatch } from "../seam";
import { giveBackWords, goalTitle, noFigureWords, ownGoalChoiceWords, ownGoalPickWords, saveWords, sportmonksNote, whoScoredWords, winningGoalWords } from "./words";

// The picked goal beside its match (#3967, part of #2335; spec/07 S07.11, S07.18, S07.19, S07.20;
// docs/design/approved/admin-matches/1440-goal.png and 1440-goal-given.png): who scored it, from its
// side's men who had been on by then with Sportmonks' scorer named, or an own goal by a man on the other
// side; the winning goal tick, only on the winners' goal that isn't an own goal; and the way back to
// Sportmonks' scorer. Once the match locks the panel only shows the goal.

type Goal = PlayedMatch["goals"][number];
type Answer = NonNullable<Goal["answer"]>;
/** Who he says scored it: a man on its side, or an own goal by a man on the other, none picked yet. */
type Choice = { own: false; to: number } | { own: true; to: number | null };

export function GoalPanel({ seam, fixtureCode, goal, answer, clubOf, otherClub, locked }: {
  seam: AdminSeam;
  fixtureCode: number;
  goal: Goal & { scorer: NonNullable<Goal["scorer"]>; sportmonks: NonNullable<Goal["sportmonks"]> };
  answer: Answer;
  clubOf: (clubCode: number | null) => string;
  otherClub: string;
  locked: boolean;
}) {
  const change = useChange();
  const name = useId();
  const held: Choice = { own: goal.ownGoal, to: goal.scorer.playerCode };
  const [choice, choose] = useState<Choice>(held);
  const [ticked, tick] = useState(goal.winner);
  const scorerChanged = choice.own !== held.own || choice.to !== held.to;
  const tickShows = answer.canWin && !choice.own;
  const ticking = tickShows && ticked && !goal.winner;
  const changed = (scorerChanged && choice.to !== null) || ticking;

  async function save() {
    const { eventId } = goal;
    if (scorerChanged && choice.to !== null) {
      const refused = choice.own
        ? await seam.makeOwnGoal(fixtureCode, eventId, choice.to)
        : choice.to === goal.sportmonks.playerCode
          ? await seam.giveGoalBack(fixtureCode, eventId)
          : await seam.moveGoal(fixtureCode, eventId, choice.to);
      if (refused !== null) return refused;
    }
    return ticking ? seam.tickWinningGoal(fixtureCode, eventId) : null;
  }
  function giveBack() {
    void change.run(() => seam.giveGoalBack(fixtureCode, goal.eventId)).then((made) => {
      if (made) choose({ own: false, to: goal.sportmonks.playerCode });
    });
  }

  return (
    <Panel title={goalTitle(goal.scorer.name, goal.minute)} aside={<span className="text-soft">{clubOf(goal.clubCode)}</span>}>
      <p className="flex h-row items-center bg-head px-3 font-bold text-ground">{whoScoredWords}</p>
      <div role="radiogroup" aria-label={whoScoredWords}>
        {answer.men.map((man) => (
          <label key={man.playerCode} className="flex min-h-tap items-center gap-3 border-b border-panel-rule px-3 lg:min-h-row">
            <input type="radio" name={name} className="radio-well" disabled={locked} checked={!choice.own && choice.to === man.playerCode} onChange={() => choose({ own: false, to: man.playerCode })} />
            <span className="w-12 shrink-0">{man.position === null ? noFigureWords : <PositionChip label={man.position} />}</span>
            <span className="min-w-0 font-semibold wrap-anywhere">{man.name}</span>
            {man.playerCode === goal.sportmonks.playerCode && <span className="ml-auto text-soft">{sportmonksNote}</span>}
          </label>
        ))}
        <span className="flex min-h-tap items-center gap-3 border-b border-panel-rule px-3">
          <label className="flex items-center gap-3 font-semibold">
            <input type="radio" name={name} className="radio-well" disabled={locked} checked={choice.own} onChange={() => choose({ own: true, to: choice.own ? choice.to : null })} />
            {ownGoalChoiceWords}
          </label>
          <select
            aria-label={ownGoalPickWords(otherClub)}
            disabled={locked}
            value={choice.own && choice.to !== null ? String(choice.to) : ""}
            onChange={(event) => choose({ own: true, to: event.target.value === "" ? null : Number(event.target.value) })}
            className="text-box ml-auto"
          >
            <option value="">{ownGoalPickWords(otherClub)}</option>
            {answer.otherMen.map((man) => (
              <option key={man.playerCode} value={man.playerCode}>
                {man.name}
              </option>
            ))}
          </select>
        </span>
      </div>
      {tickShows && (
        <span className="flex border-b border-panel-rule px-3">
          {/* Ticking another goal takes it off this one: there is no unticking it (S07.11). */}
          <TickBox checked={ticked} disabled={locked || goal.winner} onChange={tick}>
            {winningGoalWords}
          </TickBox>
        </span>
      )}
      {!locked && (
        <span className="flex justify-end gap-2 p-3">
          {goal.moved && (
            <button type="button" disabled={change.busy} onClick={giveBack} className="secondary-action">
              {giveBackWords(goal.sportmonks.name)}
            </button>
          )}
          <button type="button" disabled={change.busy || !changed} onClick={() => void change.run(save)} className={changed ? "action" : "action-idle"}>
            {saveWords}
          </button>
        </span>
      )}
      <Problem problem={change.problem} />
    </Panel>
  );
}
