import { useNavigate } from "@tanstack/react-router";
import { type ReactNode, useState } from "react";
import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import type { DrawFinishedBoard } from "../draft/seam";
import { gameModeOf } from "../../convex/rules/gameMode";
import { useLastLoaded } from "../shared/useLastLoaded";
import { seasonLineWords } from "../shared/when/words";
import { FormChips } from "../ui/FormChips";
import { standingOf } from "../myTeam/header/teamStanding";
import { tenthsFigure } from "../shared/figures";
import { AutoTeamChip } from "../ui/AutoTeamChip";
import { listSeparator } from "../shared/words";
import { notFinalInLineWords } from "../shared/match/words";
import { NotFinal } from "../ui/match/NotFinal";
import { ManagerName } from "../ui/ManagerName";
import { TeamLink } from "../myTeam/TeamLink";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { Loading, PAGE_STACK, PageSection, Panel, PANEL_COLUMNS, PanelNote } from "../ui/Panel";
import { PlateTabs } from "../ui/PlateTabs";
import { DraftTab, SeasonSwitch } from "./DraftTab";
import { FixturesPanel } from "./FixturesPanel";
import { TotalOverridePanel } from "./TotalOverridePanel";
import { FIRST_TAB, tableTabLink } from "./paths";
import type { LeagueTable, ReportSeason, TableScreenSeam } from "./seam";
import {
  columns,
  differenceWords,
  draftLoadingWords,
  figureWords,
  loadingWords,
  noResultsWords,
  TABLE_PAGE_TITLE,
  TABLE_TABS,
  TABLE_TITLE,
  tableTabsLabel,
  tableTabWords,
  TOTAL_POINTS_COLUMNS,
  TOTAL_POINTS_PAGE_TITLE,
  unscoredWords,
  yourTeamWords,
  type TableTab,
} from "./words";

type Column = keyof typeof columns;
type Row = LeagueTable["table"][number];

/** The columns of each format's table (`TOTAL_POINTS_COLUMNS` says why total points has fewer). */
const COLUMNS_OF: Record<LeagueTable["format"], readonly Column[]> = {
  headToHead: ["position", "team", "played", "won", "drawn", "lost", "pointsFor", "pointsAgainst", "difference", "points", "form"],
  totalPoints: TOTAL_POINTS_COLUMNS,
};

/** Columns a phone leaves out, for room beside the form. Points for stays in place of the
 *  difference: it is the first tie-break a league starts with (S03.8), so two teams level on
 *  points read in their order, which the difference never splits. */
const DESK_ONLY: readonly Column[] = ["won", "drawn", "lost", "pointsAgainst", "difference"];

/** A column's cells: names and form read from the left, figures line up on the right, and a phone
 *  leaves out what it has no room for. */
const cellClasses = (column: Column) => cellClassOf(column === "team" || column === "form", DESK_ONLY.includes(column));

/** The league's table and fixtures (spec/12, spec/09; docs/design/approved/table/), for anyone in
 *  it, `asked` the tab its address names. The picture's Cup tab is hidden until cups are built
 *  (S12.64), so its old address opens League. Head-to-head: the competition on the left and the fixtures of one gameweek at a time on the right, kept on theirs
 *  as the tabs switch. Total points: the table alone, titled Table. In both, the Scoring tab (S12.19)
 *  shows `scoring`, the scoring feature's own panels for a classic league or not, which read nothing until it is open,
 *  and once the draft is over the Draft tab the draft room's board, `drawBoard` (S04.55). */
export function TablePage({
  league,
  seam,
  scoring,
  drawBoard,
  asked = FIRST_TAB,
}: {
  league: LeagueSummary;
  seam: TableScreenSeam;
  scoring: (classic: boolean) => ReactNode;
  drawBoard: DrawFinishedBoard;
  asked?: TableTab;
}) {
  const leagueTable = seam.useLeagueTable(league.leagueId);
  const [season, setSeason] = useState<ReportSeason>();
  // Held while the switch's next season loads, so the tab doesn't blank.
  const report = useLastLoaded(seam.useDraftReport(league.leagueId, season), league.leagueId);
  const navigate = useNavigate();
  const totalPoints = leagueTable !== undefined && !gameModeOf(leagueTable).hasMatchups;
  // The Draft tab only once the draft is over, never where the league isn't drafting (S04.55); its
  // address waits on the report rather than drop to League while it loads.
  const tabs: readonly TableTab[] = report ? TABLE_TABS : TABLE_TABS.filter((each) => each !== "draft");
  const tab = tabs.includes(asked) || (asked === "draft" && report === undefined) ? asked : FIRST_TAB;
  const onScoring = tab === "scoring";
  const onDraft = tab === "draft";
  const plateTabs = leagueTable && <PlateTabs label={tableTabsLabel} tabs={tabs} words={tableTabWords} chosen={tab} choose={(to) => void navigate(tableTabLink(to))} />;
  const aside = leagueTable && (
    <>
      {!onScoring && !onDraft && <TableState leagueTable={leagueTable} />}
      {onDraft && report && <SeasonSwitch report={report} choose={setSeason} />}
    </>
  );
  return (
    <PageSection title={totalPoints ? TOTAL_POINTS_PAGE_TITLE : TABLE_PAGE_TITLE} tabs={plateTabs} aside={aside} className={PAGE_STACK}>
      {leagueTable === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : (
        <>
          {onScoring && scoring(leagueTable.classic === true)}
          {onDraft && (report ? <DraftTab leagueId={league.leagueId} report={report} seam={seam} drawBoard={drawBoard} /> : <Loading>{draftLoadingWords}</Loading>)}
          {/* Hidden, not gone, under Scoring and Draft, so the fixtures stay on their gameweek. */}
          <div hidden={onScoring || onDraft} className={totalPoints ? PANEL_COLUMNS : "grid items-start gap-2 lg:grid-cols-table"}>
            <StandingsPanel leagueId={league.leagueId} leagueTable={leagueTable} mine={league.teamName} />
            {!totalPoints && <FixturesPanel league={league} seam={seam} leagueTable={leagueTable} />}
            {/* With no matchups to override a team on, whoever runs the league does it here (S14.46). */}
            {totalPoints && league.powers.runs &&<TotalOverridePanel league={league} seam={seam} leagueTable={leagueTable} />}
          </div>
        </>
      )}
    </PageSection>
  );
}

