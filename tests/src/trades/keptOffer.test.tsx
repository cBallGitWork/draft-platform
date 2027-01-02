// A half-made offer on Trades' New offer tab is kept while the manager looks at another page
// (#4178): its ticks, team and note come back as they were, till Clear or Send empties it.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TRADES_NEW_PATH, TRADES_PATH } from "../../../src/frame/menu";
import { menuWords } from "../../../src/shared/words";
import {
  clearWords,
  counterWords,
  noteLabel,
  OFFERS_TITLE,
  partnerLabel,
  sendOfferWords,
  squadTableLabel,
  tickLabel,
  YOUR_OFFER_TITLE,
} from "../../../src/trades/words";
import { manager, openApp } from "../../support/src/shell.harness";
import { PALMER, quietTrades, RICE, SAKA, screenOffer, screenTeam, THEIR_TEAM } from "../../support/src/trades.harness";

const tickOf = async (team: string, name: string) =>
  within(await screen.findByRole("table", { name: squadTableLabel(team) })).getByRole<HTMLInputElement>(
    "checkbox",
    { name: tickLabel(name) },
  );
const noteBox = () => screen.getByRole<HTMLTextAreaElement>("textbox", { name: noteLabel });
const leave = async () => {
  await userEvent.click(await screen.findByRole("link", { name: menuWords.offers }));
  await screen.findByRole("region", { name: OFFERS_TITLE });
};
const leaveAndReturn = async () => {
  await leave();
  await userEvent.click(screen.getByRole("link", { name: menuWords.newOffer }));
};

describe("a half-made offer", () => {
  it("keeps its ticks, team and note while the manager looks at Offers, till Clear or Send empties it (S08.21: the offer it holds; kept as #4178 asks)", async () => {
    const app = openApp(TRADES_NEW_PATH, manager, { trades: {} });
    await userEvent.click(await tickOf("Team 1", SAKA.name));
    await userEvent.click(await tickOf("Team 2", PALMER.name));
    await userEvent.type(noteBox(), "Fancy it?");

    await leaveAndReturn();
    expect((await tickOf("Team 1", SAKA.name)).checked).toBe(true);
    expect((await tickOf("Team 2", PALMER.name)).checked).toBe(true);
    expect(noteBox().value).toBe("Fancy it?");
    expect(screen.getByRole("region", { name: YOUR_OFFER_TITLE }).textContent).toContain(PALMER.name);

    await userEvent.click(screen.getByRole("button", { name: clearWords }));
    await leaveAndReturn();
    expect((await tickOf("Team 1", SAKA.name)).checked).toBe(false);
    expect(noteBox().value).toBe("");

    await userEvent.click(await tickOf("Team 1", SAKA.name));
    await userEvent.type(noteBox(), "Go on");
    await userEvent.click(screen.getByRole("button", { name: sendOfferWords }));
    expect(app.trades.offer).toHaveBeenCalledTimes(1);
    await userEvent.click(await screen.findByRole("link", { name: menuWords.newOffer }));
    expect((await tickOf("Team 1", SAKA.name)).checked).toBe(false);
    expect(noteBox().value).toBe("");
  });

  it("keeps the team chosen with nobody ticked while the manager looks elsewhere (S08.21: the offer it holds; the team comes back as #4178 asks, #4405)", async () => {
    const third = screenTeam("team-3" as never, "Team 3", [RICE]);
    openApp(TRADES_NEW_PATH, manager, { trades: { view: { ...quietTrades, teams: [...quietTrades.teams, third] } } });
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: partnerLabel }), "Team 3");

    await leaveAndReturn();
    expect(await screen.findByRole("table", { name: squadTableLabel("Team 3") })).toBeTruthy();
  });

  it("from a player card's trade link: cleared, it starts with him asked for again; half-made, it comes back (S08.21; Craig, 9 Nov 2026, #4302)", async () => {
    const asked = `${TRADES_NEW_PATH}?team=${THEIR_TEAM}&player=${PALMER.playerId}`;
    const app = openApp(asked, manager, { trades: {} });
    expect((await tickOf("Team 2", PALMER.name)).checked).toBe(true);

    await userEvent.click(screen.getByRole("button", { name: clearWords }));
    await leave();
    app.go(asked);
    expect((await tickOf("Team 2", PALMER.name)).checked).toBe(true);

    await userEvent.click(await tickOf("Team 1", SAKA.name));
    await leave();
    app.go(asked);
    expect((await tickOf("Team 1", SAKA.name)).checked).toBe(true);
    expect((await tickOf("Team 2", PALMER.name)).checked).toBe(true);
  });

  it("from Counter: cleared, it starts filled with the offer again (S08.21; docs/design/approved/trades, Counter, #4302)", async () => {
    openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, offers: [screenOffer()] } } });
    const counter = async () => {
      await userEvent.click(await screen.findByRole("link", { name: counterWords }));
      expect((await tickOf("Team 1", SAKA.name)).checked).toBe(true);
      expect((await tickOf("Team 2", PALMER.name)).checked).toBe(true);
    };
    await counter();
    await userEvent.click(screen.getByRole("button", { name: clearWords }));
    await leave();
    await counter();
  });
});
