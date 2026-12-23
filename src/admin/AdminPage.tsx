import { Loading, PAGE_STACK, PANEL_COLUMNS, Problem } from "../ui/Panel";
import { useChange } from "../shared/useChange";
import { CommissionerAsks } from "./CommissionerAsksPanel";
import { FindPlayer } from "./FindPositions";
import { ApproveClub, NewSignings, PositionChanges, Waiting } from "./QueuePanels";
import type { AdminSeam } from "./seam";
import { loadingWords } from "./words";

/** The dashboard's Positions tab, its first (spec/06 The admin oversees them; spec/15 The admin): the
 *  queue of new signings, starts waiting for him and positions flagged or removed; approving a club
 *  whole; and correcting any player's positions. Managers asking to be commissioner (spec/01 S01.3)
 *  wait here too until a league votes on it (#3179). */
export function AdminPage({ seam }: { seam: AdminSeam }) {
  const queue = seam.useQueue();
  const change = useChange();
  if (queue === undefined) return <Loading>{loadingWords}</Loading>;
  return (
    <div className={PAGE_STACK}>
      <Problem problem={change.problem} />
      <div className={PANEL_COLUMNS}>
        <div className="flex flex-col gap-2">
          <NewSignings queue={queue} seam={seam} change={change} />
          <Waiting queue={queue} seam={seam} change={change} />
          <PositionChanges queue={queue} />
        </div>
        <div className="flex flex-col gap-2">
          <FindPlayer seam={seam} change={change} />
          <ApproveClub queue={queue} seam={seam} change={change} />
          <CommissionerAsks seam={seam} change={change} />
        </div>
      </div>
    </div>
  );
}
