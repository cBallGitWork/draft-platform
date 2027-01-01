import type { LastGameweek } from "./seam";
import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import type { MatchBreakdown } from "../../convex/matchup/matchupShape";
import type { RoleLine } from "../../convex/scoring/breakdownShape";
import { matchPath } from "../competition/paths";
import { isShownLine } from "../ui/match/Breakdown";
import {
  adjustmentWords,
  noLinesWords,
  notArrivedWords,
  notCountedWords,
  overriddenWords,
  roleMadeOfWords,
  scoredUnderWords,
  whyWords,
} from "../shared/match/words";
import { figureWords, noFigureWords, roleLineLabel } from "../shared/words";
import { MatchParts } from "../ui/match/MatchParts";
import { Loading, PanelNote } from "../ui/Panel";
import { gameweekShort } from "../shared/when/words";
import { LAST_GAMEWEEK_HEAD, lastGameweekLoadingWords, lastGameweekUnscoredWords, noMatchBreakdownWords, notInLineupWords } from "./words";

/** A player panel's Last GW block, on Tactics and Squad alike (spec/12 S12.44; the approved
 *  pictures, 1440-selected.png): a bar with the gameweek, then each of his matches, a ruled row to
 *  each category with its rule under it and his role's row last. Nothing before any gameweek has
 *  begun. */
export function LastGameweekBlock({ lastGameweek }: { lastGameweek: LastGameweek | undefined }) {
  if (lastGameweek?.kind === "notBegun") return null;
  return (
    <section aria-label={LAST_GAMEWEEK_HEAD}>
      <h3 className="flex justify-between bg-head px-3 font-semibold text-ground">
        <span>{LAST_GAMEWEEK_HEAD}</span>
        {lastGameweek !== undefined && <span>{gameweekShort(lastGameweek.gameweek)}</span>}
      </h3>
      <Lines lastGameweek={lastGameweek} />
    </section>
  );
}

function Lines({ lastGameweek }: { lastGameweek: Exclude<LastGameweek, { kind: "notBegun" }> | undefined }) {
  if (lastGameweek === undefined) return <Loading className="px-3 py-2">{lastGameweekLoadingWords}</Loading>;
  switch (lastGameweek.kind) {
    case "notInLineup":
      return <PanelNote>{notInLineupWords(lastGameweek.gameweek)}</PanelNote>;
    case "unscored":
      return <PanelNote>{lastGameweekUnscoredWords(lastGameweek.reason)}</PanelNote>;
    case "scored":
      return lastGameweek.breakdown.length === 0 ? (
        <PanelNote>{noMatchBreakdownWords}</PanelNote>
      ) : (
        lastGameweek.breakdown.map((match) => <MatchRows key={match.fixtureCode} match={match} version={lastGameweek.version} />)
      );
  }
}

const ROW = "border-b border-panel-rule px-3 py-1";

/** One match: its clubs and score, opening its page, over his points there, then a row to each line
 *  that makes them, or the league's override in their place. */
function MatchRows({ match, version }: { match: MatchBreakdown; version: string | null }) {
  const { points, counted, override } = match;
  const lines = match.categories.filter(isShownLine);
  const scoredUnder = scoredUnderWords(version);
  return (
    <section className={counted ? "" : "text-muted"}>
      <div className={`flex items-center justify-between gap-2 ${ROW}`}>
        <Link to={matchPath(match.fixtureCode)} className="flex min-h-tap shrink-0 items-center font-semibold text-inherit lg:min-h-0">
          <MatchParts match={match} />
        </Link>
        <span className={counted && points !== null ? "font-bold text-figure" : ""} title={points === null ? notArrivedWords : undefined}>
          {points === null ? noFigureWords : figureWords(points)}
        </span>
      </div>
      {!counted && !match.neverPlayed && <p className={ROW}>{notCountedWords}</p>}
      {points !== null && (
        <ul>
          {lines.length === 0 && <li className={ROW}>{noLinesWords(match)}</li>}
          {lines.map((category) => (
            <Row key={category.stat} name={category.name} points={figureWords(category.points)} rule={whyWords(category)} />
          ))}
          {override === null && match.role !== undefined && <AdjustmentRow line={match.role} name={roleLineLabel(match.role.name)} />}
          {override === null && match.instructions?.map((instruction) => <AdjustmentRow key={instruction.name} line={instruction} name={instruction.name} />)}
          {scoredUnder !== null && <li className={`text-small text-muted ${ROW}`}>{scoredUnder}</li>}
        </ul>
      )}
      {override !== null && <p className={`text-event ${ROW}`}>{overriddenWords(override.points, override.reason)}</p>}
    </section>
  );
}

/** A line: its name, its points at the row's end, and what made them under it. */
function Row({ name, points, rule }: { name: string; points: string; rule?: ReactNode }) {
  return (
    <li className={ROW}>
      <span className="flex items-baseline justify-between gap-3">
        <span>{name}</span> <span className="font-bold text-figure">{points}</span>
      </span>
      {rule !== undefined && <span className="block text-small text-muted">{rule}</span>}
    </li>
  );
}

/** What his role or an instruction did to his points. */
const AdjustmentRow = ({ line, name }: { line: RoleLine; name: string }) => (
  <Row name={name} points={adjustmentWords(line.points)} rule={line.sides.length > 0 ? roleMadeOfWords(line.sides) : undefined} />
);
