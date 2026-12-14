import type { Id } from "../../convex/_generated/dataModel";
import type { AskStanding } from "../../convex/leagues/commissionerAsks";
import type { Change } from "../shared/refusal";
import { useChange } from "../shared/useChange";
import { askedToRunWords, askToRunWords, voteRunningWords } from "../shared/words";
import { Problem } from "./Panel";

/** In a league with no commissioner, asking to be its commissioner, which starts a league vote
 *  (spec/01 S01.2, S01.3, S01.6), under a commissioner's letter in Mail and on Home's Run the
 *  league: once asked, saying the league is voting on it, and while another manager's vote runs,
 *  saying so with no button (S01.7). */
export function AskToRun({ leagueId, asked, voteRunning, ask }: AskStanding & { leagueId: Id<"leagues">; ask: (leagueId: Id<"leagues">) => Change }) {
  const { busy, problem, run } = useChange();
  if (asked) return <p className="text-muted">{askedToRunWords}</p>;
  if (voteRunning) return <p className="text-muted">{voteRunningWords}</p>;
  return (
    <>
      <button type="button" disabled={busy} onClick={() => void run(() => ask(leagueId))} className="secondary-action self-start">
        {askToRunWords}
      </button>
      <Problem problem={problem} />
    </>
  );
}
