import { useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { cancelWords } from "../shared/controls/words";
import { useChange } from "../shared/useChange";
import { Confirm } from "../ui/Confirm";
import { PANEL_BODY, Panel, Problem } from "../ui/Panel";
import type { LeagueSettingsSeam } from "./seam";
import { keepTeamWords } from "./handOn/words";
import { confirmStepDown, stepDownHint, stepDownWords } from "./stepDown/words";

/** The co-commissioner's Step down, beside the League panel in place of Hand the league on
 *  (docs/design/approved/settings/1440-league-co-commissioner.png). It asks first, as Hand it on
 *  does, and the league then has no co-commissioner (S25.10). Its refusal shows by it. */
export function StepDownPanel({ league, seam }: { league: LeagueSummary; seam: LeagueSettingsSeam }) {
  const [confirming, setConfirming] = useState(false);
  const { busy, problem, run } = useChange();
  if (!league.roles.includes("co-commissioner")) return null;

  const hint = `${stepDownHint}${league.teamName === null ? "" : ` ${keepTeamWords}`}`;
  async function stepDown() {
    setConfirming(false);
    await run(() => seam.stepDownAsCoCommissioner(league.leagueId));
  }

  return (
    <Panel title={stepDownWords}>
      <div className={PANEL_BODY}>
        {confirming ? (
          <Confirm question={confirmStepDown(league.name)} note={<p>{hint}</p>} yes={stepDownWords} no={cancelWords} busy={busy} onYes={() => void stepDown()} onNo={() => setConfirming(false)} />
        ) : (
          <>
            <p>{hint}</p>
            <button type="button" disabled={busy} onClick={() => setConfirming(true)} className="secondary-action self-start">
              {stepDownWords}
            </button>
          </>
        )}
        <Problem problem={problem} />
      </div>
    </Panel>
  );
}
