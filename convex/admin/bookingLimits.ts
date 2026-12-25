import { v, type Infer } from "convex/values";
import { bookingLimit } from "../schema";
import { mutation, query, type QueryCtx } from "../_generated/server";
import { competitionsHeld } from "../football/feed/sportmonksSync";
import { adminOf, refuse } from "../shared/leagueAccess";
import { bookingLimitRefusals, bookingLimitsRefusal, firstBookingLimits, type BookingLimit } from "./bookingLimitDefaults";

// Each competition's booking limits, data the admin edits on his dashboard (spec/05 S05.60; Craig,
// 25 Dec 2026, on #2671). The defaults and refusals live in bookingLimitDefaults.ts, which the
// browser's preview reads.

const competitionLimits = v.object({ competition: v.number(), name: v.string(), limits: v.array(bookingLimit) });
export type CompetitionBookingLimits = Infer<typeof competitionLimits>;

/** Every competition Sportmonks is read for, with its limits: the admin's, or the defaults. */
export const limits = query({
  args: {},
  returns: v.array(competitionLimits),
  handler: async (ctx) => {
    await adminOf(ctx);
    return Promise.all((await competitionsHeld(ctx)).map(async ({ competition, name }) => ({ competition, name, limits: await bookingLimitsOf(ctx, competition) })));
  },
});

/** Saves one competition's limits over its last; a refused set saves nothing. */
export const save = mutation({
  args: { competition: v.number(), limits: v.array(bookingLimit) },
  returns: v.null(),
  handler: async (ctx, { competition, limits }) => {
    await adminOf(ctx);
    if (!(await competitionsHeld(ctx)).some((held) => held.competition === competition)) refuse(bookingLimitRefusals.noCompetition);
    const refusal = bookingLimitsRefusal(limits);
    if (refusal !== null) refuse(refusal);
    const row = await limitsRow(ctx, competition);
    if (row === null) await ctx.db.insert("bookingLimits", { competition, limits });
    else await ctx.db.patch("bookingLimits", row._id, { limits });
    return null;
  },
});

/** A competition's booking limits, from fewest bookings: the admin's, or the defaults. */
export async function bookingLimitsOf(ctx: QueryCtx, competition: number): Promise<BookingLimit[]> {
  return [...((await limitsRow(ctx, competition))?.limits ?? firstBookingLimits(competition))];
}

function limitsRow(ctx: QueryCtx, competition: number) {
  return ctx.db
    .query("bookingLimits")
    .withIndex("by_competition", (q) => q.eq("competition", competition))
    .unique();
}
