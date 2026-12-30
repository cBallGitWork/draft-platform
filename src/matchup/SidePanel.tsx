import { useState } from "react";
import type { MatchupSide } from "../../convex/matchup/matchupShape";
import { LEAGUE_AVERAGE } from "../../convex/table/roundRobin";
import { RunsSwitch } from "../myTeam/tactics/TacticsControls";
import { TeamLink } from "../myTeam/TeamLink";
import { useDesk } from "../shared/useRevealOnPhone";
import { AutoTeamChip } from "../ui/AutoTeamChip";
import { Panel, PanelNote } from "../ui/Panel";
import type { Picking } from "./PlayerTile";
import { SidePitch } from "./SidePitch";
import { averageWords, customFormationWords, leagueAverageWords, LINEUP_TITLE } from "./words";

// One side of a scored matchup (spec/10, The matchup, as a live match), as the approved picture
// draws it: a "Line-up" panel (its team's name on a phone, the names being a screen above, #4530,
// a link opening its team, S12.68), its team's "Auto team" tag beside the title while nobody runs it, then its Runs switch and
// formation, its pitch and bench; or the league's average.

/** A side's panel, named by its team for screen readers: tapping a man opens his breakdown (#798).
 *  Its pitch's runs show until its own switch hides them, one on each side (spec/05 Runs; Craig,
 *  6 Nov 2026, #850); a `classic` league has no runs and no formation (spec/22 `S22.8`). */
export function SidePanel({ leagueId, side, classic, picking }: { leagueId: string; side: MatchupSide; classic: boolean; picking: Picking }) {
  const [runsShown, setRunsShown] = useState(true);
  const desk = useDesk();
  if (side.kind === LEAGUE_AVERAGE) {
    return (
      <Panel title={leagueAverageWords} namesTeam level>
        <PanelNote>{averageWords}</PanelNote>
      </Panel>
    );
  }
  const title = (
    <span className="flex min-w-0 items-center gap-2">
      {/* On a phone the name opens its team (S12.68); the desk reads "Line-up", the name there for
          screen readers alone, with no link to tab to (#4755). */}
      {desk ? (
        <span className="sr-only">{side.teamName}</span>
      ) : (
        <span className="flex min-w-0">
          <TeamLink leagueId={leagueId} teamId={side.teamId}>
            <span className="truncate">{side.teamName}</span>
          </TeamLink>
        </span>
      )}
      <span aria-hidden="true" className="hidden lg:inline">
        {LINEUP_TITLE}
      </span>{" "}
      {side.autoTeam && <AutoTeamChip />}
    </span>
  );
  const aside = classic ? undefined : (
    <span className="flex items-center gap-3">
      <RunsSwitch shown={runsShown} onChange={setRunsShown} />
      <span className="border-plate-rule text-derived lg:border-l lg:pl-3">{side.formation ?? customFormationWords}</span>
    </span>
  );
  return (
    <Panel title={title} aside={aside} level>
      <SidePitch side={side} classic={classic} picking={picking} runsShown={runsShown} />
    </Panel>
  );
}
