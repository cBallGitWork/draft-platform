// The player card's claim or drop (#1200; spec/12, the player card's actions; spec/08): Drop for a
// player in the manager's own squad, asked once more; Claim for one on waivers, with the run that can
// first take him; Pick up for a free agent; both naming who goes, or nobody. The server's own rules
// and refusals are tested in tests/convex/waivers/.

import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { dropRefusals } from "../../../convex/waivers/waivers";
import type { CardAction } from "../../../src/playerCard/seam";
import {
  bidInWords,
  bidOrderWords,
  bidsClosedWords,
  bidsLockedWords,
  claimWords,
  confirmDropWords,
  chooseDropWords,
  dropGoesWords,
  dropLockedWords,
  dropNobodyWords,
  dropWords,
  keepWords,
  pickUpWords,
  signLockedWords,
  undraftedHeldWords,
  whoGoesLabel,
  withdrawOneWords,
  withdrawWords,
} from "../../../src/playerCard/words";
import { A_CLAIM_ID } from "../../support/src/playerCard.harness";
import { HELD, openCard, RICE, SAKA } from "../../support/src/playerCardScreen.harness";
import { league, manager } from "../../support/src/shell.harness";

const FIRST_RUN = { at: Date.parse("2026-11-12T18:00:00Z"), skippedIf: null };
const SQUAD = [
  { playerCode: 2001, playerName: "Mbeumo" },
  { playerCode: 2002, playerName: "Wissa" },
];
/** Reverse table order, the caller's team with no win holding it at the back. */
const REVERSE = { closed: false, order: "reverseStandings", wonBid: false, bids: [] } satisfies Partial<CardAction>;
const withAction = (playerCode: number, action: CardAction, waiverRefusal: string | null = null) => ({ ...HELD, actions: new Map([[playerCode, action]]), waiverRefusal });

describe("a player in the manager's squad", () => {
  it("drops him once asked again, and keeps him on Keep him", async () => {
    const app = openCard(SAKA, withAction(SAKA.code, { kind: "drop", goes: "waivers" }));
    await userEvent.click(await screen.findByRole("button", { name: dropWords }));
    expect(screen.getByText(confirmDropWords(SAKA.name))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: keepWords }));
    expect(screen.queryByText(confirmDropWords(SAKA.name))).toBeNull();
    expect(app.playerCard.waiverChanges.drop).not.toHaveBeenCalled();

    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    expect(app.playerCard.waiverChanges.drop).toHaveBeenCalledWith(league.leagueId, SAKA.code);
  });

  it.each([
    ["waivers", dropGoesWords.waivers],
    ["freeAgent", dropGoesWords.freeAgent],
    ["gone", null],
  ] as const)("S08.45 says once asked where a drop sends him: %s (#4516)", async (goes, line) => {
    openCard(SAKA, withAction(SAKA.code, { kind: "drop", goes }));
    await screen.findByRole("button", { name: dropWords });
    expect(screen.queryByText(dropGoesWords.waivers)).toBeNull(); // nothing changes before Drop is pressed
    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    for (const words of Object.values(dropGoesWords)) expect(screen.queryByText(words) !== null).toBe(words === line);
  });

  it("asks again on Drop when he is back in the squad after going (#1437)", async () => {
    const actions = new Map<number, CardAction>([[RICE.code, { kind: "drop", goes: "waivers" }]]);
    openCard(RICE, { ...HELD, actions });
    await userEvent.click(await screen.findByRole("button", { name: dropWords }));
    // The card redraws as each change lands, the server's answer moved on by then.
    actions.set(RICE.code, { kind: "pickUp", squad: [], full: false });
    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    actions.set(RICE.code, { kind: "drop", goes: "waivers" });
    await userEvent.click(await screen.findByRole("button", { name: pickUpWords }));
    await screen.findByRole("button", { name: dropWords });
    expect(screen.queryByText(confirmDropWords(RICE.name))).toBeNull();
  });

  it("says the server's refusal, as in the lock", async () => {
    openCard(SAKA, withAction(SAKA.code, { kind: "drop", goes: "waivers" }, dropRefusals.locked));
    await userEvent.click(await screen.findByRole("button", { name: dropWords }));
    await userEvent.click(screen.getByRole("button", { name: dropWords }));
    expect(await screen.findByText(dropRefusals.locked)).toBeTruthy();
  });
});

