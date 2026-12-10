import type { AskVote as Standing } from "../../convex/leagues/commissionerAsks";
import { Problem } from "../ui/Panel";
import { useChange } from "../shared/useChange";
import type { MailSeam } from "./seam";
import { askVoteLabel, askVoteWords, votedWords } from "./words";

const CHOICES = ["for", "against"] as const;

/** For and Against under a letter asking for a vote on an ask to be commissioner (spec/01 S01.8),
 *  and once voted, the reader's own vote, which they can change; never how the vote stands. */
export function AskVote({ leagueId, mine, vote }: Standing & { vote: MailSeam["voteOnAsk"] }) {
  const { busy, problem, run } = useChange();
  return (
    <>
      {mine !== null && <p className="text-muted">{votedWords(mine)}</p>}
      <div role="group" aria-label={askVoteLabel} className="flex gap-2">
        {CHOICES.map((choice) => (
          <button
            key={choice}
            type="button"
            aria-pressed={mine === choice}
            disabled={busy}
            onClick={() => void run(() => vote(leagueId, choice))}
            className="secondary-action aria-pressed:bg-stepper"
          >
            {askVoteWords[choice]}
          </button>
        ))}
      </div>
      <Problem problem={problem} />
    </>
  );
}
