// A man's record as each threshold step landed (spec/10, The commentary, S10.3: every point
// movement gets a line): his role's and his team's instructions' lines are priced on it, so a
// step is never priced as if a later one had already happened, and his lines add up to his points.
// Pure: vidiprinter.ts prices the lines.

import { scoredRecord, scoredRoleTotal } from "../scoring/scoring";
import type { ScoringSet } from "../scoring/scoringSet";
import type { MatchStats } from "../scoring/values";
import type { PlayerCode } from "../football/clubs/players";
import { MINUTES_STAT } from "../stats/matchRecords";
import type { Moved } from "./instructionLines";
import { NO_MINUTES } from "./thresholdSteps";
import type { StoredStep } from "./vidiprinter";

/** A step in the order it is priced, with its place as stored. */
interface OrderedStep {
  step: StoredStep;
  index: number;
}

/** The match's steps in the order they are priced: as stored, but within one read's steps for one
 *  man his minutes first, so a step landing with them, the clean sheet the feed gives at 60', is
 *  priced at his minutes then and not again by the minutes step. */
export function inPricingOrder(steps: readonly StoredStep[]): OrderedStep[] {
  const runs: OrderedStep[][] = [];
  steps.forEach((step, index) => {
    const run = runs.at(-1);
    const first = run?.[0].step;
    const sameRead = first !== undefined && first.playerCode === step.playerCode && first.minute === step.minute && first.minutes === step.minutes;
    if (sameRead) run!.push({ step, index });
    else runs.push([{ step, index }]);
  });
  const minutesFirst = ({ step }: OrderedStep) => (step.stat === MINUTES_STAT ? 0 : 1);
  return runs.flatMap((run) => run.toSorted((one, other) => minutesFirst(one) - minutesFirst(other)));
}

/** Each man's running record over one match's steps, taken in `inPricingOrder`: it starts from his
 *  whole record worked out as the set scores it, own stats included, each stat a step moves put
 *  back to its first step's before; each step then moves its stat, and his minutes, on it. */
export function runningRecords(steps: readonly StoredStep[], set: ScoringSet) {
  const firstFrom = new Map<PlayerCode, Record<string, number>>();
  for (const { playerCode, stat, from } of steps) {
    const his = firstFrom.get(playerCode) ?? {};
    firstFrom.set(playerCode, { [stat]: from, ...his });
  }
  const running = new Map<PlayerCode, MatchStats>();
  const startOf = (playerCode: PlayerCode, stats: MatchStats): MatchStats => ({ ...scoredRecord(stats, set), ...firstFrom.get(playerCode) });
  return {
    /** His record before and after `step`, moving his running record on; null while his whole
     *  record (`stats`) isn't in. Only a minutes step moves his minutes: his read's minutes step,
     *  priced first, has moved them already for the rest, so a role's or an instruction's minimum
     *  passed or lost shows once (#4829). Before a step whose total didn't move, stored before his
     *  minutes before were kept, he had no minutes. */
    step(step: StoredStep, stats: MatchStats | null): Moved | null {
      if (stats === null) return null;
      const record = running.get(step.playerCode) ?? startOf(step.playerCode, stats);
      const minutesBefore = step.stat === MINUTES_STAT ? step.from : step.minutesBefore === undefined && step.from === step.to ? NO_MINUTES : step.minutes;
      const before = { ...record, [MINUTES_STAT]: minutesBefore, [step.stat]: step.from };
      const after = { ...record, [MINUTES_STAT]: step.minutes, [step.stat]: step.to };
      running.set(step.playerCode, after);
      return { before, after };
    },
  };
}

/** What a step moves his role's points by (spec/05 Roles: whole points by bars): his role's points
 *  on his running record after it, less before it. Nothing while his record isn't whole. */
export function roleStep(moved: Moved | null, role: string | undefined, set: ScoringSet): number {
  if (moved === null) return 0;
  return scoredRoleTotal(moved.after, set, role) - scoredRoleTotal(moved.before, set, role);
}
