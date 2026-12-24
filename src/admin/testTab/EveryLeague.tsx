import { useState, type FormEvent } from "react";
import { useChange } from "../../shared/useChange";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { Notice, Panel, PanelNote, Problem } from "../../ui/Panel";
import type { AdminSeam } from "../seam";
import { GameweekSteps } from "../testGameweek/GameweekSteps";
import { Step, STEP_BUTTON } from "./Step";
import {
  deadlineSetWords,
  everyLeagueTitle,
  nextDeadlineAsked,
  nextDeadlineDoneWords,
  nextDeadlineHint,
  nextDeadlineWords,
  setDeadlineHint,
  setDeadlineWords,
  testDeadlineLabel,
  testGameweekLabel,
} from "./words";

// The Test tab's left panel: what moves every league on at once (spec/20 S20.26, S20.46 to S20.50).

type StepProps = { seam: AdminSeam };

export function EveryLeague({ seam }: StepProps) {
  return (
    <Panel title={everyLeagueTitle}>
      <GameweekSteps seam={seam.testGameweek} />
      <NextDeadline seam={seam} />
      <SetDeadline seam={seam} />
    </Panel>
  );
}

/** "Next deadline" (#3082): the next gameweek not yet begun locks now, and says which it was. */
function NextDeadline({ seam }: StepProps) {
  const change = useChange();
  const [moved, setMoved] = useState<number | null>(null);
  function moveOn() {
    setMoved(null);
    void change.run(() => seam.nextDeadline(), setMoved);
  }
  return (
    <Step note={nextDeadlineHint} problem={change.problem} said={moved === null ? null : nextDeadlineDoneWords(moved)}>
      <ConfirmButton label={nextDeadlineWords} asked={nextDeadlineAsked} disabled={change.busy} onYes={moveOn} className={STEP_BUTTON} />
    </Step>
  );
}

/** A whole gameweek number typed, or null for none. */
const gameweekTyped = (typed: string) => (/^\d+$/.test(typed.trim()) ? Number(typed) : null);

/** Sets one gameweek's deadline to the time typed (#3081). */
function SetDeadline({ seam }: StepProps) {
  const change = useChange();
  const [typedGameweek, setTypedGameweek] = useState("");
  const [typedAt, setTypedAt] = useState("");
  const [setFor, setSetFor] = useState<number | null>(null);
  const gameweek = gameweekTyped(typedGameweek);
  // Read in the admin's own zone, as the box shows it.
  const deadline = typedAt === "" ? null : new Date(typedAt).getTime();
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (gameweek === null || deadline === null) return;
    setSetFor(null);
    void change.run(() => seam.setDeadline(gameweek, deadline)).then((made) => made && setSetFor(gameweek));
  }
  return (
    <>
      <form onSubmit={submit} className="flex flex-col gap-2 px-3 py-2">
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="test-gameweek" className="text-soft">
            {testGameweekLabel}
          </label>
          <input id="test-gameweek" type="number" required value={typedGameweek} onChange={(event) => setTypedGameweek(event.target.value)} className="text-box w-14" />
          <label htmlFor="test-deadline" className="text-soft">
            {testDeadlineLabel}
          </label>
          <input id="test-deadline" type="datetime-local" required value={typedAt} onChange={(event) => setTypedAt(event.target.value)} className="text-box" />
          <button type="submit" disabled={change.busy || gameweek === null || deadline === null} className="secondary-action ml-auto">
            {setDeadlineWords}
          </button>
        </div>
        <Problem problem={change.problem} />
        {setFor !== null && <Notice>{deadlineSetWords(setFor)}</Notice>}
      </form>
      <PanelNote edge="b">{setDeadlineHint}</PanelNote>
    </>
  );
}
