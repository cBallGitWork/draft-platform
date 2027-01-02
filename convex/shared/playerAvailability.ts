import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import type { QueryCtx } from "../_generated/server";
import { MARKS } from "../availability/availabilities";
import { availability, sidelineKind } from "../schema";
import { hasLeft, playerById } from "../football/clubs/players";
import { clubsPlayingIn } from "../football/matches/fixtures";
import { gameweekStillToPlay } from "../gameweeks/seasonGameweeks";
import { bookingLine, type BookingLine } from "./bookingLine";
import type { OneBookingAwayOf } from "./bookings";

// Whether a player can play (spec/06, Availability), the admin's setting over the feed's, as every
// feature reads it: the auto team and the deadline letter only `availabilityOf` (spec/09), and every
// screen that shows a man `flagOf`. The admin sets it in availability/availability.ts.

export type Availability = Infer<typeof availability>;
export type SidelineKind = Infer<typeof sidelineKind>;

/** What a feed sends with no flag on him, and what a row from before availability holds until the
 *  next football sync fills it. */
export const UNFLAGGED: Availability = "available";

/** How likely each leaves a man out of his side, able to play first. */
const MISSES_BY: Record<Availability, number> = { available: 0, doubtful: 1, out: 2 };
/** Whether he is likelier to miss out than he was: newly a doubt, or ruled out, which his managers
 *  are told of (S16.19). One with none held is able to play. */
export const isLikelierToMiss = (was: Availability = UNFLAGGED, now: Availability = UNFLAGGED): boolean => MISSES_BY[now] > MISSES_BY[was];

interface PlayerAvailability {
  /** What counts: the admin's, if he has set one, else the feed's. */
  availability: Availability;
  feed: Availability;
  /** The admin's, or null while he has set none. */
  set: Availability | null;
  /** What keeps him out by the admin's pick (S06.16), injury for an out saved before he could pick;
   *  null unless the admin has him out. */
  setKind: SidelineKind | null;
}

/** His availability now, or null for a player the football sync doesn't hold: data gone wrong, which
 *  each caller says how it takes. One who has left the Premier League is out, as he scores nothing
 *  (spec/12 `S12.4`), whatever his last flag says (#4402). */
export async function availabilityOf(ctx: QueryCtx, code: number): Promise<PlayerAvailability | null> {
  const player = await playerById(ctx, code);
  if (player === null) return null;
  const counting = availabilityFrom(player, await settingOf(ctx, code));
  return hasLeft(player) ? { ...counting, availability: "out" } : counting;
}

/** His availability from his row and the admin's setting for him, null for none. */
export function availabilityFrom(
  player: Pick<Doc<"players">, "availability">,
  setting: Pick<Doc<"availabilitySettings">, "availability" | "sidelineKind"> | null,
): PlayerAvailability {
  const feed = player.availability ?? UNFLAGGED;
  const set = setting?.availability ?? null;
  return { availability: set ?? feed, feed, set, setKind: set === "out" ? (setting?.sidelineKind ?? "injury") : null };
}

/** The availability that counts, as availabilityFrom gives it. */
type Counting = Pick<PlayerAvailability, "availability" | "setKind">;

/** What the feed has keeping him out, injury where it doesn't say. */
const feedKindOf = (player: Pick<Doc<"players">, "sidelineKind">): SidelineKind => player.sidelineKind ?? "injury";

/** What the feed has keeping a man out where it has him out, as the admin's own pick is told (S06.16); null otherwise. */
export const feedSidelineOf = (player: Pick<Doc<"players">, "availability" | "sidelineKind">): SidelineKind | null => (player.availability === "out" ? feedKindOf(player) : null);

/** Whether a man can play, and why not, as every screen shows him (S12.8, S12.9, S16.7). */
export const playerFlagShape = v.object({
  availability,
  /** The feed's reason, "Hamstring Injury - Expected back 22 Nov"; null with none, for a man who is
   *  available, by the feed or by the admin over it, and for one the admin has out for the other
   *  thing (S06.16). */
  availabilityReason: v.union(v.string(), v.null()),
  /** What keeps him out, the admin's pick over the feed's (S06.16), which his chip reads (S05.59):
   *  injury where neither says; null unless he is out. */
  sidelineKind: v.union(sidelineKind, v.null()),
});
export type PlayerFlag = Infer<typeof playerFlagShape>;

/** The flag of a man who has left the Premier League: the red cross, as an injured man's (spec/12
 *  `S12.69`), with no feed reason, as his last one is from the club he left. */
export const LEFT_FLAG: PlayerFlag = { availability: "out", availabilityReason: null, sidelineKind: "injury" };

/** What his flag is read from: his row's own flag, and whether he has left (`hasLeft`). */
type FlaggedRow = Pick<Doc<"players">, "playerId" | "availability" | "availabilityReason" | "sidelineKind" | "droppedAt" | "competition">;

/** His flag now: the admin's setting over the feed's, with the feed's reason where he may miss out;
 *  `LEFT_FLAG` once he has left the Premier League, whatever either says. */
export async function flagOf(ctx: QueryCtx, player: FlaggedRow): Promise<PlayerFlag> {
  if (hasLeft(player)) return LEFT_FLAG;
  return flagFrom(player, availabilityFrom(player, await settingOf(ctx, player.playerId)));
}

