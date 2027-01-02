import type { LeagueSummary } from "../../convex/leagues/myLeagues";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { Loading, Panel, PanelNote } from "../ui/Panel";
import { TABLE_PATH } from "../frame/menu";
import { MatchupLink } from "../matchup/MatchupLink";
import { NotFinal } from "../ui/match/NotFinal";
import { Vidiprinter } from "../matchup/Vidiprinter";
import { TERM_ENTRIES } from "../guide/paths";
import { FormChips } from "../ui/FormChips";
import { useLastLoaded } from "../shared/useLastLoaded";
import { tableTabLink } from "../table/paths";
import { TOTAL_POINTS_COLUMNS } from "../table/words";
import { useMinute } from "../shared/useMinute";
import { NewsPanel } from "./NewsPanel";
import { PanelLink } from "./PanelLink";
import { RecapPanel } from "./Recap";
import type { HomeSeam, LeagueHome } from "./seam";
import { BeforeDraft } from "./BeforeDraft";
import { DeadlineStrip, draftToCome } from "./DeadlineStrip";
import { HomeMail } from "./HomeMail";
import { HomeSection } from "./HomeSection";
import { ownMatchupOf } from "./ownMatchup";
import { RunLeague } from "./RunLeague";
import { RecapToCome } from "./ToCome";
import { YourMatchup } from "./YourMatchup";
import { PremierLeaguePanel, SquadNewsPanel } from "./YourPlayers";
import {
  byeWords,
  columns,
  figureWords,
  gameweekShort,
  headToHeadsLabel,
  leagueAverageWords,
  loadingWords,
  noHeadToHeadsWords,
  noMatchdayLinesWords,
  noResultsWords,
  partTableWords,
  readDraftReportLink,
  recordWords,
  TABLE_TITLE,
  THIS_GAMEWEEK_TITLE,
  VIDIPRINTER_TITLE,
  wholeTableLink,
  yourTeamWords,
} from "./words";

/** The table's columns, as the approved picture has them: won, drawn and lost in one, and form. */
const HEAD_TO_HEAD_COLUMNS = ["position", "team", "record", "points", "form"] as const;
type Column = (typeof HEAD_TO_HEAD_COLUMNS)[number] | "played";
type Row = LeagueHome["table"][number];

/** The columns of each format's table, total points' as the Table page has them. */
const COLUMNS_OF: Record<LeagueHome["format"], readonly Column[]> = {
  headToHead: HEAD_TO_HEAD_COLUMNS,
  totalPoints: TOTAL_POINTS_COLUMNS,
};
/** Columns a phone leaves out, for room: points and form say what they would. */
const DESK_ONLY: readonly Column[] = ["record"];

const cellClasses = (column: Column) =>
  cellClassOf(column === "team" || column === "form", DESK_ONLY.includes(column));

/** League home's Overview (spec/12, League home), built to its approved picture
 *  (docs/design/approved/home/1440.png): the league's hub, laid out by us, never by its managers.
 *  The deadline strip beside the tabs in its title bar; then Mail and News on the left; Your matchup,
 *  this gameweek's head-to-heads, scored once begun, and the table with each team's form in the
 *  centre; and on the right, Run the league for whoever runs it (1440-commissioner.png), the
 *  Vidiprinter while a matchday is open (1440-locked.png), the Premier League's gameweek with the
 *  reader's players, the latest recap and his squad's news. */
export function HomePage({ league, seam }: { league: LeagueSummary; seam: HomeSeam }) {
  // The minute is in the query's arguments, and league home mustn't blank every minute (nor its
  // Mail panel's choice reset); another league's loads afresh.
  const now = useMinute();
  const home = useLastLoaded(seam.useLeagueHome(league.leagueId, now), league.leagueId);
  const mail = seam.useLatestMail(league.leagueId);
  const flagged = seam.useFlaggedStarters(league.leagueId, now);
  const gameweek = home?.thisGameweek?.gameweek ?? null;
  // Total points draws no head-to-heads, so there the Premier League follows the strip's gameweek.
  const matchesGameweek = gameweek ?? (home?.stage.kind === "season" ? home.stage.gameweek : null);
  // Until the draft is over there is no season to show: no matchup, head-to-heads or recap (S12.79).
  const season = home !== undefined && !draftToCome(home.stage);
  return (
    <HomeSection league={league} glance={home && <DeadlineStrip home={home} now={now} />}>
      {home === undefined ? (
        <Loading>{loadingWords}</Loading>
      ) : (
        <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-home">
          <div className="flex flex-col gap-2">
            <HomeMail mail={mail} flagged={flagged ?? []} />
            <NewsPanel home={home} now={now} />
          </div>
          {/* While a gameweek is in play a phone opens on the scores (S12.114). */}
          <div className={`flex flex-col gap-2${home.tableLive ? " max-lg:order-first" : ""}`}>
            <BeforeDraft beforeDraft={home.beforeDraft} />
            {season && <YourMatchup home={home} />}
            {season && <HeadToHeads home={home} />}
            <TablePanel home={home} />
          </div>
          <div className="flex flex-col gap-2">
            <RunLeague league={league} seam={seam} now={now} askToRun={home.askToRun} />
            {home.matchday !== null && <Vidiprinter commentary={home.matchday.commentary} title={VIDIPRINTER_TITLE} term={TERM_ENTRIES.liveFeed} noLinesWords={noMatchdayLinesWords} leagueId={league.leagueId} />}
            {matchesGameweek !== null && home.yours !== null && <PremierLeaguePanel leagueId={league.leagueId} gameweek={matchesGameweek} matches={home.yours.premierLeague} />}
            {season && (home.recap !== null ? <RecapPanel recap={home.recap} /> : gameweek !== null && home.recapToCome !== null && <RecapToCome gameweek={gameweek} stage={home.recapToCome} />)}
            {home.yours !== null && <SquadNewsPanel leagueId={league.leagueId} news={home.yours.squadNews} />}
          </div>
        </div>
      )}
    </HomeSection>
  );
}

