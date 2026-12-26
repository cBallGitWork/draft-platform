import type { ReactNode } from "react";
import type { Id } from "../../convex/_generated/dataModel";
import { bidsClosedAt } from "../../convex/waivers/runsAhead";
import { mainArea } from "../../convex/scouting/per90Figures";
import type { CatalogueStat } from "../../convex/scoring/statCatalogueList";
import { ScoutAction } from "./scouts/ScoutAction";
import { WaiverAction } from "../playerCard/WaiverAction";
import { scoutNamedWords } from "./scouts/words";
import { statFigure } from "../shared/figures";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import { CLOSE_ON_PLATE, CloseButton, Loading, Panel, PanelNote } from "../ui/Panel";
import { BestRole } from "./BestRole";
import { PercentileBar, per90StatName } from "./Per90Figures";
import { PointsFigure } from "../ui/PointsFigure";
import type { ComparedPlayer, Comparison, Period, ScoutingSeam } from "./seam";
import {
  clearComparisonWords,
  columns,
  COMPARE_TITLE,
  COMPARE_YOURS_TITLE,
  compareNoteWords,
  compareTakeWords,
  comparingWords,
  figureWords,
  heldByWords,
  noFigureWords,
  noSeasonPointsWords,
  panelMinutesWords,
  perNinetyWords,
  seasonPointsColumn,
  totalWords,
  yoursWords,
} from "./words";

/** Two players side by side (spec/19; the approved picture's compare): each one's points and
 *  minutes, then a row a stat of the first's area (per90Figures.ts) with each one's total, figure per
 *  90 and percentile bar against that area, then the first's pickup or claim, dropping the second
 *  when he is the manager's and the squad is full. Their points are named by the season they are
 *  from while they are last season's (`pointsSeason`, the list's). */
export function ComparePanel({
  leagueId,
  comparison,
  pointsSeason,
  period,
  stat,
  yours,
  ownTeamName,
  showsStars,
  seam,
  clear,
}: {
  leagueId: Id<"leagues">;
  comparison: Comparison | undefined;
  pointsSeason: number | null;
  /** The list's period, which the minutes and figures are over. */
  period: Period;
  /** The list's stat, which joins the rows. */
  stat: CatalogueStat | null;
  /** Whether the second is the manager's own player at the first's position. */
  yours: boolean;
  /** The manager's team's name, to say which player is his; null for someone running no team. */
  ownTeamName: string | null;
  /** Whether the league shows role stars (gameMode.ts). */
  showsStars: boolean;
  seam: ScoutingSeam;
  clear: () => void;
}) {
  return (
    <Panel title={yours ? COMPARE_YOURS_TITLE : COMPARE_TITLE} aside={<CloseButton label={clearComparisonWords} close={clear} className={CLOSE_ON_PLATE} />}>
      {comparison === undefined ? (
        <Loading className="px-3 py-2">{comparingWords}</Loading>
      ) : (
        <>
          <SideBySide leagueId={leagueId} seam={seam} comparison={comparison} pointsSeason={pointsSeason} period={period} stat={stat} ownTeamName={ownTeamName} showsStars={showsStars} />
          <TakeFirst leagueId={leagueId} first={comparison[0]} second={comparison[1]} showsStars={showsStars} seam={seam} />
        </>
      )}
    </Panel>
  );
}

const CELL = "whitespace-nowrap px-2 text-right";

/** His stars in the role he suits best, or "—" until they show (spec/19, Role stars). */
function HisStars({ leagueId, playerId, seam }: { leagueId: Id<"leagues">; playerId: number; seam: ScoutingSeam }) {
  return <BestRole stars={seam.useStarsOf(leagueId, playerId)} short />;
}

