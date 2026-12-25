// Each competition's booking limits before the admin sets them, and why a set is refused (spec/05
// S05.60). Pure, with no Convex functions, so the browser's preview can show the defaults too.

import type { Infer } from "convex/values";
import type { bookingLimit } from "../schema";
import { PREMIER_LEAGUE } from "../shared/competitions";

export type BookingLimit = Infer<typeof bookingLimit>;

/** The Premier League's own limits (Craig, 25 Dec 2026, on #2671: "the Premier League's real
 *  ones"): 5 by the club's 19th league match, 10 by its 32nd, 15 at any point in the season. */
const PREMIER_LEAGUE_BOOKING_LIMITS: readonly BookingLimit[] = [
  { bookings: 5, banMatches: 1, byClubMatch: 19 },
  { bookings: 10, banMatches: 2, byClubMatch: 32 },
  { bookings: 15, banMatches: 3 },
];

/** A competition's limits until the admin sets them: none for any but the Premier League. */
export const firstBookingLimits = (competition: number): readonly BookingLimit[] => (competition === PREMIER_LEAGUE ? PREMIER_LEAGUE_BOOKING_LIMITS : []);

export const bookingLimitRefusals = {
  notWhole: (value: number) => `Bookings, bans and matches are whole numbers, 1 or more, not ${value}.`,
  bookingsNotRising: "Each limit needs more bookings than the one before it.",
  matchesNotRising: "Each limit needs a later match than the one before it.",
  allSeasonNotLast: "Only the last limit can run all season.",
  noCompetition: "That competition isn't one Sportmonks is read for.",
};

/** Why `limits` can't be saved, or null when they can: listed from fewest bookings, each number
 *  whole and 1 or more, the cut-off matches rising and only the last limit without one. */
export function bookingLimitsRefusal(limits: readonly BookingLimit[]): string | null {
  for (const [i, { bookings, banMatches, byClubMatch }] of limits.entries()) {
    const bad = [bookings, banMatches, byClubMatch ?? 1].find((value) => !Number.isInteger(value) || value < 1);
    if (bad !== undefined) return bookingLimitRefusals.notWhole(bad);
    const before = limits[i - 1];
    if (before === undefined) continue;
    if (bookings <= before.bookings) return bookingLimitRefusals.bookingsNotRising;
    if (before.byClubMatch === undefined) return bookingLimitRefusals.allSeasonNotLast;
    if (byClubMatch !== undefined && byClubMatch <= before.byClubMatch) return bookingLimitRefusals.matchesNotRising;
  }
  return null;
}
