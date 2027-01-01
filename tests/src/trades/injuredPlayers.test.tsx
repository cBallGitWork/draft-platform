// A man who is injured wears his cross on Trades as on every other screen (spec/05 S05.58, spec/08
// S08.55; the fourth playtest, #5091): in both squads on New offer, in an offer's row, in the
// opened offer and among the finished trades.

import { screen, within } from "@testing-library/react";
import { describe, expect, it } from "vitest";
import { TRADES_NEW_PATH, TRADES_PATH } from "../../../src/frame/menu";
import { chipWords } from "../../../src/shared/words";
import { finishedTableLabel, offersTableLabel, offerToYouTitle, squadTableLabel } from "../../../src/trades/words";
import { manager, openApp, panel } from "../../support/src/shell.harness";
import { finishedTrade, JAMES, MY_TEAM, PALMER, quietTrades, RICE, SAKA, screenOffer, screenTeam, THEIR_TEAM, type TradesData } from "../../support/src/trades.harness";

const INJURY = { availability: "out", availabilityReason: "Hamstring Injury", sidelineKind: "injury" } as const;
const DOUBT = { availability: "doubtful", availabilityReason: "Knock", sidelineKind: null } as const;
const JAMES_OUT = { ...JAMES, flag: INJURY };
const PALMER_OUT = { ...PALMER, flag: INJURY };
const SAKA_DOUBT = { ...SAKA, flag: DOUBT };
const view = {
  ...quietTrades,
  teams: [screenTeam(MY_TEAM, "Team 1", [SAKA_DOUBT, RICE]), screenTeam(THEIR_TEAM, "Team 2", [PALMER, JAMES_OUT])],
  offers: [screenOffer({ gives: [PALMER_OUT], gets: [SAKA_DOUBT] })],
};
const open = (path: string, trades: TradesData = { view }) => openApp(path, manager, { trades });
/** The marks in `element`, by what each says on hover. */
const marksIn = (element: HTMLElement) => within(element).queryAllByRole("img").flatMap((mark) => mark.title || []);
const [CROSS, DOUBTFUL] = [chipWords(INJURY)!, chipWords(DOUBT)!];

describe("S08.55 a man who is out or a doubt, on Trades", () => {
  it("S08.55 S05.58: wears his mark in either squad on New offer, and a fit man none", async () => {
    open(TRADES_NEW_PATH);
    const [saka, rice] = within(await screen.findByRole("table", { name: squadTableLabel("Team 1") })).getAllByRole("rowheader");
    expect(marksIn(saka)).toContain(DOUBTFUL);
    expect(marksIn(rice)).not.toContain(CROSS);
    const [palmer, james] = within(screen.getByRole("table", { name: squadTableLabel("Team 2") })).getAllByRole("rowheader");
    expect(marksIn(james)).toContain(CROSS);
    expect(marksIn(palmer)).not.toContain(CROSS);
  });

  it("S08.55: wears it in an offer's row and in the opened offer, on both sides", async () => {
    open(TRADES_PATH);
    const table = await screen.findByRole("table", { name: offersTableLabel });
    for (const place of [table, await panel(offerToYouTitle("Team 2"))]) expect(marksIn(place)).toEqual(expect.arrayContaining([CROSS, DOUBTFUL]));
  });

  it("S08.55: wears it among the finished trades", async () => {
    open(TRADES_PATH, { finished: { rows: [finishedTrade({ gives: [PALMER_OUT] })], more: false } });
    expect(marksIn(await screen.findByRole("table", { name: finishedTableLabel }))).toContain(CROSS);
  });
});
