import type { Changing } from "../../shared/useChange";
import { Notice, PANEL_BODY, Panel, PanelNote } from "../../ui/Panel";
import type { TestGameweek, TestGameweekSeam } from "./seam";
import { fullTimeHint, fullTimeWords, leaguesLeftWords, playFirstHint, playHint, playWords, testGameweekTitle, testGameweekWords } from "./words";

// Test mode's Play a gameweek panel (spec/20 S20.45 to S20.48; #3075, #3084): the admin plays the
// next gameweek, or ends the one under way, in every league at once, and follows it as it goes.
// Shown with test mode's other panels (../TestModePanel.tsx), so on staging only.

export function TestGameweekPanel({ seam, change }: { seam: TestGameweekSeam; change: Changing }) {
  const latest = seam.useLatest();
  return (
    <Panel title={testGameweekTitle}>
      <div className={PANEL_BODY}>
        <button type="button" onClick={() => void change.run(seam.play, () => {})} disabled={change.busy} className="secondary-action self-start">
          {playWords}
        </button>
        {latest && <Progress latest={latest} />}
      </div>
      <PanelNote edge="b">{playHint}</PanelNote>
      <PanelNote edge="b">{playFirstHint}</PanelNote>
      <div className={`${PANEL_BODY} border-t border-panel-rule`}>
        <button type="button" onClick={() => void change.run(seam.fullTime, () => {})} disabled={change.busy} className="secondary-action self-start">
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
      {latest.problem !== null && <span>{latest.problem}</span>}
      {latest.leaguesLeft.length > 0 && <span>{leaguesLeftWords(latest.leaguesLeft)}</span>}
    </>
  );
}
