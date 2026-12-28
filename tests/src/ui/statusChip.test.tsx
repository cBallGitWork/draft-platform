// A man's status chip (S05.57, S05.58, S05.59, S05.60, S12.8; plate.md, Status chips after the name): each
// kind its own shape, never its colour alone, and named with the reason.

import { render, screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { bookingsWords, chipWords, doubtKindWords, flagWords, noGameWords, type HisFlag } from "../../../src/shared/words";
import { StatusChip } from "../../../src/ui/StatusChip";

const SIZE = "size-3";
const out = (availabilityReason: string | null, sidelineKind: HisFlag["sidelineKind"] = "injury"): HisFlag => ({ availability: "out", availabilityReason, sidelineKind });
const doubtful = (availabilityReason: string | null): HisFlag => ({ availability: "doubtful", availabilityReason });
const NO_GAME: HisFlag = { availability: "available", availabilityReason: null, noGame: true };

function chipFor(flag: HisFlag) {
  const { unmount } = render(<StatusChip flag={flag} className={SIZE} />);
  const chip = screen.getByRole("img", { name: chipWords(flag)! });
  unmount();
  return chip;
}
const CROSS = "path.fill-card-red";
const RED_CARD = "rect.fill-card-red";
const KNOCK = "rect.fill-event";
const GREY = "rect.fill-form-drawn";
const YELLOW_CARD = "rect.fill-figure";
const ONE_AWAY = { bookings: 4, banAt: 5, byClubMatch: 19, gameweek: 19 };
/** Which of the four shapes a chip draws. */
const shapesOf = (chip: HTMLElement) => [CROSS, RED_CARD, KNOCK, GREY].filter((shape) => chip.querySelector(shape) !== null);

describe("a man's status chip", () => {
  it.each(["Hamstring Injury - Expected back 22 Nov", "Groin injury", "Virus"])("S05.59: is a red cross for a man out with %s", (reason) => {
    expect(shapesOf(chipFor(out(reason)))).toEqual([CROSS]);
  });

  it("S06.16: is the red cross for a man the admin has out injured, though the feed's reason names a ban", () => {
    expect(shapesOf(chipFor(out(null)))).toEqual([CROSS]);
    expect(shapesOf(chipFor(out("Red Card Suspension")))).toEqual([CROSS]);
  });

  it("S06.16: is the red cross for an out that says nothing of what keeps him out", () => {
    expect(shapesOf(chipFor({ availability: "out", availabilityReason: "Suspended" }))).toEqual([CROSS]);
  });

  it.each([null, "Red Card Suspension", "Hamstring Injury"])("S05.59, S06.16: is a red card for a man out suspended, with the reason %s", (reason) => {
    expect(shapesOf(chipFor(out(reason, "suspension")))).toEqual([RED_CARD]);
  });

  it("S05.59: is an orange knock for a doubt, whatever the reason, with its word for where there is room", () => {
    for (const reason of [null, "Hamstring Injury", "Suspended"]) {
      const chip = chipFor(doubtful(reason));
      expect(shapesOf(chip)).toEqual([KNOCK]);
      expect(chip.textContent).toBe(doubtKindWords);
    }
  });

  it("S05.59: is grey for a man with no game, saying so on hover", () => {
    const chip = chipFor(NO_GAME);
    expect(shapesOf(chip)).toEqual([GREY]);
    expect(chip.title).toBe(noGameWords);
  });

  it("S12.8: says what he is and why on hover, and takes its caller's size", () => {
    const chip = chipFor(out("Suspended"));
    expect(chip.title).toBe(flagWords(out("Suspended")));
    expect(chip.className).toContain(SIZE);
  });

  it("S05.60: is a yellow card for a man one booking from a ban, saying his bookings on hover", () => {
    const flag: HisFlag = { availability: "available", availabilityReason: null, noGame: false, oneBookingAway: ONE_AWAY };
    render(<StatusChip flag={flag} className={SIZE} />);
    const chips = screen.getAllByRole("img");
    expect(chips.map((chip) => chip.title)).toEqual([bookingsWords(ONE_AWAY)]);
    expect(chips[0].querySelector(YELLOW_CARD)).not.toBeNull();
  });

  it("S05.60: an injured man one booking away wears both, the red cross first, then the yellow card", () => {
    render(<StatusChip flag={{ ...out("Hamstring Injury"), oneBookingAway: ONE_AWAY }} className={SIZE} />);
    const chips = screen.getAllByRole("img");
    expect(chips.map((chip) => chip.title)).toEqual([flagWords(out("Hamstring Injury")), bookingsWords(ONE_AWAY)]);
    expect(shapesOf(chips[0])).toEqual([CROSS]);
    expect(chips[1].querySelector(YELLOW_CARD)).not.toBeNull();
  });

  it("draws nothing for a man who can play, or one the football sync doesn't hold", () => {
    const flags: (HisFlag | undefined)[] = [{ availability: "available", availabilityReason: null, noGame: false }, { availability: "available", availabilityReason: null }, { availability: null, availabilityReason: null }, undefined];
    for (const flag of flags) expect(render(<StatusChip flag={flag} className={SIZE} />).container.childElementCount).toBe(0);
  });
});
