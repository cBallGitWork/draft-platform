import { useState } from "react";
import { DOUBLED_STATS, STAT_CATALOGUE } from "../../convex/scoring/statCatalogueList";
import { MINUTES_STAT } from "../../convex/stats/matchRecords";
import { shownPosition } from "../../convex/positions/positionTables";
import { statFigure } from "../shared/figures";
import { useChoiceAmong } from "../shared/useChoiceAmong";
import { Choice } from "../ui/Choice";
import { cellClassOf, ColumnHeads, type ColumnWords, PINNED, ROW_TINT } from "../ui/ColumnHeads";
import { Panel, PanelNote } from "../ui/Panel";
import { NotFinal } from "../ui/match/NotFinal";
import type { PlayedMatch, PlayerCard } from "./seam";
import { MatchName } from "./MatchName";
import { logRowKey, opponentOf, opponentWords, type LogRow, logRowsOf, pointsOf, scoreOf, seasonCount, seasonFigures } from "./gameLog";
import {
  columns,
  figureWords,
  LAST_SEASON_TITLE,
  lastSeasonNotHeldWords,
  lastSeasonWords,
  liveWords,
  logViewLabel,
  logViews,
  noFigureWords,
  noMatchesWords,
  noMatchRowWords,
  notArrivedWords,
  notInLastSeasonWords,
  overriddenWasWords,
  pointsShortWords,
  postponedRowWords,
  pricedAtLabel,
  provisionalWords,
  SEASON_TITLE,
  seasonTotalWords,
  statPointsColumn,
} from "./words";

/** The switches' radio groups' names. */
const PRICED_AT_CHOICE = "card-priced-at";
const LOG_VIEW_CHOICE = "card-log-view";
const LOG_VIEWS = ["scoring", "all"] as const;
type LogView = (typeof LOG_VIEWS)[number];

/** The card's switch (spec/12; Craig, 31 Oct 2026): which of his positions every figure on it is
 *  priced at, this season's and last season's alike (Craig, 6 Nov 2026), opening on the first.
 *  `shown` is its place in each match's points, which come in pricedAt's order; with no position
 *  priced, the one at his best. */
export function usePricedAt(card: PlayerCard) {
  const [chosen, choose] = useChoiceAmong(card.pricedAt);
  const shown = chosen === undefined ? 0 : card.pricedAt.indexOf(chosen);
  return { chosen, choose, shown };
}
type PricedAt = ReturnType<typeof usePricedAt>;

/** A stat's column: its key, and its head's words. */
type StatColumn = { stat: string; words: ColumnWords };

const CATALOGUE_ORDER = new Map(STAT_CATALOGUE.map((each, index) => [each.stat, index]));
const CATALOGUE_WORDS = new Map(STAT_CATALOGUE.map(({ stat, name, shortCode }) => [stat, { short: shortCode, long: name }]));

/** The game log's stat columns: under Scoring, each of the site's categories that scores at the
 *  position the switch is on, so a striker never sees CS (Craig, 7 Nov 2026: "just common sense");
 *  under All stats, every stat his records hold, once each, in the catalogue's order. Minutes have their own. */
function statColumnsOf(card: PlayerCard, view: LogView, shown: number): StatColumn[] {
  if (view === "scoring") {
    return card.categories.filter((each) => each.scoresAt[shown]).map(({ stat, shortCode, name }) => ({ stat, words: { short: shortCode, long: name } }));
  }
  const held = new Set(card.matches.flatMap((match) => Object.keys(match.stats ?? {})));
  held.delete(MINUTES_STAT);
  for (const stat of DOUBLED_STATS) held.delete(stat);
  return [...held]
    .toSorted((one, other) => (CATALOGUE_ORDER.get(one) ?? Infinity) - (CATALOGUE_ORDER.get(other) ?? Infinity) || one.localeCompare(other))
    .map((stat) => ({ stat, words: CATALOGUE_WORDS.get(stat) ?? { short: stat, long: stat } }));
}

/** How many of a stat he did in a match: under Scoring, how many the category counted; under All
 *  stats, what his record holds; null while his whole record hasn't arrived. */
function logCount(match: PlayedMatch, view: LogView, shown: number, stat: string): number | null {
  if (view === "all") return match.stats === null ? null : (match.stats[stat] ?? 0);
  const category = match.points[shown].categories.find((each) => each.stat === stat);
  return category === undefined || category.points === null ? null : category.why.actions;
}

/** The figures that say he did none of it, greyed so what he did stands out (the approved card). */
const NOTHING_DONE = new Set<string>([figureWords(0), noFigureWords]);

const FIXED_LEFT = ["gameweek", "opponent"] as const;
const FIXED_RIGHT = ["score", "minutes"] as const;
/** The season total's name runs over every column before his minutes: the gameweek, the opponent and the score. */
const TOTAL_HEAD_COLUMNS = FIXED_LEFT.length + FIXED_RIGHT.indexOf("minutes");
const cellClasses = (left: boolean) => cellClassOf(left);

