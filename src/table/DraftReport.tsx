import { roundOf } from "../../convex/draft/snakeOrder";
import { TeamLink } from "../myTeam/TeamLink";
import { PlayerCardLink } from "../playerCard/PlayerCardLink";
import type { BoardPick, DraftBoard, DraftState } from "../draft/seam";
import { cellClassOf, ColumnHeads, PINNED, ROW_TINT } from "../ui/ColumnHeads";
import { ClubShort } from "../ui/ClubName";
import { ManagerName } from "../ui/ManagerName";
import { Panel } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import type { DraftReport } from "./seam";
import {
  autoPickWords,
  bestFigureWords,
  figureWords,
  listedPicks,
  pickColumns,
  rankWords,
  shortOfWords,
  slotWords,
  squadColumns,
  SQUADS_TITLE,
  yourTeamWords,
} from "./words";

// The draft report above the Draft tab's board (spec/04 S04.69 to S04.72;
// docs/design/approved/table/1440-draft.png): every squad as drafted, best XI first, beside the
// three steals over the three picks that went too early, in the season the plate's switch picks.

const AREAS = ["keeper", "defence", "midfield", "attack"] as const;
type SquadColumn = keyof ReturnType<typeof squadColumns>;
type PickColumn = keyof typeof pickColumns;
const squadCell = (column: SquadColumn) => `${cellClassOf(column === "team" || column === "shortOf" || column === "position")}${column === "position" ? " w-9" : ""}`;
/** Each table slides sideways in its own box on a phone, its row's name (the team, the player)
 *  pinned at the left while the figures slide under it (#5090), as on a club's Squad
 *  (competition/ClubSquad.tsx). */
const SLIDING_BOX = "relative overflow-x-auto"; // relative holds the screen readers' words (sr-only) in the box
const PINNED_AT = "left-0";
const pinnedHead = (pinned: boolean) => (pinned ? ` ${PINNED.head} ${PINNED_AT}` : "");
const PINNED_NAME = `${PINNED.cell} ${PINNED_AT} max-lg:min-w-28`;
const squadHead = (column: SquadColumn) => `${squadCell(column)}${pinnedHead(column === "team")}`;
/** Both lists' columns, the picture's fixed widths, so Steals and Too early line up; the player
 *  takes the rest, and on a phone his name's room. */
const PICK_WIDTHS: Record<PickColumn, string> = { position: "w-11", player: "", team: "w-34", pick: "w-18", points: "w-10", rank: "w-13" };
const pickCell = (column: PickColumn) => `${cellClassOf(column !== "points" && column !== "rank")} ${PICK_WIDTHS[column]}`;
const pickHead = (column: PickColumn) => `${pickCell(column)}${pinnedHead(column === "player")}`;
/** The squads' one order, best XI first (S04.69): marked on its head, never a control. */
const BY_BEST_ELEVEN = { by: "bestEleven", descending: true, sortable: [], sortBy: () => {} } as const;
const ROW = "h-row border-t border-panel-rule";
const LIT = `bg-row-lit ${ROW_TINT.lit}`;

type Teams = ReadonlyMap<string, DraftState["order"][number]>;

/** The report's two columns: the squads, then Steals over Too early. */
export function DraftReportPanels({ leagueId, report, draft, board }: { leagueId: string; report: DraftReport; draft: Exclude<DraftState, { status: "waiting" }>; board: DraftBoard }) {
  const teams: Teams = new Map(draft.order.map((team) => [team.teamId, team]));
  const picks = new Map(board.picks.map((each) => [each.pick, each]));
  const listed = { leagueId, teams, picks, teamCount: draft.order.length, yours: board.yourTeamId };
  return (
    <div className="grid grid-cols-1 items-start gap-2 lg:grid-cols-draft-report">
      <SquadsPanel leagueId={leagueId} squads={report.squads} teams={teams} yours={board.yourTeamId} rounds={draft.rounds ?? Math.ceil(draft.picksMade / draft.order.length)} />
      <div className="grid grid-cols-1 gap-2">
        <PicksPanel {...listed} list="steals" rows={report.steals} />
        <PicksPanel {...listed} list="tooEarly" rows={report.tooEarly} />
      </div>
    </div>
  );
}

/** Each squad's best XI and its four parts, its whole squad and what it is short of (S04.69,
 *  S04.72). The best figure of each part is picked out, and said as "best". */
