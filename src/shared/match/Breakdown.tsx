import { Link } from "@tanstack/react-router";
import type { ReactNode } from "react";
import type { MatchBreakdown } from "../../../convex/matchup/matchupShape";
import type { NamedCategories, RoleLine } from "../../../convex/scoring/breakdownShape";
import { matchPath } from "../../premierLeague/paths";
import { figureWords, noFigureWords, roleLineLabel, TOTAL_WORDS as totalWords } from "../words";
import {
  adjustmentWords,
  breakdownMatchWords,
  notArrivedWords,
  notCountedWords,
  nothingEarnedWords,
  overriddenWords,
  roleMadeOfWords,
  scoredUnderWords,
  whyWords,
} from "./words";

// A match's points by category, each line saying why, and his role's line (spec/14, On screen;
// spec/05 Roles): the player card's (#797), the matchup's (#798) and My team's Last GW block's
// (S12.44), drawn once.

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
      <li className={ruled ? "flex min-h-row items-center px-3 text-muted" : "text-muted"}>{scoredUnderWords(version)}</li>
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

/** A breakdown's last line: his stat points and role points together in the match. */
export function TotalLine({ points, className = "" }: { points: number; className?: string }) {
  return (
    <p className={`flex items-baseline justify-between gap-3 ${className}`}>
      <span>{totalWords}</span> <span className="font-bold text-figure">{figureWords(points)}</span>
    </p>
  );
}

/** One match: its clubs, score and clock, opening its page, and his points there, then the lines that make them,
 *  or the league's override in their place. */
export function MatchLines({ match, version }: { match: MatchBreakdown; version: string | null }) {
  const { points, counted, override } = match;
  return (
    <section className={`border-b border-panel-rule px-3 py-2 ${counted ? "" : "text-muted"}`}>
      <p className="flex items-center justify-between gap-2">
        <Link to={matchPath(match.fixtureCode)} className="flex min-h-tap shrink-0 items-center font-semibold text-inherit lg:min-h-0">
          {breakdownMatchWords(match)}
        </Link>
        <span className={counted && points !== null ? "font-bold text-figure" : ""} title={points === null ? notArrivedWords : undefined}>
          {points === null ? noFigureWords : figureWords(points)}
        </span>
      </p>
      {!counted && <p>{notCountedWords}</p>}
      {points !== null && (
        <div className={counted ? "text-soft" : ""}>
          <CategoryLines categories={match.categories} version={version} />
          {override === null && match.role !== undefined && (
            <p>
              <RoleWords role={match.role} label={roleLineLabel(match.role.name)} />
            </p>
          )}
          {override === null &&
            match.instructions?.map((instruction) => (
              <p key={instruction.name}>
                <RoleWords role={instruction} />
              </p>
            ))}
          {override === null && <TotalLine points={points} />}
        </div>
      )}
      {override !== null && <p className="text-event">{overriddenWords(override.points, override.reason)}</p>}
    </section>
  );
}
