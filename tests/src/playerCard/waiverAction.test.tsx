// The player card's claim or drop (#1200; spec/12, the player card's actions; spec/08): Drop for a
// player in the manager's own squad, asked once more; Claim for one on waivers, with the run that can
// first take him; Pick up for a free agent; both naming who goes, or nobody. The server's own rules
// and refusals are tested in tests/convex/waivers/; the lines that stand in for a button, in
// waiverActionShut.test.tsx.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { pickUpRefusals } from "../../../convex/waivers/freeAgents";
import { dropRefusals } from "../../../convex/waivers/waivers";
import type { CardAction } from "../../../src/playerCard/seam";
import {
  bidInWords,
  bidOrderWords,
  bidsClosedWords,
  cancelSignWords,
  claimWords,
  confirmDropWords,
  confirmSignWords,
  chooseDropWords,
  dropGoesWords,
  dropNobodyWords,
  dropWords,
  keepWords,
  pickUpWords,
  promisedDropWords,
  signedHimWords,
  whoGoesLabel,
  withdrawOneWords,
  withdrawWords,
} from "../../../src/playerCard/words";
import { A_CLAIM_ID } from "../../support/src/playerCard.harness";
import { FIRST_RUN, HELD, openCard, REVERSE, RICE, SAKA, SQUAD, withAction } from "../../support/src/playerCardScreen.harness";
import { league, manager } from "../../support/src/shell.harness";

describe("a player in the manager's squad", () => {
  it("drops him once asked again, and keeps him on Keep him", async () => {
    const app = openCard(SAKA, withAction(SAKA.playerId, { kind: "drop", goes: "waivers" }));
    await userEvent.click(await screen.findByRole("button", { name: dropWords }));
    expect(screen.getByText(confirmDropWords(SAKA.name))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: keepWords }));
    expect(screen.queryByText(confirmDropWords(SAKA.name))).toBeNull();
    expect(app.playerCard.waiverChanges.drop).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    expect(app.playerCard.waiverChanges.drop).toHaveBeenCalledWith(league.leagueId, SAKA.playerId);
  });

  it.each([
    ["waivers", dropGoesWords.waivers],
    ["freeAgent", dropGoesWords.freeAgent],
    ["gone", null],
  ] as const)("S08.45 says once asked where a drop sends him: %s (#4516)", async (goes, line) => {
    openCard(SAKA, withAction(SAKA.playerId, { kind: "drop", goes }));
    await screen.findByRole("button", { name: dropWords });
    expect(screen.queryByText(dropGoesWords.waivers)).toBeNull(); // nothing changes before Drop is pressed
    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    for (const words of Object.values(dropGoesWords)) expect(screen.queryByText(words) !== null).toBe(words === line);
  });

  it("asks again on Drop when he is back in the squad after going (#1437)", async () => {
    const actions = new Map<number, CardAction>([[RICE.playerId, { kind: "drop", goes: "waivers" }]]);
    openCard(RICE, { ...HELD, actions });
    await userEvent.click(await screen.findByRole("button", { name: dropWords }));
    // The card redraws as each change lands, the server's answer moved on by then.
    actions.set(RICE.playerId, { kind: "pickUp", squad: [], full: false });
    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    actions.set(RICE.playerId, { kind: "drop", goes: "waivers" });
    await userEvent.click(await screen.findByRole("button", { name: pickUpWords }));
    await screen.findByRole("button", { name: dropWords });
    expect(screen.queryByText(confirmDropWords(RICE.name))).toBeNull();
  });

  it("says the server's refusal, as in the lock", async () => {
    openCard(SAKA, withAction(SAKA.playerId, { kind: "drop", goes: "waivers" }, dropRefusals.locked));
    await userEvent.click(await screen.findByRole("button", { name: dropWords }));
    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    expect(await screen.findByText(dropRefusals.locked)).toBeTruthy();
  });
});

