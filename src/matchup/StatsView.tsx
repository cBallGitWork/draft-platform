import type { ReactNode } from "react";
import { positionOfSlot } from "../../convex/lineup/pitch";
import type { MatchupSide } from "../../convex/matchup/matchupShape";
import { signedWords } from "../../convex/shared/numberWords";
import { ClubShort } from "../ui/ClubName";
import { cellClassOf, ColumnHeads, type ColumnWords } from "../ui/ColumnHeads";
import { Panel } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import type { Picking, TileMan } from "./PlayerTile";
import {
  badgeText,
  figureWords,
  noFigureWords,
  openBreakdownLabel,
  statsBenchWords,
  statsColumnWords,
  statsTableLabel,
  statusText,
} from "./words";

// The matchup's Stats view, beside the vidiprinter in the centre column (spec/10 S10.14; the
// approved 1440-stats picture, #2334): per team, its name and total, then a dense row a man,
// starters then the bench greyed and not counted: his position, his name and club, his minutes (a
// live man's minute in cyan, the day for one yet to play), a column for each stat the league
// scores by its short code (spec/14 S14.30), his role's points and his total. A row's name opens
// his breakdown, as his tile does (S10.16).

/** The centre column's views, and which opens first: the vidiprinter while any of the matchup's
 *  men is still to finish, Stats once the gameweek is over (S10.15). */
export const CENTRE_VIEWS = ["vidiprinter", "stats"] as const;
export type CentreView = (typeof CENTRE_VIEWS)[number];
export function openingView(sides: readonly MatchupSide[]): CentreView {
  const toFinish = sides.some(
    (side) =>
      side.kind === "team" &&
      [...side.lineup.starters, ...side.lineup.bench].some(
        ({ status }) =>
          status.kind === "yetToPlay" || status.kind === "playing",
      ),
  );
  return toFinish ? "vidiprinter" : "stats";
}

/** A stat's cells, narrower than the table's others, so the league's whole set fits beside Role +
 *  and Pts in the centre column. */
const STAT_CELL = "px-1 text-right align-middle";
/** Pts, pinned at the right of a table scrolled sideways, on its row's ground. */
const PINNED = "sticky right-0";
const headClassOf = (column: string) =>
  column.startsWith("stat:")
    ? STAT_CELL
    : `${cellClassOf(column === "player" || column === "position")}${column === "points" ? ` ${PINNED} bg-head` : ""}`;

/** A stat column: its key, and its head's short code and full name. */
type StatColumn = { stat: string; shortCode: string; name: string };

