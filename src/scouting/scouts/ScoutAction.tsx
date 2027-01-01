import { useState } from "react";
import type { Id } from "../../../convex/_generated/dataModel";
import type { ScoutsSeam } from "./seam";
import { freeScoutsWords, scoutExplained, scoutReportOnlyExplained, sendScoutWords } from "./words";
import { useChange } from "../../shared/useChange";
import { ACTION_LINE, Problem } from "../../ui/Panel";

/** The card's Get a scout report (spec/19, Scouts; the approved card), how many of the team's scouts
 *  are free inside the button. Nothing for someone who runs no team, nor while it loads, nor for a player who has left
 *  the Premier League; not pressable with every scout out or one already on him, since there is no
 *  recall and only one scout on a player at a time (Craig, 6 Nov 2026, on #375). It sits in a
 *  wrapping row of actions, what a scout gets you on a line under them all (#2655), or, with
 *  `explainedOnPress`, on its hover and under them once it is pressed (the card's; Craig, 1 Jan
 *  2027: "Yes, build the fewer rows and merge it"); a `label` of its
 *  own ("Scout him again", "Scout Eze") is where that has been said, so the button stands alone. `showsStars` is
 *  whether the league shows role stars (gameMode.ts), part of what he gets you. */
export function ScoutAction({ leagueId, playerCode, gone, seam, showsStars = true, label, explainedOnPress = false }: { leagueId: Id<"leagues">; playerCode: number; gone: boolean; seam: ScoutsSeam; showsStars?: boolean; label?: string; explainedOnPress?: boolean }) {
  const mine = seam.useMyScouts(leagueId);
  const send = seam.useSendScout();
  const change = useChange();
  const [pressed, setPressed] = useState(false);
  if (mine === null || mine === undefined || gone) return null;
  const free = Math.max(0, mine.scouts - mine.out.length);
  const onHim = mine.out.some((scout) => scout.playerCode === playerCode);
  const explained = showsStars ? scoutExplained : scoutReportOnlyExplained;
  const press = () => {
    setPressed(true);
    void change.run(() => send(leagueId, playerCode));
  };
  return (
    <>
      <button type="button" title={explainedOnPress ? explained : undefined} disabled={change.busy || free === 0 || onHim} onClick={press} className="secondary-action gap-2">
        {label ?? sendScoutWords}{" "}
        {label === undefined && <span className="font-normal text-soft">{freeScoutsWords(free, mine.scouts)}</span>}
      </button>
      <Problem problem={change.problem} className={ACTION_LINE} />
      {label === undefined && (!explainedOnPress || pressed) && <p className={`${ACTION_LINE} text-muted`}>{explained}</p>}
    </>
  );
}
