import type { Id } from "../../convex/_generated/dataModel";
import { roleName } from "../../convex/lineup/roles";
import { bestFirst, positionOfRole } from "../shared/suits";
import type { ScoutsSeam } from "../scouting/scouts/seam";
import { suitsHiddenWords } from "../shared/words";
import { Panel, PanelNote } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import { StarRating } from "../ui/StarRating";
import { noPositionsWords, ROLE_FIT_TITLE } from "./words";

/** Suits (the approved card): every role he can play, the one he suits best first, with its
 *  position's chip and his stars in it, for a player who is yours or your scout has reported on
 *  (spec/19, Role stars); for anyone else, what shows them. */
export function Suits({ leagueId, playerCode, seam }: { leagueId: Id<"leagues">; playerCode: number; seam: ScoutsSeam }) {
  const stars = seam.useStarsOf(leagueId, playerCode);
  return (
    <Panel title={ROLE_FIT_TITLE}>
      {stars === null && <PanelNote>{suitsHiddenWords}</PanelNote>}
      {stars?.length === 0 && <PanelNote>{noPositionsWords}</PanelNote>}
      {stars != null && stars.length > 0 && (
        <ul>
          {bestFirst(stars).map((each) => {
            const position = positionOfRole(each);
            const name = roleName(each.role);
            return (
              <li key={`${each.area}-${each.role}`} className="flex min-h-row items-center gap-2 border-t border-panel-rule px-3 first:border-t-0">
                {position !== null && <PositionChip label={position} />}
                <span className="mr-auto">{name}</span>
                <StarRating stars={each.stars} subject={name} />
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}
