import type { Id } from "../../../convex/_generated/dataModel";
import { ACTION_LINE, Problem } from "../../ui/Panel";
import type { ShortlistSeam } from "./seam";
import { addToShortlistWords, removeFromShortlistWords, shortlistedGlyph, shortlistedWords } from "./words";
import { useChange } from "../../shared/useChange";

/** The shortlist action (spec/12, The player card), on his card, his Scouting panel and his report:
 *  add him to the manager's own shortlist, or, ticked once he is on it, take him off. Nothing for
 *  someone who runs no team, who has no shortlist, nor while it loads; and no adding a player who
 *  has left the Premier League, which the server refuses. It sits in a wrapping row of actions. */
export function ShortlistAction({ leagueId, playerCode, gone, seam }: { leagueId: Id<"leagues">; playerCode: number; gone: boolean; seam: ShortlistSeam }) {
  const players = seam.useShortlist(leagueId);
  const changes = seam.useShortlistChanges();
  const change = useChange();
  if (players === null || players === undefined) return null;
  const onIt = players.some((player) => player.code === playerCode);
  if (!onIt && gone) return null;
  return (
    <>
      <button
        type="button"
        disabled={change.busy}
        onClick={() => void change.run(() => (onIt ? changes.remove(leagueId, playerCode) : changes.add(leagueId, playerCode)))}
        aria-label={onIt ? removeFromShortlistWords : undefined}
        title={onIt ? removeFromShortlistWords : undefined}
        className="secondary-action gap-1"
      >
        {onIt ? (
          <>
            {shortlistedWords} <span aria-hidden="true">{shortlistedGlyph}</span>
          </>
        ) : (
          addToShortlistWords
        )}
      </button>
      <Problem problem={change.problem} className={ACTION_LINE} />
    </>
  );
}