/** The latest gameweek with results, and whether its points may still move. */
function latestOf(results: LeagueTable["results"]): { gameweek: number; live: boolean } | undefined {
  const latest = results.at(-1);
  return latest && { gameweek: latest.gameweek, live: latest.teams.some((team) => team.provisional) };
}

/** At the plate's far end: the season and the gameweek the table counts up to, and that a live one's
 *  points may still move. */
function TableState({ leagueTable: { season, results } }: { leagueTable: LeagueTable }) {
  const latest = latestOf(results);
  return (
    <span className="flex items-center self-center text-soft">
      {season !== null && seasonLineWords(season, latest)}
      {latest?.live && (
        <>
          {season !== null && <span className="whitespace-pre">{listSeparator}</span>}
          <NotFinal className="text-event">{season === null ? undefined : notFinalInLineWords}</NotFinal>
        </>
      )}
    </span>
  );
}

function StandingsPanel({ leagueId, leagueTable, mine }: { leagueId: string; leagueTable: LeagueTable; mine: string | null }) {
  const { format, table, unscored } = leagueTable;
  const shown = COLUMNS_OF[format];
  return (
    <Panel title={TABLE_TITLE} titleShown={false}>
      {unscored.map(({ gameweek, reason }) => (
        <p key={gameweek} className="px-3 py-2 text-event">
          {unscoredWords(gameweek, reason)}
        </p>
      ))}
      {table.every((row) => row.played === 0) && <PanelNote>{noResultsWords}</PanelNote>}
      <table className="w-full border-collapse">
        <ColumnHeads columns={columns} shown={shown} classOf={cellClasses} />
        <tbody>
          {table.map((row, index) => (
            <tr key={row.teamId} aria-current={row.teamName === mine || undefined} className="h-row border-t border-panel-rule aria-current:bg-row-lit aria-current:shadow-current-edge">
              {shown.map((column) => (
                <TableCell key={column} column={column} row={row} position={index + 1} mine={row.teamName === mine} leagueId={leagueId} leagueTable={leagueTable} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </Panel>
  );
}

/** One cell of a team's row: its name heads the row, opening its team (S12.68), its points are
 *  the table's figure, and its form is the approved chips, each outlined while live (My team's
 *  header's own). */
function TableCell({ column, row, position, mine, leagueId, leagueTable }: { column: Column; row: Row; position: number; mine: boolean; leagueId: string; leagueTable: LeagueTable }) {
  const className = cellClasses(column);
  switch (column) {
    case "position":
      return <td className={`${className} text-muted`}>{position}</td>;
    case "team":
      return (
        <th scope="row" className={`${className} text-lead font-semibold`}>
          {mine && <span className="sr-only">{yourTeamWords}: </span>}
          <span className="flex items-center gap-2">
            <TeamLink leagueId={leagueId} teamId={row.teamId}>
              {row.teamName}
            </TeamLink>
            {row.onAutoTeam && <AutoTeamChip />}
          </span>
          <ManagerName name={row.managerName} />
        </th>
      );
    case "difference":
      return <td className={className}>{differenceWords(row.difference)}</td>;
    case "pointsFor":
    case "pointsAgainst":
      return <td className={className}>{tenthsFigure(row[column])}</td>;
    case "points":
      return <td className={`${className} bg-row-lit font-bold text-figure`}>{leagueTable.format === "totalPoints" ? tenthsFigure(row.points) : figureWords(row.points)}</td>;
    case "form": {
      const standing = standingOf(leagueTable, row.teamName);
      return (
        <td className={className}>
          <FormChips form={standing?.form ?? []} live={standing?.formLive} />
        </td>
      );
    }
    default:
      return <td className={className}>{row[column]}</td>;
  }
}