it("S08.38: a player nobody drafted, still waiting to go on waivers, says bids aren't open yet, with no button to sign or bid", async () => {
  openCard(RICE, withAction(RICE.code, { kind: "held" }));
  expect(await screen.findByText(undraftedHeldWords(RICE.name))).toBeTruthy();
  for (const name of [pickUpWords, claimWords]) expect(screen.queryByRole("button", { name })).toBeNull();
  expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
});

describe("S08.39: a player whose bids have closed, his run still to be made", () => {
  const CLOSED: CardAction = { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE, closed: true };

  it("says bids have closed, with no bid to make and nothing on who bids first", async () => {
    openCard(RICE, withAction(RICE.code, CLOSED));
    expect((await screen.findByText(bidsClosedWords(RICE.name))).textContent).toBe("Bids on Rice have closed. If nobody wins him, he's a free agent once bids settle."); // one-home-ok: pins the whole line a manager reads
    expect(screen.queryByRole("button", { name: claimWords })).toBeNull();
    expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
    expect(screen.queryByText(/bids first/)).toBeNull();
  });

  it("keeps a bid just put in his to withdraw, saying bids have closed only once he has", async () => {
    const actions = new Map<number, CardAction>([[RICE.code, { ...CLOSED, closed: false }]]);
    const app = openCard(RICE, { ...HELD, actions });
    const bid = await screen.findByRole("button", { name: claimWords });
    // The card redraws as the bid lands, its minute over by then.
    actions.set(RICE.code, CLOSED);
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
    const app = openCard(RICE, withAction(RICE.code, { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE }));
    expect(await screen.findByText(bidOrderWords(FIRST_RUN, "reverseStandings", false))).toBeTruthy();
    await userEvent.selectOptions(screen.getByLabelText(whoGoesLabel), "Wissa");
    await userEvent.click(screen.getByRole("button", { name: claimWords }));

    expect(app.playerCard.waiverChanges.claim).toHaveBeenCalledWith(league.leagueId, RICE.code, 2002);
    expect(await screen.findByText(bidInWords(FIRST_RUN))).toBeTruthy();
  });

  it("claims him naming nobody, with no squad to name from", async () => {
    const app = openCard(RICE, withAction(RICE.code, { kind: "claim", firstRun: null, squad: [], full: false, ...REVERSE }));
    expect(await screen.findByText(bidOrderWords(null, "reverseStandings", false))).toBeTruthy();
    expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
    await userEvent.click(screen.getByRole("button", { name: claimWords }));
    expect(app.playerCard.waiverChanges.claim).toHaveBeenCalledWith(league.leagueId, RICE.code, null);
  });

  it("whose first run may fall in a gameweek's lock says it comes after that gameweek's last match (#1467)", async () => {
    openCard(RICE, withAction(RICE.code, { kind: "claim", firstRun: { at: FIRST_RUN.at, skippedIf: 12 }, squad: [], full: false, ...REVERSE }));
    expect(await screen.findByText("Bids settle after GW12's last match. Bottom of the table bids first.")).toBeTruthy(); // one-home-ok: pins the whole line a manager reads
  });
});

