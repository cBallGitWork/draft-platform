import type { Id } from "../../convex/_generated/dataModel";
import type { DrawFinishedBoard } from "../draft/seam";
import { seasonShortWords } from "../shared/when/words";
import { Loading } from "../ui/Panel";
import { DraftReportPanels } from "./DraftReport";
import { PlateTabs } from "../ui/PlateTabs";
import type { DraftReport, DraftTabSeam, ReportSeason } from "./seam";
import { draftBoardSizeWords, draftedWords, draftLoadingWords, pointsSeasonHead, pointsSeasonLabel } from "./words";

// The Table page's Draft tab (spec/04 S04.55; docs/design/approved/table/1440-draft.png): the
// draft report's panels (DraftReport.tsx), then the finished draft's board, every round, each
// pick's points in the season the plate's switch picks (S04.71).

/** The plate's switch between this season's points and last's, each named by its years, "26/27"; a
 *  season none is held for isn't offered (S04.71). Before it, when the draft was held and the
 *  gameweek it came before, as the picture draws it (S04.55). */
export function SeasonSwitch({ report, choose }: { report: DraftReport; choose: (season: ReportSeason) => void }) {
  const offered = (["this", "last"] as const).filter((season) => report.seasons[season] !== null);
  const words = { this: shortOf(report.seasons.this), last: shortOf(report.seasons.last) };
  return (
    <span className="flex items-center gap-6 self-stretch">
      <span className="text-soft">{draftedWords(report.drafted.at, report.drafted.beforeGameweek)}</span>
      <span className="flex items-center gap-3 self-stretch">
        <span className="text-soft">{pointsSeasonHead}</span>
        <PlateTabs label={pointsSeasonLabel} tabs={offered} words={words} chosen={report.season} choose={choose} alone />
      </span>
    </span>
  );
}

const shortOf = (startYear: number | null) => (startYear === null ? "" : seasonShortWords(startYear));

/** The finished board, the draft room's own (`drawBoard`), from its reads and the report's points. */
export function DraftTab({ leagueId, report, seam, drawBoard }: { leagueId: Id<"leagues">; report: DraftReport; seam: DraftTabSeam; drawBoard: DrawFinishedBoard }) {
  const draft = seam.useDraft(leagueId);
  const board = seam.useBoard(leagueId);
  if (draft === undefined || board === undefined || draft.status === "waiting") return <Loading>{draftLoadingWords}</Loading>;
  const points = new Map(report.board.map(({ pick, points }) => [pick, points]));
  return (
    <>
      <DraftReportPanels leagueId={leagueId} report={report} draft={draft} board={board} />
      {drawBoard(draft, board, { leagueId, points, aside: draftBoardSizeWords(draft.picksMade, draft.rounds) })}
    </>
  );
}