describe("S08.39: a player whose bids have closed, his run still to be made", () => {
  const CLOSED: CardAction = { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE, closed: true };

  it("says bids have closed, with no bid to make and nothing on who bids first", async () => {
    openCard(RICE, withAction(RICE.playerId, CLOSED));
    expect((await screen.findByText(bidsClosedWords(RICE.name))).textContent).toBe("Bids on Declan Rice have closed. If nobody gets him, he's a free agent once bids settle."); // one-home-ok: pins the whole line a manager reads
    expect(screen.queryByRole("button", { name: claimWords })).toBeNull();
    expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
    expect(screen.queryByText(/bids first/)).toBeNull();
  });

  it("keeps a bid just put in his to withdraw, saying bids have closed only once he has", async () => {
    const actions = new Map<number, CardAction>([[RICE.playerId, { ...CLOSED, closed: false }]]);
    const app = openCard(RICE, { ...HELD, actions });
    const bid = await screen.findByRole("button", { name: claimWords });
    // The card redraws as the bid lands, its minute over by then.
    actions.set(RICE.playerId, CLOSED);
    await userEvent.click(bid);
    const withdraw = await screen.findByRole("button", { name: withdrawWords });
    expect(screen.queryByRole("button", { name: claimWords })).toBeNull();
    expect(screen.queryByText(bidsClosedWords(RICE.name))).toBeNull();
    await userEvent.click(withdraw);
    expect(app.playerCard.waiverChanges.withdraw).toHaveBeenCalledWith(league.leagueId, A_CLAIM_ID);
    expect(await screen.findByText(bidsClosedWords(RICE.name))).toBeTruthy();
  });
});

describe("a player on waivers", () => {
  it("says the run that can first take him, and claims him naming who goes", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE }));
    expect(await screen.findByText(bidOrderWords(FIRST_RUN, "reverseStandings", false))).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText(whoGoesLabel), "Wissa");
    await userEvent.click(screen.getByRole("button", { name: claimWords }));

    expect(app.playerCard.waiverChanges.claim).toHaveBeenCalledWith(league.leagueId, RICE.playerId, 2002);
    expect(await screen.findByText(bidInWords(FIRST_RUN))).toBeTruthy();
  });

  it("S08.57: warns once who goes is in a trade under review, and still takes the bid", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE, promised: [2002] }));
    const whoGoes = await screen.findByLabelText(whoGoesLabel);
    expect(screen.queryByText(promisedDropWords("Wissa"))).toBeNull();

    await userEvent.selectOptions(whoGoes, "Wissa");
    expect(screen.getByText(promisedDropWords("Wissa"))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: claimWords }));
    expect(app.playerCard.waiverChanges.claim).toHaveBeenCalledWith(league.leagueId, RICE.playerId, 2002);
  });

  it("claims him naming nobody, with no squad to name from", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, { kind: "claim", firstRun: null, squad: [], full: false, ...REVERSE }));
    expect(await screen.findByText(bidOrderWords(null, "reverseStandings", false))).toBeTruthy();
    expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: claimWords }));
    expect(app.playerCard.waiverChanges.claim).toHaveBeenCalledWith(league.leagueId, RICE.playerId, null);
  });

  it("whose first run may fall in a gameweek's lock says it comes after that gameweek's last match (#1467)", async () => {
    openCard(RICE, withAction(RICE.playerId, { kind: "claim", firstRun: { at: FIRST_RUN.at, skippedIf: 12 }, squad: [], full: false, ...REVERSE }));
    expect(await screen.findByText("Bids settle after GW12's last match. Bottom of the table bids first.")).toBeTruthy(); // one-home-ok: pins the whole line a manager reads
  });
});

describe("S08.32: beside the bid, when bids settle and who bids first (#2648)", () => {
  it("under reverse table order, the bottom of the table bids first", async () => {
    openCard(RICE, withAction(RICE.playerId, { kind: "claim", firstRun: FIRST_RUN, squad: [], full: false, ...REVERSE }));
    expect(await screen.findByText(/^Bids settle .+\. Bottom of the table bids first\.$/)).toBeTruthy();
  });

  it("under rotating, the last team to win a bid goes to the back", async () => {
    openCard(RICE, withAction(RICE.playerId, { kind: "claim", firstRun: FIRST_RUN, squad: [], full: false, closed: false, order: "rotating", wonBid: true, bids: [], promised: [] }));
    expect(await screen.findByText(/^Bids settle .+\. Bid order rotates: a successful bid sends a team to the back\.$/)).toBeTruthy();
  });

  it("a team that has won one this gameweek under reverse table order is told it goes to the back", async () => {
    openCard(RICE, withAction(RICE.playerId, { kind: "claim", firstRun: FIRST_RUN, squad: [], full: false, closed: false, order: "reverseStandings", wonBid: true, bids: [], promised: [] }));
    expect(await screen.findByText(/^Bids settle .+\. Bottom of the table bids first\. A successful bid sends a team to the back until the gameweek ends\.$/)).toBeTruthy();
  });

  it("once the bid is in, says when he'll hear, in Mail, and Withdraw takes it back", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, { kind: "claim", firstRun: FIRST_RUN, squad: [], full: false, ...REVERSE }));
    await userEvent.click(await screen.findByRole("button", { name: claimWords }));
    expect(await screen.findByText(/^Bid in\. You'll hear after .+, in Mail\.$/)).toBeTruthy();

    await userEvent.click(screen.getByRole("button", { name: withdrawWords }));
    expect(app.playerCard.waiverChanges.withdraw).toHaveBeenCalledWith(league.leagueId, A_CLAIM_ID);
    expect(screen.queryByText(bidInWords(FIRST_RUN))).toBeNull();
    expect(screen.queryByRole("button", { name: withdrawWords })).toBeNull();
  });
});

