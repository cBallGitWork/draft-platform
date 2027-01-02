// A club's mark (spec/12, Club colours): a small square in its two colours, never a crest image
// until we hold a crest licence (S12.36).

import { render } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { CLUB_COLOURS } from "../../../convex/football/clubs/clubColours";
import { ClubMark } from "../../../src/ui/ClubName";
import { styledColour } from "../../support/src/styledColour";

const ARSENAL_CODE = 3;

const halvesOf = (container: HTMLElement) =>
  [...container.querySelector('[data-club-mark="drawn"]')!.children].map((half) => (half as HTMLElement).style.backgroundColor);

describe("a club's mark", () => {
  it("S12.36: is a drawn square in the club's two colours, first then second, with no image, hidden from screen readers", () => {
    const { container } = render(<ClubMark clubId={ARSENAL_CODE} />);
    expect(container.querySelector("img")).toBeNull();
    const square = container.querySelector<HTMLElement>('[data-club-mark="drawn"]')!;
    expect(square.getAttribute("aria-hidden")).toBe("true");
    expect(square.className).toContain("size-club-mark");
    expect(halvesOf(container)).toEqual([CLUB_COLOURS[ARSENAL_CODE].primary, CLUB_COLOURS[ARSENAL_CODE].secondary].map(styledColour));
  });

  it("S12.36: keeps a one-pixel rim in the plate's rule colour, so a white mark shows on a white plate or row", () => {
    const { container } = render(<ClubMark clubId={999} />);
    const square = container.querySelector<HTMLElement>('[data-club-mark="drawn"]')!;
    expect(square.className.split(" ")).toEqual(expect.arrayContaining(["outline", "outline-plate-rule", "-outline-offset-1"]));
  });

  it("S12.36: draws a club with no colours held in white, so every code still has a mark", () => {
    const { container } = render(<ClubMark clubId={999} />);
    expect(halvesOf(container)).toEqual(["#FFFFFF", "#FFFFFF"].map(styledColour));
  });
});
