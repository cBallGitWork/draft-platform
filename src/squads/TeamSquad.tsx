import { nextFixtureShort } from "../shared/match/words";
import { noPointsYetWords, unheldPlayerWords } from "../shared/words";
import { ClubShort } from "../ui/ClubName";
import { cellClassOf, ColumnHeads } from "../ui/ColumnHeads";
import { Notice, Panel, PanelNote } from "../ui/Panel";
import { PickButton, PickRow } from "../ui/PickRow";
import { PointsFigure } from "../ui/PointsFigure";
import { PositionChips } from "../ui/PositionChip";
import type { SquadWithWarnings, TeamPlayer } from "./seam";
import { squadCount } from "./TeamsPanel";
import { emptySquadWords, goneWords, ofMostWords, playerColumns, playersCount, squadTableLabel, warningWords } from "./words";

/** The positions take only the room their chips need, and the name the most, as drawn. */
const WIDTHS: Partial<Record<keyof typeof playerColumns, string>> = { positions: "w-px pr-5", player: "w-2/5" };
const cellOf = (column: keyof typeof playerColumns) => `${cellClassOf(column !== "points")} ${WIDTHS[column] ?? ""}`;
const COLUMNS = Object.keys(playerColumns).length;

/** The picked team's squad, back to front, under the league's squad limits it breaks, which warn but
 *  never block (spec/15 S15.8); a row opens the player's panel. */
export function TeamSquad({ squad, players, picked, onPick }: { squad: SquadWithWarnings; players: readonly TeamPlayer[]; picked: number | null; onPick: (code: number) => void }) {
  return (
    <Panel title={squad.teamName} aside={<SquadAside squad={squad} />}>
      {squad.warnings.map((warning) => (
        <Notice key={warningWords(warning)}>{warningWords(warning)}</Notice>
      ))}
      {squadCount(squad) === 0 ? (
        <PanelNote>{emptySquadWords}</PanelNote>
      ) : (
        <div className="p-2">
          <table aria-label={squadTableLabel(squad.teamName)} className="w-full border-collapse">
            <ColumnHeads columns={playerColumns} classOf={cellOf} />
            <tbody>
              {players.map((player) => (
                <PlayerRow key={player.playerId} player={player} picked={player.playerId === picked} onPick={() => onPick(player.playerId)} />
              ))}
              {/* Data gone wrong, kept so it shows (#323): there's no player to open or release. */}
              {squad.unheld.map((code) => (
                <tr key={code} className="h-row border-b border-panel-rule">
                  <td colSpan={COLUMNS} className="px-2 text-event">
                    {unheldPlayerWords(code)}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </Panel>
  );
}

/** Its manager, and how many it holds of the most the league lets it: "Jen 14 of 15". */
function SquadAside({ squad }: { squad: SquadWithWarnings }) {
  const count = squadCount(squad);
  return (
    <span className="flex gap-2 text-soft">
      {squad.managerName !== null && <span>{squad.managerName}</span>}
      {squad.squadMaximum === null ? (
        <span>{playersCount(count)}</span>
      ) : (
        <span>
          <span className="font-bold text-figure">{count}</span>
          {ofMostWords(squad.squadMaximum)}
        </span>
      )}
    </span>
  );
}

function PlayerRow({ player, picked, onPick }: { player: TeamPlayer; picked: boolean; onPick: () => void }) {
  const { next } = player;
  return (
    <PickRow picked={picked}>
      <td className={cellOf("positions")}>
        <span className="flex gap-1">
          <PositionChips positions={player.positions} />
        </span>
      </td>
      <th scope="row" className={cellOf("player")}>
        <PickButton picked={picked} onPick={onPick}>
          {player.name} <ClubShort club={player.club} className="ml-1 font-normal text-soft" />
        </PickButton>
      </th>
      {player.gone ? (
        <td className={`${cellOf("next")} text-event`}>{goneWords}</td>
      ) : (
        <td className={`${cellOf("next")} text-soft`}>{next !== null && nextFixtureShort(next.opponent.shortName, next.home)}</td>
      )}
      <PointsFigure as="td" points={player.seasonPoints} why={noPointsYetWords} className={cellOf("points")} />
    </PickRow>
  );
}
