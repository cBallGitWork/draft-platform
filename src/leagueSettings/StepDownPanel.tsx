import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { useChange } from "../shared/useChange";
import { ConfirmButton } from "../ui/ConfirmButton";
import { PANEL_BODY, Panel, Problem } from "../ui/Panel";
import type { LeagueSettingsSeam } from "./seam";
import { keepTeamWords } from "./handOn/words";
import { confirmStepDown, stepDownHint, stepDownWords } from "./stepDown/words";

/** The co-commissioner's Step down, beside the League panel in place of Hand the league on
 *  (docs/design/approved/settings/1440-league-co-commissioner.png). It asks first, as Hand it on
 *  does, and the league then has no co-commissioner (S25.10). Its refusal shows by it. */
export function StepDownPanel({ league, seam }: { league: LeagueSummary; seam: LeagueSettingsSeam }) {
  const { busy, problem, run } = useChange();
  if (!league.roles.includes("co-commissioner")) return null;

  const hint = <p>{`${stepDownHint}${league.teamName === null ? "" : ` ${keepTeamWords}`}`}</p>;
  return (
    <Panel title={stepDownWords}>
      <div className={PANEL_BODY}>
        <ConfirmButton
          label={stepDownWords}
          asked={{ question: confirmStepDown(league.name), note: hint, yes: stepDownWords }}
          disabled={busy}
          onYes={() => void run(() => seam.stepDownAsCoCommissioner(league.leagueId))}
          around={(button) => (
            <>
              {hint}
              {button}
            </>
          )}
        />
        <Problem problem={problem} />
      </div>
    </Panel>
  );
}
