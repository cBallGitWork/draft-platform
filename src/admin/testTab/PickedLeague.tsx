import { useState } from "react";
import { useChange } from "../../shared/useChange";
import { ConfirmButton } from "../../ui/ConfirmButton";
import { Panel } from "../../ui/Panel";
import type { AdminSeam } from "../seam";
import { SignInAsBot } from "../testLeague/SignInAsBot";
import { Step, STEP_BUTTON } from "./Step";
import type { TestTabLeague } from "./LeaguesPanel";
import { leagueResetWords, nextWaiverRunDoneWords, nextWaiverRunHint, nextWaiverRunWords, resetLeagueAsked, resetLeagueHint, resetLeagueWords } from "./words";

/** The Test tab's right panel: what reaches the picked league alone. The caller keys it by league, so
 *  a question, a link or an answer is never left up for another. */
export function PickedLeague({ league, seam }: { league: TestTabLeague; seam: AdminSeam }) {
  return (
    <Panel title={league.name}>
      <SettleBids league={league} seam={seam} />
      {league.bots.length > 0 && <SignInAsBot bots={league.bots} seam={seam.testLeague} />}
      <Reset league={league} seam={seam} />
    </Panel>
  );
}

type JobProps = { league: TestTabLeague; seam: AdminSeam };

/** "Settle bids" (#3083): the league runs its waivers as at its next run time, and says which that was. */
function SettleBids({ league: { leagueId }, seam }: JobProps) {
  const change = useChange();
  const [ranAt, setRanAt] = useState<{ at: number | null } | null>(null);
  function settle() {
    setRanAt(null);
    void change.run(
      () => seam.nextWaiverRun(leagueId),
      (at) => setRanAt({ at }),
    );
  }
  return (
    <Step note={nextWaiverRunHint} problem={change.problem} said={ranAt === null ? null : nextWaiverRunDoneWords(ranAt.at)}>
      <button type="button" onClick={settle} disabled={change.busy} className={STEP_BUTTON}>
        {nextWaiverRunWords}
      </button>
    </Step>
  );
}

/** Resets the league to before its draft (S20.26; #3074). */
function Reset({ league: { leagueId, name }, seam }: JobProps) {
  const change = useChange();
  const [done, setDone] = useState(false);
  function reset() {
    setDone(false);
    void change.run(() => seam.resetLeague(leagueId)).then(setDone);
  }
  return (
    <Step note={resetLeagueHint} problem={change.problem} said={done ? leagueResetWords(name) : null}>
      <ConfirmButton label={resetLeagueWords} asked={resetLeagueAsked(name)} disabled={change.busy} onYes={reset} className="secondary-action" />
    </Step>
  );
}
