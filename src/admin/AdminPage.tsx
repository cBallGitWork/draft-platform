import { Loading, PAGE_STACK, PANEL_COLUMNS } from "../ui/Panel";
import { useChange } from "../shared/useChange";
import { AdminHeader } from "./AdminHeader";
import { ClubColours, Uncoloured } from "./ClubColoursPanels";
import { CommissionerAsks } from "./CommissionerAsksPanel";
import { FindPlayer } from "./FindPositions";
import { MoveLog, MoveMatch } from "./MatchMovePanels";
import { NewSignings, PositionChanges, Waiting } from "./QueuePanels";
import type { AdminSeam } from "./seam";
import { ApproveClub, ApproveMode, SiteSettings, Thresholds } from "./SettingsPanels";
import { TestMode } from "./TestModePanel";
import { loadingWords } from "./words";
/** The admin's dashboard (spec/06 The admin oversees them; spec/15 The admin): the queue of new
 *  signings, starts waiting for him, positions flagged or removed, clubs with no colours and
 *  managers asking to be commissioner (spec/01 S01.3);
 *  approving a club whole, setting its colours, how starts count and when positions change; the
 *  site's own settings; correcting any player's positions; and moving a match to another gameweek,
 *  with his log of moves (#1417); and, on staging, test mode's panel (spec/20 S20.25). Its first
 *  tab. */
export function AdminPage({ seam }: { seam: AdminSeam }) {
  const queue = seam.useQueue();
  const change = useChange();
  return (
    <div className={PAGE_STACK}>
      <AdminHeader problem={change.problem} />
      {queue === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : (
        <div className={PANEL_COLUMNS}>
          <div className="flex flex-col gap-2">
            <NewSignings queue={queue} seam={seam} change={change} />
            <Waiting queue={queue} seam={seam} change={change} />
            <PositionChanges queue={queue} />
            <Uncoloured queue={queue} />
            <CommissionerAsks seam={seam} change={change} />
          </div>
          <div className="flex flex-col gap-2">
            <ApproveClub queue={queue} seam={seam} change={change} />
            <ClubColours queue={queue} seam={seam} change={change} />
            <ApproveMode queue={queue} seam={seam} change={change} />
            <Thresholds queue={queue} seam={seam} change={change} />
            <SiteSettings seam={seam} change={change} />
            <FindPlayer seam={seam} change={change} />
            <MoveMatch seam={seam} change={change} />
            <MoveLog seam={seam} />
            <TestMode seam={seam} change={change} />
          </div>
        </div>
      )}
    </div>
  );
}

