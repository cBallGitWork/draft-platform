import { type LeaguePosition, shownPosition } from "../../convex/positions/positionTables";
import { positionsPlayed } from "../shared/words";
import { everyPositionTabWords, positionTabsLabel } from "./words";

// The position tabs in the draft room's players list's title bar (the approved draft room picture):
// All, then every position the league plays in its fixed order (positionsPlayed: the same in every league,
// spec/06, but a classic one's five, spec/22), butted on the plate like a section's tabs (plate.md, Shape), the chosen one
// white with the cyan underline. The bar's height on the desk, the tap size either way on a phone.

const TAB =
  "min-h-tap min-w-tap border-l border-plate-rule px-3 font-semibold text-soft first:border-l-0 hover:text-fact lg:px-2 " +
  "aria-pressed:text-fact aria-pressed:shadow-subtab-active lg:min-h-bar-control lg:min-w-0";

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
    <span role="group" aria-label={positionTabsLabel} className="flex flex-wrap lg:flex-nowrap">
      {tab(null)}
      {positionsPlayed(classic).map(({ position, name }) => tab(position, name))}
    </span>
  );
}
