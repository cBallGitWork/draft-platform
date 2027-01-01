// A man who has left the Premier League stays on his team, shown as "left" (spec/12 S12.4, spec/04
// S04.6; #4403): Trades says so beside him on New offer, in an open offer's row and in its panel,
// so nobody trades for him unawares.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { LEFT_FLAG } from "../../../convex/shared/playerAvailability";
import { TRADES_NEW_PATH, TRADES_PATH } from "../../../src/frame/menu";
import { goneWords, offersTableLabel, offerToYouTitle, squadTableLabel } from "../../../src/trades/words";
import { manager, openApp, panel } from "../../support/src/shell.harness";
import { JAMES, PALMER, quietTrades, screenOffer, screenTeam, THEIR_TEAM } from "../../support/src/trades.harness";

const PALMER_GONE = { ...PALMER, gone: true, flag: LEFT_FLAG };

describe("a man who has left the Premier League", () => {
  it("S12.4: is shown as left in his squad on New offer, in his own row alone", async () => {
    openApp(TRADES_NEW_PATH, manager, {
      trades: { view: { ...quietTrades, teams: [quietTrades.teams[0], screenTeam(THEIR_TEAM, "Team 2", [PALMER_GONE, JAMES])] } },
    });
    const table = await screen.findByRole("table", { name: squadTableLabel("Team 2") });
    const [palmer, james] = within(table).getAllByRole("rowheader");
    expect(palmer.textContent).toContain(goneWords);
    expect(james.textContent).not.toContain(goneWords);
  });

  it("S12.4: is shown as left in an open offer's row and its panel", async () => {
    openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, offers: [screenOffer({ gives: [PALMER_GONE] })] } } });
    const table = await screen.findByRole("table", { name: offersTableLabel });
    expect(within(table).getAllByRole("row")[2].textContent).toContain(goneWords);
    expect((await panel(offerToYouTitle("Team 2"))).textContent).toContain(goneWords);
  });

  it("S12.4: an offer naming nobody who has left says nothing of it", async () => {
    openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, offers: [screenOffer()] } } });
    expect((await panel(offerToYouTitle("Team 2"))).textContent).not.toContain(goneWords);
  });
});

// He wears the red cross beside the words, as an injured man does (spec/12 S12.69), and can still be
// named in a new trade, the cross telling the other manager (spec/08 S08.48).
const CROSS = "path.fill-card-red";
const crossesIn = (element: HTMLElement) => element.querySelectorAll(CROSS).length;

describe("a man who has left the Premier League, in a trade", () => {
  it("S12.69, S08.48: wears the red cross in his squad on New offer, he alone", async () => {
    openApp(TRADES_NEW_PATH, manager, {
      trades: { view: { ...quietTrades, teams: [quietTrades.teams[0], screenTeam(THEIR_TEAM, "Team 2", [PALMER_GONE, JAMES])] } },
    });
    const table = await screen.findByRole("table", { name: squadTableLabel("Team 2") });
    const [palmer, james] = within(table).getAllByRole("rowheader");
    expect(crossesIn(palmer)).toBe(1);
    expect(crossesIn(james)).toBe(0);
  });

  it("S12.69: wears the red cross in an open offer's row and its panel", async () => {
    openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, offers: [screenOffer({ gives: [PALMER_GONE] })] } } });
    const table = await screen.findByRole("table", { name: offersTableLabel });
    expect(crossesIn(within(table).getAllByRole("row")[2])).toBe(1);
    expect(crossesIn(await panel(offerToYouTitle("Team 2")))).toBe(1);
  });

  it("S12.69: an offer naming nobody who has left wears no cross", async () => {
    openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, offers: [screenOffer()] } } });
    expect(crossesIn(await panel(offerToYouTitle("Team 2")))).toBe(0);
  });
});
