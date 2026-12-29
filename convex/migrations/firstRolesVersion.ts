import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx } from "../_generated/server";
import { leagueOpens } from "../leagues/leagueOpens";
import { heldPositionsOf } from "../shared/lineupPlayers";
import { changedRolesLetter } from "../lineup/lineupWords";
import { isRole, roleIn } from "../lineup/roles";
import { fileLetter } from "../mail/letters";
import { lostPlayerName, playerByCode } from "../football/clubs/players";
import { onCutRole, withCutRolesDropped } from "../shared/bestRole";
import { starsOfPlayers } from "../stars/playerStars";
import { FIRST_ROLE_OWN_STATS, FIRST_ROLES } from "../scoring/draftedRoleAdjustments";
import { FIRST_RUNS } from "../scoring/draftedRoleRuns";
import type { StoredScoringSet } from "../scoring/scoringSetShape";
import { addVersion, checkScoringSet } from "../scoring/siteScoring";
import { isWaiting, setOf, siteVersions, versionName } from "../scoring/siteVersions";

// The one-offs that put the roles' values (draftedRoleAdjustments.ts) into the site's scoring set.
// Each adds a version to the site's set as it stands, its rules untouched, taking effect now, so as
// a fix it never reaches a gameweek already begun (siteVersions.ts), with no letter.
// - addFirstRoles (#10; Craig, 5 Nov 2026: "put roles-first-values.md into the site's set now as the
//   starting rules, taking effect from the next gameweek that hasn't begun, with no letter. Later
//   changes go by patch"): once, into a set that scores no role.
//     npx convex run migrations/firstRolesVersion:addFirstRoles
// - addRedrawnRoles (#1445; spec/05 `S05.27`, `S05.3`): the mixes redrawn around Sportmonks' stats
//   (#1196), in place of the set's, from the next gameweek not begun. Every starter on a role the
//   set no longer holds moves to the role he'd get dropped into that slot, his lineup never refused,
//   and his manager gets a Mail naming who moved (spec/05 `S05.53`). It redraws only a set holding no
//   roles or a role #1196 cut, so run it again, after a patch too, and it does nothing (#4074).
//     npx convex run migrations/firstRolesVersion:addRedrawnRoles
// - addFirstRuns (#886; spec/05 `S05.8`): each moving role's run (draftedRoleRuns.ts) into the
//   set, beside the roles, so the pitch draws them and a patch can change one. It adds only the runs
//   the set doesn't hold yet; run it again and it does nothing.
//     npx convex run migrations/firstRolesVersion:addFirstRuns
// Add --prod to run any of them on production.

const added = v.object({ name: v.string(), fromGameweek: v.number() });

/** Adds the version, returning its name and the first gameweek it reaches, or null when the site's
 *  set already scores roles. Throws while a patch waits to take effect, as that patch was made
 *  without the roles and would drop them: run it once the patch has taken effect. */
export const addFirstRoles = internalMutation({
  args: {},
  returns: v.union(v.null(), added),
  handler: async (ctx) => {
    const latest = await latestInForce(ctx, "the roles");
    if ((setOf(latest.version).roles ?? []).length > 0) return null;
    const { name, fromGameweek } = await addRoles(ctx, latest);
    return { name, fromGameweek };
  },
});

/** Adds the version with the redrawn roles, returning its name, the first gameweek it reaches and
 *  how many starters moved off a cut role, or null when the site's set already scores them, a patch since included. Throws
 *  while a patch waits to take effect, as addFirstRoles does. */
export const addRedrawnRoles = internalMutation({
  args: {},
  returns: v.union(v.null(), v.object({ name: v.string(), fromGameweek: v.number(), moved: v.number() })),
  handler: async (ctx) => {
    const latest = await latestInForce(ctx, "the redrawn roles");
    const set = setOf(latest.version);
    if (isRedrawn(set)) return null;
    const { name, fromGameweek } = await addRoles(ctx, latest);
    return { name, fromGameweek, moved: await moveOffCutRoles(ctx, fromGameweek) };
  },
});

/** Adds the version with every first run the set doesn't hold, returning its name and the first
 *  gameweek it reaches, or null when it holds a run for each. Throws while a patch waits to take
 *  effect, as addFirstRoles does. */
export const addFirstRuns = internalMutation({
  args: {},
  returns: v.union(v.null(), added),
  handler: async (ctx) => {
    const { history, version } = await latestInForce(ctx, "the runs");
    const set = setOf(version);
    const held = new Set((set.runs ?? []).map(({ role }) => role));
    const missing = FIRST_RUNS.filter(({ role }) => !held.has(role));
    if (missing.length === 0) return null;
    const scoring = { ...set, runs: [...(set.runs ?? []), ...missing] };
    checkScoringSet(scoring);
    const { name, fromGameweek } = await addVersion(ctx, history, { scoring, kind: "fix", takesEffectAt: Date.now() }, null);
    return { name, fromGameweek };
  },
});

/** The site's versions and its latest, which must have taken effect: one waiting was made without
 *  `what`, and would drop them when it did. firstInstructionsVersion.ts's one-off reads it too. */