/** This gameweek's other head-to-heads: the reader's own has its panel, Your matchup. */
function HeadToHeads({ home }: { home: LeagueHome }) {
  const { format, thisGameweek } = home;
  if (thisGameweek === null) {
    return (
      <Panel title={THIS_GAMEWEEK_TITLE}>
        <PanelNote>{noHeadToHeadsWords[format]}</PanelNote>
      </Panel>
    );
  }
  const own = ownMatchupOf(home)?.fixture;
  const others = thisGameweek.fixtures.filter((fixture) => fixture !== own);
  if (others.length === 0 && thisGameweek.byes.length === 0) return null;
  // One tag for the panel: its scores are one gameweek's, final together (S10.25).
  const live = others.some(({ points }) => points?.provisional === true);
  return (
    <Panel title={THIS_GAMEWEEK_TITLE} aside={live ? <NotFinal className="text-soft" /> : undefined}>
      <ul aria-label={headToHeadsLabel(gameweekShort(thisGameweek.gameweek))}>
        {others.map(({ teamId, game, team, opponent, points }) => (
          <li key={`${team} v ${opponent ?? leagueAverageWords}`} className="grid grid-cols-sides items-center gap-3 border-b border-panel-rule px-3 py-1 lg:min-h-8 lg:py-0.5">
            <span className="font-semibold">{team}</span>
            <span className="flex h-7 w-14 lg:h-6 items-center justify-center border border-muted">
              <MatchupLink teamId={teamId} team={team} opponent={opponent} gameweek={thisGameweek.gameweek} game={game} points={points} />
            </span>
            {opponent === null ? <span className="text-derived">{leagueAverageWords}</span> : <span className="font-semibold">{opponent}</span>}
          </li>
        ))}
        {thisGameweek.byes.map((team) => (
          <li key={team} className="border-b border-panel-rule px-3 py-1 text-muted">
            {byeWords(team)}
          </li>
        ))}
      </ul>
    </Panel>
  );
}

/** The table, tagged Not final while it counts a gameweek still being played (S10.30), and from the draft's end until the next deadline a line to the draft report (S04.84). */
function TablePanel({ home: { format, table, tableLive, teams, draftReport } }: { home: LeagueHome }) {
  const shown = COLUMNS_OF[format];
  const cut = table.length < teams;
  return (
    <Panel title={TABLE_TITLE} aside={tableLive ? <NotFinal className="text-soft" /> : undefined}>
      {table.every((row) => row.played === 0) && <PanelNote>{noResultsWords}</PanelNote>}
      <table className="w-full border-collapse">
        <ColumnHeads columns={columns} shown={shown} classOf={cellClasses} />
        <tbody>
          {table.map((row) => (
            <tr key={row.teamId} aria-current={row.mine || undefined} className="h-row border-t border-panel-rule aria-current:bg-ground aria-current:shadow-current-edge">
              {shown.map((column) => (
                <TableCell key={column} column={column} row={row} />
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {cut && <PanelNote>{partTableWords(teams)}</PanelNote>}
      {draftReport && <PanelLink {...tableTabLink("draft")}>{readDraftReportLink}</PanelLink>}
      <PanelLink to={TABLE_PATH}>{wholeTableLink}</PanelLink>
    </Panel>
  );
}

/** One cell of a team's row: its name heads the row, its points and form are the table's figures. */
function TableCell({ column, row }: { column: Column; row: Row }) {
  const className = cellClasses(column);
  switch (column) {
    case "position":
      return <td className={`${className} text-muted`}>{row.position}</td>;
    case "team":
      return (
        <th scope="row" className={`${className} font-semibold`}>
          {row.mine && <span className="sr-only">{yourTeamWords}: </span>}
          {row.teamName}
        </th>
      );
    case "record":
      return <td className={className}>{recordWords(row)}</td>;
    case "points":
      return <td className={`${className} font-bold text-figure`}>{figureWords(row.points)}</td>;
    case "form":
      return (
        <td className={className}>
          <FormChips form={row.form} live={row.formLive} />
        </td>
      );
    case "played":
      return <td className={className}>{row.played}</td>;
  }
}
