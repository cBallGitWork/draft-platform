// The league's limits on how many start in each area, or in classic mode each line (spec/03
// `S03.10`, spec/22 `S22.9`), and the one count of a lineup against them, which the save
// (lineup.ts) and the Tactics screen's swaps (src/myTeam/tactics/swaps.ts) both read (#3066).

export interface AreaLimit {
  minimum: number;
  maximum: number;
}

/** How many start in each group (0 for one nobody is in), and how far above its maximum and below
 *  its minimum that is, 0 inside them. */
export function limitsBreached<Group extends string>(counts: ReadonlyMap<Group, number>, limits: Readonly<Record<Group, AreaLimit>>) {
  return Object.fromEntries((Object.keys(limits) as Group[]).map((group) => {
    const starterCount = counts.get(group) ?? 0;
    const { minimum, maximum } = limits[group];
    return [group, { starterCount, above: Math.max(0, starterCount - maximum), below: Math.max(0, minimum - starterCount) }];
  })) as Record<Group, { starterCount: number; above: number; below: number }>;
}

/** An invalid limit, an area's or in classic mode a line's, is the league's mistake, not the
 *  manager's: it is thrown, never reported as a problem with their lineup. leagueRulesCheck.ts
 *  refuses it when the league sets it (#25). */
export function throwOnInvalidLimits(limits: Readonly<Record<string, AreaLimit>>): void {
  for (const [key, { minimum, maximum }] of Object.entries(limits)) {
    if (!Number.isInteger(minimum) || !Number.isInteger(maximum) || minimum < 0 || maximum < minimum) {
      throw new Error(`A limit on the pitch is whole numbers, 0 ≤ minimum ≤ maximum, not ${key} ${minimum}–${maximum}`);
    }
  }
}