describe("S08.32: beside the bid, when bids settle and who bids first (#2648)", () => {
  it("under reverse table order, the bottom of the table bids first", async () => {
    openCard(RICE, withAction(RICE.code, { kind: "claim", firstRun: FIRST_RUN, squad: [], full: false, ...REVERSE }));
    expect(await screen.findByText(/^Bids settle .+\. Bottom of the table bids first\.$/)).toBeTruthy();
  });

  it("under rotating, the last team to win a bid goes to the back", async () => {
    openCard(RICE, withAction(RICE.code, { kind: "claim", firstRun: FIRST_RUN, squad: [], full: false, closed: false, order: "rotating", wonBid: true, bids: [] }));
    expect(await screen.findByText(/^Bids settle .+\. Bid order rotates: the last team to win a bid goes to the back\.$/)).toBeTruthy();
  });

  it("a team that has won one this gameweek under reverse table order is told it goes to the back", async () => {
    openCard(RICE, withAction(RICE.code, { kind: "claim", firstRun: FIRST_RUN, squad: [], full: false, closed: false, order: "reverseStandings", wonBid: true, bids: [] }));
    expect(await screen.findByText(/^Bids settle .+\. Bottom of the table bids first\. A team that wins a bid goes to the back until the gameweek ends\.$/)).toBeTruthy();
  });

  it("once the bid is in, says when he'll hear, in Mail, and Withdraw takes it back", async () => {
    const app = openCard(RICE, withAction(RICE.code, { kind: "claim", firstRun: FIRST_RUN, squad: [], full: false, ...REVERSE }));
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
    const app = openCard(RICE, withAction(RICE.code, BID_IN));
    expect(await screen.findByText(bidInWords(FIRST_RUN))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: withdrawWords }));
    expect(app.playerCard.waiverChanges.withdraw).toHaveBeenCalledWith(league.leagueId, A_CLAIM_ID);
    expect(screen.queryByText(bidInWords(FIRST_RUN))).toBeNull();
  });

  it("says so once bids have closed, never only that they have", async () => {
    openCard(RICE, withAction(RICE.code, { ...BID_IN, closed: true }));
    expect(await screen.findByText(bidInWords(FIRST_RUN))).toBeTruthy();
    expect(screen.queryByText(bidsClosedWords(RICE.name))).toBeNull();
  });

  it("two bids, each dropping someone else, each have a Withdraw naming who it drops", async () => {
    const second = "claim-2" as typeof A_CLAIM_ID;
    const app = openCard(RICE, withAction(RICE.code, { ...BID_IN, bids: [...BID_IN.bids, { claimId: second, dropName: null }] }));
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
    const app = openCard(RICE, withAction(RICE.code, kind === "claim" ? { kind, firstRun: FIRST_RUN, ...full, ...REVERSE } : { kind, ...full }));
    const button = await screen.findByRole<HTMLButtonElement>("button", { name: kind === "claim" ? claimWords : pickUpWords });
    const whoGoes = screen.getByLabelText<HTMLSelectElement>(whoGoesLabel);
    expect(button.disabled).toBe(true);
    expect(whoGoes.options[0]).toMatchObject({ text: chooseDropWords, disabled: true });
    expect(screen.queryByRole("option", { name: dropNobodyWords })).toBeNull();

    await userEvent.selectOptions(whoGoes, "Wissa");
    await userEvent.click(button);
    expect(app.playerCard.waiverChanges[kind]).toHaveBeenCalledExactlyOnceWith(league.leagueId, RICE.code, SQUAD.find(({ playerName }) => playerName === "Wissa")!.playerCode);
  });
});

describe("a free agent", () => {
  it("is picked up, nobody going unless named", async () => {
    const app = openCard(RICE, withAction(RICE.code, { kind: "pickUp", squad: SQUAD, full: false }));
    await userEvent.click(await screen.findByRole("button", { name: pickUpWords }));
    expect(app.playerCard.waiverChanges.pickUp).toHaveBeenLastCalledWith(league.leagueId, RICE.code, null);

    await userEvent.selectOptions(screen.getByLabelText(whoGoesLabel), "Mbeumo");
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(app.playerCard.waiverChanges.pickUp).toHaveBeenLastCalledWith(league.leagueId, RICE.code, 2001);
  });

  it("drops a choice made for a claim once he leaves waivers", async () => {
    const actions = new Map<number, CardAction>([[RICE.code, { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE }]]);
    const app = openCard(RICE, { ...HELD, actions });
    await userEvent.selectOptions(await screen.findByLabelText(whoGoesLabel), "Wissa");

    actions.set(RICE.code, { kind: "pickUp", squad: SQUAD, full: false });
    app.becomes({ ...manager });
    await userEvent.click(await screen.findByRole("button", { name: pickUpWords }));
    expect(app.playerCard.waiverChanges.pickUp).toHaveBeenCalledWith(league.leagueId, RICE.code, null);
  });

  it("names nobody to go once the one chosen has left the squad, as the box then shows", async () => {
    const app = openCard(RICE, withAction(RICE.code, { kind: "pickUp", squad: SQUAD, full: false }));
    await userEvent.selectOptions(await screen.findByLabelText(whoGoesLabel), "Wissa");

    app.playerCard.showActions(new Map([[RICE.code, { kind: "pickUp", squad: SQUAD.filter(({ playerName }) => playerName !== "Wissa"), full: false }]]));
    expect(screen.getByLabelText<HTMLSelectElement>(whoGoesLabel).selectedOptions[0]?.text).toBe(dropNobodyWords);
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(app.playerCard.waiverChanges.pickUp).toHaveBeenCalledExactlyOnceWith(league.leagueId, RICE.code, null);
  });
});

