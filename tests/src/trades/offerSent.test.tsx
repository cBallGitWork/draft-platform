// New offer once sent (#4515): Trades opens on the offer just sent, whatever else is open, and never
// calls it closed while the list catches up, though once the list has held it a link to it gone can
// (#4713); a counter likewise. And the note box, which keeps a note past the limit whole and says so
// by the box rather than cutting it. The rest of New offer is
// in newOffer.test.tsx, a counter's start in counter.test.tsx.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { Id } from "../../../convex/_generated/dataModel";
import { TRADES_NEW_PATH, TRADES_PATH } from "../../../src/frame/menu";
import {
  acceptWords,
  noteLabel,
  NOTE_MOST,
  noteTooLongWords,
  offerClosedWords,
  offersTableLabel,
  offerToYouTitle,
  sendCounterWords,
  sendOfferWords,
  squadTableLabel,
  tickLabel,
  yourOfferToTitle,
} from "../../../src/trades/words";
import { manager, openApp, panel } from "../../support/src/shell.harness";
import {
  JAMES,
  MY_TEAM,
  PALMER,
  quietTrades,
  RICE,
  SAKA,
  screenOffer,
  SENT_OFFER,
  THEIR_TEAM,
  type TradesData,
} from "../../support/src/trades.harness";

const openNewOffer = (trades: TradesData = {}, path = TRADES_NEW_PATH) => openApp(path, manager, { trades });
const tick = async (team: string, name: string) =>
  userEvent.click(
    within(await screen.findByRole("table", { name: squadTableLabel(team) })).getByRole("checkbox", { name: tickLabel(name) }),
  );

const mine = { fromTeamId: MY_TEAM, fromTeamName: "Team 1", toTeamId: THEIR_TEAM, toTeamName: "Team 2" };
const older = screenOffer({ ...mine, offerId: "offer-old" as Id<"tradeOffers">, gives: [RICE], gets: [PALMER] });
const toMe = screenOffer();
const justSent = screenOffer({ ...mine, offerId: SENT_OFFER, gives: [SAKA], gets: [JAMES] });

describe("once sent (#4515)", () => {
  const sendSakaForJames = async () => {
    await tick("Team 1", SAKA.name);
    await tick("Team 2", JAMES.name);
    await userEvent.click(screen.getByRole("button", { name: sendOfferWords }));
  };

  it("opens Trades on the offer just sent, not an older one open (#4515)", async () => {
    const app = openNewOffer({ view: { ...quietTrades, offers: [toMe, older] } });
    app.trades.offer.mockImplementation(async () => {
      app.trades.showView({ ...quietTrades, offers: [toMe, older, justSent] });
      return { offerId: SENT_OFFER };
    });
    await sendSakaForJames();
    expect((await panel(yourOfferToTitle("Team 2"))).textContent).toContain(JAMES.name);
    expect(screen.queryByRole("region", { name: offerToYouTitle("Team 2") })).toBeNull();
    expect(app.search()).toBe(`?offer=${SENT_OFFER}`);
  });

  it("never says the offer just sent has closed while Trades' list catches up (#4515, #4465)", async () => {
    const app = openNewOffer({ view: { ...quietTrades, offers: [older] } });
    await sendSakaForJames();
    await screen.findByRole("table", { name: offersTableLabel });
    expect(screen.queryByText(offerClosedWords)).toBeNull();
    app.trades.showView({ ...quietTrades, offers: [older, justSent] });
    await waitFor(async () => expect((await panel(yourOfferToTitle("Team 2"))).textContent).toContain(JAMES.name));
    expect(screen.queryByText(offerClosedWords)).toBeNull();
  });

  it("S16.2: once Trades' list has held the offer sent here, a link to it after it has gone says closed and opens no other (#4713, #4465)", async () => {
    const saka = screenOffer({ ...mine, offerId: "offer-saka" as Id<"tradeOffers">, gives: [SAKA], gets: [JAMES] });
    const app = openNewOffer({ view: { ...quietTrades, offers: [toMe] } });
    app.trades.offer.mockImplementation(async () => {
      app.trades.showView({ ...quietTrades, offers: [toMe, saka] });
      return { offerId: saka.offerId };
    });
    await sendSakaForJames();
    await waitFor(() => expect(app.search()).toBe(`?offer=${saka.offerId}`));
    expect((await panel(yourOfferToTitle("Team 2"))).textContent).toContain(JAMES.name);
    app.go(TRADES_NEW_PATH);
    await screen.findByRole("button", { name: sendOfferWords });
    app.trades.showView({ ...quietTrades, offers: [toMe] });
    app.go(`${TRADES_PATH}?offer=${saka.offerId}`);
    expect(await screen.findByText(offerClosedWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: acceptWords })).toBeNull();
  });

  it("opens Trades on the counter just sent, not another offer open (#4515)", async () => {
    const app = openNewOffer({ view: { ...quietTrades, offers: [older, toMe] } }, `${TRADES_NEW_PATH}?counter=offer-1`);
    app.trades.counter.mockImplementation(async () => {
      app.trades.showView({ ...quietTrades, offers: [older, justSent] });
      return { offerId: SENT_OFFER };
    });
    await tick("Team 2", JAMES.name);
    await tick("Team 2", PALMER.name);
    await userEvent.click(screen.getByRole("button", { name: sendCounterWords }));
    await waitFor(async () => expect((await panel(yourOfferToTitle("Team 2"))).textContent).toContain(JAMES.name));
    expect(screen.queryByText(offerClosedWords)).toBeNull();
    expect(app.search()).toBe(`?offer=${SENT_OFFER}`);
  });
});

describe("its note (#4515)", () => {
  const long = `${"Barnes for Ramsey is fair on form and he would start every week for you. ".repeat(2)}Cheers.`;

  it("keeps a pasted note past the limit whole, says so by the box, and won't send it (#4515)", async () => {
    const app = openNewOffer();
    await tick("Team 2", PALMER.name);
    const box = screen.getByRole<HTMLInputElement>("textbox", { name: noteLabel });
    expect(screen.queryByText(noteTooLongWords)).toBeNull();
    await userEvent.click(box);
    await userEvent.paste(long);
    expect(long.length).toBeGreaterThan(NOTE_MOST);
    expect(box.value).toBe(long);
    expect(screen.getByText(noteTooLongWords)).toBeTruthy();
    const send = screen.getByRole<HTMLButtonElement>("button", { name: sendOfferWords });
    expect(send.disabled).toBe(true);
    await userEvent.click(send);
    expect(app.trades.offer).not.toHaveBeenCalled();
    await userEvent.clear(box);
    await userEvent.type(box, "Fancy it?");
    expect(screen.queryByText(noteTooLongWords)).toBeNull();
    expect(send.disabled).toBe(false);
  });

  it("measures the note trimmed, as the server does (#4515)", async () => {
    openNewOffer();
    await tick("Team 2", PALMER.name);
    await userEvent.click(screen.getByRole("textbox", { name: noteLabel }));
    await userEvent.paste(`  ${"x".repeat(NOTE_MOST)}  `);
    expect(screen.queryByText(noteTooLongWords)).toBeNull();
  });
});
