import { v, type Infer } from "convex/values";

// A player's booking line (spec/05 S05.60), apart from bookings.ts, which reads it, so the status
// chip's shape (playerAvailability.ts) can hold it with no import of the reads behind it.

/** His count and the next limit still to come: its bookings, and the club's league match it runs
 *  to, with that match's gameweek (null while it has none), or null for one that runs all season. */
export const bookingLine = v.object({
  bookings: v.number(),
  banAt: v.number(),
  byClubMatch: v.union(v.number(), v.null()),
  gameweek: v.union(v.number(), v.null()),
});
export type BookingLine = Infer<typeof bookingLine>;

/** His line while he is one booking from its limit, the yellow card chip's (S05.60), else null. The
 *  line's limit is the fewest he hasn't reached, so one away from any limit is one away from it. */
export const oneBookingAwayOf = (line: BookingLine | null): BookingLine | null => (line !== null && line.banAt - line.bookings === 1 ? line : null);
