import type { Id } from "../../convex/_generated/dataModel";
import { Problem } from "./Panel";
import type { Change } from "../shared/refusal";
import { useChange } from "../shared/useChange";
import { askedToRunWords, askToRunWords } from "../shared/words";

/** In a league with no commissioner, asking to be its commissioner (spec/01 S01.2, S01.3), or once
 *  asked, saying so: under a commissioner's letter in Mail, and on Home's Run the league. */
export function AskToRun({ leagueId, asked, ask }: { leagueId: Id<"leagues">; asked: boolean; ask: (leagueId: Id<"leagues">) => Change }) {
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
