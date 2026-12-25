import { useState } from "react";
import { useChange } from "../../shared/useChange";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { Notice } from "../../ui/Panel";
import { Step, STEP_BUTTON } from "../testTab/Step";
import type { TestGameweek, TestGameweekSeam } from "./seam";
import { fullTimeAsked, fullTimeHint, fullTimeWords, ifStuckWords, leaguesLeftWords, playAsked, playHint, playWords, testGameweekWords } from "./words";

// The Test tab's gameweek (spec/20 S20.46 to S20.48, S20.50; #3075, #3084): how far the one last played or
// ended has got, then playing the next and ending the one under way, in every league at once. Both
// ask first. A refusal is said under the button pressed, and only until the gameweek moves on.

/** The two ways to move a gameweek on. */
type Start = "play" | "fullTime";

export function GameweekSteps({ seam }: { seam: TestGameweekSeam }) {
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
    <>
      {latest && <Progress latest={latest} />}
      <Step note={playHint} problem={problemOf("play")}>
        <ConfirmButton label={playWords} asked={playAsked} disabled={change.busy} onYes={() => press("play")} className={STEP_BUTTON} />
      </Step>
      <Step note={fullTimeHint} problem={problemOf("fullTime")}>
        <ConfirmButton label={fullTimeWords} asked={fullTimeAsked} disabled={change.busy} onYes={() => press("fullTime")} className={STEP_BUTTON} />
      </Step>
    </>
  );
}

function Progress({ latest }: { latest: TestGameweek }) {
  return (
    <>
      <Notice>{testGameweekWords(latest)}</Notice>
      {latest.state === "playing" && <p className="px-3 pt-2">{ifStuckWords(latest)}</p>}
      {latest.leaguesLeft.length > 0 && <p className="px-3 pt-2">{leaguesLeftWords(latest.leaguesLeft)}</p>}
    </>
  );
}
