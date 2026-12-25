import { categoryName, countedName } from "../scoring/categories";
import { FIRST_ROLES } from "../scoring/draftedRoleAdjustments";
import type { OwnStat } from "../scoring/ownStats";
import { DEFAULT_ROLES } from "./roles";

// The stats roles score, as a manager says them ("Shots on target"), never by the
// catalogue's names where the two differ. The words are the roles' own (roles.ts): each role's
// rewards and costs are its first scoring's stats, one for one and in order, which a test holds.

const PLAIN_NAMES: ReadonlyMap<string, string> = new Map(
  Object.values(DEFAULT_ROLES).flatMap((roles) =>
    roles.flatMap(({ key, rewards, costs }) => {
      const scored = FIRST_ROLES.find(({ role }) => role === key);
      if (scored === undefined) return [];
      const stats = [...scored.bonus.parts, ...scored.cost.parts].map(({ stat }) => stat);
      return [...rewards, ...costs].map((words, index) => [stats[index], words] as const);
    }),
  ),
);

/** A stat a role scores: the site's own stat's name, else the roles' words for it, else its
 *  category's, for one a patch brought in. */
export const roleStatName = (stat: string, ownStats: readonly OwnStat[] = []): string =>
  ownStats.find((own) => own.stat === stat)?.name ?? PLAIN_NAMES.get(stat) ?? categoryName(stat);

/** `actions` of the stat as a role's line counts them: "1 key pass", "3 key passes". */
export const roleStatCounted = (stat: string, actions: number, ownStats?: readonly OwnStat[]): string => countedName(roleStatName(stat, ownStats), actions);