/** This season's matches as a game log, as FPL and Fantrax show it (spec/12): newest first, a row
 *  a match with his minutes, a column a stat and his base points, at the position the switch picks.
 *  A postponed match keeps its row. Pressing a match shows its breakdown in the right column;
 *  `selected` is the one shown. His season added up is the last row (`S12.111`), and last season's one
 *  line sits under it. Where the league plays roles and team instructions, the points' head says they
 *  are his stat points alone (`S12.110`). */
export function Season({
  card,
  pricedAt: { chosen, choose, shown },
  selected,
  select,
}: {
  card: PlayerCard;
  pricedAt: PricedAt;
  selected: number | null;
  select: (fixtureCode: number) => void;
}) {
  const [view, setView] = useState<LogView>("scoring");
  const statColumns = statColumnsOf(card, view, shown);
  const rows = logRowsOf(card);
  const heads: Record<string, ColumnWords> = { ...columns, points: card.mode.scoresRoles || card.mode.scoresInstructions ? statPointsColumn : columns.points, ...Object.fromEntries(statColumns.map(({ stat, words }) => [`stat:${stat}`, words])) };
  const shownHeads = [...FIXED_LEFT, ...FIXED_RIGHT, ...statColumns.map(({ stat }) => `stat:${stat}`), "points"];
  const switches = (
    <span className="flex grow flex-wrap items-center justify-between gap-3 pl-3 desk-controls-bar-control">
      {chosen !== undefined && card.pricedAt.length > 1 && (
        <Choice label={pricedAtLabel} name={PRICED_AT_CHOICE} options={card.pricedAt} words={shownPosition} chosen={chosen} onChoose={choose} labelShown={false} />
      )}
      {rows.length > 0 && (
        <span className="ml-auto">
          <Choice label={logViewLabel} name={LOG_VIEW_CHOICE} options={LOG_VIEWS} words={logViews} chosen={view} onChoose={setView} labelShown={false} />
        </span>
      )}
    </span>
  );
  return (
    <Panel title={SEASON_TITLE} aside={switches}>
      {rows.length === 0 ? (
        <PanelNote>{noMatchesWords}</PanelNote>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full border-collapse whitespace-nowrap">
            <ColumnHeads columns={heads} shown={shownHeads} classOf={(column) => `${cellClasses(column === "opponent")}${column === "points" ? ` ${PINNED.head} right-0` : ""}`} />
            <tbody>
              {rows.map((row) => (
                <LogLine key={logRowKey(row)} row={row} card={card} view={view} shown={shown} statColumns={statColumns} selected={selected} select={select} />
              ))}
            </tbody>
            <SeasonTotal matches={card.matches} view={view} shown={shown} statColumns={statColumns} />
          </table>
        </div>
      )}
      <LastSeason lastSeason={card.lastSeason} shown={shown} />
    </Panel>
  );
}

/** One row of the game log: a match, or a postponed one or a gameweek with none, saying so
 *  across its figures. */
function LogLine({
  row,
  card,
  view,
  shown,
  statColumns,
  selected,
  select,
}: {
  row: LogRow;
  card: PlayerCard;
  view: LogView;
  shown: number;
  statColumns: readonly StatColumn[];
  selected: number | null;
  select: (fixtureCode: number) => void;
}) {
  if (row.kind === "noMatch") return <NoMatchLine gameweek={row.gameweek} wide={FIXED_RIGHT.length + statColumns.length} />;
  const opponent = opponentWords(row, card.club.code);
  const isSelected = row.kind === "played" && row.fixtureCode === selected;
  return (
    <tr aria-current={isSelected || undefined} className={`border-t border-panel-rule aria-current:bg-row-lit aria-current:shadow-current-edge lg:h-row ${ROW_TINT.current}`}>
      <td className={cellClasses(false)}>{row.gameweek ?? noFigureWords}</td>
      <th scope="row" className={`${cellClasses(true)} font-normal`}>
        {row.kind === "postponed" ? (
          opponent ?? <MatchName match={row} />
        ) : (
          <button type="button" aria-pressed={isSelected} onClick={() => select(row.fixtureCode)} className="min-h-tap min-w-tap text-align-inherit lg:min-h-0 lg:min-w-0">
            {opponent ?? <MatchName match={row} />}
          </button>
        )}
      </th>
      {row.kind === "postponed" ? (
        <>
          <td colSpan={FIXED_RIGHT.length + statColumns.length} className={`${cellClasses(true)} text-event`}>
            {postponedRowWords(opponentOf(row, card.club.code)?.name ?? null)}
          </td>
          <NoPointsCell />
        </>
      ) : (
        <>
          <td className={cellClasses(false)}>{scoreOf(row.match) ?? noFigureWords}</td>
          <td className={cellClasses(false)}>{row.match.minutes ?? noFigureWords}</td>
          {statColumns.map(({ stat }) => {
            const count = logCount(row.match, view, shown, stat);
            const figure = count === null ? noFigureWords : figureWords(count);
            return (
              <td key={stat} className={`${cellClasses(false)}${NOTHING_DONE.has(figure) ? " text-muted" : ""}`}>
                {figure}
              </td>
            );
          })}
          <PointsCell match={row.match} shown={shown} />
        </>
      )}
    </tr>
  );
}

