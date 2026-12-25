import { v, type Infer } from "convex/values";
import { MINUTES_STAT } from "../stats/matchRecords";
import { perNinety, totalOf } from "../scouting/per90Figures";
import type { ScoringSet } from "../scoring/scoringSet";
import type { Stats } from "../stats/statTotals";
import { roleStatName } from "./roleStatWords";

// A role card's "His season" (spec/05 `S05.87`), apart from its query (roleSeason.ts) so the
// preview and the screen's tests work it out as the server does.

const seasonFigure = v.object({
  name: v.string(),
  /** Null with no minutes this season. */
  perNinety: v.union(v.number(), v.null()),
  /** His place among the ranked players, 1 the best, level men sharing it; null while he isn't one. */
  place: v.union(v.number(), v.null()),
});

export const roleSeasonShape = v.object({
  /** How many players he is ranked among. */
  of: v.number(),
  roles: v.array(v.object({ role: v.string(), rewards: v.array(seasonFigure), punishes: v.array(seasonFigure) })),
});
export type RoleSeason = Infer<typeof roleSeasonShape>;
export type SeasonFigure = Infer<typeof seasonFigure>;

/** His figures for each of `roles` the set scores: what it rewards, most first, and what it
 *  punishes, fewest first. `peers` are the ranked players' totals, his own among them when `ranked`;
 *  one with no minutes this season has no figure to rank. */
export function roleSeasonOf(his: { totals: Stats; ranked: boolean }, peers: readonly Stats[], roles: readonly string[], set: ScoringSet): RoleSeason {
  const played = peers.filter((peer) => totalOf(peer, MINUTES_STAT) > 0);
  const figureOf = (stat: string, mostIsBest: boolean): SeasonFigure => {
    const value = perNinety(his.totals, stat);
    const better = (peer: number) => (mostIsBest ? peer > value! : peer < value!);
    const place = !his.ranked || value === null ? null : 1 + played.filter((peer) => better(perNinety(peer, stat)!)).length;
    return { name: roleStatName(stat, set.ownStats), perNinety: value, place };
  };
  return {
    of: played.length,
    roles: (set.roles ?? [])
      .filter(({ role }) => roles.includes(role))
      .map(({ role, bonus, cost }) => ({
        role,
        rewards: bonus.parts.map(({ stat }) => figureOf(stat, true)),
        punishes: cost.parts.map(({ stat }) => figureOf(stat, false)),
      })),
  };
}
