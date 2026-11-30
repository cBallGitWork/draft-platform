import type { Id } from "../../convex/_generated/dataModel";
import { useChange } from "../shared/useChange";
import { Problem } from "../ui/Panel";
import type { MailSeam } from "./seam";
import { askedToRunWords, askToRunWords } from "./words";

/** In a league with no commissioner, asking to be its commissioner (spec/01 S01.2, S01.3), or once
 *  asked, saying so: under a commissioner's letter, and on Home's Run the league. */
export function AskToRun({ leagueId, asked, ask }: { leagueId: Id<"leagues">; asked: boolean; ask: MailSeam["askToBeCommissioner"] }) {
  const { busy, problem, run } = useChange();
  if (asked) return <p className="text-muted">{askedToRunWords}</p>;
  return (
    <>
      <button type="button" disabled={busy} onClick={() => void run(() => ask(leagueId))} className="secondary-action self-start">
        {askToRunWords}
      </button>
      <Problem problem={problem} />
    </>
  );
}