function SideBySide({
  leagueId,
  seam,
  comparison,
  pointsSeason,
  period,
  stat,
  ownTeamName,
  showsStars,
}: {
  leagueId: Id<"leagues">;
  seam: ScoutingSeam;
  comparison: Comparison;
  pointsSeason: number | null;
  period: Period;
  stat: CatalogueStat | null;
  ownTeamName: string | null;
  /** Whether the league shows role stars (gameMode.ts). */
  showsStars: boolean;
}) {
  const minute = useMinute();
  const area = mainArea(comparison[0].positions);
  const nameOf = per90StatName(stat);
  const heldBy = (player: ComparedPlayer) =>
    ownTeamName !== null && player.ownerTeamName === ownTeamName ? yoursWords : heldByWords(player, bidsClosedAt(player.onWaivers?.firstRun ?? null, minute));
  /** A row naming what it is, then each player's total (and, for a stat, his per 90 and bar). */
  const row = (label: string, title: string | undefined, cells: (player: ComparedPlayer, at: number) => ReactNode) => (
    <tr key={label} className="h-row border-t border-panel-rule">
      <th scope="row" title={title} className="whitespace-nowrap px-3 text-left font-normal text-soft">
        {label}
      </th>
      {comparison.map((player, at) => cells(player, at))}
    </tr>
  );
  const totalOnly = (figure: ReactNode, key: number) => (
    <td key={key} colSpan={3} className="px-2">
      {figure}
    </td>
  );
  const pointsHead = seasonPointsColumn(pointsSeason);
  return (
    <>
      {/* Scrolled within itself, so the page never is; focusable, so the keys scroll it (S12.14). */}
      <div tabIndex={0} className="overflow-x-auto">
        <table className="w-full border-collapse">
          <thead>
            <tr className="h-row bg-head text-ground">
              <td />
              {comparison.map((player) => (
                <th key={player.playerId} scope="colgroup" colSpan={3} title={player.fullName} className="px-2 text-center">
                  {player.name} ({heldBy(player)})
                </th>
              ))}
            </tr>
            <tr>
              <td />
              {comparison.map((player) => [
                <th key={`${player.playerId}-total`} scope="col" className={`${CELL} font-normal text-soft`}>
                  {totalWords}
                </th>,
                <th key={`${player.playerId}-per90`} scope="col" className={`${CELL} font-normal text-soft`}>
                  {perNinetyWords}
                </th>,
                <td key={`${player.playerId}-bar`} />,
              ])}
            </tr>
          </thead>
          <tbody>
            {showsStars && row(columns.roleFit.long, undefined, (player, at) => totalOnly(<HisStars leagueId={leagueId} playerId={player.playerId} seam={seam} />, at))}
            {row(pointsHead.short, pointsHead.long, (player, at) => totalOnly(<PointsFigure points={player.seasonPoints} why={noSeasonPointsWords(pointsSeason)} />, at))}
            {row(panelMinutesWords(period, pointsSeason), undefined, (player, at) => totalOnly(<span className="font-bold text-figure">{figureWords(player.minutes)}</span>, at))}
            {area !== null &&
              comparison[0].figures.map(({ stat: each }, index) =>
                row(nameOf(each), undefined, (player) => {
                  const { total, perNinety, percentile } = player.figures[index];
                  return [
                    <td key={`${player.playerId}-total`} className={`${CELL} font-bold text-figure`}>
                      {statFigure(total)}
                    </td>,
                    <td key={`${player.playerId}-per90`} className={CELL}>
                      {perNinety === null ? noFigureWords : statFigure(perNinety)}
                    </td>,
                    <td key={`${player.playerId}-bar`} className="w-16 px-2">
                      <PercentileBar percentile={percentile} area={area} />
                    </td>,
                  ];
                }),
              )}
          </tbody>
        </table>
      </div>
      {area !== null && <PanelNote>{compareNoteWords(area, period)}</PanelNote>}
    </>
  );
}

/** The first player's pickup (a free agent) or claim (on waivers), named "Pick up X" or "Claim X",
 *  dropping the second ("Pick up X, drop Y") only when he is in the manager's squad and the squad is
 *  full (Craig, 9 Nov 2026, on #1028, answer 4), and beside it a scout on him while his stars are
 *  still hidden (the approved picture). Nothing when there is neither. */
function TakeFirst({ leagueId, first, second, showsStars, seam }: { leagueId: Id<"leagues">; first: ComparedPlayer; second: ComparedPlayer; showsStars: boolean; seam: ScoutingSeam }) {
  // Held as the minute turns, so "drop Y" never falls off the button for a moment (#1777).
  const squadFull = useLastLoaded(seam.useYourPlayer(leagueId, first.playerId, useMinute()), `${leagueId}/${first.playerId}`)?.squadFull ?? false;
  // His stars are only ever hidden from someone with no team, too, who has no scouts to send.
  const stars = seam.useStarsOf(leagueId, first.playerId);
  const scouts = seam.useMyScouts(leagueId);
  const unscouted = showsStars && stars === null && scouts != null;
  return (
    <WaiverAction
      leagueId={leagueId}
      card={first}
      seam={seam}
      fixed={{ drops: squadFull ? second : null, label: (kind, dropName) => compareTakeWords(kind, first.name, dropName) }}
      beside={unscouted ? <ScoutAction leagueId={leagueId} playerId={first.playerId} gone={false} seam={seam} label={scoutNamedWords(first.name)} /> : undefined}
      className="border-t border-panel-rule px-3 py-2 desk-controls-row"
    />
  );
}
