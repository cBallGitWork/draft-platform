import { lineupProblems, NOT_CLASSIC, STARTER_COUNT, type LineupRules } from "../../../convex/lineup/lineup";
import { GOALKEEPER_AREA } from "../../../convex/lineup/pitch";
import type { EditedLineup, SquadMember } from "./lineupEdits";
import { areaLimitLineWords, standingLineWords } from "./words";

/** What stops the eleven on the pitch standing before the deadline, in words, from the check the
 *  save makes (convex/lineup/lineup.ts): short of men or a keeper, and each area a changed league
 *  limit leaves it outside (`S03.11`; Craig, 2 Dec 2026, on #2788). Null while it stands. A man out
 *  of position isn't said here: his name carries the mark (positionMarks.tsx). */
export function standingIssue(draft: EditedLineup, squad: ReadonlyMap<number, SquadMember>, areaLimits: LineupRules["areaLimits"]): string | null {
  const positions = new Map([...squad].map(([playerCode, member]) => [playerCode, member.positions]));
  const problems = lineupProblems(draft, positions, { areaLimits, mode: NOT_CLASSIC });
  const short = STARTER_COUNT - draft.starters.length;
  const noKeeper = areaLimits[GOALKEEPER_AREA].minimum > 0 && draft.starters.every(({ area }) => area !== GOALKEEPER_AREA);
  const areas = problems.flatMap((problem) =>
    (problem.kind === "aboveMaximum" || problem.kind === "belowMinimum") && !(noKeeper && problem.area === GOALKEEPER_AREA)
      ? [areaLimitLineWords(problem.area, problem.starterCount, areaLimits[problem.area])]
      : [],
  );
  return standingLineWords({ short, noKeeper, areas });
}
