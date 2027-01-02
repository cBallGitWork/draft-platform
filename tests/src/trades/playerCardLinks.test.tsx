// A player's name in Trades opens his card (#4163; S12.66: "opened from any
// player's name anywhere"): in an offer's row and its panel, and in New offer's two squads and its
// summing-up, and in a trade offer's letter on Mail (#4233), while a row's first cell still selects its offer and the box alone ticks him.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { MAIL_PATH, TRADES_NEW_PATH, TRADES_PATH } from "../../../src/frame/menu";
import { playerCardPath } from "../../../src/playerCard/paths";
import { offersTableLabel, offerToYouTitle, squadTableLabel, tickLabel, tickToOfferWords, YOUR_OFFER_TITLE } from "../../../src/trades/words";
import { mailLetter } from "../../support/src/mailScreen.harness";
import { league, manager, openApp, panel } from "../../support/src/shell.harness";
import { PALMER, quietTrades, SAKA, screenOffer } from "../../support/src/trades.harness";

const cardOf = (code: number) => playerCardPath(league.leagueId, code);

describe("spec/12 the player card, opened from any player's name", () => {
  it("each name in an offer's row and its panel links to his card", async () => {
    openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, offers: [screenOffer()] } } });
    const table = await screen.findByRole("table", { name: offersTableLabel });
    const selected = await panel(offerToYouTitle("Team 2"));
    for (const place of [table, selected]) {
      expect(within(place).getByRole("link", { name: PALMER.name }).getAttribute("href")).toBe(cardOf(PALMER.playerId));
      expect(within(place).getByRole("link", { name: SAKA.name }).getAttribute("href")).toBe(cardOf(SAKA.playerId));
    }
  });

  it("a name in either squad on New offer, and in the offer, links to his card; the box ticks him, and says so until one is ticked", async () => {
    openApp(TRADES_NEW_PATH, manager, { trades: {} });
    const summary = await screen.findByRole("region", { name: YOUR_OFFER_TITLE });
    expect(summary.textContent).toContain(tickToOfferWords);
    for (const [team, man] of [["Team 1", SAKA], ["Team 2", PALMER]] as const) {
      const squad = await screen.findByRole("table", { name: squadTableLabel(team) });
      expect(within(squad).getByRole("link", { name: man.name }).getAttribute("href")).toBe(cardOf(man.playerId));
      await userEvent.click(within(squad).getByRole("checkbox", { name: tickLabel(man.name) }));
    }
    expect(within(summary).getByRole("link", { name: PALMER.name }).getAttribute("href")).toBe(cardOf(PALMER.playerId));
    expect(summary.textContent).not.toContain(tickToOfferWords);
  });

  it("each name in a trade offer's letter on Mail links to his card in the offer's league", async () => {
    const letter = mailLetter(2, true, null, "trade", { offer: screenOffer().offerId });
    const offer = { youGet: [PALMER], youGive: [SAKA], pickYouGet: null, pickYouGive: null, note: null, closes: null, reviewer: null, toYou: true, leagueId: league.leagueId };
    openApp(`${MAIL_PATH}?letter=${letter.letterId}`, manager, { letters: [letter], offer });
    const opened = await screen.findByRole("article");
    expect(within(opened).getByRole("link", { name: PALMER.name }).getAttribute("href")).toBe(cardOf(PALMER.playerId));
    expect(within(opened).getByRole("link", { name: SAKA.name }).getAttribute("href")).toBe(cardOf(SAKA.playerId));
  });
});
