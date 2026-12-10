import { useState, type FormEvent } from "react";
import { Notice, PANEL_BODY, Panel, PanelNote } from "../ui/Panel";
import { LabelledField, NumberField } from "./fields";
import { gameweekTyped, type MovePanelProps } from "./MatchMovePanels";
import { deadlineSetWords, moveGameweekLabel, setDeadlineHint, setDeadlineWords, testDeadlineLabel, testModeTitle } from "./words";

// Test mode's panel (spec/20 S20.25, S20.26; #3081): on staging only, the admin's tools for moving
// time on, its first setting a gameweek's deadline. Shown only while the server says test mode is
// on; the server refuses anyone but the admin, and refuses even him on the live site. The
// dashboard's approved picture (docs/design/approved/admin/) has no test mode panel yet: this copies
// its other panels.

/** The panel, while test mode is on; nothing otherwise, or while that loads. */
export function TestMode({ seam, change }: MovePanelProps) {
  const on = seam.useTestModeOn();
  return on === true ? <SetDeadline seam={seam} change={change} /> : null;
}

function SetDeadline({ seam, change }: MovePanelProps) {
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
    <Panel title={testModeTitle}>
      <form onSubmit={submit} className={PANEL_BODY}>
        <NumberField id="test-gameweek" label={moveGameweekLabel} value={typedGameweek} onChange={setTypedGameweek} />
        <LabelledField id="test-deadline" label={testDeadlineLabel}>
          <input id="test-deadline" type="datetime-local" required value={typedAt} onChange={(event) => setTypedAt(event.target.value)} className="text-box" />
        </LabelledField>
        <button type="submit" disabled={change.busy || gameweek === null || deadline === null} className="secondary-action self-start">
          {setDeadlineWords}
        </button>
        {setFor !== null && <Notice>{deadlineSetWords(setFor)}</Notice>}
      </form>
      <PanelNote edge="b">{setDeadlineHint}</PanelNote>
    </Panel>
  );
}
