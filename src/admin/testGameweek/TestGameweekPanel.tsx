import { useState } from "react";
import { useChange } from "../../shared/useChange";
import { Notice, PANEL_BODY, Panel, PanelNote, Problem } from "../../ui/Panel";
import type { TestGameweek, TestGameweekSeam } from "./seam";
import { fullTimeHint, fullTimeWords, ifStuckWords, leaguesLeftWords, playFirstHint, playHint, playWords, testGameweekTitle, testGameweekWords } from "./words";

// Test mode's Play a gameweek panel (spec/20 S20.46 to S20.48, S20.50; #3075, #3084): the admin plays the
// next gameweek, or ends the one under way, in every league at once, and follows it as it goes.
// Shown with test mode's other panels (../testTab/TestTab.tsx), so on staging only. It says a refusal
// itself, being the last on a long page, and only until the gameweek moves on.

export function TestGameweekPanel({ seam }: { seam: TestGameweekSeam }) {
  const latest = seam.useLatest();
  const change = useChange();
  const stage = latest ? `${latest.gameweek} ${latest.state}` : null;
  const [pressedAt, setPressedAt] = useState(stage);
  function press(start: TestGameweekSeam["play"]) {
    setPressedAt(stage);
    void change.run(start, () => {});
  }
  return (
    <Panel title={testGameweekTitle}>
      <Problem problem={pressedAt === stage ? change.problem : null} />
      <div className={PANEL_BODY}>
        <button type="button" onClick={() => press(seam.play)} disabled={change.busy} className="secondary-action self-start">
          {playWords}
        </button>
        {latest && <Progress latest={latest} />}
      </div>
      <PanelNote edge="b">{playHint}</PanelNote>
      <PanelNote edge="b">{playFirstHint}</PanelNote>
      <div className={`${PANEL_BODY} border-t border-panel-rule`}>
        <button type="button" onClick={() => press(seam.fullTime)} disabled={change.busy} className="secondary-action self-start">
          {fullTimeWords}
        </button>
      </div>
      <PanelNote edge="b">{fullTimeHint}</PanelNote>
    </Panel>
  );
}

function Progress({ latest }: { latest: TestGameweek }) {
  return (
    <>
      <Notice>{testGameweekWords(latest)}</Notice>
      {latest.state === "playing" && <span>{ifStuckWords(latest)}</span>}
      {latest.leaguesLeft.length > 0 && <span>{leaguesLeftWords(latest.leaguesLeft)}</span>}
    </>
  );
}
