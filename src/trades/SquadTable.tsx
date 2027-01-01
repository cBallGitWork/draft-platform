import { PlayerCardLink } from "../playerCard/PlayerCardLink";
import { ClubTag } from "../ui/ClubName";
import { ColumnHeads, DESK_ONLY_CELL } from "../ui/ColumnHeads";
import { FormPoints } from "../ui/FormPoints";
import { PointsFigure } from "../ui/PointsFigure";
import { PositionChip } from "../ui/PositionChip";
import { StatusChip } from "../ui/StatusChip";
import { TickBox } from "../ui/TickBox";
import { HeldChip } from "./HeldChip";
import type { PlayerFigures, ScreenTeam } from "./seam";
import { formLabel, goneWords, noPointsWords, squadColumns, squadTableLabel, tickLabel } from "./words";

type Column = keyof typeof squadColumns;
const COLUMNS = Object.keys(squadColumns) as Column[];
const HEAD_CLASSES: Record<Column, string> = {
  tick: "w-tap px-2",
  position: "pl-2 text-left",
  player: "w-full px-2 text-left",
  points: "px-2 text-right",
  form: `px-2 text-left ${DESK_ONLY_CELL}`,
};
/** A held player's tick box, greyed with his chip and name (the approved picture's Murillo). */
const HELD_TICK = "opacity-50";

/** A squad on the New offer tab (docs/design/approved/trades/1440-new.png), a tick on each player:
 *  one held in a trade under review is greyed with its review group's words, "With the league"
 *  under a league vote (#2654), and can't be ticked. Beside each man, his season points and his
 *  form (spec/08 `S08.41`), the loading mark in their cells while `figures` loads (`S12.95`), his status chip where he is out or doubtful (`S08.55`), and the words saying he has
 *  left the Premier League once he has (S12.4). His name opens his card; the
 *  box alone ticks him (#4163). */
export function SquadTable({
  leagueId,
  team,
  figures,
  ticked,
  tick,
}: {
  leagueId: string;
  team: ScreenTeam;
  figures: readonly PlayerFigures[] | undefined;
  ticked: readonly number[];
  tick: (codes: readonly number[]) => void;
}) {
  const figuresOf = new Map(figures?.map((his) => [his.code, his]));
  return (
    <table
      aria-label={squadTableLabel(team.teamName)}
      className="w-full border-collapse"
    >
      <ColumnHeads
        columns={squadColumns}
        shown={COLUMNS}
        classOf={(column) => HEAD_CLASSES[column]}
        unseen={["tick"]}
      />
      <tbody>
        {team.players.map((player) => {
          const on = ticked.includes(player.code);
          const his = figuresOf.get(player.code);
          return (
            <tr
              key={player.code}
              className={`h-row border-t border-panel-rule${on ? " bg-row-picked shadow-current-edge" : ""}`}
            >
              <td className={`px-2${player.held ? ` ${HELD_TICK}` : ""}`}>
                <TickBox
                  checked={on}
                  disabled={player.held !== null}
                  labelHidden
                  inTableRow
                  onChange={(checked) =>
                    tick(
                      checked
                        ? [...ticked, player.code]
                        : ticked.filter((code) => code !== player.code),
                    )
                  }
                >
                  {tickLabel(player.name)}
                </TickBox>
              </td>
              <td className="pl-2">
                {player.position === null ? null : (
                  <PositionChip label={player.position} dimmed={player.held !== null} />
                )}
              </td>
              <th scope="row" className="w-full px-2 text-left">
                <span
                  className={`inline-flex items-center gap-2${player.held ? " text-muted" : ""}`}
                >
                  <PlayerCardLink leagueId={leagueId} playerCode={player.code} className={player.held === null ? undefined : "text-muted"}>{player.name}</PlayerCardLink>
                  <ClubTag club={player.club} className="inline-flex items-center text-soft" />
                  <StatusChip flag={player.flag} className="size-3 shrink-0" />
                  {player.gone && <span className="text-event">{goneWords}</span>}
                  {player.held !== null && <HeldChip reviewer={player.held} />}
                </span>
              </th>
              <PointsFigure as="td" points={figures && (his?.seasonPoints ?? null)} why={noPointsWords} className={HEAD_CLASSES.points} />
              <td className={HEAD_CLASSES.form}>{figures === undefined ? <FormPoints form={undefined} label={formLabel(player.name)} /> : his !== undefined && <FormPoints form={his.form} label={formLabel(player.name)} />}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
