import { v, type Infer } from "convex/values";
import { clubRecord } from "../schema";
import { roleLine, roleLineOf } from "../scoring/breakdownShape";
import { categoryName } from "../scoring/categories";
import { scoreMatch } from "../scoring/scoring";
import type { ScoringSet } from "../scoring/scoringSet";
import { MINUTES_STAT } from "../stats/matchRecords";
import type { Position } from "../positions/positionTables";
import type { Line } from "../shared/lineNames";
import type { Cell } from "./pitch";
import { DEFAULT_ROLES, rolesFor, type Formation, type Role } from "./roles";

// The role card's shape and pricing (spec/05 Roles; #848), apart from its query (roleCard.ts) so the
// preview and the screen's tests build a card as the server does. Every match is priced at the
// card's slot, with no role for his base points, and under each role alone, never the team's
// instructions (Craig, 6 Nov 2026, on #848: "Role alone").

/** How many of his newest matches played the card prices (Craig, 6 Nov 2026: "Last 5 played"). */
export const ROLE_CARD_MATCHES = 5;

/** The stats a role's bonus adds up, and the bad action its cost counts, as the site's set names
 *  them (spec/05: "Each role says what it rewards and what it costs"); the role's own words while
 *  the set scores no such role. */
const roleStatsFields = { rewards: v.array(v.string()), punishes: v.array(v.string()) };

/** What each role rewards and punishes, by its key, for the Tactics tab's player panel. */
export const roleStatsShape = v.object({ role: v.string(), ...roleStatsFields });
type RoleStats = Infer<typeof roleStatsShape>;

/** One role the slot offers, as the card lists it. */
const cardRole = v.object({
  key: v.string(),
  name: v.string(),
  description: v.string(),
  ...roleStatsFields,
  /** Marked not tested until a real Sportmonks read shows its stats for his position (spec/05
   *  `S05.30`). */
  notTested: v.boolean(),
});

/** One of his matches priced under each role. */
const cardMatch = v.object({
  /** This season's gameweek, or null for one of last season's. */
  gameweek: v.union(v.number(), v.null()),
  /** The season by the year it starts, for one of last season's; null for this season's. */
  pastSeason: v.union(v.number(), v.null()),
  /** Who he played and whether at home; null for last season's, which the card
   *  shows as "Last season" alone. */
  opponent: v.union(v.object({ club: clubRecord, home: v.boolean() }), v.null()),
  minutes: v.number(),
  /** His base points at the slot: what he did, with no role (SPEC.md, base points). */
  base: v.number(),
  /** Under each role, in the card's order: what the role adds, his total, and the role's line
   *  (spec/05 `S05.2`), null when it moved him nothing. */
  roles: v.array(v.object({ role: v.string(), points: v.number(), total: v.number(), line: v.union(roleLine, v.null()) })),
});

export const roleCardShape = v.object({
  roles: v.array(cardRole),
  /** Newest first, at most ROLE_CARD_MATCHES: none says "No matches yet". */
  matches: v.array(cardMatch),
});
export type RoleCard = Infer<typeof roleCardShape>;
export type CardMatch = Infer<typeof cardMatch>;

/** A match to price: what he did, the set it is priced under, and what the card shows of it. */
export type MatchToPrice = Pick<CardMatch, "gameweek" | "pastSeason" | "opponent"> & { stats: Record<string, number>; set: ScoringSet };

/** What the role rewards and punishes in `set`. */
function statsOf({ key, rewards, costs }: Role, set: Pick<ScoringSet, "roles" | "ownStats">): Pick<RoleStats, "rewards" | "punishes"> {
  const named = (parts: readonly { stat: string }[]) => parts.map(({ stat }) => categoryName(stat, set.ownStats));
  const scored = set.roles?.find((each) => each.role === key);
  return scored === undefined ? { rewards: [...rewards], punishes: [...costs] } : { rewards: named(scored.bonus.parts), punishes: named(scored.cost.parts) };
}

/** Every role any slot offers, with what it rewards and punishes in `set`. */
export const roleStatsIn = (set: Pick<ScoringSet, "roles" | "ownStats">): RoleStats[] =>
  Object.values(DEFAULT_ROLES).flatMap((roles) => roles.map((role) => ({ role: role.key, ...statsOf(role, set) })));

/** The slot's roles a player with these positions may take (spec/05 `S05.29`) as the card lists
 *  them, what each rewards and punishes read from `set`. */
export function cardRolesOf(cell: Cell, formation: Formation, positions: readonly Position[], set: ScoringSet): RoleCard["roles"] {
  return rolesFor(cell, formation, positions).map((role) => {
    const { key, name, description, notTested } = role;
    return { key, name, description, ...statsOf(role, set), notTested };
  });
}

/** One match priced `at` a cell, or a line in a classic league, with no role and under each of
 *  `roles`: the totals scoreMatch gives. */
export function pricedMatch({ stats, set, gameweek, pastSeason, opponent }: MatchToPrice, at: Cell | Line, roles: readonly string[]): CardMatch {
  return {
    gameweek,
    pastSeason,
    opponent,
    minutes: stats[MINUTES_STAT] ?? 0,
    base: scoreMatch(stats, set, at).total!,
    roles: roles.map((role) => {
      const scored = scoreMatch(stats, set, at, role);
      const line = scored.role === undefined || scored.role.sides.length === 0 ? null : roleLineOf(scored.role, set.ownStats);
      return { role, points: scored.role?.points ?? 0, total: scored.total!, line };
    }),
  };
}
