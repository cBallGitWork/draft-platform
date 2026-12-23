import { useState } from "react";
import { useChange } from "../../shared/useChange";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { Notice, PANEL_BODY, Panel, PanelNote, Problem } from "../../ui/Panel";
import type { TestGameweek, TestGameweekSeam } from "./seam";
import { fullTimeAsked, fullTimeHint, fullTimeWords, ifStuckWords, leaguesLeftWords, playAsked, playFirstHint, playHint, playWords, testGameweekTitle, testGameweekWords } from "./words";

// Test mode's Play a gameweek panel (spec/20 S20.46 to S20.48, S20.50; #3075, #3084): the admin plays the
// next gameweek, or ends the one under way, in every league at once, and follows it as it goes.
// Shown with test mode's other panels (../testTab/TestTab.tsx), so on staging only. Both ask first. A
// refusal is said under the button pressed, and only until the gameweek moves on.

/** The two ways to move a gameweek on. */
type Start = "play" | "fullTime";

export function TestGameweekPanel({ seam }: { seam: TestGameweekSeam }) {
  const latest = seam.useLatest();
  const change = useChange();
  const stage = latest ? `${latest.gameweek} ${latest.state}` : null;
  const [pressed, setPressed] = useState<{ start: Start; stage: string | null } | null>(null);
  function press(start: Start) {
    setPressed({ start, stage });
    void change.run(seam[start], () => {});
  }
  const problemOf = (start: Start) => (pressed?.start === start && pressed.stage === stage ? change.problem : null);
  return (
    <Panel title={testGameweekTitle}>
      <div className={PANEL_BODY}>
        <ConfirmButton label={playWords} asked={playAsked} disabled={change.busy} onYes={() => press("play")} />
        <Problem problem={problemOf("play")} />
        {latest && <Progress latest={latest} />}
      </div>
      <PanelNote edge="b">{playHint}</PanelNote>
      <PanelNote edge="b">{playFirstHint}</PanelNote>
      <div className={`${PANEL_BODY} border-t border-panel-rule`}>
        <ConfirmButton label={fullTimeWords} asked={fullTimeAsked} disabled={change.busy} onYes={() => press("fullTime")} />
        <Problem problem={problemOf("fullTime")} />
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
