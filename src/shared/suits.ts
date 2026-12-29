// How well he suits each role he can play (spec/05 Roles, spec/19 Role stars): his stars put in
// order, for his card's Suits, his Scouting panel, his report and Compare. Pure.

import { cellsOf, LANES, positionOfSlot, type SlotPosition } from "../../convex/lineup/pitch";
import { everyRoleOf } from "../../convex/lineup/roles";
import type { RoleStars } from "../../convex/shared/starsShape";

/** Below any star: a role he has too few matches to be rated in. */
const UNRATED = 0;
const starsIn = ({ stars }: RoleStars) => (typeof stars === "number" ? stars : UNRATED);

/** His roles, the one he suits best first, those not rated last. */
export const bestFirst = (roles: readonly RoleStars[]): RoleStars[] => roles.toSorted((one, other) => starsIn(other) - starsIn(one));

/** The position whose slot offers the role in its area, which its chip names. */
export function positionOfRole({ area, role }: Pick<RoleStars, "area" | "role">): SlotPosition | null {
  const cell = cellsOf(area, LANES).find((each) => everyRoleOf(each).some(({ key }) => key === role));
  return cell === undefined ? null : positionOfSlot(cell);
}
