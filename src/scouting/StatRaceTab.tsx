import { useState } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import {
  categoryName,
  categoryShortCode,
} from "../../convex/scoring/categories";
import { GOALS } from "../../convex/scoring/statKeys";
import { mostFirst } from "../../convex/scouting/raceOrder";
import { rankAmong } from "../../convex/shared/ranks";
import { BesideLabel } from "../ui/BesideLabel";
import { cellClassOf, ColumnHeads, PINNED, ROW_TINT, SORTED } from "../ui/ColumnHeads";
import { Loading, PAGE_STACK, Panel } from "../ui/Panel";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useRevealOnPhone } from "../shared/useRevealOnPhone";
import { statFigure } from "../shared/figures";
import { ScoutsPanel, type TeamReport } from "./scouts/ScoutsPanel";
import type { RacingTeam, ScoutingSeam, StatRace } from "./seam";
import {
  categoryColumns,
  countsWhatCountedWords,
  everyCategoryWords,
  raceColumns,
  raceLoadingWords,
  rankByLabel,
  rankWords,
  sinceWords,
  STAT_RACE_TITLE,
} from "./words";

/** The race opens on goals, the first category the site's scoring has always scored. */
const OPENING_STAT = GOALS;
const RANK_BY_ID = "stat-race-rank-by";

/** Scouting's Leaders tab, once the stat race (#800, spec/19 The stat race; docs/design/approved/scouting/
 *  1440-stat-race.png): every team's season total in each scoring category, as raw counts, ranked
 *  by the one picked in Rank by or by a category's head; on the right, the selected team's every
 *  category with its rank, opening on the manager's own team, over his scouts. */
export function StatRaceTab({
  league,
  seam,
  read,
}: {
  league: LeagueSummary;
  seam: ScoutingSeam;
  /** Opens one of the team's scout reports. */
  read: (report: TeamReport) => void;
}) {
  const [stat, setStat] = useState(OPENING_STAT);
  // While a new ranking loads, the last one stays up.
  const race = useLastLoaded(seam.useStatRace(league.leagueId, stat));
  const [selectedId, setSelectedId] = useState<Id<"teams"> | null>(null);
  // On a phone the picked team's panel sits under the table, so a tap scrolls to it; your own, open first, doesn't.
  const [column, reveal] = useRevealOnPhone<HTMLDivElement>();
  const select = (teamId: Id<"teams">) => {
    setSelectedId(teamId);
    reveal();
  };
  const selected =
    race &&
    (race.teams.find((team) => team.teamId === selectedId) ??
      race.teams.find((team) => team.name === league.teamName) ??
      race.teams[0]);
  return (
    <div className="grid items-start gap-2 lg:grid-cols-scouting lg:items-stretch">
      <Panel title={STAT_RACE_TITLE} className="min-w-0">
        {race === undefined ? (
          <Loading className="px-3 py-2">{raceLoadingWords}</Loading>
        ) : (
          <>
            <RankBy
              categories={race.categories}
              ownStats={race.ownStats}
              stat={stat}
              rankBy={setStat}
              since={race.since}
            />
            <RaceTable
              race={race}
              stat={stat}
              rankBy={setStat}
              selected={selected?.teamId ?? null}
              select={select}
            />
          </>
        )}
      </Panel>
      <div ref={column} className={`min-w-0 ${PAGE_STACK}`}>
        {race !== undefined && selected !== undefined && <TeamPanel team={selected} race={race} />}
        <ScoutsPanel leagueId={league.leagueId} seam={seam} read={read} />
      </div>
    </div>
  );
}

/** Rank by, the line on what counts, and where a mid-season league's totals start. */
function RankBy({
  categories,
  ownStats,
  stat,
  rankBy,
  since,
}: {
  categories: readonly string[];
  ownStats: StatRace["ownStats"];
  stat: string;
  rankBy: (stat: string) => void;
  since: number | null;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3 p-3 desk-controls-filter">
      <BesideLabel id={RANK_BY_ID} label={rankByLabel}>
        <select
          id={RANK_BY_ID}
          value={stat}
          onChange={(event) => rankBy(event.target.value)}
          className="text-box"
        >
          {categories.map((category) => (
            <option key={category} value={category}>
              {categoryName(category, ownStats)}
            </option>
          ))}
        </select>
      </BesideLabel>
      <span className="text-soft">{countsWhatCountedWords}</span>
      {since !== null && (
        <span className="font-semibold text-fact">{sinceWords(since)}</span>
      )}
    </div>
  );
}