describe("S08.32: a bid he has in already", () => {
  const BID_IN: Extract<CardAction, { kind: "claim" }> = { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE, bids: [{ claimId: A_CLAIM_ID, dropName: "Wissa" }] };

  it("still says so when he comes back to the card, with Withdraw", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, BID_IN));
    expect(await screen.findByText(bidInWords(FIRST_RUN))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: withdrawWords }));
    expect(app.playerCard.waiverChanges.withdraw).toHaveBeenCalledWith(league.leagueId, A_CLAIM_ID);
    expect(screen.queryByText(bidInWords(FIRST_RUN))).toBeNull();
  });

  it("says so once bids have closed, never only that they have", async () => {
    openCard(RICE, withAction(RICE.playerId, { ...BID_IN, closed: true }));
    expect(await screen.findByText(bidInWords(FIRST_RUN))).toBeTruthy();
    expect(screen.queryByText(bidsClosedWords(RICE.name))).toBeNull();
  });

  it("two bids, each dropping someone else, each have a Withdraw naming who it drops", async () => {
    const second = "claim-2" as typeof A_CLAIM_ID;
    const app = openCard(RICE, withAction(RICE.playerId, { ...BID_IN, bids: [...BID_IN.bids, { claimId: second, dropName: null }] }));
    expect(await screen.findByText(bidInWords(FIRST_RUN, 2))).toBeTruthy();
    expect(bidInWords(null, 2)).toBe("2 bids in. You'll hear in Mail."); // one-home-ok: pins the whole line a manager reads
    expect(screen.getByRole("button", { name: withdrawOneWords("Wissa") })).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: withdrawOneWords(null) }));
    expect(app.playerCard.waiverChanges.withdraw).toHaveBeenCalledWith(league.leagueId, second);
  });
});

describe("S08.19: a full squad names who goes", () => {
  it.each(["claim", "pickUp"] as const)("a %s can't be pressed until he chooses, and nobody is no choice", async (kind) => {
    const full = { squad: SQUAD, full: true };
    const app = openCard(RICE, withAction(RICE.playerId, kind === "claim" ? { kind, firstRun: FIRST_RUN, ...full, ...REVERSE } : { kind, ...full }));
    const button = await screen.findByRole<HTMLButtonElement>("button", { name: kind === "claim" ? claimWords : pickUpWords });
    const whoGoes = screen.getByLabelText<HTMLSelectElement>(whoGoesLabel);
    expect(button.disabled).toBe(true);
    expect(whoGoes.options[0]).toMatchObject({ text: chooseDropWords, disabled: true });
    expect(screen.queryByRole("option", { name: dropNobodyWords })).toBeNull();

    await userEvent.selectOptions(whoGoes, "Wissa");
    await userEvent.click(button);
    if (kind === "pickUp") await userEvent.click(screen.getByRole("button", { name: pickUpWords })); // asked first (S08.59)
    expect(app.playerCard.waiverChanges[kind]).toHaveBeenCalledExactlyOnceWith(league.leagueId, RICE.playerId, SQUAD.find(({ playerName }) => playerName === "Wissa")!.playerId);
  });
});

