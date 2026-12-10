// The card's portrait (spec/12, S12.7): Sportmonks' photo of him in the shirt's spot, and his
// club's shirt where there is none or the photo fails to load. The server's side, the stand-in
// and the admin's switch (S12.46): tests/convex/playerCard/cardPhoto.test.ts.

import { fireEvent, screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { clubNumberLabel } from "../../../src/playerCard/words";
import { openCard, SAKA } from "../../support/src/playerCardScreen.harness";

const PHOTO = "https://cdn.sportmonks.com/images/soccer/players/8/501001.png";
const WITH_PHOTO = { ...SAKA, photo: PHOTO };

const headOf = async () => screen.findByRole("region", { name: SAKA.fullName });

describe("his portrait", () => {
  it("S12.7: is Sportmonks' photo of him at the shirt's size, in place of the shirt", async () => {
    openCard(WITH_PHOTO, { cards: [WITH_PHOTO] });
    const head = await headOf();
    const photo = head.querySelector("img")!;
    expect([photo.getAttribute("src"), photo.classList.contains("size-shirt-portrait")]).toEqual([PHOTO, true]);
    expect(within(head).queryByRole("img", { name: clubNumberLabel(7) })).toBeNull();
  });

  it("S12.7: with no photo, is his club's shirt with his number", async () => {
    openCard();
    const head = await headOf();
    expect([head.querySelector("img"), within(head).getByRole("img", { name: clubNumberLabel(7) })]).toEqual([null, expect.anything()]);
  });

  it("S12.7: falls back to his club's shirt when the photo fails to load", async () => {
    openCard(WITH_PHOTO, { cards: [WITH_PHOTO] });
    const head = await headOf();
    fireEvent.error(head.querySelector("img")!);
    expect(await within(head).findByRole("img", { name: clubNumberLabel(7) })).toBeTruthy();
    expect(head.querySelector("img")).toBeNull();
  });
});
