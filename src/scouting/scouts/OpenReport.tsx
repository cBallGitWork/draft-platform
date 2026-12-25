import { Link } from "@tanstack/react-router";
import type { Id } from "../../../convex/_generated/dataModel";
import { playerCardPath } from "../../playerCard/paths";
import { ScoutAction } from "./ScoutAction";
import { ShortlistAction } from "../shortlist/ShortlistAction";
import { useEscapeCloses } from "../../shared/useEscapeCloses";
import { useMinute } from "../../shared/useMinute";
import { CLOSE_ON_PLATE, CloseButton, Panel, PANEL_ACTIONS } from "../../ui/Panel";
import { BestRole } from "../BestRole";
import { PlayerTitle } from "../PlayerTitle";
import type { ListedPlayer } from "../seam";
import type { ShortlistSeam } from "../shortlist/seam";
import { playerCardLinkWords, ROLE_FIT_HEAD } from "../words";
import { ReportParts } from "../../ui/ReportParts";
import type { TeamReport } from "./ScoutsPanel";
import type { ScoutsSeam } from "./seam";
import { closeReportLabel, reportTitle, scoutAgainWords, writtenWords } from "./words";

/** One report opened from the Scouts panel, at the top of Scouting's right column in place of the
 *  selected player's panel (the approved picture's "Report: Wood"): who he is (`player`, once the
 *  list has him), the role he suits best, when it was written, its four parts, **Scout him again**
 *  (which writes a new one), the shortlist and his player card. The cross, or Escape, closes it. */
export function OpenReport({
  leagueId,
  report,
  player,
  shortlisted,
  showsStars,
  seam,
  close,
}: {
  leagueId: Id<"leagues">;
  report: TeamReport;
  player: ListedPlayer | null;
  shortlisted: boolean;
  /** Whether the league shows role stars, and so his best role (gameMode.ts). */
  showsStars: boolean;
  seam: ScoutsSeam & ShortlistSeam;
  close: () => void;
}) {
  const stars = seam.useStarsOf(leagueId, report.playerCode);
  const minute = useMinute();
  useEscapeCloses(close);
  const title = reportTitle(report.name);
  return (
    <Panel
      title={
        player === null ? (
          title
        ) : (
          <PlayerTitle player={player} shortlisted={shortlisted} minute={minute}>
            {title}
          </PlayerTitle>
        )
      }
      aside={<CloseButton label={closeReportLabel} close={close} className={CLOSE_ON_PLATE} />}
    >
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-panel-rule px-3 py-2">
        {showsStars && (
          <span className="flex items-center gap-2">
            <span className="text-soft">{ROLE_FIT_HEAD}</span>
            <BestRole stars={stars} />
          </span>
        )}
        <span className="text-soft">{writtenWords(report.writtenAt)}</span>
      </div>
      <ReportParts text={report.text} />
      <div className={`${PANEL_ACTIONS} border-t border-panel-rule`}>
        <ScoutAction leagueId={leagueId} playerCode={report.playerCode} gone={false} seam={seam} label={scoutAgainWords} />
        <ShortlistAction leagueId={leagueId} playerCode={report.playerCode} gone={false} seam={seam} />
        <Link to={playerCardPath(leagueId, report.playerCode)} className="ml-auto inline-flex min-h-tap items-center lg:min-h-row">
          {playerCardLinkWords}
        </Link>
      </div>
    </Panel>
  );
}