/** His flag as his status chips show it (S05.58, S05.59, S05.60): with whether he has no game, in
 *  the gameweek still to play, or on Tactics and the Squad tab the one being picked (S05.97), as
 *  `noGameOf` judges it, and his booking line while he is one booking
 *  from a ban (`oneBookingAwayOf`), null otherwise. */
export const chipFlagShape = playerFlagShape.extend({ noGame: v.boolean(), oneBookingAway: v.union(bookingLine, v.null()) });
export type ChipFlag = Infer<typeof chipFlagShape>;

/** What a read's chips need besides each man's own flag, read once for all of them (bookings.ts
 *  `chipReadsNow`, or `chipReadsPicking`). */
export type ChipReads = { clubsPlaying: ReadonlySet<number> | null; oneBookingAwayOf: OneBookingAwayOf };

/** His chip's flag now, `reads` as `ChipReads` says, read once by the caller. */
export async function chipFlagOf(
  ctx: QueryCtx,
  player: FlaggedRow & Pick<Doc<"players">, "clubId">,
  reads: ChipReads,
): Promise<ChipFlag> {
  return chipFlagFrom(await flagOf(ctx, player), player.clubId, reads.clubsPlaying, await reads.oneBookingAwayOf(player));
}

/** His chip's flag from his flag and his line one booking away, for a read that holds them already. Pure. */
export const chipFlagFrom = (flag: PlayerFlag, clubId: number, clubsPlaying: ReadonlySet<number> | null, oneBookingAway: BookingLine | null): ChipFlag => ({
  ...flag,
  noGame: noGameOf(flag, clubId, clubsPlaying),
  oneBookingAway,
});

/** His flag from his row and the availability that counts, for a read that holds both already. The
 *  feed's reason goes only with what it is for: one the admin has suspended never reads "Hamstring
 *  Injury" (S06.16). */
export function flagFrom(player: Pick<Doc<"players">, "availabilityReason" | "sidelineKind">, { availability, setKind }: Counting): PlayerFlag {
  const forOther = setKind !== null && setKind !== feedKindOf(player);
  return {
    availability,
    availabilityReason: availability === UNFLAGGED || forOther ? null : player.availabilityReason || null,
    sidelineKind: availability === "out" ? (setKind ?? feedKindOf(player)) : null,
  };
}

/** Whether his flag is the red cross (S05.59): out with an injury, the admin's say over the feed's
 *  (S06.16). A doubtful or suspended man isn't. Pure. */
export const isInjured = ({ availability, sidelineKind }: Pick<PlayerFlag, "availability" | "sidelineKind">): boolean => availability === "out" && sidelineKind === "injury";

/** The one mark he carries (S05.57, S05.59), null for none, with the feed's reason where he is out
 *  or doubtful. */
export const playerMarkShape = v.object({
  mark: v.union(...MARKS.map((name) => v.literal(name)), v.null()),
  reason: playerFlagShape.fields.availabilityReason,
});
export type PlayerMark = Infer<typeof playerMarkShape>;

/** His mark from his row, the availability that counts (the admin's over the feed's, from
 *  availabilityFrom) and the clubs with a match in the gameweek (`clubsPlayingIn`). Out or doubtful
 *  beats no game when both apply (Craig, 24 Dec 2026, on #2669: "The injury"). One the admin has out
 *  is injured or suspended as he picked, whatever the feed says (S06.16). Pure. */
export function markFrom(
  player: Pick<Doc<"players">, "clubId" | "availabilityReason" | "sidelineKind">,
  counting: Counting,
  clubsPlaying: ReadonlySet<number>,
): PlayerMark {
  const { availability } = counting;
  const { availabilityReason: reason, sidelineKind: kind } = flagFrom(player, counting);
  if (availability === "out") return { mark: kind === "suspension" ? "suspended" : "injured", reason };
  if (availability === "doubtful") return { mark: "doubtful", reason };
  return { mark: noGameOf(counting, player.clubId, clubsPlaying) ? "noGame" : null, reason: null };
}

/** Whether his mark is no game (S05.57): able to play, by the availability that counts, and his club
 *  with no match in the gameweek `clubsPlaying` is for. Never with no gameweek to judge (null). Pure. */
export function noGameOf({ availability }: Pick<PlayerAvailability, "availability">, clubId: number, clubsPlaying: ReadonlySet<number> | null): boolean {
  return clubsPlaying !== null && availability === UNFLAGGED && !clubsPlaying.has(clubId);
}

/** The clubs with a match in the gameweek still to play (seasonGameweeks.ts), the one a no game
 *  mark is for (Craig, 24 Dec 2026, on #2669) away from Tactics and the Squad tab (S05.97); null once none is left to play, or none is held. */
export async function clubsPlayingNext(ctx: QueryCtx): Promise<ReadonlySet<number> | null> {
  const gameweek = await gameweekStillToPlay(ctx);
  return gameweek === null ? null : clubsPlayingIn(ctx, gameweek);
}

/** His mark now, reading the admin's setting for him. */
export async function markOf(ctx: QueryCtx, player: Pick<Doc<"players">, "playerId" | "clubId" | "availability" | "availabilityReason" | "sidelineKind">, clubsPlaying: ReadonlySet<number>): Promise<PlayerMark> {
  return markFrom(player, availabilityFrom(player, await settingOf(ctx, player.playerId)), clubsPlaying);
}

/** The admin's setting for him, null for none. */
export function settingOf(ctx: QueryCtx, code: number) {
  return ctx.db
    .query("availabilitySettings")
    .withIndex("by_playerId", (q) => q.eq("playerId", code))
    .unique();
}
