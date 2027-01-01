import { Fragment, useState, type ReactNode } from "react";
import { AREAS, LANES } from "../../convex/lineup/pitch";
import type { MatchupSide, TeamsCommentary } from "../../convex/matchup/matchupShape";
import { signedWords } from "../../convex/shared/numberWords";
import { MINUTES_STAT } from "../../convex/stats/matchRecords";
import { ClubShort } from "../ui/ClubName";
import { cellClassOf, ColumnHeads, type ColumnWords, PINNED } from "../ui/ColumnHeads";
import { Panel } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import { TickBox } from "../ui/TickBox";
import { TeamLink } from "../myTeam/TeamLink";
import { FILLS_COLUMN, FILLS_PANEL } from "./Vidiprinter";
import { chipPositionOf, figureInk, subLineOf, type Picking, type TileMan } from "./PlayerTile";
import { offPitch, onPitch } from "./SidePitch";
import { countedSum, instructionsOf, roleOf } from "./tactics";
import {
  badgeText,
  everyStatWords,
  figureWords,
  howHeScoredWords,
  noFigureWords,
  openBreakdownLabel,
  overriddenLabel,
  statsBenchWords,
  statsColumnWords,
  statsTableLabel,
  statusText,
} from "./words";

// The matchup's Stats view, beside the vidiprinter in the centre column (spec/10 S10.14, S10.17 to
// S10.20; the approved 1440-stats and 1440-stats-every pictures, #2334): per team, its name and
// total, then a row a man, starters then the bench greyed and not counted, a sub who came on and
// the man he replaced each as the pitch has them (SidePitch.tsx). It opens lean: his
// position, his name and club, his minutes (a live man's minute in cyan, the day for one yet to
// play who has played none), how he scored in words and his points. The Every stat switch shows the full table
// instead: a column for each stat someone in the matchup scored by its short code (spec/14
// S14.30), his role's points and his total. Men run in pitch order while anyone is still to
// finish, highest points first once the gameweek is over. A row's name opens his breakdown, as his
// tile does (S10.16).

/** Whether any of the matchup's men is still to finish. */
const anyToFinish = (sides: readonly MatchupSide[]) =>
  sides.some((side) => side.kind === "team" && [...side.lineup.starters, ...side.lineup.bench].some(({ status }) => status.kind === "yetToPlay" || status.kind === "playing"));

/** The centre column's views, and which opens first: the vidiprinter while any of the matchup's
 *  men is still to finish, Stats once the gameweek is over (S10.15), or while the feed has no line
 *  yet (S10.33). A feed that can't be read opens, as it says why. */
export const CENTRE_VIEWS = ["vidiprinter", "stats"] as const;
export type CentreView = (typeof CENTRE_VIEWS)[number];
export const feedEmpty = (commentary: TeamsCommentary) => commentary.kind === "read" && commentary.lines.length === 0;
export function openingView(sides: readonly MatchupSide[], commentary: TeamsCommentary): CentreView {
  return anyToFinish(sides) && !feedEmpty(commentary) ? "vidiprinter" : "stats";
}

/** A stat's cells, narrower than the table's others, so more of the league's set fits beside Role +
 *  and Pts in the centre column. */
const STAT_CELL = "px-1 text-right align-middle";
/** A row's first and last cells, in line with the plate's title over them. */
const FIRST_CELL = "w-13 pl-3";
const LAST_CELL = "pr-3";
const headClassOf = (column: string) =>
  column.startsWith("stat:")
    ? STAT_CELL
    : `${cellClassOf(column === "player" || column === "position" || column === "howHeScored")}${column === "position" ? ` ${FIRST_CELL}` : column === "points" ? ` ${LAST_CELL} ${PINNED.head} right-0` : ""}`;

/** A stat column: its key, and its head's short code and full name. */
type StatColumn = { stat: string; shortCode: string; name: string };

/** How many times he did a stat in the matches his points count, where it is priced for him. */
const actionsOf = (man: TileMan, stat: string) =>
  countedSum(man, ({ categories }) => {
    const category = categories.find((each) => each.stat === stat);
    return category === undefined || category.points === null ? 0 : category.why.actions;
  });

/** The starters as the pitch shows them, top to bottom (front to back), then left to right (S10.19;
 *  the approved picture). */
