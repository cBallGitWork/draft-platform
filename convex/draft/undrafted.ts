import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type MutationCtx, type QueryCtx } from "../_generated/server";
import type { PositionedNow } from "../positions/playerLines";
import { orTell } from "../shared/errors";
import { LEAGUE_JOB_FAILED } from "../football/feed/feedSchedule";
import { emailLeagueJobFailed } from "../shared/leagueJobFailures";
import { everyPlayerNow } from "../football/clubs/players";
import { heldIdsIn } from "../squads/squadPlace";
import { waiverRowsIn } from "../waivers/waiverPlayers";
import { draftRulesNow } from "./draftPickTime";
import { undraftedDone } from "./draftRow";

// The players a league's draft leaves: what each pick chooses from (draftPicks.ts), those with a
// position (`S04.34`), what the draft room greys out against (draftPlayers.ts), and, once the draft
// is over, those who go on waivers when its setting says so (#1197).

/** The players still undrafted in the league: in the Premier League now and held by no team. The
 *  league's squads are read once, never a read per player (#1532). A caller that has already read
 *  `everyPlayerNow` passes them in, so one function never reads them twice. */
export async function undraftedIn(ctx: QueryCtx, leagueId: Id<"leagues">, players?: Doc<"players">[]): Promise<Doc<"players">[]> {
  const held = await heldIdsIn(ctx, leagueId);
  return (players ?? (await everyPlayerNow(ctx))).filter(({ playerId }) => !held.has(playerId));
}

/** The players a pick chooses from: undrafted (`undraftedIn`), each with a position (`S04.34`). */
export async function pickableIn(ctx: QueryCtx, leagueId: Id<"leagues">, positioned: PositionedNow, players?: Doc<"players">[]): Promise<Doc<"players">[]> {
  return withAPosition(await undraftedIn(ctx, leagueId, players), positioned);
}

/** Those of `players` with a position now (`S04.34`). */
export async function withAPosition<Player extends { playerId: number }>(players: readonly Player[], positioned: PositionedNow): Promise<Player[]> {
  const kept = await Promise.all(players.map(({ playerId }) => positioned(playerId)));
  return players.filter((_, index) => kept[index]);
}

/** Where the players in no squad go at `now`, as the league's "Undrafted players go to" setting
 *  says: on waivers, by `putUndraftedOnWaivers` in a job of its own, or straight to free agents.
 *  The draft's end sends them (pickWindow.ts `makeDraftEnd`; #1197), and so does "We're not
 *  drafting" (notDrafting.ts; S04.66). Returns the draft row's fields to save with it. */
export async function sendUndrafted(ctx: MutationCtx, leagueId: Id<"leagues">, now: number): Promise<{ undraftedDue: number } | { freeAgentsFrom: number }> {
  if ((await draftRulesNow(ctx, leagueId)).undrafted !== "waivers") return { freeAgentsFrom: now };
  await ctx.scheduler.runAfter(0, internal.draft.undrafted.putUndraftedOnWaivers, { leagueId, claimableFrom: now });
  return { undraftedDue: now };
}

/** The players nobody drafted go on the league's waivers, a run taking them from `claimableFrom`:
 *  `sendUndrafted` schedules it, at the draft's end once the last pick's 10 seconds are up (#1197)
 *  or on "We're not drafting" (S04.66), after which no undo is possible, in a transaction of its own so the last pick stays clear
 *  of Convex's read limit (#1532). The draft is still over when it runs. One that fails on an
 *  error is told in another job (`undraftedFailed`; errors.ts `orTell`). Until it has worked,
 *  nobody signs or bids on one (S08.38). */
export const putUndraftedOnWaivers = internalMutation({
  args: { leagueId: v.id("leagues"), claimableFrom: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, claimableFrom }) => {
    await orTell(
      `League ${leagueId}: ${LEAGUE_JOB_FAILED.undraftedWaivers}`,
      () => ctx.runMutation(internal.draft.undrafted.makeUndraftedClaimable, { leagueId, claimableFrom }),
      (error) => ctx.scheduler.runAfter(0, internal.draft.undrafted.undraftedFailed, { leagueId, claimableFrom, error }),
    );
    return null;
  },
});

/** The move `putUndraftedOnWaivers` makes, whole or not at all. The admin can run it again after a
 *  failure: a player already on waivers isn't added twice and keeps any later time he has, and a league
 *  deleted since gets none. */
export const makeUndraftedClaimable = internalMutation({
  args: { leagueId: v.id("leagues"), claimableFrom: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, claimableFrom }) => {
    if ((await ctx.db.get("leagues", leagueId)) === null) return null;
    const onWaivers = new Map((await waiverRowsIn(ctx, leagueId)).map((row) => [row.playerId, row]));
    for (const { playerId } of await undraftedIn(ctx, leagueId)) {
      const held = onWaivers.get(playerId);
      if (held === undefined) await ctx.db.insert("waiverPlayers", { leagueId, playerId, claimableFrom });
      else if (held.claimableFrom < claimableFrom) await ctx.db.patch("waiverPlayers", held._id, { claimableFrom });
    }
    await undraftedDone(ctx, leagueId);
    return null;
  },
});

/** The undrafted couldn't go on waivers, on `error`: the admin is emailed why and what to run (S15.15). */
export const undraftedFailed = internalMutation({
  args: { leagueId: v.id("leagues"), claimableFrom: v.number(), error: v.string() },
  returns: v.null(),
  handler: async (ctx, { leagueId, claimableFrom, error }) => {
    const league = await ctx.db.get("leagues", leagueId);
    if (league === null) return null;
    const note = `Nobody can sign or bid on these players until they're on waivers. To put them there, run draft/undrafted:putUndraftedOnWaivers in Convex with ${JSON.stringify({ leagueId, claimableFrom })}.`;
    await emailLeagueJobFailed(ctx, "undraftedWaivers", league, { at: Date.now(), failure: error, note });
    return null;
  },
});