/** A column's cells: the rank and the team read from the left, each category's column (by its
 *  stat's key) lines up on the right. */
const cellClasses = (column: string) =>
  cellClassOf(column === "rank" || column === "team");

/** The rank and the team, pinned at the left while the figures slide under them on a phone (#4520),
 *  the team just right of the rank's width, set on a phone only, so the desk's columns stay as drawn. */
const PINNED_AT = { rank: "left-0 max-lg:min-w-10", team: "left-0 max-lg:left-10" } as const;
const pinnedAt = (column: string) => (column === "rank" || column === "team" ? PINNED_AT[column] : null);

/** The race: a row per team in rank order, a column per category, its head ranking by it. */
function RaceTable({
  race,
  stat,
  rankBy,
  selected,
  select,
}: {
  race: StatRace;
  stat: string;
  rankBy: (stat: string) => void;
  selected: Id<"teams"> | null;
  select: (teamId: Id<"teams">) => void;
}) {
  const heads = Object.fromEntries(
    race.categories.map((category) => [
      category,
      {
        short: categoryShortCode(category, race.ownStats),
        long: categoryName(category, race.ownStats),
      },
    ]),
  );
  const totals = race.teams.map((team) => team.stat);
  // A phone scrolls the categories inside the panel, never the page.
  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <ColumnHeads
          columns={{ ...raceColumns, ...heads }}
          shown={["rank", "team", ...race.categories]}
          classOf={(column) => `${cellClasses(column)}${column === stat ? ` ${SORTED.head}` : ""}${pinnedAt(column) === null ? "" : ` ${PINNED.head} ${pinnedAt(column)}`}`}
          sort={{
            by: stat,
            descending: mostFirst(stat),
            sortable: race.categories,
            sortBy: rankBy,
          }}
        />
        <tbody>
          {race.teams.map((team) => {
            const current = team.teamId === selected;
            return (
              <tr
                key={team.teamId}
                aria-current={current || undefined}
                className={`border-t border-panel-rule aria-current:bg-row-lit aria-current:shadow-current-edge ${ROW_TINT.current}`}
              >
                {/* Pinned, it covers the row's edge, so it draws the picked row's itself. */}
                <td className={`${cellClasses("rank")} ${PINNED.cell} ${PINNED_AT.rank} text-soft${current ? " shadow-current-edge" : ""}`}>
                  {rankAmong(team.stat, totals, mostFirst(stat))}
                </td>
                <th scope="row" className={`${cellClasses("team")} ${PINNED.cell} ${PINNED_AT.team}`}>
                  <button
                    type="button"
                    aria-pressed={current}
                    onClick={() => select(team.teamId)}
                    className="min-h-tap min-w-tap whitespace-nowrap text-left font-bold text-lead lg:min-h-row lg:min-w-0"
                  >
                    {team.name}
                  </button>
                </th>
                {race.categories.map((category) => (
                  <td
                    key={category}
                    className={`${cellClasses(category)} font-bold text-figure${category === stat ? ` ${SORTED.cell}` : ""}`}
                  >
                    {statFigure(team.stats[category] ?? 0)}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

const categoryCells = (column: keyof typeof categoryColumns) =>
  cellClassOf(column === "category");

/** The selected team's every category: its season total, and its rank among the league's teams. */
function TeamPanel({ team, race }: { team: RacingTeam; race: StatRace }) {
  return (
    <Panel
      title={team.name}
      aside={<span className="text-soft">{everyCategoryWords}</span>}
    >
      <table className="w-full border-collapse">
        <ColumnHeads columns={categoryColumns} classOf={categoryCells} />
        <tbody>
          {race.categories.map((category) => {
            const total = team.stats[category] ?? 0;
            const rank = rankAmong(
              total,
              race.teams.map((each) => each.stats[category] ?? 0),
              mostFirst(category),
            );
            return (
              <tr key={category} className="h-row border-t border-panel-rule">
                <th
                  scope="row"
                  className={`${categoryCells("category")} font-normal`}
                >
                  {categoryName(category, race.ownStats)}
                </th>
                <td
                  className={`${categoryCells("total")} font-bold text-figure`}
                >
                  {statFigure(total)}
                </td>
                <td className={`${categoryCells("rank")} text-soft`}>
                  {rankWords(rank, race.teams.length)}
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </Panel>
  );
}
