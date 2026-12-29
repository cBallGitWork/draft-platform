import { roleName } from "../../convex/lineup/roles";
import type { RoleStars } from "../../convex/shared/starsShape";
import { StarRating } from "../ui/StarRating";
import { bestFirst } from "../shared/suits";
import { noFigureWords, suitsHiddenWords } from "./words";

/** The role he suits best and his stars in it, as `useStarsOf` gives them (spec/19, Role stars):
 *  "Target man" and four stars. Until he is yours or your scout has been, it says what shows them,
 *  or only "—" where there is no room (`short`); nothing while they load. */
export function BestRole({ stars, short = false }: { stars: readonly RoleStars[] | null | undefined; short?: boolean }) {
  if (stars === undefined) return null;
  if (stars === null) {
    return (
      <span title={short ? suitsHiddenWords : undefined} className="text-muted">
        {short ? noFigureWords : suitsHiddenWords}
      </span>
    );
  }
  const [best] = bestFirst(stars);
  if (best === undefined) return <span className="text-muted">{noFigureWords}</span>;
  const name = roleName(best.role);
  return (
    <span className="flex items-center gap-2">
      {!short && name}
      <StarRating stars={best.stars} subject={name} />
    </span>
  );
}
