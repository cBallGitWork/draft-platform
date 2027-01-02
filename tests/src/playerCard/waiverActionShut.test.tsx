// The player card's lines in place of Sign, Bid or Drop (spec/08): before the league's draft is over
// (S08.1), for one nobody drafted still to go on waivers (S08.38), and in the waiver lock (S08.14).
// Its buttons are tested in waiverAction.test.tsx; the server's rules in tests/convex/waivers/.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import type { CardAction } from "../../../src/playerCard/seam";
import {
  bidInWords,
  bidsLockedWords,
  claimWords,
  confirmDropWords,
  dropLockedWords,
  dropWords,
  notDraftedWords,
  pickUpWords,
  signLockedWords,
  undraftedHeldWords,
  whoGoesLabel,
  withdrawWords,
} from "../../../src/playerCard/words";
import { A_CLAIM_ID } from "../../support/src/playerCard.harness";
import { FIRST_RUN, openCard, REVERSE, RICE, SAKA, SQUAD, withAction } from "../../support/src/playerCardScreen.harness";
import { league } from "../../support/src/shell.harness";

it.each([
  ["a free agent", RICE],
  ["his own man", SAKA],
])("S08.1: before the league's draft is over, %s says free agency waits for it, with no Sign, Bid or Drop", async (_, player) => {
  openCard(player, withAction(player.playerId, { kind: "notDrafted" }));
  expect((await screen.findByText(notDraftedWords)).textContent).toBe("Signings, bids and drops open once the draft is over."); // one-home-ok: pins the whole line a manager reads
  for (const name of [pickUpWords, claimWords, dropWords]) expect(screen.queryByRole("button", { name })).toBeNull();
  expect(screen.queryByText(signLockedWords)).toBeNull();
  expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
});

it("S08.38: a player nobody drafted, still waiting to go on waivers, says bids aren't open yet, with no button to sign or bid", async () => {
  openCard(RICE, withAction(RICE.playerId, { kind: "held" }));
  expect(await screen.findByText(undraftedHeldWords(RICE.name))).toBeTruthy();
  for (const name of [pickUpWords, claimWords]) expect(screen.queryByRole("button", { name })).toBeNull();
  expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
});

describe("S08.14: from the deadline until the gameweek's last match is over (#4511)", () => {
  const BID: Extract<CardAction, { kind: "claim" }> = { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE, shut: true };

  it("a player up for bids says bids are closed, with no Bid and nobody to name", async () => {
    openCard(RICE, withAction(RICE.playerId, BID));
    expect((await screen.findByText(bidsLockedWords)).textContent).toBe("Bids are closed from the deadline until the gameweek's last match is over."); // one-home-ok: pins the whole line a manager reads
    expect(screen.queryByRole("button", { name: claimWords })).toBeNull();
    expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
    expect(screen.queryByText(/bids first/)).toBeNull();
  });

  it("a free agent says signing opens when bids next settle, with no Sign and nobody to name", async () => {
    openCard(RICE, withAction(RICE.playerId, { kind: "pickUp", squad: SQUAD, full: true, shut: true }));
    expect((await screen.findByText(signLockedWords)).textContent).toBe("Free agents can't be signed from the deadline until bids next settle."); // one-home-ok: pins the whole line a manager reads
    expect(screen.queryByRole("button", { name: pickUpWords })).toBeNull();
    expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
  });

  it("his own man says he can't be dropped, with no Drop to ask", async () => {
    openCard(SAKA, withAction(SAKA.playerId, { kind: "drop", goes: "waivers", shut: true }));
    expect(await screen.findByText(dropLockedWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: dropWords })).toBeNull();
    expect(screen.queryByText(confirmDropWords(SAKA.name))).toBeNull();
  });

  it("a bid already in still shows, and Withdraw takes it back", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, { ...BID, bids: [{ claimId: A_CLAIM_ID, dropName: null }] }));
    expect(await screen.findByText(bidInWords(FIRST_RUN))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: withdrawWords }));
    expect(app.playerCard.waiverChanges.withdraw).toHaveBeenCalledWith(league.leagueId, A_CLAIM_ID);
  });

  it("Bid and Drop come back by themselves once the last match is over", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, BID));
    await screen.findByText(bidsLockedWords);
    app.playerCard.showActions(new Map([[RICE.playerId, { ...BID, shut: false }]]));
    expect(await screen.findByRole("button", { name: claimWords })).toBeTruthy();
    expect(screen.queryByText(bidsLockedWords)).toBeNull();

    app.playerCard.showActions(new Map([[RICE.playerId, { kind: "drop", goes: "waivers", shut: true }]]));
    await screen.findByText(dropLockedWords);
    app.playerCard.showActions(new Map([[RICE.playerId, { kind: "drop", goes: "waivers", shut: false }]]));
    expect(await screen.findByRole("button", { name: dropWords })).toBeTruthy();
  });
});
