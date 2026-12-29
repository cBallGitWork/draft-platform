// The selected offer's panel on Trades follows the offer (#4135): once accepted into review it asks
// nothing more, and Continue pressed on Trades opens the offer it names over the one selected.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { TRADES_PATH } from "../../../src/frame/menu";
import { offerLink } from "../../../src/trades/paths";
import {
  acceptQuestion,
  acceptWords,
  acceptYesWords,
  offerClosedWords,
  offerToYouTitle,
  tradeWithTitle,
  yourOfferToTitle,
} from "../../../src/trades/words";
import { league, manager, openApp, panel } from "../../support/src/shell.harness";
import {
  MY_TEAM,
  quietTrades,
  screenOffer,
  THEIR_TEAM,
} from "../../support/src/trades.harness";

describe("an offer accepted into review", () => {
  it("S08.42: its panel then asks nothing and has no buttons", async () => {
    const offer = screenOffer();
    const app = openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, offers: [offer] } } });
    await userEvent.click(await screen.findByRole("button", { name: acceptWords }));
    await userEvent.click(screen.getByRole("button", { name: acceptYesWords }));
    expect(app.trades.accept).toHaveBeenCalledWith(league.leagueId, offer.offerId);
    // The server keeps the same offer, now with its review's end time.
    app.trades.showView({
      ...quietTrades,
      offers: [{ ...offer, closes: null, reviewEndsAt: Date.parse("2026-11-11T09:40:00Z") }],
    });
    const selected = await panel(tradeWithTitle("Team 2"));
    expect(within(selected).queryByText(acceptQuestion("Team 2", ["Palmer"], ["Saka"]))).toBeNull();
    expect(within(selected).queryAllByRole("button")).toEqual([]);
  });
});

describe("Continue to an offer, pressed on Trades", () => {
  it("S12.21 S16.2: opens the offer it names over the one selected, and another can still be picked", async () => {
    const toYou = screenOffer();
    const mine = screenOffer({
      offerId: "offer-2" as Id<"tradeOffers">,
      fromTeamId: MY_TEAM,
      fromTeamName: "Team 1",
      toTeamId: THEIR_TEAM,
      toTeamName: "Rovers",
    });
    const { to, search } = offerLink(toYou.offerId);
    const app = openApp(`${TRADES_PATH}?offer=${mine.offerId}`, manager, {
      trades: { view: { ...quietTrades, offers: [toYou, mine] } },
      topBar: { unreadMail: 0, next: { path: to, search, job: "Team 2's offer", place: "Trades" } },
    });
    expect(await panel(yourOfferToTitle("Rovers"))).toBeTruthy();
    await userEvent.click(within(screen.getByRole("banner")).getByRole("link", { name: /Team 2's offer/ }));
    expect(app.search()).toBe(`?offer=${toYou.offerId}`);
    expect(await panel(offerToYouTitle("Team 2"))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Rovers" }));
    expect(await panel(yourOfferToTitle("Rovers"))).toBeTruthy();
  });

  it("S12.21: opens the offer it names again when pressed once more, after another was picked (#4304)", async () => {
    const toYou = screenOffer();
    const mine = screenOffer({
      offerId: "offer-2" as Id<"tradeOffers">,
      fromTeamId: MY_TEAM,
      fromTeamName: "Team 1",
      toTeamId: THEIR_TEAM,
      toTeamName: "Rovers",
    });
    const { to, search } = offerLink(toYou.offerId);
    const app = openApp(`${TRADES_PATH}?offer=${toYou.offerId}`, manager, {
      trades: { view: { ...quietTrades, offers: [toYou, mine] } },
      topBar: { unreadMail: 0, next: { path: to, search, job: "Team 2's offer", place: "Trades" } },
    });
    expect(await panel(offerToYouTitle("Team 2"))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: "Rovers" }));
    expect(await panel(yourOfferToTitle("Rovers"))).toBeTruthy();
    expect(app.search()).toBe(`?offer=${mine.offerId}`);
    await userEvent.click(within(screen.getByRole("banner")).getByRole("link", { name: /Team 2's offer/ }));
    expect(await panel(offerToYouTitle("Team 2"))).toBeTruthy();
  });
});

describe("a letter's link to an offer that has closed (#4465)", () => {
  it("S16.2: says the offer has closed and opens no other offer's panel until a row is picked", async () => {
    const open = screenOffer({ offerId: "offer-2" as Id<"tradeOffers"> });
    openApp(`${TRADES_PATH}?offer=offer-gone`, manager, {
      trades: { view: { ...quietTrades, offers: [open] } },
    });
    expect(await screen.findByText(offerClosedWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: acceptWords })).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: "Team 2" }));
    expect(await panel(offerToYouTitle("Team 2"))).toBeTruthy();
    expect(screen.getByRole("button", { name: acceptWords })).toBeTruthy();
    expect(screen.queryByText(offerClosedWords)).toBeNull();
  });
});