/** His season added up under the game log (`S12.111`): his minutes, each stat shown and his points, over
 *  the matches his figures beside his name count, so the two agree. Nothing until one counts. */
function SeasonTotal({ matches, view, shown, statColumns }: { matches: readonly PlayedMatch[]; view: LogView; shown: number; statColumns: readonly StatColumn[] }) {
  const { seasonPoints, minutes } = seasonFigures(matches, shown);
  if (seasonPoints === null) return null;
  return (
    <tfoot>
      <tr className="border-t border-plate-rule font-bold lg:h-row">
        <th scope="row" colSpan={TOTAL_HEAD_COLUMNS} className={cellClasses(true)}>
          {seasonTotalWords}
        </th>
        <td className={cellClasses(false)}>{minutes ?? noFigureWords}</td>
        {statColumns.map(({ stat }) => {
          const count = seasonCount(matches, (match) => logCount(match, view, shown, stat));
          const figure = count === null ? noFigureWords : statFigure(count);
          return (
            <td key={stat} className={`${cellClasses(false)}${NOTHING_DONE.has(figure) ? " text-muted" : ""}`}>
              {figure}
            </td>
          );
        })}
        <td className={`${POINTS_CELL} text-figure`}>{figureWords(seasonPoints)}</td>
      </tr>
    </tfoot>
  );
}

/** A gameweek his club had no match in, saying so across its figures (spec/12). */
function NoMatchLine({ gameweek, wide }: { gameweek: number; wide: number }) {
  return (
    <tr className="border-t border-panel-rule lg:h-row">
      <td className={cellClasses(false)}>{gameweek}</td>
      <th scope="row" className={`${cellClasses(true)} font-normal text-muted`}>
        {noFigureWords}
      </th>
      <td colSpan={wide} className={`${cellClasses(true)} text-muted`}>
        {noMatchRowWords}
      </td>
      <NoPointsCell />
    </tr>
  );
}

/** A points cell, pinned at the right while the figures slide under it on a phone (#4520). */
const POINTS_CELL = `${cellClasses(false)} ${PINNED.cell} right-0`;

/** The points column's cell on a row with no match, empty, so the row's words slide under it as a
 *  match's figures do. */
function NoPointsCell() {
  return <td className={POINTS_CELL} />;
}

/** His points in the match: the league's override in place of his base points, saying what they
 *  were with its reason on hover, and "Live" after points that may still move. */
function PointsCell({ match, shown }: { match: PlayedMatch; shown: number }) {
  const base = match.points[shown].total;
  const { override } = match;
  const total = pointsOf(match, shown);
  if (total === null) {
    return (
      <td title={notArrivedWords} className={`${POINTS_CELL} text-muted`}>
        {noFigureWords}
      </td>
    );
  }
  return (
    <td className={POINTS_CELL}>
      {override !== null && (
        <span title={override.reason} className="mr-2 text-event">
          {overriddenWasWords(base)}
        </span>
      )}
      {match.provisional && (
        <NotFinal fallback={provisionalWords} className="mr-1 text-derived">
          {liveWords}
        </NotFinal>
      )}
      <span className="font-bold text-figure">{figureWords(total)}</span>
    </td>
  );
}

/** Last season's one line (spec/12), at the position the card's switch picks (Craig, 6 Nov 2026). */
function LastSeason({ lastSeason, shown }: { lastSeason: PlayerCard["lastSeason"]; shown: number }) {
  return (
    <p aria-label={LAST_SEASON_TITLE} className="border-t border-panel-rule px-3 py-2">
      <span className="mr-2 text-muted">{LAST_SEASON_TITLE}</span>
      {lastSeason === null ? (
        <span className="text-muted">{lastSeasonNotHeldWords}</span>
      ) : lastSeason.played === null ? (
        <span className="text-muted">{notInLastSeasonWords}</span>
      ) : (
        <>
          {lastSeasonWords(lastSeason.season, lastSeason.played)} <span className="font-bold text-figure">{figureWords(lastSeason.played.points[shown] ?? 0)}</span> {pointsShortWords(lastSeason.played.points[shown] ?? 0)}
        </>
      )}
    </p>
  );
}
