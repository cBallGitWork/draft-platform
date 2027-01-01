import { useId } from "react";
import type { Id } from "../../../../convex/_generated/dataModel";
import type { SquadRow } from "../../../../convex/squads/teamSquad";
import { LastGameweekBlock } from "../../LastGameweekBlock";
import type { LastGameweek } from "../../seam";
import { StatusLine } from "../../../ui/StatusLine";
import { GoneWords } from "../../SquadCells";
import type { SquadMember } from "../lineupEdits";
import { MatchesAhead, PanelFoot, PanelPlate } from "../widgets/PanelParts";
import { benchWhereWords } from "../words";
import { classicScoringRows } from "./scoringRows";
import { scoresAsHead, scoringPointsHead } from "./words";

/** The selected player's panel in a classic league (the approved classic picture, selected): his
 *  status, the words on one who has left the Premier League (S12.4, #4502), what he scores for by his position's row (S22.19), his next two matches, his Last GW
 *  block (S12.44), and his player card. One with no position yet has no row to score by (S22.21). */
export function ClassicPlayerPanel({
  leagueId,
  player,
  benchPlace,
  row,
  gameweek,
  lastGameweek,
  onClose,
  onBenchAt,
}: {
  leagueId: Id<"leagues">;
  player: SquadMember;
  /** His place in the bench order; null for a starter. */
  benchPlace: { benchIndex: number; benchLast: number } | null;
  /** His row on the Squad tab's read, once it has loaded. */
  row: SquadRow | undefined;
  gameweek: number;
  lastGameweek: LastGameweek | undefined;
  onClose(): void;
  onBenchAt(playerCode: number, index: number, pressed: "up" | "down"): void;
}) {
  const titleId = useId();
  const line = player.line ?? null;
  return (
    <section aria-labelledby={titleId} className="bg-panel">
      <PanelPlate titleId={titleId} name={player.name} where={benchPlace === null ? player.clubShortName : benchWhereWords(player.clubShortName, benchPlace.benchIndex)} onClose={onClose} />
      <StatusLine player={player} />
      <GoneWords player={player} className="block px-3 py-1" />
      {line !== null && (
        <table className="w-full border-collapse">
          <thead>
            <tr className="bg-head text-ground">
              <th scope="col" className="px-3 text-left font-semibold">
                {scoresAsHead(line)}
              </th>
              <th scope="col" className="px-3 text-right font-semibold">
                {scoringPointsHead}
              </th>
            </tr>
          </thead>
          <tbody>
            {classicScoringRows(line).map(({ label, points }) => (
              <tr key={label} className="h-row border-b border-panel-rule">
                <th scope="row" className="px-3 text-left font-normal">
                  {label}
                </th>
                <td className="px-3 text-right font-bold text-figure">{points}</td>
              </tr>
            ))}
          </tbody>
        </table>
      )}
      {row !== undefined && (
        <div className="py-2">
          <MatchesAhead schedule={row.schedule} gameweek={gameweek} />
        </div>
      )}
      <LastGameweekBlock lastGameweek={lastGameweek} />
      <PanelFoot leagueId={leagueId} player={player} benchPlace={benchPlace} onBenchAt={onBenchAt} />
    </section>
  );
}
