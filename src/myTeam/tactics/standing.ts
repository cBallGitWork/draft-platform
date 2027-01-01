import { NOT_CLASSIC, STARTER_COUNT, type LineupProblem, type LineupRules } from "../../../convex/lineup/lineup";
import { problemWords } from "../../../convex/lineup/lineupWords";
import { gapsNobodyFills, saveProblems } from "../../../convex/lineup/emptySlots";
import { GOALKEEPER_AREA, positionOfSlot, sameCell, type Cell } from "../../../convex/lineup/pitch";
import type { Preset } from "../../../convex/lineup/presets";
import { menShortWords } from "../../shared/words";
import type { EditedLineup, SquadMember } from "./lineupEdits";
import { areaLimitLineWords, shortLineWords, standingLineWords } from "./words";

type Limits = LineupRules["areaLimits"];
/** The league's rules in force the check reads: its area limits, and its presets, whose empty
 *  slots alone a man on the bench can fill (#4793). */
type Rules = { areaLimits: Limits; presets: readonly Preset[] };

/** The save's own check (convex/lineup/lineup.ts), a slot nobody on the bench can fill set aside as
 *  the save sets it aside (emptySlots.ts, spec/05 `S05.49`), judged by the slots the pitch shows
 *  empty, as the save is by the slots it sends (`S05.94`). */
const problemsIn = (draft: EditedLineup, squad: ReadonlyMap<number, SquadMember>, { areaLimits, presets }: Rules): LineupProblem[] =>
  saveProblems(draft, new Map([...squad].map(([playerCode, member]) => [playerCode, member.positions])), { areaLimits, mode: NOT_CLASSIC }, presets, draft.vacated);

/** What stops the eleven on the pitch standing before the deadline, in words, from the check the
 *  save makes: short of men or a keeper, and each area a changed league limit leaves it outside
 *  (`S03.11`; Craig, 2 Dec 2026, on #2788). Null while it stands, as with a slot nobody can fill.
 *  A man out of position isn't said here: his name carries the mark (positionMarks.tsx). */
export function standingIssue(draft: EditedLineup, squad: ReadonlyMap<number, SquadMember>, rules: Rules): string | null {
  const { areaLimits } = rules;
  const problems = problemsIn(draft, squad, rules);
  const short = problems.some(({ kind }) => kind === "wrongStarterCount") ? STARTER_COUNT - draft.starters.length : 0;
  const noKeeper = problems.some((problem) => problem.kind === "belowMinimum" && problem.area === GOALKEEPER_AREA && problem.starterCount === 0);
  const areas = problems.flatMap((problem) =>
    (problem.kind === "aboveMaximum" || problem.kind === "belowMinimum") && !(noKeeper && problem.area === GOALKEEPER_AREA)
      ? [areaLimitLineWords(problem.area, problem.starterCount, areaLimits[problem.area])]
      : [],
  );
  return standingLineWords({ short, noKeeper, areas });
}

/** The line in place of "Leave it" (`leaveIt`, spec/05 `S05.91`) while the eleven is short
 *  (`S05.99`): how many men, and each of the pitch's empty `slots` nobody on the bench can play, by
 *  the position the pitch gives it; the count said once where the toolbar's `standing` says it.
 *  Null where `leaveIt` is, while Away mode picks the team. */
export function leaveItLine(leaveIt: string | null, draft: EditedLineup, squad: ReadonlyMap<number, SquadMember>, rules: Rules, slots: readonly Cell[], standing: string | null): string | null {
  const short = STARTER_COUNT - draft.starters.length;
  if (leaveIt === null || short <= 0) return leaveIt;
  const empty = slots.filter((slot) => !draft.starters.some((starter) => sameCell(starter, slot)));
  const positions = new Map([...squad].map(([playerCode, member]) => [playerCode, member.positions]));
  const nobody = gapsNobodyFills(draft, positions, { areaLimits: rules.areaLimits, mode: NOT_CLASSIC }, rules.presets, empty);
  return shortLineWords({ short, nobodyFor: nobody.map(positionOfSlot), countSaid: standing?.startsWith(menShortWords(short)) === true });
}

/** Whether `standingIssue` says the problem: too few starters, never too many, or an area's limits. */
const saysIt = (problem: LineupProblem): boolean =>
  problem.kind === "wrongStarterCount" ? problem.starterCount < STARTER_COUNT : problem.kind === "aboveMaximum" || problem.kind === "belowMinimum";

/** A refusal less what `standingIssue` says already, as the save refuses a short eleven in its own
 *  words ("A line-up starts 11. This one starts 10."); null with nothing else in it. */
export function refusalBesides(refusal: string | null, draft: EditedLineup, squad: ReadonlyMap<number, SquadMember>, rules: Rules): string | null {
  if (refusal === null) return null;
  return refusalWithout(refusal, problemsIn(draft, squad, rules).filter(saysIt), String);
}

/** A refusal less the words for each of `problems`, which the screen says already; null with
 *  nothing else in it. */
export function refusalWithout(refusal: string, problems: readonly LineupProblem[], nameOf: (playerCode: number) => string): string | null {
  const said = problems.map((problem) => problemWords(problem, nameOf));
  return said.reduce((left, words) => left.replace(words, ""), refusal).replace(/\s+/g, " ").trim() || null;
}
