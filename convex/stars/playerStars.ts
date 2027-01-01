import { v } from "convex/values";
import { query, type QueryCtx } from "../_generated/server";
import { positionsNow } from "../positions/playerPositions";
import type { GameMode } from "../rules/gameMode";
import { EVERY_LEAGUE } from "../positions/positionSettings";
import type { Doc, Id } from "../_generated/dataModel";
import { scoutedThisSeason } from "../scouting/scouts";
import { memberOf } from "../shared/leagueAccess";
import { heldGameweeksSeason } from "../gameweeks/seasonGameweeks";
import { seasonStartOf } from "../shared/time";
import { isSquadMove, movedOff, squadMovesSince, squadOf } from "../squads/squadPlace";
import { playableRatings, ratedRoles } from "./stars";
import { NO_DATA, roleStarsShape, type RoleStars } from "../shared/starsShape";

// Players' stars as screens read them (#11; spec/05 Roles), from the stored rows starsRefresh.ts
// keeps: each role in each area he plays, with his stars. Now scouts exist (#375), a manager is
// shown them only for his own squad and the players his scouts have reported on, for the season
// (spec/19, Role stars), and for any player his team has held this season, who stays shown once
// he has left it (Craig, 6 Nov 2026, on #375). Everyone else's are hidden: null.
// Scouting and the player card read ofPlayer (Suits).

/** His stored row (starsRefresh.ts keeps it), if any. */
export function starsRow(ctx: QueryCtx, playerCode: number) {
  return ctx.db
    .query("playerRoleStars")
    .withIndex("by_playerCode", (q) => q.eq("playerCode", playerCode))
    .unique();
}

/** Each player's stars, by his code, in the roles whose slot he can stand in (playableRatings): his stored ratings, or, with no row (no counted match yet, or
 *  a row not yet worked out), "—" for every role in every area his positions play now. */
export async function starsOfPlayers(ctx: QueryCtx, playerCodes: readonly number[]): Promise<Map<number, RoleStars[]>> {
  const positionsOf = await positionsNow(ctx, EVERY_LEAGUE);
  const stars = new Map<number, RoleStars[]>();
  for (const playerCode of new Set(playerCodes)) {
    const row = await starsRow(ctx, playerCode);
    const positions = await positionsOf(playerCode);
    stars.set(
      playerCode,
      playableRatings(
        positions,
        row === null
          ? ratedRoles(positions).map(({ area, role }) => ({ area, role, stars: NO_DATA }))
          : row.ratings.map(({ area, role, stars }) => ({ area, role, stars })),
      ),
    );
  }
  return stars;
}

export const starsLookupErrors = {
  notAsked: (playerCode: number) => `Stars were not read for player ${playerCode}: ask starsLookup for him first.`,
};

/** starsOfPlayers as a lookup: each asked player's stars by his code. Asking after a player it was
 *  not given throws, never a silent "no stars" (#1732). */
export async function starsLookup(ctx: QueryCtx, playerCodes: readonly number[]): Promise<(playerCode: number) => RoleStars[]> {
  const stars = await starsOfPlayers(ctx, playerCodes);
  return (playerCode) => {
    const his = stars.get(playerCode);
    if (his === undefined) throw new Error(starsLookupErrors.notAsked(playerCode));
    return his;
  };
}

/** starsLookup as a league in `mode` reads stars: in one that shows none (`showsStars`, #1582) no
 *  player has any and nothing is read, so a dropped man plays the slot's first role. */
export async function starsLookupIn(
  ctx: QueryCtx,
  playerCodes: readonly number[],
  mode: Pick<GameMode, "showsStars">,
): Promise<(playerCode: number) => RoleStars[]> {
  return mode.showsStars ? starsLookup(ctx, playerCodes) : () => [];
}

/** The players whose stars the team is shown: its squad, and, in the season the server holds (the
 *  newest gameweeks', never a screen's clock: #2046), every player a squad move put on or took off
 *  it and every player its scouts reported on. Only the squad while no season is held, as on a
 *  fresh deployment before the first feed sync. None for no team (a commissioner who runs none),
 *  who has no squad or scouts. */
async function starsShownTo(ctx: QueryCtx, leagueId: Id<"leagues">, team: Doc<"teams"> | undefined): Promise<Set<number>> {
  if (team === undefined) return new Set();
  const shown = new Set((await squadOf(ctx, team._id)).map(({ playerCode }) => playerCode));
  const season = await heldGameweeksSeason(ctx);
  if (season === undefined) return shown;
  const seasonStart = seasonStartOf(season);
  for (const playerCode of await scoutedThisSeason(ctx, team._id, seasonStart)) shown.add(playerCode);
  for (const { event } of await squadMovesSince(ctx, leagueId, seasonStart)) {
    if (!isSquadMove(event)) continue;
    if (event.teamId === team._id || movedOff(event, team._id)) shown.add(event.playerCode);
  }
  return shown;
}

/** One player's stars, for a member of the league; null while they are hidden from the caller. */
export const ofPlayer = query({
  args: { leagueId: v.id("leagues"), playerCode: v.number() },
  returns: v.union(v.array(roleStarsShape), v.null()),
  handler: async (ctx, { leagueId, playerCode }) => {
    const { team } = await memberOf(ctx, leagueId);
    if (!(await starsShownTo(ctx, leagueId, team)).has(playerCode)) return null;
    return (await starsLookup(ctx, [playerCode]))(playerCode);
  },
});
