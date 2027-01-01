import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import { MATCH_STAT_KEYS, type MatchStat } from "../../convex/match/matchStatLine";
import { playerCardPath } from "../playerCard/paths";
import { ClubMark } from "../ui/ClubName";
import { ColumnHeads } from "../ui/ColumnHeads";
import { OwnerName } from "../ui/OwnerName";
import { CloseButton, Panel } from "../ui/Panel";
import { PositionChip } from "../ui/PositionChip";
import { MatchMarks } from "../ui/match/MatchMarks";
import { PointsCell, StatPointsCell } from "./MatchPlayerStats";
import type { MatchMan } from "./seam";
import { TALL_PLATE } from "./tallPlate";
import { closeManPanelLabel, figureOrNone, manPanelColumns, manPanelLabel, manPanelWords, matchStatColumns, otherPointsLabel } from "./words";

// A man's panel on the match page (#2493; spec/10 S10.9: "a player's panel opens on the right when
// he's clicked (this match's breakdown, then his card)"; the approved picture's Saka panel): at the
// top of Overview's right column, his club's mark, name, position and marks, the team his points are for,
// then a row for each stat he has a count or points in, with its points, a row for each of his
// other points (the league's other stats, his role's, his instructions'), his total, and His card.
// The breakdown is the match's own stat line and its points (the Player stats tab's), so it never
// disagrees with the sheets' Pts.

const STATS = Object.keys(MATCH_STAT_KEYS) as MatchStat[];
/** The panel's cells: his figures at the far right, the last wide enough for a total not final. */
const CELLS: Record<keyof typeof manPanelColumns, string> = { stat: "px-3 text-left", count: "w-18 px-3 text-right", points: "w-25 px-3 text-right" };

/** `clubCode` is the club he played the match for; null when it is neither side. `prov` is "not
 *  final" while the points are live (S10.10). `close` is the X at the plate's right, which shuts it. */
export function MatchManPanel({ man, clubCode, leagueId, prov, close }: { man: MatchMan; clubCode: number | null; leagueId: string; prov: ReactNode; close: () => void }) {
  const { name, position, marks, ownerTeamName, onWaivers, statLine, statPoints, otherPoints } = man;
  const shown = STATS.filter((stat) => (statLine?.[stat] ?? 0) !== 0 || (statPoints?.[stat] ?? 0) !== 0);
  return (
    <Panel
      title={
        <span className="flex items-center gap-2">
          <span className="flex items-center">
            {clubCode !== null && <ClubMark code={clubCode} />}
            {name}
          </span>
          {position !== null && <PositionChip label={position} />}
          <MatchMarks marks={marks} />
        </span>
      }
      aside={
        <span className="flex items-center gap-2 font-bold text-fact">
          <OwnerName teamName={ownerTeamName} onWaivers={onWaivers} />
          <CloseButton label={closeManPanelLabel(name)} close={close} className="lg:min-h-0 lg:min-w-0" />
        </span>
      }
      className={TALL_PLATE}
    >
      <table aria-label={manPanelLabel(name)} className="w-full border-collapse">
        <ColumnHeads columns={manPanelColumns} classOf={(column) => `py-0.5 ${CELLS[column]}`} />
        <tbody>
          {shown.map((stat) => (
            <tr key={stat} className="border-t border-panel-rule lg:h-row">
              <th scope="row" className={`${CELLS.stat} font-normal`}>
                {matchStatColumns[stat].long}
              </th>
              <td className={CELLS.count}>{figureOrNone(statLine?.[stat] ?? null)}</td>
              <StatPointsCell points={statPoints?.[stat] ?? null} cell={CELLS.points} />
            </tr>
          ))}
          {otherPoints.map((each) => (
            <tr key={`${each.from}:${each.name}`} className="border-t border-panel-rule lg:h-row">
              <th scope="row" colSpan={2} className={`${CELLS.stat} font-normal`}>
                {otherPointsLabel(each)}
              </th>
              <StatPointsCell points={each.points} cell={CELLS.points} />
            </tr>
          ))}
          <tr className="border-t border-panel-rule lg:h-row">
            <th scope="row" colSpan={2} className={`${CELLS.stat} font-bold`}>
              {manPanelWords.total}
            </th>
            <PointsCell man={man} before={prov} />
          </tr>
        </tbody>
      </table>
      <div className="flex px-3 py-2">
        <Link to={playerCardPath(leagueId, man.playerCode)} className="secondary-action lg:min-h-8 lg:px-3 lg:text-data">
          {manPanelWords.hisCard}
        </Link>
      </div>
    </Panel>
  );
}
