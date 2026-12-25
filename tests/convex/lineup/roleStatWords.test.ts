// The roles' own words for the stats they score (convex/lineup/roleStatWords.ts): no manager reads the
// feed's names for them.

import { describe, expect, it } from "vitest";
import { DEFAULT_ROLES } from "../../../convex/lineup/roles";
import { roleStatCounted, roleStatName } from "../../../convex/lineup/roleStatWords";
import { FIRST_ROLES, FIRST_SCORING_WITH_ROLES } from "../../../convex/scoring/draftedRoleAdjustments";
import { ACCURATE_CROSSES, BIG_CHANCES_MISSED, DISPOSSESSED, HALF_TIME_STATS, KEY_PASSES, RECOVERIES, SHOTS_ON_TARGET } from "../../../convex/scoring/statKeys";

describe("a role's stats in words", () => {
  it.each(Object.values(DEFAULT_ROLES).flat())("$key says it rewards and costs just what its first scoring counts, stat for stat", ({ key, rewards, costs }) => {
    const { bonus, cost } = FIRST_ROLES.find(({ role }) => role === key)!;
    const named = ({ parts }: typeof bonus) => parts.map(({ stat }) => roleStatName(stat, FIRST_SCORING_WITH_ROLES.ownStats));
    expect({ rewards: named(bonus), costs: named(cost) }).toEqual({ rewards, costs });
  });

  it("counts one as one", () => {
    const one = (stat: string) => roleStatCounted(stat, 1);
    expect([KEY_PASSES, SHOTS_ON_TARGET, ACCURATE_CROSSES, RECOVERIES, BIG_CHANCES_MISSED, DISPOSSESSED].map(one)).toEqual([
      "Key pass",
      "Shot on target",
      "Accurate cross",
      "Recovery",
      "Big chance missed",
      "Dispossessed",
    ]);
    // An instruction's stat no role scores goes by its category's name, counted the same.
    expect(one(HALF_TIME_STATS.goalsConceded)).toBe("Goal conceded by half-time");
    expect(roleStatCounted(KEY_PASSES, 3)).toBe("Key passes");
  });

  it("names a stat no role scored at first by its category, and an own stat by its own name", () => {
    expect(roleStatName("assists")).toBe("Assists");
    expect(roleStatName(KEY_PASSES, [{ stat: KEY_PASSES, name: "Chances made", shortCode: "CM", parts: [] }])).toBe("Chances made");
  });
});
