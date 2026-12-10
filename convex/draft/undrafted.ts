import { v } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type QueryCtx } from "../_generated/server";
import { hasPosition } from "../positions/lines";
import { playerPositionsNow } from "../positions/playerPositions";
import { isClassic } from "../rules/gameMode";
import { latestRules } from "../rules/rulesHistory";
import { currentClubs, currentPlayersAt } from "../shared/players";
import { heldCodesIn } from "../squads/squadPlace";
import { putOnWaivers } from "../waivers/waiverPlayers";

// The players a league's draft leaves: what each pick chooses from (draftPicks.ts), those with a
// position (`S04.34`), what the draft room greys out against (draftPlayers.ts), and, once the draft is over, those who go on waivers
// when its setting says so (#1197).

/** Every Premier League player now. */
export async function everyPlayerNow(ctx: QueryCtx): Promise<Doc<"players">[]> {
  return (await Promise.all((await currentClubs(ctx)).map(({ code }) => currentPlayersAt(ctx, code)))).flat();
}

/** The players still undrafted in the league: in the Premier League now and held by no team. The
 *  league's squads are read once, never a read per player (#1532). A caller that has already read
 *  `everyPlayerNow` passes them in, so one function never reads them twice. */
export async function undraftedIn(ctx: QueryCtx, leagueId: Id<"leagues">, players?: Doc<"players">[]): Promise<Doc<"players">[]> {
  const held = await heldCodesIn(ctx, leagueId);
  return (players ?? (await everyPlayerNow(ctx))).filter(({ code }) => !held.has(code));
}

/** Whether a player has a position now, by his code, in the league's own terms (lines.ts
 *  `hasPosition`): one with none is hidden from the draft room and can't be picked, by hand or by
 *  auto-pick (`S04.34`). */
export type PositionedNow = (code: number) => Promise<boolean>;

/** Each player's `PositionedNow` in the league, read through `lookup` when the caller has one. */
export async function positionedIn(
  ctx: QueryCtx,
  leagueId: Id<"leagues">,
  lookup?: Pick<Awaited<ReturnType<typeof playerPositionsNow>>, "positionsOf" | "lineOf">,
): Promise<PositionedNow> {
  const classic = isClassic(await latestRules(ctx, leagueId));
  const { positionsOf, lineOf } = lookup ?? (await playerPositionsNow(ctx, leagueId));
  return async (code) => hasPosition({ positions: await positionsOf(code), line: await lineOf(code) }, classic);
}

/** The players a pick chooses from: undrafted (`undraftedIn`), each with a position (`S04.34`). */
export async function pickableIn(ctx: QueryCtx, leagueId: Id<"leagues">, positioned: PositionedNow, players?: Doc<"players">[]): Promise<Doc<"players">[]> {
  return withAPosition(await undraftedIn(ctx, leagueId, players), positioned);
}

/** Those of `players` with a position now (`S04.34`). */
export async function withAPosition<Player extends { code: number }>(players: readonly Player[], positioned: PositionedNow): Promise<Player[]> {
  const kept = await Promise.all(players.map(({ code }) => positioned(code)));
  return players.filter((_, index) => kept[index]);
}

/** The players nobody drafted go on the league's waivers, a run taking them from `claimableFrom`:
 *  the draft's end schedules it (pickWindow.ts `endDraft`; #1197) once the last pick's 10 seconds
 *  are up, after which no undo is possible, in a transaction of its own so the last pick stays clear
 *  of Convex's read limit (#1532). The draft is still over when it runs. */
export const putUndraftedOnWaivers = internalMutation({
  args: { leagueId: v.id("leagues"), claimableFrom: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, claimableFrom }) => {
    for (const { code } of await undraftedIn(ctx, leagueId)) await putOnWaivers(ctx, leagueId, code, claimableFrom);
    return null;
  },
});