describe("a free agent", () => {
  const FREE: CardAction = { kind: "pickUp", squad: SQUAD, full: false };
  /** The card opened on him as a free agent, and who goes named. */
  async function openNaming(dropName: string, refusal: string | null = null) {
    const app = openCard(RICE, withAction(RICE.playerId, FREE, refusal));
    await userEvent.selectOptions(await screen.findByLabelText(whoGoesLabel), dropName);
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    return app;
  }

  it("is picked up, nobody going unless named", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, FREE));
    await userEvent.click(await screen.findByRole("button", { name: pickUpWords }));
    expect(app.playerCard.waiverChanges.pickUp).toHaveBeenCalledExactlyOnceWith(league.leagueId, RICE.playerId, null);
  });

  it("S08.59: asks before a signing that drops a man, and Cancel signs nobody", async () => {
    const app = await openNaming("Mbeumo");
    expect(screen.getByText("Sign Declan Rice, drop Mbeumo?")).toBeTruthy(); // one-home-ok: pins the whole line a manager reads
    expect(app.playerCard.waiverChanges.pickUp).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: cancelSignWords }));
    expect(screen.queryByText(confirmSignWords(RICE.name, "Mbeumo"))).toBeNull();
    expect(app.playerCard.waiverChanges.pickUp).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(app.playerCard.waiverChanges.pickUp).toHaveBeenCalledExactlyOnceWith(league.leagueId, RICE.playerId, 2001);
  });

  it("S08.59: asks no more once the man it names has left the squad", async () => {
    const app = await openNaming("Wissa");
    app.playerCard.showActions(new Map([[RICE.playerId, { ...FREE, squad: SQUAD.filter(({ playerName }) => playerName !== "Wissa") }]]));
    expect(screen.queryByText(confirmSignWords(RICE.name, "Wissa"))).toBeNull();
    expect(screen.getByLabelText<HTMLSelectElement>(whoGoesLabel).selectedOptions[0]?.text).toBe(dropNobodyWords);
  });

  it("S08.60: says he is yours and who went, in a live region that was there before, as his card turns to Drop", async () => {
    await openNaming("Mbeumo");
    const empty = screen.getAllByRole("status").filter((region) => region.textContent === "");
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(await screen.findByRole("button", { name: dropWords })).toBeTruthy();
    const line = screen.getByText("Declan Rice is yours. You dropped Mbeumo."); // one-home-ok: pins the whole line a manager reads
    expect(empty).toContain(line);

    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    expect(screen.queryByText(signedHimWords(RICE.name, "Mbeumo"))).toBeNull(); // not while asking to drop him
  });

  it("S08.60: with nobody going, says only that he is yours, and not once he has gone again", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, FREE));
    await userEvent.click(await screen.findByRole("button", { name: pickUpWords }));
    expect(await screen.findByText("Declan Rice is yours.")).toBeTruthy(); // one-home-ok: pins the whole line a manager reads
    app.playerCard.showActions(new Map([[RICE.playerId, FREE]]));
    expect(screen.queryByText(signedHimWords(RICE.name, null))).toBeNull();
  });

  it("S08.60: a refused signing says why, and never that he is yours, even once another team has him", async () => {
    const refusal = pickUpRefusals.notFreeAgent(RICE.name);
    const app = await openNaming("Mbeumo", refusal);
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(await screen.findByText(refusal)).toBeTruthy();
    app.playerCard.showActions(new Map([[RICE.playerId, { kind: "none" }]]));
    expect(screen.getByText(refusal)).toBeTruthy();
    expect(screen.queryByText(signedHimWords(RICE.name, "Mbeumo"))).toBeNull();
  });

  it("S08.59: a bid that names a man to go is never asked about", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE }));
    await userEvent.selectOptions(await screen.findByLabelText(whoGoesLabel), "Wissa");
    await userEvent.click(screen.getByRole("button", { name: claimWords }));
    expect(app.playerCard.waiverChanges.claim).toHaveBeenCalledOnce();
  });

  it("drops a choice made for a claim once he leaves waivers", async () => {
    const actions = new Map<number, CardAction>([[RICE.playerId, { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE }]]);
    const app = openCard(RICE, { ...HELD, actions });
    await userEvent.selectOptions(await screen.findByLabelText(whoGoesLabel), "Wissa");

    actions.set(RICE.playerId, { kind: "pickUp", squad: SQUAD, full: false });
    app.becomes({ ...manager });
    await userEvent.click(await screen.findByRole("button", { name: pickUpWords }));
    expect(app.playerCard.waiverChanges.pickUp).toHaveBeenCalledWith(league.leagueId, RICE.playerId, null);
  });

  it("names nobody to go once the one chosen has left the squad, as the box then shows", async () => {
    const app = openCard(RICE, withAction(RICE.playerId, { kind: "pickUp", squad: SQUAD, full: false }));
    await userEvent.selectOptions(await screen.findByLabelText(whoGoesLabel), "Wissa");

    app.playerCard.showActions(new Map([[RICE.playerId, { kind: "pickUp", squad: SQUAD.filter(({ playerName }) => playerName !== "Wissa"), full: false }]]));
    expect(screen.getByLabelText<HTMLSelectElement>(whoGoesLabel).selectedOptions[0]?.text).toBe(dropNobodyWords);
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(app.playerCard.waiverChanges.pickUp).toHaveBeenCalledExactlyOnceWith(league.leagueId, RICE.playerId, null);
  });
});

it("another team's player has no claim, drop or pickup", async () => {
  openCard(SAKA, withAction(SAKA.playerId, { kind: "none" }));
  await screen.findByRole("heading", { level: 1, name: SAKA.name });
  for (const name of [dropWords, claimWords, pickUpWords]) expect(screen.queryByRole("button", { name })).toBeNull();
});
