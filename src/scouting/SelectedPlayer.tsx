import { Link } from "@tanstack/react-router";
import type { Id } from "../../convex/_generated/dataModel";
import type { CatalogueStat } from "../../convex/scoring/statCatalogueList";
import { ScoutAction } from "./scouts/ScoutAction";
import { ShortlistAction } from "./shortlist/ShortlistAction";
import { MY_TEAM_TRANSACTIONS_PATH } from "../frame/menu";
import { byRun } from "../myTeam/claims/claimGroups";
import { useEscapeCloses } from "../shared/useEscapeCloses";
import { useLastLoaded } from "../shared/useLastLoaded";
import { useMinute } from "../shared/useMinute";
import { Per90Figures } from "./Per90Figures";
import { PointsFigure } from "../ui/PointsFigure";
import { WaiverAction } from "../playerCard/WaiverAction";
import { playerCardPath } from "../playerCard/paths";
import { CLOSE_ON_PLATE, CloseButton, Panel } from "../ui/Panel";
import { BestRole } from "./BestRole";
import { PlayerTitle } from "./PlayerTitle";
import type { ListedPlayer, Period, ScoutingSeam } from "./seam";
import {
  closePanelLabel,
  compareWithAnotherWords,
  compareWithYourWords,
  figureWords,
  noSeasonPointsWords,
  panelMinutesWords,
  panelSeasonPointsWords,
  pickSecondWords,
  playerCardLinkWords,
  columns,
  yourClaimWords,
} from "./words";

/** Where the manager's own pending claim on him stands, ranked within its run as My team's
 *  Transactions tab ranks it (claimGroups.ts), linking there; nothing with none. */
function YourClaim({ leagueId, playerCode, seam }: { leagueId: Id<"leagues">; playerCode: number; seam: ScoutingSeam }) {
  const yours = (seam.usePendingClaims(leagueId) ?? []).filter((claim) => claim.yours);
  const group = byRun(yours).find(({ claims }) => claims.some(({ claim }) => claim.playerCode === playerCode));
  if (group === undefined) return null;
  const rank = group.claims.findIndex(({ claim }) => claim.playerCode === playerCode) + 1;
  return (
    <Link to={MY_TEAM_TRANSACTIONS_PATH} className="inline-flex min-h-tap items-center text-event lg:min-h-0">
      {yourClaimWords(rank, group.run)}
    </Link>
  );
}

/** Compare with your [position], [player]: the manager's own player at his main position (Craig,
 *  9 Nov 2026, on #1028, answer 1); nothing with none, nor while it first loads. The last answer
 *  holds as the minute turns, so the button doesn't blink out (#1777). */
function CompareWithYours({
  leagueId,
  playerCode,
  seam,
  compareWith,
}: {
  leagueId: Id<"leagues">;
  playerCode: number;
  seam: ScoutingSeam;
  compareWith: (playerCode: number) => void;
}) {
  const yours = useLastLoaded(seam.useYourPlayer(leagueId, playerCode, useMinute()), `${leagueId}/${playerCode}`)?.player;
  if (yours === undefined || yours === null) return null;
  return (
    <button type="button" onClick={() => compareWith(yours.code)} className="secondary-action">
      {compareWithYourWords(yours.position, yours.name)}
    </button>
  );
}

const FACT_ROW = "flex min-h-row items-center justify-between gap-3 border-t border-panel-rule px-3 first:border-t-0";

/** The selected player's panel at the top of the right column (the approved picture; FM's player
 *  search): who he is and who holds him, his season points, his minutes over the list's period,
 *  the role he suits best, his figures per 90 over the period, then in one row the player card's
 *  pickup or claim, a scout, the shortlist, Compare with another… (then a second row of the list),
 *  and his card. `pointsSeason` names last season's points, as the list does. The
 *  cross, or Escape, closes it. */
export function SelectedPlayer({
  leagueId,
  player,
  pointsSeason,
  period,
  stat,
  shortlisted,
  comparing,
  seam,
  compare,
  compareWith,
  showsStars,
  close,
  dropping,
}: {
  leagueId: Id<"leagues">;
  player: ListedPlayer;
  pointsSeason: number | null;
  /** The list's period, which his minutes and figures per 90 are over. */
  period: Period;
  /** The list's stat, which joins his figures per 90. */
  stat: CatalogueStat | null;
  shortlisted: boolean;
  /** Whether Compare with another… is waiting for a second row. */
  comparing: boolean;
  seam: ScoutingSeam;
  compare: () => void;
  /** Compares him with the manager's own player with this code. */
  compareWith: (playerCode: number) => void;
  /** Whether the league shows role stars, and so his best role (gameMode.ts). */
  showsStars: boolean;
  close: () => void;
  /** The manager's own man he is looking to replace, who goes unless he picks another (`S08.45`). */
  dropping?: number;
}) {
  const stars = seam.useStarsOf(leagueId, player.code);
  const minute = useMinute();
  useEscapeCloses(close);
  const title = (
    <PlayerTitle player={player} shortlisted={shortlisted} minute={minute}>
      {player.name}
    </PlayerTitle>
  );
  const others = (
    <>
      <ScoutAction leagueId={leagueId} playerCode={player.code} gone={false} seam={seam} showsStars={showsStars} />
      <ShortlistAction leagueId={leagueId} playerCode={player.code} gone={false} seam={seam} />
      <CompareWithYours leagueId={leagueId} playerCode={player.code} seam={seam} compareWith={compareWith} />
      <button type="button" aria-pressed={comparing} onClick={compare} className="secondary-action">
        {compareWithAnotherWords}
      </button>
      <Link to={playerCardPath(leagueId, player.code)} className="ml-auto inline-flex min-h-tap items-center lg:min-h-row">
        {playerCardLinkWords}
      </Link>
    </>
  );
  return (
    <Panel title={title} aside={<CloseButton label={closePanelLabel} close={close} className={CLOSE_ON_PLATE} />}>
      <dl>
        <div className={FACT_ROW}>
          <dt className="text-soft">{panelSeasonPointsWords}</dt>
          <PointsFigure as="dd" points={player.seasonPoints} why={noSeasonPointsWords(pointsSeason)} />
        </div>
        <div className={FACT_ROW}>
          <dt className="text-soft">{panelMinutesWords(period, pointsSeason)}</dt>
          <dd className="font-bold text-figure">{figureWords(player.figures.minutes)}</dd>
        </div>
        {showsStars && (
          <div className={FACT_ROW}>
            <dt className="text-soft">{columns.roleFit.long}</dt>
            <dd>
              <BestRole stars={stars} />
            </dd>
          </div>
        )}
      </dl>
      <Per90Figures leagueId={leagueId} playerCode={player.code} stat={stat} period={period} seam={seam} />
      <div className="flex flex-col gap-1 border-t border-panel-rule px-3 py-2 desk-controls-row">
        <YourClaim leagueId={leagueId} playerCode={player.code} seam={seam} />
        {comparing && <p className="text-soft">{pickSecondWords(player.name)}</p>}
        <WaiverAction leagueId={leagueId} card={player} seam={seam} beside={others} dropping={dropping} bidSaid />
      </div>
    </Panel>
  );
}
