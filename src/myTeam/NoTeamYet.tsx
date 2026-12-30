import { useId } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { useChange } from "../shared/useChange";
import { NoTeam } from "../ui/NoTeam";
import { PANEL_ACTIONS, Problem } from "../ui/Panel";
import type { MyTeamSeam } from "./seam";
import { makeYourTeamWords } from "./words";

/** A My team tab for someone running no team in the league. The league's commissioner also gets
 *  "Make your team", which makes his team in one press, or is off saying why no team can be made
 *  (S13.23); everyone else is only told he runs none. */
export function NoTeamYet({ title, league, seam }: { title: string; league: LeagueSummary; seam: MyTeamSeam }) {
  return <NoTeam title={title}>{league.roles.includes("commissioner") && <MakeYourTeam league={league} seam={seam} />}</NoTeam>;
}

function MakeYourTeam({ league, seam }: { league: LeagueSummary; seam: MyTeamSeam }) {
  const room = seam.useOwnTeamRoom(league.leagueId);
  const make = seam.useMakeOwnTeam();
  const change = useChange();
  const whyOffId = useId();
  if (!room) return null;
  const off = room.noRoom !== null;
  return (
    <div className={PANEL_ACTIONS}>
      <button
        type="button"
        disabled={change.busy || off}
        aria-describedby={off ? whyOffId : undefined}
        onClick={() => void change.run(() => make(league.leagueId))}
        className="secondary-action"
      >
        {makeYourTeamWords}
      </button>
      {off && (
        <span id={whyOffId} className="text-muted">
          {room.noRoom}
        </span>
      )}
      <Problem problem={change.problem} />
    </div>
  );
}
