import { Link } from "@tanstack/react-router";
import { useState } from "react";
import type { EveryTeamClaimsLink } from "../myTeam/claims/paths";
import { Confirm } from "../ui/Confirm";
import { PANEL_BODY, Panel, Problem } from "../ui/Panel";
import { PanelFacts } from "../ui/PanelFacts";
import { useChange } from "../shared/useChange";
import { figureWords, noFigureWords } from "../shared/words";
import { whenWords } from "../shared/when/words";
import type { LeagueGameweeksView, WaiversNow } from "./seam";
import { runNowWords, waiversFactWords, waiversPanelTitle } from "./words";

/** The Waivers panel under This season (docs/design/approved/commissioner-gameweeks; spec/08
 *  `S08.31`): free agency's state, the next run and the claims due, with See them › to every team's
 *  claims at `claimsLink` (Transactions, or League settings for a commissioner with no team), then Run waivers now, the secondary action, with its line; pressed, its confirm in its
 *  place, counting the claims a run now would decide; in the lock, greyed with the lock's line. */
export function WaiversPanel({
  waivers,
  runWaiversNow,
  claimsLink,
}: {
  waivers: WaiversNow;
  runWaiversNow: LeagueGameweeksView["runWaiversNow"];
  claimsLink?: EveryTeamClaimsLink;
}) {
  const [confirming, setConfirming] = useState(false);
  const { busy, problem, run } = useChange();
  const locked = waivers.underWay !== null;

  async function runThem() {
    if (await run(runWaiversNow)) setConfirming(false);
  }

  return (
    <Panel title={waiversPanelTitle}>
      <PanelFacts
        facts={[
          [waiversFactWords.freeAgency, waiversFactWords.freeAgencyStates[waivers.freeAgency]],
          [waiversFactWords.nextRun, waivers.nextRun === null ? noFigureWords : whenWords(waivers.nextRun)],
          [
            waiversFactWords.claimsDue,
            <>
              <span className="text-figure">{figureWords(waivers.claimsDue)}</span>
              {claimsLink && (
                <Link {...claimsLink} className="ml-2 inline-flex min-h-tap min-w-tap items-center lg:min-h-0 lg:min-w-0">
                  {waiversFactWords.seeThem}
                </Link>
              )}
            </>,
          ],
        ]}
      />
      <div className={`${PANEL_BODY} rule-controls items-start`}>
        <Problem problem={problem} />
        {confirming && !locked ? (
          <Confirm
            question={runNowWords.confirm(waivers.claimsDue)}
            yes={runNowWords.yes}
            no={runNowWords.no}
            busy={busy}
            onYes={() => void runThem()}
            onNo={() => setConfirming(false)}
            plain
          />
        ) : (
          <>
            <button type="button" disabled={locked} onClick={() => setConfirming(true)} className="secondary-action disabled:border-muted disabled:text-muted">
              {runNowWords.button}
            </button>
            <p>{waivers.underWay === null ? runNowWords.line : runNowWords.locked(waivers.underWay)}</p>
          </>
        )}
      </div>
    </Panel>
  );
}