export async function latestInForce(ctx: MutationCtx, what: string) {
  const history = await siteVersions(ctx);
  const version = history.at(-1);
  if (version !== undefined && isWaiting(version, Date.now())) {
    throw new Error(`version ${versionName(version)} waits to take effect and was made without ${what}, so they weren't added`);
  }
  return { history, version };
}

/** Whether the set holds the redrawn roles: some roles, none of them one #1196 cut, whatever a patch
 *  has made of their values since. A set from before the redraw held every role, the cut ones too. */
const isRedrawn = (set: StoredScoringSet) => {
  const roles = set.roles ?? [];
  return roles.length > 0 && roles.every(({ role }) => isRole(role));
};

const missingOwnStats = (set: StoredScoringSet) => {
  const held = new Set((set.ownStats ?? []).map(({ stat }) => stat));
  return FIRST_ROLE_OWN_STATS.filter(({ stat }) => !held.has(stat));
};

/** The set's own stats with each of the roles' first own stats it doesn't hold yet added: failed
 *  long balls and crosses, which the instructions count too. */
export const withFirstOwnStats = (set: StoredScoringSet) => [...(set.ownStats ?? []), ...missingOwnStats(set)];

/** The set as it stands with FIRST_ROLES as its roles, and the own stats they count, as a version
 *  taking effect now. */
async function addRoles(ctx: MutationCtx, { history, version }: { history: Doc<"siteScoring">[]; version: Doc<"siteScoring"> | undefined }) {
  const set = setOf(version);
  const scoring = { ...set, ownStats: withFirstOwnStats(set), roles: [...FIRST_ROLES] };
  checkScoringSet(scoring);
  return addVersion(ctx, history, { scoring, kind: "fix", takesEffectAt: Date.now() }, null);
}

/** Each lineup from `gameweek` on with a starter on a role no slot offers now, that starter moved to
 *  the role he'd get dropped into his slot on (shared/bestRole.ts): a row from `gameweek` or later
 *  changed in place, and the row in force before it copied to start at `gameweek`, so no gameweek
 *  begun changes. Each manager whose starters moved gets a Mail saying which, from what to what
 *  (spec/05 `S05.53`). Returns how many starters moved. Reads every lineup in one mutation: run
 *  once, when the beta's one or two leagues hold a few hundred rows, far inside Convex's
 *  per-mutation read and write limits; a site with many leagues would need it in batches. */
async function moveOffCutRoles(ctx: MutationCtx, gameweek: number): Promise<number> {
  const rows = (await ctx.db.query("lineups").collect()).toSorted((one, other) => one.fromGameweek - other.fromGameweek);
  const reached = rows.filter((row, index) => row.fromGameweek >= gameweek || !rows.slice(index + 1).some((later) => sameTeam(later, row) && later.fromGameweek <= gameweek));
  let moved = 0;
  // Each team's moves, one a player however many of its rows held him there.
  const changesOf = new Map<Id<"teams">, { leagueId: Id<"leagues">; moves: Map<number, { from: string; to: string }> }>();
  for (const row of reached.filter((each) => each.starters.some(onCutRole))) {
    const codes = row.starters.filter(onCutRole).map(({ playerCode }) => playerCode);
    const stars = await starsOfPlayers(ctx, codes);
    const starters = withCutRolesDropped(row.starters, await heldPositionsOf(ctx, row.leagueId, codes), (playerCode) => stars.get(playerCode) ?? []);
    moved += codes.length;
    if (row.fromGameweek >= gameweek) await ctx.db.patch("lineups", row._id, { starters });
    else {
      const { _id, _creationTime, ...copied } = row;
      await ctx.db.insert("lineups", { ...copied, fromGameweek: gameweek, starters });
    }
    const team = changesOf.get(row.teamId) ?? { leagueId: row.leagueId, moves: new Map() };
    changesOf.set(row.teamId, team);
    row.starters.forEach((before, index) => {
      if (before.role !== undefined && onCutRole(before)) team.moves.set(before.playerCode, { from: before.role, to: roleIn(starters[index], starters[index].role).key });
    });
  }
  for (const [teamId, { leagueId, moves }] of changesOf) await tellManager(ctx, leagueId, teamId, moves);
  return moved;
}

/** The Mail to the team's manager naming each starter moved off a cut role. None for a team with
 *  no manager, or a league being deleted. */
async function tellManager(ctx: MutationCtx, leagueId: Id<"leagues">, teamId: Id<"teams">, moves: ReadonlyMap<number, { from: string; to: string }>) {
  const league = await ctx.db.get("leagues", leagueId);
  const team = await ctx.db.get("teams", teamId);
  if (league === null || !leagueOpens(league) || team?.managerEmail === undefined) return;
  const changes = await Promise.all(
    [...moves].map(async ([playerCode, move]) => ({ name: (await playerByCode(ctx, playerCode))?.name ?? lostPlayerName(playerCode), ...move })),
  );
  await fileLetter(ctx, league, "lineup", [team.managerEmail], changedRolesLetter(changes));
}

const sameTeam = (one: Doc<"lineups">, other: Doc<"lineups">) => one.leagueId === other.leagueId && one.teamId === other.teamId;