function SquadsPanel({ leagueId, squads, teams, yours, rounds }: { leagueId: string; squads: DraftReport["squads"]; teams: Teams; yours: string | null; rounds: number }) {
  const columns = squadColumns(rounds);
  const best = Object.fromEntries(AREAS.map((area) => [area, Math.max(...squads.map((squad) => squad[area]))]));
  return (
    <Panel title={SQUADS_TITLE}>
      <div className={SLIDING_BOX}>
        <table className="w-full border-collapse">
          <ColumnHeads columns={columns} classOf={squadHead} sort={BY_BEST_ELEVEN} />
          <tbody>
            {squads.map((squad, index) => {
              const mine = squad.teamId === yours;
              const team = teams.get(squad.teamId);
              return (
                <tr key={squad.teamId} aria-current={mine || undefined} className={`${ROW} aria-current:bg-row-lit aria-current:shadow-current-edge ${ROW_TINT.current}`}>
                  <td className={`${squadCell("position")} text-muted`}>{index + 1}</td>
                  <th scope="row" className={`${squadCell("team")} ${PINNED_NAME} font-semibold text-lead`}>
                    {mine && <span className="sr-only">{yourTeamWords}: </span>}
                    <TeamLink leagueId={leagueId} teamId={squad.teamId}>
                      {team?.name}
                    </TeamLink>{" "}
                    <ManagerName name={team?.managerName ?? null} />
                  </th>
                  <td className={`${squadCell("bestEleven")} font-bold text-figure`}>{figureWords(squad.bestEleven)}</td>
                  {AREAS.map((area) => {
                    const isBest = squad[area] > 0 && squad[area] === best[area];
                    return (
                      <td key={area} className={`${squadCell(area)} ${isBest ? "font-bold text-fact" : "text-soft"}`}>
                        {figureWords(squad[area])}
                        {isBest && <span className="sr-only">, {bestFigureWords}</span>}
                      </td>
                    );
                  })}
                  <td className={squadCell("wholeSquad")}>{figureWords(squad.wholeSquad)}</td>
                  <td className={`${squadCell("shortOf")} text-derived`}>{shortOfWords(squad.shortOf)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

/** Steals or Too early (S04.69): each pick's slot, the player, who drafted him, his points and his
 *  rank for points among the drafted players. The reader's own picks are lit. */
function PicksPanel({
  leagueId,
  list,
  rows,
  teams,
  picks,
  teamCount,
  yours,
}: {
  leagueId: string;
  list: keyof typeof listedPicks;
  rows: DraftReport["steals"];
  teams: Teams;
  picks: ReadonlyMap<number, BoardPick>;
  teamCount: number;
  yours: string | null;
}) {
  const { title, aside } = listedPicks[list];
  return (
    <Panel title={title} aside={<span className="text-soft">{aside}</span>}>
      <div className={SLIDING_BOX}>
        <table className="w-full border-collapse lg:table-fixed">
          <ColumnHeads columns={pickColumns} classOf={pickHead} />
          <tbody>
            {rows.map((row) => {
              const made = picks.get(row.pick);
              const player = made?.player ?? null;
              const mine = row.teamId === yours;
              return (
                <tr key={row.pick} className={`${ROW}${mine ? ` ${LIT}` : ""}`}>
                  <td className={pickCell("position")}>{player?.position && <PositionChip label={player.position} />}</td>
                  <th scope="row" className={`${pickCell("player")} ${PINNED_NAME} font-semibold text-lead`}>
                    <PlayerCardLink leagueId={leagueId} playerCode={row.playerCode}>
                      {player?.name}
                    </PlayerCardLink>{" "}
                    {player !== null && <ClubShort club={{ name: player.clubName, shortName: player.clubShortName }} className="font-normal text-muted" />}
                  </th>
                  <td className={`${pickCell("team")} ${mine ? "text-fact" : "text-soft"}`}>
                    {mine && <span className="sr-only">{yourTeamWords}: </span>}
                    <TeamLink leagueId={leagueId} teamId={row.teamId}>
                      {teams.get(row.teamId)?.name}
                    </TeamLink>
                  </td>
                  <td className={pickCell("pick")}>
                    {slotWords(roundOf(row.pick, teamCount), ((row.pick - 1) % teamCount) + 1)}
                    {made?.auto && <span className="text-muted">{autoPickWords}</span>}
                  </td>
                  <td className={`${pickCell("points")} font-bold text-figure`}>{figureWords(row.points)}</td>
                  <td className={pickCell("rank")}>{rankWords(row.rank)}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}
