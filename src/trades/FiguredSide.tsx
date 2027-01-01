import { ColumnHeads, DESK_ONLY_CELL } from "../ui/ColumnHeads";
import { FormPoints } from "../ui/FormPoints";
import { OfferSide } from "../ui/OfferParts";
import { PointsFigure } from "../ui/PointsFigure";
import { TradedPlayer } from "../ui/TradedPlayer";
import type { PlayerFigures, TradedPlayer as Player } from "./seam";
import { formLabel, noPointsWords, squadColumns } from "./words";

const COLUMNS = ["player", "points", "form"] as const;
type Column = (typeof COLUMNS)[number];
const CELL_CLASSES: Record<Column, string> = {
  player: "w-full pl-3 pr-2 text-left",
  points: "px-2 text-right",
  // Beside the offers table the panel is too narrow for his form until the window is wider.
  form: `pl-2 pr-3 text-left ${DESK_ONLY_CELL} lg:max-xl:hidden`,
};

/** One side of an offer opened on Trades (spec/08 `S08.53`): its label over its players, each with
 *  his season points and his last finished gameweeks' points, as New offer's squads show them
 *  (`S08.41`). `figures` is the squad he comes from, undefined while it loads, when the cells stay
 *  empty; a man no longer in it shows a dash. A pick, or nobody, is drawn as Mail's letter draws it. */
export function FiguredSide({
  label,
  players,
  pick,
  figures,
  leagueId,
}: {
  label: string;
  players: readonly Player[];
  pick: string | null;
  figures: readonly PlayerFigures[] | undefined;
  leagueId: string;
}) {
  if (pick !== null || players.length === 0) return <OfferSide label={label} players={players} pick={pick} leagueId={leagueId} />;
  const figuresOf = new Map(figures?.map((his) => [his.code, his]));
  return (
    <table aria-label={label} className="w-full border-collapse border-b border-panel-rule">
      <ColumnHeads
        columns={{ ...squadColumns, player: { short: label, long: label } }}
        shown={COLUMNS}
        classOf={(column) => CELL_CLASSES[column]}
      />
      <tbody>
        {players.map((player) => {
          const his = figuresOf.get(player.code);
          return (
            <tr key={player.code} className="h-row border-t border-panel-rule">
              <th scope="row" className={`${CELL_CLASSES.player} font-normal`}>
                <TradedPlayer player={player} withMark leagueId={leagueId} />
              </th>
              {figures === undefined ? (
                <td className={CELL_CLASSES.points} />
              ) : (
                <PointsFigure as="td" points={his?.seasonPoints ?? null} why={noPointsWords} className={CELL_CLASSES.points} />
              )}
              <td className={CELL_CLASSES.form}>{his !== undefined && <FormPoints form={his.form} label={formLabel(player.name)} />}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}
