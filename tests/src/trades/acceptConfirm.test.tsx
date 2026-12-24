// Accepting a trade offer on Trades asks first, naming who comes in and who goes, as Reject asks
// (`S08.42`; #3796).

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TRADES_PATH } from "../../../src/frame/menu";
import {
  acceptNoWords,
  acceptQuestion,
  acceptWords,
  acceptYesWords,
} from "../../../src/trades/words";
import { league, manager, openApp } from "../../support/src/shell.harness";
import {
  MY_TEAM,
  quietTrades,
  screenOffer,
  THEIR_TEAM,
} from "../../support/src/trades.harness";

const openWith = (offer: ReturnType<typeof screenOffer>) =>
  openApp(TRADES_PATH, manager, { trades: { view: { ...quietTrades, offers: [offer] } } });

describe("accepting an offer", () => {
  it("goes through only once the confirm naming who comes in and who goes says so (S08.42)", async () => {
    const app = openWith(screenOffer());
    await userEvent.click(await screen.findByRole("button", { name: acceptWords }));
    const question = acceptQuestion("Team 2", ["Palmer"], ["Saka"]);
    expect(question).toBe("Accept Team 2's offer? You get Palmer, you give Saka."); // one-home-ok: pins the question word for word
    expect(screen.getByText(question)).toBeTruthy();
    expect(app.trades.accept).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: acceptNoWords }));
    expect(screen.queryByText(question)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: acceptWords }));
    await userEvent.click(screen.getByRole("button", { name: acceptYesWords }));
    expect(app.trades.accept).toHaveBeenCalledWith(league.leagueId, "offer-1");
  });

  it("names a pick offer's picks, and every man on a side (S08.42)", async () => {
    openWith(
      screenOffer({
        gives: [],
        gets: [],
        picks: { gives: "Team 2's round 2 pick", gets: "Team 1's round 3 pick" },
        pickTerms: { gives: { round: 2, teamId: THEIR_TEAM }, gets: { round: 3, teamId: MY_TEAM } },
      }),
    );
    await userEvent.click(await screen.findByRole("button", { name: acceptWords }));
    expect(screen.getByText(acceptQuestion("Team 2", ["Team 2's round 2 pick"], ["Team 1's round 3 pick"]))).toBeTruthy();
    expect(acceptQuestion("Team 2", ["Palmer", "James", "Rice"], [])).toBe(
      "Accept Team 2's offer? You get Palmer, James and Rice, you give nobody.", // one-home-ok: pins the list word for word
    );
  });
});
