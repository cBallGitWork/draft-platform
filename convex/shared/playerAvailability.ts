import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { MARKS } from "../availability/availabilities";
import { availability, type sidelineKind } from "../schema";
import { playerByCode } from "../football/clubs/players";

// Whether a player can play (spec/06, Availability), the admin's setting over the feed's, as every
// feature reads it: the auto team and the deadline letter only `availabilityOf` (spec/09), and every
// screen that shows a man `flagOf`. The admin sets it in availability/availability.ts.

export type Availability = Infer<typeof availability>;
export type SidelineKind = Infer<typeof sidelineKind>;

/** What a feed sends with no flag on him, and what a row from before availability holds until the
 *  next football sync fills it. */
export const UNFLAGGED: Availability = "available";

interface PlayerAvailability {
  /** What counts: the admin's, if he has set one, else the feed's. */
  availability: Availability;
  feed: Availability;
  /** The admin's, or null while he has set none. */
  set: Availability | null;
}

/** His availability now, or null for a player the football sync doesn't hold: data gone wrong, which
 *  each caller says how it takes. */
export async function availabilityOf(ctx: QueryCtx, code: number): Promise<PlayerAvailability | null> {
  const player = await playerByCode(ctx, code);
  return player === null ? null : availabilityFrom(player, await settingOf(ctx, code));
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
  return flagFrom(player, availabilityFrom(player, await settingOf(ctx, player.code)).availability);
}

/** His flag from his row and the availability that counts, for a read that holds both already. */
export const flagFrom = (player: Pick<Doc<"players">, "availabilityReason">, availability: Availability): PlayerFlag => ({
  availability,
  availabilityReason: availability === UNFLAGGED ? null : player.availabilityReason || null,
});

/** The one mark he carries (S05.57, S05.59), null for none, with the feed's reason where he is out
 *  or doubtful. */
export const playerMarkShape = v.object({
  mark: v.union(...MARKS.map((name) => v.literal(name)), v.null()),
  reason: playerFlagShape.fields.availabilityReason,
});
export type PlayerMark = Infer<typeof playerMarkShape>;

/** His mark from his row, the availability that counts (the admin's over the feed's) and the clubs
 *  with a match in the gameweek (`clubsPlayingIn`). Out or doubtful beats no game when both apply
 *  (Craig, 24 Dec 2026, on #2669: "The injury"). One out by the admin's say alone, with no ban from
 *  the feed, is injured. Pure. */
export function markFrom(
  player: Pick<Doc<"players">, "clubCode" | "availabilityReason" | "sidelineKind">,
  availability: Availability,
  clubsPlaying: ReadonlySet<number>,
): PlayerMark {
  const { availabilityReason: reason } = flagFrom(player, availability);
  if (availability === "out") return { mark: player.sidelineKind === "suspension" ? "suspended" : "injured", reason };
  if (availability === "doubtful") return { mark: "doubtful", reason };
  return { mark: clubsPlaying.has(player.clubCode) ? null : "noGame", reason: null };
}

/** His mark now, reading the admin's setting for him. */
export async function markOf(ctx: QueryCtx, player: Pick<Doc<"players">, "code" | "clubCode" | "availability" | "availabilityReason" | "sidelineKind">, clubsPlaying: ReadonlySet<number>): Promise<PlayerMark> {
  return markFrom(player, availabilityFrom(player, await settingOf(ctx, player.code)).availability, clubsPlaying);
}

/** The admin's setting for him, null for none. */
export function settingOf(ctx: QueryCtx, code: number) {
  return ctx.db
    .query("availabilitySettings")
    .withIndex("by_code", (q) => q.eq("code", code))
    .unique();
}