export function StatsView({
  sides,
  stats,
  picking,
  heading,
}: {
  sides: readonly MatchupSide[];
  stats: readonly StatColumn[];
  picking: Picking;
  heading: ReactNode;
}) {
  const heads: Record<string, ColumnWords> = {
    ...statsColumnWords,
    ...Object.fromEntries(
      stats.map(({ stat, shortCode, name }) => [
        `stat:${stat}`,
        { short: shortCode, long: name },
      ]),
    ),
  };
  const shown = [
    "position",
    "player",
    "minutes",
    ...stats.map(({ stat }) => `stat:${stat}`),
    "role",
    "points",
  ];
  return (
    <Panel title={heading}>
      {/* Scrolled within itself, so it is a stop for the keyboard too. */}
      <div tabIndex={0} className="max-h-vidiprinter overflow-y-auto">
        {sides.map((side) =>
          side.kind !== "team" ? null : (
            <section key={side.teamId}>
              {/* Each team's name and total stay in view while its table scrolls sideways, where a
                  league scores more stats than the column holds; its Pts stays pinned at the right. */}
              <p className="flex justify-between px-2 font-bold">
                {side.teamName}{" "}
                <span className="text-figure">{figureWords(side.points)}</span>
              </p>
              <div tabIndex={0} className="overflow-x-auto">
                <table
                  aria-label={statsTableLabel(side.teamName)}
                  className="w-full border-collapse whitespace-nowrap"
                >
                  <ColumnHeads
                    columns={heads}
                    shown={shown}
                    classOf={headClassOf}
                  />
                  <tbody>
                    {side.lineup.starters.map((man) => (
                      <ManRow
                        key={man.playerCode}
                        man={man}
                        stats={stats}
                        picking={picking}
                      />
                    ))}
                    {side.lineup.bench.length > 0 && (
                      <tr className="border-t border-panel-rule">
                        <th
                          scope="rowgroup"
                          colSpan={shown.length}
                          className={`${cellClassOf(true)} font-semibold text-soft`}
                        >
                          {statsBenchWords}
                        </th>
                      </tr>
                    )}
                    {side.lineup.bench.map((man) => (
                      <ManRow
                        key={man.playerCode}
                        man={man}
                        stats={stats}
                        picking={picking}
                      />
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          ),
        )}
      </div>
    </Panel>
  );
}

/** His minutes: his match's clock while it is on, the day before it, his minutes once over, summed
 *  over a double gameweek's matches; a dash with none. */
function minutesOf({ status, breakdown }: TileMan): {
  words: string;
  live: boolean;
} {
  if (status.kind === "playing")
    return { words: statusText(status), live: true };
  if (status.kind === "yetToPlay")
    return { words: badgeText(status), live: false };
  const played = breakdown.flatMap(({ minutes }) =>
    minutes === null ? [] : [minutes],
  );
  return {
    words:
      played.length === 0
        ? noFigureWords
        : figureWords(played.reduce((sum, each) => sum + each, 0)),
    live: false,
  };
}

/** What the matches his points count make of a stat, or of his role: blank at nothing, as the
 *  picture's dense rows are. */
const countedSum = (
  man: TileMan,
  of: (match: TileMan["breakdown"][number]) => number,
) =>
  man.breakdown.reduce(
    (sum, match) => sum + (match.counted ? of(match) : 0),
    0,
  );
const blankAtNothing = (value: number, words: (value: number) => string) =>
  value === 0 ? "" : words(value);

function ManRow({
  man,
  stats,
  picking,
}: {
  man: TileMan;
  stats: readonly StatColumn[];
  picking: Picking;
}) {
  const { playerCode, name, club, area, place, points, counts } = man;
  const picked = picking.picked === playerCode;
  const minutes = minutesOf(man);
  const actions = (stat: string) =>
    countedSum(man, ({ categories }) => {
      const category = categories.find((each) => each.stat === stat);
      return category === undefined || category.points === null
        ? 0
        : category.why.actions;
    });
  const role = countedSum(man, (match) => match.role?.points ?? 0);
  return (
    <tr
      aria-current={picked || undefined}
      className={`border-t border-panel-rule aria-current:shadow-current-edge lg:h-row ${counts ? "" : "text-muted"}`}
    >
      <td className={cellClassOf(true)}>
        <PositionChip
          label={place?.label ?? positionOfSlot({ area, lane: "centre" })}
          dimmed={!counts}
        />
      </td>
      <th
        scope="row"
        className={`${cellClassOf(true)} font-normal whitespace-normal`}
      >
        <button
          type="button"
          aria-label={openBreakdownLabel(name)}
          aria-expanded={picked}
          onClick={() => picking.pick(playerCode)}
          className="min-h-tap font-semibold lg:min-h-0"
        >
          {name}
        </button>
        {club !== null && (
          <>
            {" "}
            <ClubShort club={club} className={counts ? "text-soft" : ""} />
          </>
        )}
      </th>
      <td
        className={`${cellClassOf(false)} ${minutes.live && counts ? "text-derived" : ""}`}
      >
        {minutes.words}
      </td>
      {stats.map(({ stat }) => (
        <td key={stat} className={STAT_CELL}>
          {blankAtNothing(actions(stat), figureWords)}
        </td>
      ))}
      <td className={`${cellClassOf(false)} ${counts ? "text-figure" : ""}`}>
        {blankAtNothing(role, signedWords)}
      </td>
      <td
        className={`${cellClassOf(false)} ${PINNED} bg-panel font-bold ${counts ? "text-figure" : ""}`}
      >
        {points === null ? noFigureWords : figureWords(points)}
      </td>
    </tr>
  );
}
