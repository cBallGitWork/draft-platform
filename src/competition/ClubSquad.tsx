import { Link, useNavigate } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import { playerCardPath } from "../playerCard/paths";
import { otherTeamPath } from "../myTeam/paths";
import { ColumnHeads, PINNED, ROW_TINT } from "../ui/ColumnHeads";
import { TAKES_THE_TAP } from "../ui/ShortFor";
import { OwnerName } from "../ui/OwnerName";
import { Loading, Panel, PanelNote } from "../ui/Panel";
import { PointsFigure } from "../ui/PointsFigure";
import { StatusChip } from "../ui/StatusChip";
import { PositionChip, PositionChips } from "../ui/PositionChip";
import type { ClubSquad, SquadPlayer } from "./seam";
import {
  clubTabWords,
  didNotPlayWords,
  figureWords,
  inThisLeagueWords,
  loadingSquadWords,
  noFigureWords,
  noSeasonPointsWords,
  noSquadWords,
  noTopScorersWords,
  openCardLabel,
  squadColumns,
  teamAndYouWords,
  topScorersHead,
} from "./words";

// A club page's Squad tab and its top scorers (#1937; spec/18 `S18.7`, `S18.8`), in the
// league's own numbers (scouting/clubSquad:ofClub). A row opens his player card, where claims and
// pick-ups live: the page has no buttons of its own.

/** The table's cells, at the picture's widths on the desk, the player taking the rest; a column not
 *  here is a gameweek's. */
const SQUAD_CELLS: Record<string, string> = {
  positions: "px-2 text-left lg:w-21",
  player: "px-2 text-left",
  owner: "px-2 text-left lg:w-60",
  points: "px-2 text-right lg:w-16",
  starts: "px-2 text-right lg:w-18",
  minutes: "px-2 text-right lg:w-20",
};
const cellClasses = (column: string) => SQUAD_CELLS[column] ?? "px-1 text-right whitespace-nowrap lg:w-10";
/** The player's name, pinned at the left while the figures slide under it on a phone (#4842), as on
 *  My team's Squad (myTeam/squad/SquadTable.tsx). */
const PINNED_AT = "left-0";
const headClasses = (column: string) => `py-0.5 ${cellClasses(column)}${column === "player" ? ` ${PINNED.head} ${PINNED_AT}` : ""}`;

/** The Squad tab: every current player, grouped GK, DEF, MID, AM, FWD with no position last, as
 *  convex/scouting/clubSquadOrder.ts sorts them, a heavier line between the groups and no band rows
 *  (plate.md: "the coloured chips do that work"), the viewer's own lit; each with his doubt chip's place, who holds him,
 *  his season points, his points in each of the last five finished gameweeks, his starts and his
 *  minutes. */
export function SquadTab({ leagueId, squad }: { leagueId: Id<"leagues">; squad: ClubSquad | null | undefined }) {
  const navigate = useNavigate();
  if (squad === undefined || squad === null || squad.players.length === 0) {
    return (
      <Panel title={clubTabWords.squad}>
        {squad === undefined ? <Loading className="px-3 py-2">{loadingSquadWords}</Loading> : <PanelNote>{noSquadWords}</PanelNote>}
      </Panel>
    );
  }
  return (
    <Panel title={clubTabWords.squad}>
      <div className="overflow-x-auto">
        <table className="w-full border-collapse">
          <ColumnHeads columns={squadColumns(squad.gameweeks, squad.pointsSeason)} classOf={headClasses} />
          <tbody>
            {squad.players.map((player, index) => (
              <SquadRow key={player.playerId} leagueId={leagueId} player={player} squad={squad} startsGroup={index > 0 && squad.players[index - 1].group !== player.group} open={() => void navigate({ to: playerCardPath(leagueId, player.playerId) })} />
            ))}
          </tbody>
        </table>
      </div>
    </Panel>
  );
}

