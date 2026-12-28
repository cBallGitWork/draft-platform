import { lineupProblems, STARTER_COUNT, type LineupProblem } from "../../../../convex/lineup/lineup";
import { problemWords } from "../../../../convex/lineup/lineupWords";
import { withGapsNobodyFills } from "../../../../convex/lineup/emptySlots";
import type { EditedLineup, SquadMember } from "../lineupEdits";
import type { OpenTactics } from "../seam";
import { refusalWithout } from "../standing";
import { standingLineWords } from "../words";
import type { LineLimits } from "./classicMoves";

/** What the alert strip says of a classic eleven: `standing`, what stops it standing before the
 *  deadline, from the check the save makes (short of men, a line outside its limits, a starter with
 *  no line; S22.8, S22.9, S22.21), null while it stands; and `problem`, the save's `refusal` less
 *  what `standing` says already. */
export function classicAlerts(
  draft: EditedLineup,
  squad: ReadonlyMap<number, SquadMember>,
  { areaLimits }: Pick<OpenTactics, "areaLimits">,
  lineLimits: LineLimits,
  refusal: string | null,
): { standing: string | null; problem: string | null } {
  const lines = new Map([...squad].map(([playerCode, { line }]) => [playerCode, line ?? null]));
  const rules = { areaLimits, mode: { classic: true as const, lines, lineLimits } };
  // A slot nobody on the bench can fill stands, as the save lets it (spec/05 `S05.49`).
  const problems = withGapsNobodyFills(lineupProblems(draft, new Map(), rules), draft, new Map(), rules);
  const nameOf = (playerCode: number) => squad.get(playerCode)!.name;
  const short = problems.some(({ kind }) => kind === "wrongStarterCount") ? Math.max(0, STARTER_COUNT - draft.starters.length) : 0;
  const isShort = (problem: LineupProblem) => problem.kind === "wrongStarterCount" && short > 0;
  const lineWords = problems.filter((problem) => !isShort(problem)).map((problem) => problemWords(problem, nameOf));
  return {
    standing: standingLineWords({ short, noKeeper: false, areas: lineWords }),
    problem: refusal === null ? null : refusalWithout(refusal, problems, nameOf),
  };
}
