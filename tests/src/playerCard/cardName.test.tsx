// The name in a player card's head (spec/12 S12.2, #5045): the one he goes by, as the lists print
// it, never the legal name Sportmonks sends beside it. The rest of the head is playerCard.test.tsx's.

import { screen } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { openCard, SAKA } from "../../support/src/playerCardScreen.harness";

describe("his name", () => {
  it("S12.2: heads his card with the name he goes by, never his legal name", async () => {
    const joelinton = { ...SAKA, name: "Joelinton", fullName: "Joelinton Cássio Apolinário de Lira" };
    openCard(joelinton, { cards: [joelinton] });
    expect((await screen.findByRole("heading", { level: 1 })).textContent).toBe("Joelinton");
    expect(screen.queryByText(/Cássio/)).toBeNull();
  });
});