describe("S08.14: from the deadline until the gameweek's last match is over (#4511)", () => {
  const BID: Extract<CardAction, { kind: "claim" }> = { kind: "claim", firstRun: FIRST_RUN, squad: SQUAD, full: false, ...REVERSE, shut: true };

  it("a player up for bids says bids are closed, with no Bid and nobody to name", async () => {
    openCard(RICE, withAction(RICE.code, BID));
    expect((await screen.findByText(bidsLockedWords)).textContent).toBe("Bids are closed from the deadline until the gameweek's last match is over."); // one-home-ok: pins the whole line a manager reads
    expect(screen.queryByRole("button", { name: claimWords })).toBeNull();
    expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
    expect(screen.queryByText(/bids first/)).toBeNull();
  });

  it("a free agent says signing opens when bids next settle, with no Sign and nobody to name", async () => {
    openCard(RICE, withAction(RICE.code, { kind: "pickUp", squad: SQUAD, full: true, shut: true }));
    expect((await screen.findByText(signLockedWords)).textContent).toBe("Free agents can't be signed from the deadline until bids next settle."); // one-home-ok: pins the whole line a manager reads
    expect(screen.queryByRole("button", { name: pickUpWords })).toBeNull();
    expect(screen.queryByLabelText(whoGoesLabel)).toBeNull();
  });

  it("his own man says he can't be dropped, with no Drop to ask", async () => {
    openCard(SAKA, withAction(SAKA.code, { kind: "drop", goes: "waivers", shut: true }));
    expect(await screen.findByText(dropLockedWords)).toBeTruthy();
    expect(screen.queryByRole("button", { name: dropWords })).toBeNull();
    expect(screen.queryByText(confirmDropWords(SAKA.name))).toBeNull();
  });

  it("a bid already in still shows, and Withdraw takes it back", async () => {
    const app = openCard(RICE, withAction(RICE.code, { ...BID, bids: [{ claimId: A_CLAIM_ID, dropName: null }] }));
    expect(await screen.findByText(bidInWords(FIRST_RUN))).toBeTruthy();
    await userEvent.click(screen.getByRole("button", { name: withdrawWords }));
    expect(app.playerCard.waiverChanges.withdraw).toHaveBeenCalledWith(league.leagueId, A_CLAIM_ID);
  });

  it("Bid and Drop come back by themselves once the last match is over", async () => {
    const app = openCard(RICE, withAction(RICE.code, BID));
    await screen.findByText(bidsLockedWords);
    app.playerCard.showActions(new Map([[RICE.code, { ...BID, shut: false }]]));
    expect(await screen.findByRole("button", { name: claimWords })).toBeTruthy();
    expect(screen.queryByText(bidsLockedWords)).toBeNull();

    app.playerCard.showActions(new Map([[RICE.code, { kind: "drop", goes: "waivers", shut: true }]]));
    await screen.findByText(dropLockedWords);
    app.playerCard.showActions(new Map([[RICE.code, { kind: "drop", goes: "waivers", shut: false }]]));
    expect(await screen.findByRole("button", { name: dropWords })).toBeTruthy();
  });
});

it("another team's player has no claim, drop or pickup", async () => {
  openCard(SAKA, withAction(SAKA.code, { kind: "none" }));
  await screen.findByRole("heading", { level: 1, name: SAKA.fullName });
  for (const name of [dropWords, claimWords, pickUpWords]) expect(screen.queryByRole("button", { name })).toBeNull();
});
