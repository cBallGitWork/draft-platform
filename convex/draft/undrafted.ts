import { v } from "convex/values";
import { internal } from "../_generated/api";
import type { Doc, Id } from "../_generated/dataModel";
import { internalMutation, type QueryCtx } from "../_generated/server";
import type { PositionedNow } from "../positions/playerLines";
import { logFailure } from "../shared/errors";
import { LEAGUE_JOB_FAILED } from "../shared/feedSchedule";
import { emailLeagueJobFailed } from "../shared/leagueJobFailures";
import { currentClubs, currentPlayersAt } from "../shared/players";
import { heldCodesIn } from "../squads/squadPlace";
import { waiverRowsIn } from "../waivers/waiverPlayers";
import { undraftedDone } from "./draftRow";

// The players a league's draft leaves: what each pick chooses from (draftPicks.ts), those with a
// position (`S04.34`), what the draft room greys out against (draftPlayers.ts), and, once the draft
// is over, those who go on waivers when its setting says so (#1197).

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
 *  of Convex's read limit (#1532). The draft is still over when it runs. Convex never runs a failed
 *  job again, so one that fails on an error is told in another job (`undraftedFailed`), which still
 *  can when this one is past a Convex limit. Until it has worked, nobody signs or bids on one (S08.38). */
export const putUndraftedOnWaivers = internalMutation({
  args: { leagueId: v.id("leagues"), claimableFrom: v.number() },
  returns: v.null(),
  handler: async (ctx, { leagueId, claimableFrom }) => {
    try {
      await ctx.runMutation(internal.draft.undrafted.makeUndraftedClaimable, { leagueId, claimableFrom });
    } catch (failed: unknown) {
      const error = logFailure(`League ${leagueId}: ${LEAGUE_JOB_FAILED.undraftedWaivers}`, failed);
      await ctx.scheduler.runAfter(0, internal.draft.undrafted.undraftedFailed, { leagueId, claimableFrom, error });
    }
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
    const onWaivers = new Map((await waiverRowsIn(ctx, leagueId)).map((row) => [row.playerCode, row]));
    for (const { code } of await undraftedIn(ctx, leagueId)) {
      const held = onWaivers.get(code);
      if (held === undefined) await ctx.db.insert("waiverPlayers", { leagueId, playerCode: code, claimableFrom });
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
