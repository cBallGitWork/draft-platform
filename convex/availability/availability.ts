import { v, type Infer } from "convex/values";
import type { Doc } from "../_generated/dataModel";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { adminOf } from "../shared/leagueAccess";
import { availabilityFrom, feedSidelineOf, isLikelierToMiss, settingOf } from "../shared/playerAvailability";
import { clubByCode, heldPlayerByCode } from "../football/clubs/players";
import { positionsNow, type PositionsNow } from "../positions/playerPositions";
import { EVERY_LEAGUE } from "../positions/positionSettings";
import { availability, position, sidelineKind } from "../schema";
import { tellOfDoubts } from "./doubtLetters";

// A player's availability (spec/06, Availability): out, doubtful or available, our own, so it
// scales past the Premier League. The feed fills it through the football layer (Sportmonks' open
// injuries and suspensions: football/feed/sportmonks.ts), and the admin can set it by hand over the
// feed, then clear it back (spec/15: the admin always has the option). This is the admin's side; what
// every feature reads is shared/playerAvailability.ts.

const sidelineKindOrNull = v.union(sidelineKind, v.null());

/** A player as the admin dashboard's Availability tab shows him (the approved auto-team picture):
 *  his name, club and positions, what the feed says and what the admin set, null for none. */
const adminRow = v.object({
  code: v.number(),
  name: v.string(),
  clubShortName: v.string(),
  clubName: v.string(),
  positions: v.array(position),
  feed: availability,
  /** What the feed has keeping him out, null unless it has him out. */
  feedKind: sidelineKindOrNull,
  set: v.union(availability, v.null()),
  /** What keeps him out by the admin's pick, null unless he set him out (S06.16). */
  setKind: sidelineKindOrNull,
});
export type AvailabilityRow = Infer<typeof adminRow>;

/** His row for the tab, from the admin's setting for him already read (null for none). */
async function adminRowOf(
  ctx: QueryCtx,
  code: number,
  setting: Doc<"availabilitySettings"> | null,
  positionsOf: PositionsNow,
): Promise<AvailabilityRow> {
  const player = await heldPlayerByCode(ctx, code, `No player with code ${code} is held, so his availability can't be shown`);
  const { feed, set, setKind } = availabilityFrom(player, setting);
  const club = await clubByCode(ctx, player.clubCode);
  return { code, name: player.name, clubShortName: club.shortName, clubName: club.name, positions: await positionsOf(code), feed, feedKind: feedSidelineOf(player), set, setKind };
}

/** Every player the admin has set by hand over the feed, by name, for the Availability tab. */
export const setByHand = query({
  args: {},
  returns: v.array(adminRow),
  handler: async (ctx) => {
    await adminOf(ctx);
    const positionsOf = await positionsNow(ctx, EVERY_LEAGUE);
    const settings = await ctx.db.query("availabilitySettings").collect();
    const rows = await Promise.all(settings.map((setting) => adminRowOf(ctx, setting.code, setting, positionsOf)));
    return rows.sort((one, other) => one.name.localeCompare(other.name));
  },
});

/** One player for the Availability tab's panel, set by hand or not. */
export const forAdmin = query({
  args: { code: v.number() },
  returns: adminRow,
  handler: async (ctx, { code }) => {
    await adminOf(ctx);
    return adminRowOf(ctx, code, await settingOf(ctx, code), await positionsNow(ctx, EVERY_LEAGUE));
  },
});

/** Sets his availability by hand over the feed's, until cleared with null, which brings the
 *  feed's back. Out takes what keeps him out, injured or suspended, injured where none is given
 *  (S06.16); any other availability takes none. One newly a doubt, or ruled out, is told to his
 *  managers (S16.5, S16.19). */
export const set = mutation({
  args: { code: v.number(), availability: v.union(availability, v.null()), sidelineKind: v.optional(sidelineKind) },
  returns: v.null(),
  handler: async (ctx, { code, availability: given, sidelineKind: kind }) => {
    await adminOf(ctx);
    if (kind !== undefined && given !== "out") throw new Error(`Only a player set out has an injury or suspension, never one set ${given ?? "back to the feed's"}`);
    const player = await heldPlayerByCode(ctx, code, `No player with code ${code} is held, so his availability can't be set`);
    const row = await settingOf(ctx, code);
    const was = availabilityFrom(player, row).availability;
    const outFor = given === "out" ? (kind ?? "injury") : undefined;
    if (given === null) {
      if (row !== null) await ctx.db.delete("availabilitySettings", row._id);
    } else if (row === null) {
      await ctx.db.insert("availabilitySettings", { code, availability: given, sidelineKind: outFor });
    } else {
      // Undefined takes off a kind he had while out.
      await ctx.db.patch("availabilitySettings", row._id, { availability: given, sidelineKind: outFor });
    }
    if (isLikelierToMiss(was, given ?? player.availability)) await tellOfDoubts(ctx, [code]);
    return null;
  },
});
