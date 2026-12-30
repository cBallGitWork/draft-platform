import { v, type Infer } from "convex/values";
import type { Doc, Id } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { undraftedDueIn } from "../draft/draftRow";
import type { RunAhead } from "../waivers/runsAhead";

// Whether one player is on a league's waivers (../waivers/waiverPlayers.ts), read a player at a time, for what
// needs only a few: his card, Compare and the shortlist. Scouting's whole list reads every row at
// once (../scouting/playersList.ts's `onWaiversIn`).

/** A player's part in the waivers as Scouting's reads send it: while he is on them, from when a run
 *  may take him; null when he isn't. The run that can first take him moves with the clock, which
 *  those reads don't take, so the browser works it out at its minute from waiverClock.ts's `clockOf`
 *  and adds it (`WithFirstRun`, #1467, #2008). */
export const onWaiversShape = v.union(v.object({ claimableFrom: v.number() }), v.null());
type OnWaivers = Infer<typeof onWaiversShape>;
/** The row as the screens show it: on waivers, with the run that can first take him, or null with
 *  no run times set (Craig, 6 Nov 2026, on #1200: "Show the run's day and time"). */
export type WithFirstRun<Row extends { onWaivers: OnWaivers }> = Omit<Row, "onWaivers"> & { onWaivers: { firstRun: RunAhead | null } | null };

/** The player's waiver row in the league, or null while he isn't on waivers. */
export function waiverRowOf(ctx: QueryCtx, leagueId: Id<"leagues">, playerCode: number): Promise<Doc<"waiverPlayers"> | null> {
  return ctx.db
    .query("waiverPlayers")
    .withIndex("by_leagueId_and_playerCode", (q) => q.eq("leagueId", leagueId).eq("playerCode", playerCode))
    .unique();
}

/** For players no team holds: from when a run may take each, or null for a free agent. One nobody
 *  drafted reads as on waivers from the draft's end, before the job that puts him there has run
 *  (S08.38); the draft is read once at most, and only for a player with no row. */
export function unownedOnWaivers(ctx: QueryCtx, leagueId: Id<"leagues">): (playerCode: number) => Promise<OnWaivers> {
  let undraftedDue: Promise<number | null> | undefined;
  return async (playerCode) => {
    const claimableFrom = (await waiverRowOf(ctx, leagueId, playerCode))?.claimableFrom ?? (await (undraftedDue ??= undraftedDueIn(ctx, leagueId)));
    return claimableFrom === null ? null : { claimableFrom };
  };
}
