import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { availability } from "../schema";
import { heldPlayerByCode } from "./players";

// Whether a player can play (spec/06, Availability), the admin's setting over the feed's, as every
// feature reads it: the auto team and the deadline letter only `availabilityOf` (spec/09), and every
// screen that shows a man `flagOf`. The admin sets it in availability/availability.ts.

export type Availability = Infer<typeof availability>;

/** What a feed sends with no flag on him, and what a row from before availability holds until the
 *  next football sync fills it. */
const UNFLAGGED: Availability = "available";

interface PlayerAvailability {
  /** What counts: the admin's, if he has set one, else the feed's. */
  availability: Availability;
  feed: Availability;
  /** The admin's, or null while he has set none. */
  set: Availability | null;
}

/** His availability now. A player the football sync doesn't hold is data gone wrong, so it throws. */
export async function availabilityOf(ctx: QueryCtx, code: number): Promise<PlayerAvailability> {
  const player = await heldPlayerByCode(ctx, code, `No player with code ${code} is held, so he has no availability`);
  return availabilityFrom(player, await settingOf(ctx, code));
}

/** His availability from his row and the admin's setting for him, null for none. */
export function availabilityFrom(player: Pick<Doc<"players">, "availability">, setting: Pick<Doc<"availabilitySettings">, "availability"> | null): PlayerAvailability {
  const feed = player.availability ?? UNFLAGGED;
  const set = setting?.availability ?? null;
  return { availability: set ?? feed, feed, set };
}

/** Whether a man can play, and why not, as every screen shows him (S12.8, S12.9, S16.7). */
export const playerFlagShape = v.object({
  availability,
  /** The feed's reason, "Hamstring Injury - Expected back 22 Nov"; null with none, and for a man
   *  who is available, by the feed or by the admin over it. */
  availabilityReason: v.union(v.string(), v.null()),
});
export type PlayerFlag = Infer<typeof playerFlagShape>;

/** His flag now: the admin's setting over the feed's, with the feed's reason where he may miss out. */
export async function flagOf(ctx: QueryCtx, player: Pick<Doc<"players">, "code" | "availability" | "availabilityReason">): Promise<PlayerFlag> {
  const { availability } = availabilityFrom(player, await settingOf(ctx, player.code));
  return { availability, availabilityReason: availability === UNFLAGGED ? null : player.availabilityReason || null };
}

/** The admin's setting for him, null for none. */
export function settingOf(ctx: QueryCtx, code: number) {
  return ctx.db
    .query("availabilitySettings")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
}
