import { type LeaguePosition, shownPosition } from "../../convex/positions/positionTables";
import { positionsPlayed } from "../shared/words";
import { everyPositionTabWords, positionTabsLabel } from "./words";

// The position tabs in the draft room's players list's title bar (the approved draft room picture):
// All, then every position the league plays in its fixed order (positionsPlayed: the same in every league,
// spec/06, but a classic one's five, spec/22), butted on the plate like a section's tabs (plate.md, Shape), the chosen one
// white with the cyan underline. The bar's height on the desk, the tap size either way on a phone.

const TAB =
  "min-h-tap min-w-tap border-l border-plate-rule px-3 font-semibold text-soft first:border-l-0 hover:text-fact lg:px-2 " +
  "aria-pressed:text-fact aria-pressed:shadow-subtab-active lg:min-h-bar-control lg:min-w-0 lg:shrink-0";

/** On a narrow desk (1024 up, the list beside the right-hand column; #4803) the bar is shorter than
 *  its tabs, Find and count: the tabs give way and scroll sideways in their strip, the last one cut
 *  at its edge, never spilling over the panel beside it. From about 1300 they all show. */
const NARROW_DESK_SCROLL = "lg:min-w-0 lg:overflow-x-auto lg:[scrollbar-width:none]";

/** The tabs, `chosen` pressed (null for All), a `classic` league's its own five. */
export function PositionTabs({ classic, chosen, choose }: { classic: boolean; chosen: LeaguePosition | null; choose: (position: LeaguePosition | null) => void }) {
  const tab = (position: LeaguePosition | null, name?: string) => (
    <button
      key={position ?? everyPositionTabWords}
      type="button"
      aria-pressed={chosen === position}
      title={name}
      onClick={() => choose(position)}
      className={TAB}
    >
      {position === null ? everyPositionTabWords : shownPosition(position)}
    </button>
  );
  return (
    <span role="group" aria-label={positionTabsLabel} className={`flex flex-wrap lg:flex-nowrap ${NARROW_DESK_SCROLL}`}>
      {tab(null)}
      {positionsPlayed(classic).map(({ position, name }) => tab(position, name))}
    </span>
  );
}
