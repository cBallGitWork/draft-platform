import type { ReactNode } from "react";
import type { MatchStat } from "../../convex/match/matchStatLine";
import { inTenths } from "../../convex/scoring/values";
import { ClubMark } from "../ui/ClubName";
import { ClubLink } from "./ClubLink";
import { ColumnHeads, PINNED, ROW_TINT } from "../ui/ColumnHeads";
import { Panel, PanelNote } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import type { MatchMan, MatchPageData } from "./seam";
import { TALL_PLATE } from "./tallPlate";
import { Choice } from "../ui/Choice";
import {
  figureOrNone,
  matchPointsColumns,
  matchStatColumns,
  MOVED_TITLE,
  noFigureWords,
  noMenWords,
  notCountingLabel,
  playerStatsLabel,
  statPointsWords,
  STAT_VIEWS,
  statViewLabel,
  statViewWords,
  type StatView,
} from "./words";

// The match page's Player stats tab (#2490, #2491; spec/10 S10.8; the approved pictures
// `1440-player-stats.png` and `1440-player-stats-points.png`): one table a club, each man who
// played's stats for the match, or with Points the points each earned him. His shot counts stand
// in for a shot map: Sportmonks sends no shot's position or xG ("Shot counts instead", Craig, 17 Nov 2026).

type Column = keyof typeof matchPointsColumns;
const STAT_COLUMNS = Object.keys(matchStatColumns).filter((column) => column !== "position" && column !== "player" && column !== "points") as MatchStat[];

const STATS_VIEW_COLUMNS = Object.keys(matchStatColumns) as Column[];

/** A two-way switch at the right of the tabs row: Stats | Points while Player stats is open, List |
 *  Pitch while Overview is (S10.8, S10.9). */
export function ViewSwitch<View extends string>({
  label,
  name,
  views,
  words,
  view,
  choose,
}: {
  label: string;
  name: string;
  views: readonly View[];
  words: Record<View, string>;
  view: View;
  choose: (view: View) => void;
}) {
  return (
    <span className="ml-auto flex items-center lg:[&_.key]:min-h-subtab">
      <Choice label={label} labelShown={false} name={name} options={views} words={words} chosen={view} onChoose={choose} />
    </span>
  );
}

/** The Stats | Points switch, while Player stats is open. */
export function StatViewSwitch({ view, choose }: { view: StatView; choose: (view: StatView) => void }) {
  return <ViewSwitch label={statViewLabel} name="match-stat-view" views={STAT_VIEWS} words={statViewWords} view={view} choose={choose} />;
}

/** This table's cells, closer than other tables' so its 18 columns fit half the page (the approved
 *  picture). */
const cellClassOf = (column: Column) =>
  column === "position" ? "pl-3 pr-1.5 text-left" : column === "player" ? "px-1.5 text-left" : column === "points" ? "px-3 text-right" : "px-1.5 text-right";
const STAT_CELL = "px-1.5 text-right";

/** Each club's table side by side, and any man since gone from both clubs in his own. `aside` is "prov." while the points are live (S10.10). */
export function MatchPlayerStats({ match: { home, away, men }, aside, view }: { match: MatchPageData; aside: ReactNode; view: StatView }) {
  const moved = men.filter((man) => man.side === null);
  return (
    <>
      {/* One column held to the window's width, so each club's table scrolls in its panel, never the page (#3006). */}
      <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-2">
        <ClubStats club={home} men={men.filter((man) => man.side === "home")} aside={aside} view={view} />
        <ClubStats club={away} men={men.filter((man) => man.side === "away")} aside={aside} view={view} />
        {moved.length > 0 && <ClubStats club={null} men={moved} aside={aside} view={view} />}
      </div>
    </>
  );
}

/** A club's men who played, or, before any record, the sheet's starters: an unused substitute has
 *  no stats to show (the approved picture lists only the men who played). With Points, each stat
 *  shows what it earned him, signed in the figure colour, Other the rest (S10.23), and Pts stays the same. */
