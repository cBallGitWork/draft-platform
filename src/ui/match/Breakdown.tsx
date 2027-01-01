import type { ReactNode } from "react";
import type { NamedCategories, RoleLine } from "../../../convex/scoring/breakdownShape";
import { figureWords, TOTAL_WORDS as totalWords } from "../../shared/words";
import {
  adjustmentWords,
  nothingEarnedWords,
  roleMadeOfWords,
  scoredUnderWords,
  whyWords,
} from "../../shared/match/words";

// A match's points by category, each line saying why, and his role's line (spec/14, On screen;
// spec/05 Roles): the player card's (#797) and My team's Last GW block's (S12.44). The matchup draws
// the same lines as a table (src/matchup/PlayerBreakdown.tsx).

type Category = NamedCategories[number];

/** A category gets a line in the breakdown when it earned or lost him points, or a rule cut what
 *  it would have (a clean sheet with too few minutes). */
export const isShownLine = (category: Category): category is Extract<Category, { points: number }> =>
  category.points !== null && (category.points !== 0 || category.why.cut !== null);

/** A line for each category he earned or lost points in, saying why, its points at the line's end
 *  (the player card's approved picture), then the version of the site's scoring it was scored under. `ruled` draws each on a table row's
 *  height, ruled off from the next, as the player card has them. */
export function CategoryLines({ categories, version, ruled = false }: { categories: NamedCategories; version: string | null; ruled?: boolean }) {
  const line = ruled ? "flex min-h-row items-center justify-between gap-3 border-b border-panel-rule px-3" : "flex items-baseline justify-between gap-3";
  const shownLines = categories.filter(isShownLine);
  const scoredUnder = scoredUnderWords(version);
  return (
    <ul>
      {shownLines.length === 0 ? (
        <li className={ruled ? line : undefined}>{nothingEarnedWords}</li>
      ) : (
        shownLines.map((category) => (
          <li key={category.stat} className={line}>
            <span>
              {category.name} <span className="text-muted">{whyWords(category.why)}</span>
            </span>{" "}
            <span className="font-bold text-figure">{figureWords(category.points)}</span>
          </li>
        ))
      )}
      {scoredUnder !== null && <li className={ruled ? "flex min-h-row items-center px-3 text-muted" : "text-muted"}>{scoredUnder}</li>}
    </ul>
  );
}

/** What his role or an instruction did to his points: "Role points, Poacher: +1" (`label`, the role's
 *  name by default), and what made it, each side apart. */
export function RoleWords({ role, label = role.name }: { role: RoleLine; label?: ReactNode }) {
  return (
    <>
      {label}: <span className="text-figure">{adjustmentWords(role.points)}</span>
      {role.sides.length > 0 && <span className="text-muted"> ({roleMadeOfWords(role.sides)})</span>}
    </>
  );
}

/** A breakdown's last line: his stat points and role points together in the match; `label` names
 *  another sum drawn the same way, such as his stat points above his role's. */
export function TotalLine({ points, label = totalWords, className = "" }: { points: number; label?: string; className?: string }) {
  return (
    <p className={`flex items-baseline justify-between gap-3 ${className}`}>
      <span>{label}</span> <span className="font-bold text-figure">{figureWords(points)}</span>
    </p>
  );
}
