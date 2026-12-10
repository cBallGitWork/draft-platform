import { useState, type FormEvent } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { Notice, PANEL_BODY, Panel, PanelNote } from "../ui/Panel";
import { LabelledField, NumberField } from "./fields";
import { gameweekTyped, type MovePanelProps } from "./MatchMovePanels";
import {
  deadlineSetWords,
  moveGameweekLabel,
  nextDeadlineDoneWords,
  nextDeadlineHint,
  nextDeadlineWords,
  nextWaiverRunDoneWords,
  nextWaiverRunHint,
  nextWaiverRunWords,
  setDeadlineHint,
  setDeadlineWords,
  testDeadlineLabel,
  testLeagueLabel,
  testModeTitle,
} from "./words";

// Test mode's panel (spec/20 S20.25, S20.26; #3081 to #3083): on staging only, the admin's tools for
// moving time on: setting a gameweek's deadline, moving on to the next deadline, and a league's next
// waiver run. Shown only while the server says test mode is
// on; the server refuses anyone but the admin, and refuses even him on the live site. The
// dashboard's approved picture (docs/design/approved/admin/) has no test mode panel yet: this copies
// its other panels.

/** The panel, while test mode is on; nothing otherwise, or while that loads. */
export function TestMode({ seam, change }: MovePanelProps) {
  const on = seam.useTestModeOn();
  if (on !== true) return null;
  return (
    <Panel title={testModeTitle}>
      <SetDeadline seam={seam} change={change} />
      <NextDeadline seam={seam} change={change} />
      <NextWaiverRun seam={seam} change={change} />
    </Panel>
  );
}

/** "Settle bids", the next waiver run (#3083): the league picked runs its waivers as at its next run time, and says
 *  which time that was. */
function NextWaiverRun({ seam, change }: MovePanelProps) {
  const leagues = seam.useTestLeagues();
  const [picked, setPicked] = useState<Id<"leagues"> | null>(null);
  const [ranAt, setRanAt] = useState<{ at: number | null } | null>(null);
  const leagueId = picked ?? leagues?.[0]?.leagueId ?? null;
  function run() {
    if (leagueId === null) return;
    setRanAt(null);
    void change.run(async () => {
      const answer = await seam.nextWaiverRun(leagueId);
      if (typeof answer === "string") return answer;
      setRanAt({ at: answer });
      return null;
    });
  }
  return (
    <>
      <div className={`${PANEL_BODY} border-t border-panel-rule`}>
        <LabelledField id="test-league" label={testLeagueLabel}>
          <select id="test-league" value={leagueId ?? ""} onChange={(event) => setPicked(event.target.value as Id<"leagues">)} className="text-box">
            {(leagues ?? []).map((league) => (
              <option key={league.leagueId} value={league.leagueId}>
                {league.name}
              </option>
            ))}
          </select>
        </LabelledField>
        <button type="button" onClick={run} disabled={change.busy || leagueId === null} className="secondary-action self-start">
          {nextWaiverRunWords}
        </button>
        {ranAt !== null && <Notice>{nextWaiverRunDoneWords(ranAt.at)}</Notice>}
      </div>
      <PanelNote edge="b">{nextWaiverRunHint}</PanelNote>
    </>
  );
}

/** "Next deadline" (#3082): the next gameweek not yet begun locks now, and says which it was. */
function NextDeadline({ seam, change }: MovePanelProps) {
  const [moved, setMoved] = useState<number | null>(null);
  function moveOn() {
    setMoved(null);
    void change.run(async () => {
      const answer = await seam.nextDeadline();
      if (typeof answer === "string") return answer;
      setMoved(answer);
      return null;
    });
  }
  return (
    <>
      <div className={`${PANEL_BODY} border-t border-panel-rule`}>
        <button type="button" onClick={moveOn} disabled={change.busy} className="secondary-action self-start">
          {nextDeadlineWords}
        </button>
        {moved !== null && <Notice>{nextDeadlineDoneWords(moved)}</Notice>}
      </div>
      <PanelNote edge="b">{nextDeadlineHint}</PanelNote>
    </>
  );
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
    <>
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
    </>
  );
}
