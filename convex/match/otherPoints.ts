import { v, type Infer } from "convex/values";
import type { Instruction } from "../lineup/instructions";
import { instructionLinesOf, namedCategoriesOf, roleLineOf } from "../scoring/breakdownShape";
import type { MatchPoints } from "../scoring/scoring";
import type { OwnStat } from "../scoring/scoringSet";
import { MATCH_STAT_KEYS } from "./matchStatLine";

// The points a man's stat line doesn't hold (spec/10 S10.9, the match page's player panel: "this
// match's breakdown"): the league's other scoring stats, his role's, his team's instructions' and an
// override's, a line each, so the panel's rows make his total.

export const otherPoints = v.array(
  v.object({
    from: v.union(v.literal("stat"), v.literal("role"), v.literal("instruction"), v.literal("override")),
    /** The stat's, role's or instruction's name; "" for an override, which the page words. */
    name: v.string(),
    points: v.number(),
  }),
);
export type OtherPoints = Infer<typeof otherPoints>;

const LINE_STATS: ReadonlySet<string> = new Set(Object.values(MATCH_STAT_KEYS));

/** Each line that moved him. An override stands in place of his role's and instructions' lines, as
 *  in the matchup's breakdown: what it added to, or took from, his stats' points. Empty while his
 *  points aren't worked out. */
export function otherPointsOf(
  { total, categories, role, instructions: instructed }: Pick<MatchPoints, "total" | "categories" | "role" | "instructions">,
  { overridden, instructions, ownStats }: { overridden: boolean; instructions: readonly Instruction[]; ownStats: readonly OwnStat[] | undefined },
): OtherPoints {
  if (total === null) return [];
  const others = namedCategoriesOf(categories, ownStats).flatMap(({ stat, name, points }) => (LINE_STATS.has(stat) ? [] : [{ from: "stat" as const, name, points: points ?? 0 }]));
  const fromStats = categories.reduce((sum, { points }) => sum + (points ?? 0), 0);
  const rest: OtherPoints = overridden
    ? [{ from: "override", name: "", points: total - fromStats }]
    : [
        ...(role === undefined ? [] : [{ from: "role" as const, name: roleLineOf(role, ownStats).name, points: role.points }]),
        ...instructionLinesOf(instructed ?? [], instructions, ownStats).map(({ name, points }) => ({ from: "instruction" as const, name, points })),
      ];
  return [...others, ...rest].filter(({ points }) => points !== 0);
}
