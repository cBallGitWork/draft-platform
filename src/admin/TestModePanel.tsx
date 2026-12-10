import { useState, type FormEvent } from "react";
import { Notice, PANEL_BODY, Panel, PanelNote } from "../ui/Panel";
import { LabelledField, NumberField } from "./fields";
import { gameweekTyped, type MovePanelProps } from "./MatchMovePanels";
import type { Id } from "../../convex/_generated/dataModel";
import {
  deadlineSetWords,
  leagueResetWords,
  moreTestLeaguesWords,
  moveGameweekLabel,
  noTestLeaguesWords,
  resetLeagueHint,
  resetLeagueLabel,
  resetLeagueTitle,
  resetLeagueWords,
  setDeadlineHint,
  setDeadlineWords,
  testDeadlineLabel,
  testModeTitle,
} from "./words";

// Test mode's panels (spec/20 S20.25, S20.26; #3081, #3074): on staging only, the admin's tools for
// moving time on, its first setting a gameweek's deadline, and for resetting a league to before its
// draft. Shown only while the server says test mode is
// on; the server refuses anyone but the admin, and refuses even him on the live site. The
// dashboard's approved picture (docs/design/approved/admin/) has no test mode panel yet: this copies
// its other panels.

/** The panels, while test mode is on; nothing otherwise, or while that loads. */
export function TestMode({ seam, change }: MovePanelProps) {
  const on = seam.useTestModeOn();
  return on === true ? (
    <>
      <SetDeadline seam={seam} change={change} />
      <ResetLeague seam={seam} change={change} />
    </>
  ) : null;
}

/** Resets the league picked to before its draft (S20.26; #3074). */
function ResetLeague({ seam, change }: MovePanelProps) {
  const found = seam.useTestLeagues();
  const [picked, setPicked] = useState<Id<"leagues"> | null>(null);
  const [resetName, setResetName] = useState<string | null>(null);
  if (found === undefined) return null;
  const league = found.leagues.find(({ leagueId }) => leagueId === picked) ?? found.leagues[0];
  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (league === undefined) return;
    setResetName(null);
    void change.run(() => seam.resetLeague(league.leagueId)).then((made) => made && setResetName(league.name));
  }
  return (
    <Panel title={resetLeagueTitle}>
      {league === undefined ? (
        <PanelNote edge="b">{noTestLeaguesWords}</PanelNote>
      ) : (
        <form onSubmit={submit} className={PANEL_BODY}>
          <LabelledField id="reset-league" label={resetLeagueLabel}>
            <select id="reset-league" value={league.leagueId} onChange={(event) => setPicked(event.target.value as Id<"leagues">)} className="text-box">
              {found.leagues.map(({ leagueId, name }) => (
                <option key={leagueId} value={leagueId}>
                  {name}
                </option>
              ))}
            </select>
          </LabelledField>
          {found.more && <span>{moreTestLeaguesWords}</span>}
          <button type="submit" disabled={change.busy} className="secondary-action self-start">
            {resetLeagueWords}
          </button>
          {resetName !== null && <Notice>{leagueResetWords(resetName)}</Notice>}
        </form>
      )}
      <PanelNote edge="b">{resetLeagueHint}</PanelNote>
    </Panel>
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
