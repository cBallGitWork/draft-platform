// His bookings line in the card's head (spec/05 S05.60): his count this season and where the next
// ban falls. The count itself: tests/convex/shared/bookings.test.ts.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { bookingsWords } from "../../../src/playerCard/words";
import { openCard, SAKA } from "../../support/src/playerCardScreen.harness";

const headOf = async () => screen.findByRole("region", { name: SAKA.fullName });
const withBookings = (bookings: (typeof SAKA)["bookings"]) => {
  const card = { ...SAKA, bookings };
  openCard(card, { cards: [card] });
};

describe("his bookings line", () => {
  it("S05.60: names his count, the limit and the gameweek of the club's cut-off match", async () => {
    withBookings({ bookings: 4, banAt: 5, byClubMatch: 19, gameweek: 19 });
    expect(within(await headOf()).getByText("4 bookings, ban at 5 before GW19")).toBeTruthy();
  });

  it("S05.60: the last limit has no cut-off, and a cut-off match with no gameweek is named by its place", () => {
    expect(bookingsWords({ bookings: 14, banAt: 15, byClubMatch: null, gameweek: null })).toBe("14 bookings, ban at 15");
    expect(bookingsWords({ bookings: 1, banAt: 10, byClubMatch: 32, gameweek: null })).toBe("1 booking, ban at 10 by his club's 32nd match");
  });

  it("S05.60: shows nothing once every limit is past", async () => {
    withBookings(null);
    expect(within(await headOf()).queryByText(/ban at/)).toBeNull();
  });
});