const laneOf = ({ place }: TileMan) => LANES.indexOf(place?.lane ?? "centre");
const byPitch = (men: readonly TileMan[]) => [...men].sort((one, other) => AREAS.indexOf(other.area) - AREAS.indexOf(one.area) || laneOf(one) - laneOf(other));
/** Highest points first (S10.19), a man with none yet last; men level keep their order. */
const byPoints = (men: readonly TileMan[]) => [...men].sort((one, other) => (other.points ?? -Infinity) - (one.points ?? -Infinity));

/** `scoresRoles`: whether the league plays roles (gameMode.ts), and so has a Role column. */
export function StatsView({ leagueId, sides, stats, scoresRoles, picking, heading }: { leagueId: string; sides: readonly MatchupSide[]; stats: readonly StatColumn[]; scoresRoles: boolean; picking: Picking; heading: ReactNode }) {
  const [everyStat, setEveryStat] = useState(false);
  const men = sides.flatMap((side) => (side.kind === "team" ? [...side.lineup.starters, ...side.lineup.bench] : []));
  // Only a stat someone in the matchup scored this gameweek gets a column (S10.18).
  const scored = stats.filter(({ stat }) => men.some((man) => actionsOf(man, stat) !== 0));
  const heads: Record<string, ColumnWords> = {
    ...statsColumnWords,
    ...Object.fromEntries(scored.map(({ stat, shortCode, name }) => [`stat:${stat}`, { short: shortCode, long: name }])),
  };
  const instructed = men.some((man) => instructionsOf(man) !== 0);
  const shown = everyStat
    ? ["position", "player", "minutes", ...scored.map(({ stat }) => `stat:${stat}`), ...(scoresRoles ? ["role"] : []), ...(instructed ? ["instructions"] : []), "points"]
    : ["position", "player", "minutes", "howHeScored", "points"];
  const toFinish = anyToFinish(sides);
  const ordered = (each: readonly TileMan[]) => (toFinish ? each : byPoints(each));
  const row = (man: TileMan) => <ManRow key={man.playerCode} man={man} stats={everyStat ? scored : null} scoresRoles={scoresRoles} instructed={instructed} picking={picking} />;
  return (
    <Panel
      level
      className={FILLS_COLUMN}
      title={heading}
      aside={
        <TickBox inTableRow checked={everyStat} onChange={setEveryStat}>
          {everyStatWords}
        </TickBox>
      }
    >
      {/* Scrolled within itself, so it is a stop for the keyboard too. */}
      <div tabIndex={0} className={`max-h-vidiprinter overflow-y-auto ${FILLS_PANEL}`}>
        {sides.map((side) =>
          side.kind !== "team" ? null : (
            <section key={side.teamId}>
              {/* Each team's name and total stay in view while its table scrolls sideways, where a
                  league scores more stats than the column holds; its Pts stays pinned at the right. */}
              <p className="flex h-filter items-center justify-between px-3 text-lead font-bold">
                <TeamLink leagueId={leagueId} teamId={side.teamId}>
                  {side.teamName}
                </TeamLink>
                <span className="text-figure">{figureWords(side.points)}</span>
              </p>
              <div tabIndex={0} className="overflow-x-auto">
                <table aria-label={statsTableLabel(side.teamName)} className="w-full border-collapse whitespace-nowrap">
                  <ColumnHeads columns={heads} shown={shown} classOf={headClassOf} />
                  <tbody>
                    {ordered(byPitch(onPitch(side))).map(row)}
                    {offPitch(side).length > 0 && (
                      <tr className="border-t border-panel-rule">
                        <th scope="rowgroup" colSpan={shown.length} className={`${cellClassOf(true)} ${FIRST_CELL} lg:h-row font-semibold text-soft`}>
                          {statsBenchWords}
                        </th>
                      </tr>
                    )}
                    {ordered(offPitch(side)).map(row)}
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

/** His minutes: his match's clock while it is on, his minutes once over, summed over a double
 *  gameweek's matches; the day while he is yet to play and has played none (an unused sub's 0 in a
 *  double gameweek's first match among it), else a dash. */
function minutesOf({ status, breakdown }: TileMan): { words: string; live: boolean } {
  if (status.kind === "playing") return { words: statusText(status), live: true };
  const played = breakdown.flatMap(({ minutes }) => (minutes === null ? [] : [minutes]));
  const total = played.reduce((sum, each) => sum + each, 0);
  if (status.kind === "yetToPlay" && total === 0) return { words: badgeText(status), live: false };
  return { words: played.length > 0 ? figureWords(total) : noFigureWords, live: false };
}

/** Each stat besides his minutes that earned or cost him points in the matches his points count, in
 *  his breakdown's order, with how many times he did it (the lean view's Points from column). */
function scoredStatsOf(man: TileMan) {
  const found = new Map<string, { stat: string; name: string; count: number; points: number }>();
  for (const match of man.breakdown) {
    if (!match.counted) continue;
    for (const category of match.categories) {
      if (category.stat === MINUTES_STAT || category.points === null) continue;
      const { stat, name, points, why } = category;
      const before = found.get(stat) ?? { stat, name, count: 0, points: 0 };
      found.set(stat, { ...before, count: before.count + why.actions, points: before.points + points });
    }
  }
  return [...found.values()].filter(({ points }) => points !== 0);
}

/** Blank at nothing, as the picture's dense rows are. */
const blankAtNothing = (value: number, words: (value: number) => string) => (value === 0 ? "" : words(value));

/** A man's row: the full table's stat columns, the instructions' only where any man has points from
 *  them (`instructed`), or with `stats` null the lean view's Points from column. */
function ManRow({ man, stats, scoresRoles, instructed, picking }: { man: TileMan; stats: readonly StatColumn[] | null; scoresRoles: boolean; instructed: boolean; picking: Picking }) {
  const { playerCode, name, club, points, counts, overridden, status } = man;
  const position = chipPositionOf(man);
  const picked = picking.picked === playerCode;
  const minutes = minutesOf(man);
  const role = roleOf(man);
  const instructions = instructionsOf(man);
  const subLine = subLineOf(man);
  // A man yet to play with no points yet is greyed but for his chip (the approved picture); one with
  // points from a double gameweek's first match has them counting, as his tile shows.
  const greyed = !counts || (status.kind === "yetToPlay" && points === null);
  const figure = greyed ? "" : "text-figure";
  const how = stats === null ? howHeScoredWords(scoredStatsOf(man), { role, instructions }) : null;
  return (
    <tr aria-current={picked || undefined} className={`border-t border-panel-rule aria-current:shadow-current-edge lg:h-row ${greyed ? "text-muted" : ""}`}>
      <td className={`${cellClassOf(true)} ${FIRST_CELL}`}>
        {position !== null && <PositionChip label={position} dimmed={!counts} />}
      </td>
      <th scope="row" className={`${cellClassOf(true)} font-normal`}>
        <button type="button" aria-label={openBreakdownLabel(name)} aria-expanded={picked} onClick={() => picking.pick(playerCode)} className="min-h-tap min-w-tap text-left font-semibold lg:min-h-0 lg:min-w-0">
          {name}
        </button>
        {club !== null && (
          <>
            {" "}
            <ClubShort club={club} className={greyed ? "" : "text-muted"} />
          </>
        )}
        {/* Who he came on for, or who came on for him, under his name (S10.29). */}
        {subLine !== null && (
          <>
            {" "}
            <span className="block text-small font-semibold text-event">{subLine}</span>
          </>
        )}
      </th>
      <td className={`${cellClassOf(false)} ${minutes.live && counts ? "text-derived" : ""}`}>{minutes.words}</td>
      {how === null ? (
        <>
          {stats?.map(({ stat }) => (
            <td key={stat} className={STAT_CELL}>
              {blankAtNothing(actionsOf(man, stat), figureWords)}
            </td>
          ))}
          {scoresRoles && <td className={`${cellClassOf(false)} ${figure}`}>{blankAtNothing(role, signedWords)}</td>}
          {instructed && <td className={`${cellClassOf(false)} ${figure}`}>{blankAtNothing(instructions, signedWords)}</td>}
        </>
      ) : (
        // A long line runs on to a second, so it never slides under his points.
        <td className={`${cellClassOf(true)} whitespace-normal`}>
          {how.map(({ words, points }) => (
            <Fragment key={words}>
              {words}
              {points !== null && <span className={figure}>{points}</span>}
            </Fragment>
          ))}
        </td>
      )}
      <td className={`${cellClassOf(false)} ${LAST_CELL} ${PINNED.cell} right-0 font-bold ${figureInk(!greyed, overridden)}`}>
        {points === null ? noFigureWords : figureWords(points)}
        {overridden && <span className="sr-only">, {overriddenLabel}</span>}
      </td>
    </tr>
  );
}