function ClubStats({ club, men, aside, view }: { club: MatchPageData["home"] | null; men: MatchMan[]; aside: ReactNode; view: StatView }) {
  const title = club?.name ?? MOVED_TITLE;
  const shown = men.filter((man) => man.started || man.played === true);
  return (
    <Panel title={<ClubPlateWords club={club} />} aside={aside} className={TALL_PLATE}>
      {shown.length === 0 ? (
        <PanelNote>{noMenWords}</PanelNote>
      ) : (
        // Relative, so the hidden "not counting" words scroll with the table, never past the page;
        // focusable, so the keys scroll it (S12.14), as the matchup's Stats view does.
        <div tabIndex={0} className="relative overflow-x-auto">
          <table aria-label={playerStatsLabel(title)} className="w-full border-collapse">
            <ColumnHeads<Column> columns={matchPointsColumns} shown={view === "stats" ? STATS_VIEW_COLUMNS : undefined} classOf={(column: Column) => `py-0.5 ${cellClassOf(column)}${column === "points" ? ` ${PINNED.head} right-0` : ""}`} />
            <tbody>
              {shown.map((man) => (
                <tr key={man.playerId} className={`border-t border-panel-rule lg:h-row ${man.mine ? `bg-row-lit ${ROW_TINT.lit}` : ""}`}>
                  <td className={cellClassOf("position")}>{man.position === null ? noFigureWords : <PositionChip label={man.position} />}</td>
                  <th scope="row" className={`${cellClassOf("player")} font-semibold whitespace-nowrap`}>
                    {man.name}
                  </th>
                  {STAT_COLUMNS.map((stat) =>
                    view === "stats" ? (
                      <StatCell key={stat} count={man.statLine?.[stat] ?? null} />
                    ) : (
                      <StatPointsCell key={stat} points={man.statPoints?.[stat] ?? null} />
                    ),
                  )}
                  {view === "points" && <StatPointsCell points={otherSumOf(man)} />}
                  <PointsCell man={man} pinned />
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/** His points outside his stat line, added up; null while his points aren't worked out. */
const otherSumOf = ({ points, otherPoints }: MatchMan) => (points === null ? null : inTenths(otherPoints.reduce((sum, each) => sum + each.points, 0)));

/** His count of one stat, greyed at nought or while his record hasn't arrived, so what he did stands
 *  out (the approved picture). */
function StatCell({ count }: { count: number | null }) {
  return <td className={`${STAT_CELL} ${count === null || count === 0 ? "text-muted" : ""}`}>{figureOrNone(count)}</td>;
}

/** What one stat earned him with Points: signed in the figure colour, the dash muted where it earned
 *  none or can't be told yet (the approved picture). `cell` is another table's own cell. */
export function StatPointsCell({ points, cell = STAT_CELL }: { points: number | null; cell?: string }) {
  const earned = points !== null && points !== 0;
  return <td className={`${cell} ${earned ? "font-bold text-figure" : "text-muted"}`}>{statPointsWords(points)}</td>;
}

/** A club's mark and name on a panel's plate, the name a link to its page and the mark outside it
 *  (`S18.6`); or, for `club` null, that its men are at neither now. */
export function ClubPlateWords({ club }: { club: MatchPageData["home"] | null }) {
  if (club === null) return MOVED_TITLE;
  return (
    <>
      <ClubMark clubId={club.clubId} />
      <ClubLink club={club} className="text-inherit">
        {club.name}
      </ClubLink>
    </>
  );
}

/** Whether he was named a substitute and never came on. */
export const isUnused = ({ started, played }: MatchMan) => !started && played === false;

/** A man's points for the match, a dash for an unused substitute, greyed while his team's lineup doesn't count them, as the matchup
 *  greys a bench man (spec/14); a free agent's show plainly: "people don't think grey means no
 *  teams" (Craig, 31 Oct 2026). The team sheets and Player stats both end on it, and a man's panel
 *  totals on it, `before` its "prov.". `pinned` where its table slides under it on a phone. */
export function PointsCell({ man, before, pinned = false }: { man: MatchMan; before?: ReactNode; pinned?: boolean }) {
  return (
    <td className={`${pinned ? `${PINNED.cell} right-0 [--pinned-column:var(--color-points-column)]` : "bg-points-column"} px-3 text-right whitespace-nowrap ${pointsInk(man)}`}>
      {before !== undefined && <span className="mr-1">{before}</span>}
      {isUnused(man) ? noFigureWords : figureOrNone(man.points)}
      {pointsGreyed(man) && <span className="sr-only"> {notCountingLabel}</span>}
    </td>
  );
}

/** Whether his team's lineup doesn't count his points; a man no team holds isn't greyed. */
export const pointsGreyed = ({ ownerTeamName, counts }: MatchMan) => !counts && ownerTeamName !== null;

/** His points' ink, on the sheets, Player stats and the pitch: the figure colour, muted while greyed
 *  or not told yet. */
export const pointsInk = (man: MatchMan) => (!pointsGreyed(man) && !isUnused(man) && man.points !== null ? "font-bold text-figure" : "text-muted");
