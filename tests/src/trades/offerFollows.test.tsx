// The selected offer's panel on Trades follows the offer (#4135): once accepted into review it asks
// nothing more, and Continue pressed on Trades opens the offer it names over the one selected.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { HOME_PATH, TRADES_PATH } from "../../../src/frame/menu";
import { menuWords } from "../../../src/shared/words";
import { offerLink, sentOfferLink } from "../../../src/trades/paths";
import {
  acceptQuestion,
  acceptWords,
  acceptYesWords,
  offerClosedWords,
  offerToYouTitle,
  tradeWithTitle,
  yourOfferToTitle,
} from "../../../src/trades/words";
import { currentLeagueLabel } from "../../../src/frame/words";
import { league, manager, managerIn, openApp, panel } from "../../support/src/shell.harness";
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

describe("an offer the address names that hasn't closed, though his lists leave it out (#4634)", () => {
  it("S16.1 S16.2: after a row is picked in one league, switching to another opens its first offer and never says closed", async () => {
    const workLeague = { ...league, leagueId: "league-2" as Id<"leagues">, name: "Work League" };
    const tigers = screenOffer({ offerId: "offer-tigers" as Id<"tradeOffers">, fromTeamName: "Tigers" });
    const lions = screenOffer({ offerId: "offer-lions" as Id<"tradeOffers">, fromTeamName: "Lions" });
    const inTwo = managerIn(league, workLeague);
    const app = openApp(TRADES_PATH, inTwo, {
      trades: { view: { ...quietTrades, offers: [tigers] }, views: { [workLeague.leagueId]: { ...quietTrades, offers: [lions] } } },
    });
    await userEvent.click(await screen.findByRole("button", { name: "Tigers" }));
    expect(app.search()).toBe(`?offer=${tigers.offerId}`);
    await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${currentLeagueLabel} `) }));
    await userEvent.click(screen.getByRole("button", { name: /^Work League/ }));
    app.becomes({ ...inTwo, currentLeagueId: workLeague.leagueId });
    expect(await panel(offerToYouTitle("Lions"))).toBeTruthy();
    expect(screen.queryByText(offerClosedWords)).toBeNull();
  });

  /** Opens Trades in Sunday League on `first`, with Lions' offer waiting in Work League. */
  function openInTwo(first: ReturnType<typeof screenOffer>, path: string = TRADES_PATH) {
    const workLeague = { ...league, leagueId: "league-2" as Id<"leagues">, name: "Work League" };
    const lions = screenOffer({ offerId: "offer-lions" as Id<"tradeOffers">, fromTeamName: "Lions" });
    const inTwo = managerIn(league, workLeague);
    const app = openApp(path, inTwo, {
      trades: { view: { ...quietTrades, offers: [first] }, views: { [workLeague.leagueId]: { ...quietTrades, offers: [lions] } } },
    });
    const switchToWork = async () => {
      await userEvent.click(screen.getByRole("button", { name: new RegExp(`^${currentLeagueLabel} `) }));
      await userEvent.click(screen.getByRole("button", { name: /^Work League/ }));
      app.becomes({ ...inTwo, currentLeagueId: workLeague.leagueId });
    };
    return { app, switchToWork };
  }

  /** Work League's Trades opens Lions' offer, says nothing of the old one and names none in the address. */
  async function expectLionsOpen(app: ReturnType<typeof openApp>) {
    expect(await panel(offerToYouTitle("Lions"))).toBeTruthy();
    expect(screen.queryByText(offerClosedWords)).toBeNull();
    expect(app.search()).toBe("");
  }

  it("S16.1 S16.2: an offer rejected in one league, then a switch to another, opens its first offer and drops ?offer= (#4761)", async () => {
    const tigers = screenOffer({ offerId: "offer-tigers" as Id<"tradeOffers">, fromTeamName: "Tigers" });
    const { app, switchToWork } = openInTwo(tigers);
    await userEvent.click(await screen.findByRole("button", { name: "Tigers" }));
    expect(app.search()).toBe(`?offer=${tigers.offerId}`);
    app.trades.showView({ ...quietTrades, offers: [] });
    await switchToWork();
    await expectLionsOpen(app);
  });

  it("S16.1 S16.2: an offer rejected in one league, a switch on League home and Back to Trades opens the other's first offer and drops ?offer= (#4840)", async () => {
    const tigers = screenOffer({ offerId: "offer-tigers" as Id<"tradeOffers">, fromTeamName: "Tigers" });
    const { app, switchToWork } = openInTwo(tigers);
    await userEvent.click(await screen.findByRole("button", { name: "Tigers" }));
    expect(app.search()).toBe(`?offer=${tigers.offerId}`);
    app.trades.showView({ ...quietTrades, offers: [] });
    await userEvent.click(screen.getByRole("link", { name: menuWords.home }));
    await waitFor(() => expect(app.path()).toBe(HOME_PATH));
    await switchToWork();
    expect(await screen.findByTitle("Work League")).toBeTruthy();
    app.back();
    await waitFor(() => expect(app.path()).toBe(TRADES_PATH));
    await expectLionsOpen(app);
  });

  it("S16.1 S16.2: an offer sent and then withdrawn in one league, then a switch to another, opens its first offer and drops ?offer= (#4761)", async () => {
    const sent = screenOffer({
      offerId: "offer-sent" as Id<"tradeOffers">,
      fromTeamId: MY_TEAM,
      fromTeamName: "Team 1",
      toTeamId: THEIR_TEAM,
      toTeamName: "Rovers",
    });
    const { to, search } = sentOfferLink(sent.offerId);
    const { app, switchToWork } = openInTwo(sent, `${to}?offer=${search.offer}`);
    expect(await panel(yourOfferToTitle("Rovers"))).toBeTruthy();
    app.trades.showView({ ...quietTrades, offers: [] });
    await switchToWork();
    await expectLionsOpen(app);
  });

  it("S16.2: a vote letter's trade still in review, for a voter in Away mode, opens his first offer and never says closed", async () => {
    const open = screenOffer({ offerId: "offer-2" as Id<"tradeOffers"> });
    const inReview = "review-away" as Id<"tradeOffers">;
    openApp(`${TRADES_PATH}?offer=${inReview}`, manager, {
      trades: { view: { ...quietTrades, offers: [open] }, held: [inReview] },
    });
    expect(await panel(offerToYouTitle("Team 2"))).toBeTruthy();
    expect(screen.queryByText(offerClosedWords)).toBeNull();
  });
});
