// Trades' New offer tab (#4514): the squad limits the ticked players would push either squad past,
// shown under the two squad counts before the offer is sent, which warn only (S08.21, S15.8). The
// rest of the tab is in newOffer.test.tsx; the server's answer in tests/convex/trades/tradeOffers.test.ts.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TRADES_NEW_PATH } from "../../../src/frame/menu";
import {
  sendCounterWords,
  sendOfferWords,
  squadTableLabel,
  tickLabel,
  YOUR_COUNTER_TITLE,
  YOUR_OFFER_TITLE,
} from "../../../src/trades/words";
import { league, manager, openApp } from "../../support/src/shell.harness";
import {
  JAMES,
  MY_TEAM,
  PALMER,
  quietTrades,
  SAKA,
  screenOffer,
  THEIR_TEAM,
  type TradesData,
} from "../../support/src/trades.harness";

// As the server would answer (tradeSquads.ts `ofTicks`) in a league allowing 20 in a squad: whichever
// side would end up with more men than it has goes to 21.
const over = { kind: "overMaximum" as const, players: 21, maximum: 20 };
const tickWarnings: TradesData["tickWarnings"] = (toTeamId, { gives, gets }) => [
  { teamId: MY_TEAM, teamName: "Team 1", warnings: gets.length > gives.length ? [over] : [] },
  { teamId: toTeamId, teamName: "Team 2", warnings: gives.length > gets.length ? [over] : [] },
];
const MINE_OVER = "Your squad after the trade: 21 players. The league allows 20 at most."; // one-home-ok: pins the exact words a manager reads

const tick = async (team: string, name: string) =>
  userEvent.click(
    within(await screen.findByRole("table", { name: squadTableLabel(team) })).getByRole("checkbox", { name: tickLabel(name) }),
  );
const lines = (title = YOUR_OFFER_TITLE) =>
  within(screen.getByRole("region", { name: title }))
    .queryAllByText(/after the trade:/i)
    .map(({ textContent }) => textContent);

describe("a new offer's squad limits (#4514)", () => {
  it("S08.21: warns of his own squad going past the league's limit as the offer's panel does, and still sends (S15.8)", async () => {
    const app = openApp(TRADES_NEW_PATH, manager, { trades: { tickWarnings } });
    await tick("Team 2", PALMER.name);
    expect(lines()).toEqual([MINE_OVER]);
    await userEvent.click(screen.getByRole("button", { name: sendOfferWords }));
    expect(app.trades.offer).toHaveBeenCalledWith(league.leagueId, THEIR_TEAM, { gives: [], gets: [PALMER.playerId], note: null });
  });

  it("S08.21: warns of their squad going past it, naming the team", async () => {
    openApp(TRADES_NEW_PATH, manager, { trades: { tickWarnings } });
    await tick("Team 1", SAKA.name);
    expect(lines()).toEqual(["Team 2 after the trade: 21 players. The league allows 20 at most."]); // one-home-ok: pins the exact words a manager reads
  });

  it("S08.21: shows no line while neither squad breaks a limit, and drops it once the ticks no longer do", async () => {
    openApp(TRADES_NEW_PATH, manager, { trades: { tickWarnings } });
    await screen.findByRole("region", { name: YOUR_OFFER_TITLE });
    expect(lines()).toEqual([]);
    await tick("Team 2", PALMER.name);
    expect(lines()).toHaveLength(1);
    await tick("Team 1", SAKA.name);
    expect(lines()).toEqual([]);
  });

  it("S08.21: warns on a counter too, and the counter still sends", async () => {
    const app = openApp(`${TRADES_NEW_PATH}?counter=offer-1`, manager, {
      trades: { tickWarnings, view: { ...quietTrades, offers: [screenOffer()] } },
    });
    await tick("Team 2", JAMES.name);
    expect(lines(YOUR_COUNTER_TITLE)).toEqual([MINE_OVER]);
    await userEvent.click(screen.getByRole("button", { name: sendCounterWords }));
    expect(app.trades.counter).toHaveBeenCalled();
  });
});