function SquadRow({ leagueId, player, squad, startsGroup, open }: { leagueId: Id<"leagues">; player: SquadPlayer; squad: ClubSquad; startsGroup: boolean; open: () => void }) {
  return (
    <tr {...TAKES_THE_TAP} onClick={open} className={`cursor-pointer lg:h-row ${startsGroup ? "border-t-2 border-group-rule" : "border-t border-panel-rule"} ${player.mine ? `bg-row-lit ${ROW_TINT.lit}` : ""}`}>
      <td className={cellClasses("positions")}>
        {player.positions.length === 0 ? (
          <span className="text-muted">{noFigureWords}</span>
        ) : (
          <span className="flex gap-0.5">
            <PositionChips positions={player.positions} />
          </span>
        )}
      </td>
      <th scope="row" className={`${cellClasses("player")} ${PINNED.cell} ${PINNED_AT} font-normal max-lg:min-w-28`}>
        <span className="flex items-center gap-2">
          <Link
            to={playerCardPath(leagueId, player.playerId)}
            aria-label={openCardLabel(player.name)}
            onClick={(event) => event.stopPropagation()}
            className="inline-flex min-h-tap min-w-tap items-center font-semibold text-lead lg:min-h-0 lg:min-w-0"
          >
            {player.name}
          </Link>
          <StatusChip flag={player} className="size-3" />
        </span>
      </th>
      <td className={cellClasses("owner")}>
        <SquadOwner leagueId={leagueId} player={player} />
      </td>
      <PointsFigure as="td" points={player.seasonPoints} why={noSeasonPointsWords(squad.pointsSeason)} className={cellClasses("points")} />
      {squad.gameweeks.map((gameweek, index) => (
        <GameweekPoints key={gameweek} points={player.lastGameweeks[index]} why={didNotPlayWords(gameweek)} />
      ))}
      <td className={cellClasses("starts")}>{figureWords(player.starts)}</td>
      <td className={cellClasses("minutes")}>{figureWords(player.minutes)}</td>
    </tr>
  );
}

/** His points in one gameweek: a nought greyed, so what he scored stands out, and "—" for one he
 *  didn't play. */
function GameweekPoints({ points, why }: { points: number | null; why: string }) {
  const cell = cellClasses("gameweek");
  return points === 0 ? <td className={`${cell} text-muted`}>{figureWords(points)}</td> : <PointsFigure as="td" points={points} why={why} className={cell} />;
}

/** Who holds him: a team's name, opening its squad, the viewer's own marked "(you)"; or, muted, that
 *  he is on waivers or a free agent. */
function SquadOwner({ leagueId, player: { ownerTeamName, ownerTeamId, mine, onWaivers } }: { leagueId: Id<"leagues">; player: SquadPlayer }) {
  if (ownerTeamName === null || ownerTeamId === null) return <OwnerName teamName={null} onWaivers={onWaivers} />;
  return (
    <Link
      to={otherTeamPath(leagueId, ownerTeamId)}
      onClick={(event) => event.stopPropagation()}
      className={`inline-flex min-h-tap min-w-tap items-center lg:min-h-0 lg:min-w-0 ${mine ? "font-semibold" : ""}`}
    >
      {mine ? teamAndYouWords(ownerTeamName) : ownerTeamName}
    </Link>
  );
}

/** The top scorers beside either tab (`S18.7`): up to three, most season points first, each opening
 *  his player card, with who owns him and his points in the league. */
export function TopScorers({ leagueId, squad }: { leagueId: Id<"leagues">; squad: ClubSquad | null | undefined }) {
  const scorers = squad?.topScorers ?? [];
  return (
    <Panel title={topScorersHead} aside={<span className="text-soft">{inThisLeagueWords}</span>}>
      {squad === undefined ? (
        <Loading className="px-3 py-2">{loadingSquadWords}</Loading>
      ) : scorers.length === 0 ? (
        <PanelNote>{noTopScorersWords}</PanelNote>
      ) : (
        <ol aria-label={topScorersHead}>
          {scorers.map((scorer) => {
            const player = squad?.players.find(({ playerId }) => playerId === scorer.playerId);
            const position = player?.positions[0];
            return (
              <li key={scorer.playerId} className="flex items-center gap-2 border-t border-panel-rule px-3 first:border-t-0 lg:min-h-row">
                {position !== undefined && <PositionChip label={position} />}
                <Link to={playerCardPath(leagueId, scorer.playerId)} className="inline-flex min-h-tap min-w-tap items-center font-semibold lg:min-h-0 lg:min-w-0">
                  {player?.name ?? scorer.name}
                </Link>
                <span className="ml-auto text-right text-muted">
                  <OwnerName teamName={player?.ownerTeamName ?? null} onWaivers={player?.onWaivers} />
                </span>
                <span className="min-w-8 text-right font-bold text-figure">{figureWords(scorer.seasonPoints)}</span>
              </li>
            );
          })}
        </ol>
      )}
    </Panel>
  );
}
