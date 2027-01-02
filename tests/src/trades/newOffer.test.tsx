// Trades' New offer tab (#383; docs/design/approved/trades/1440-new.png): both squads with ticks,
// the team to trade with picked in Their squad's plate (no team on the auto team), a player held in
// a trade under review greyed and not tickable, the offer summed up with a one-line note, and Send
// offer, which goes back to Offers once made. A counter's start is in counter.test.tsx.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { TRADES_NEW_PATH, TRADES_PATH } from "../../../src/frame/menu";
import { figureLoadingWords } from "../../../src/shared/words";
import {
  formLabel,
  groupWords,
  inReviewGroupWords,
  noPartnerWords,
  noPointsWords,
  noteLabel,
  partnerLabel,
  pickEachWords,
  pickPartnerWords,
  pickRoundWords,
  picksTableLabel,
  pickTickLabel,
  pickWords,
  viaWords,
  sendOfferWords,
  youAreAwayWords,
  squadTableLabel,
  tickLabel,
  tickToOfferWords,
  YOUR_OFFER_TITLE,
} from "../../../src/trades/words";
import { league, manager, openApp } from "../../support/src/shell.harness";
import {
  JAMES,
  MY_TEAM,
  PALMER,
  quietTrades,
  RICE,
  SAKA,
  screenTeam,
  THEIR_TEAM,
  type TradesData,
} from "../../support/src/trades.harness";

const openNewOffer = (trades: TradesData = {}, path = TRADES_NEW_PATH) =>
  openApp(path, manager, { trades });
const tick = async (team: string, name: string) =>
  userEvent.click(
    within(
      await screen.findByRole("table", { name: squadTableLabel(team) }),
    ).getByRole("checkbox", { name: tickLabel(name) }),
  );

describe("a new offer", () => {
  it("names the tick boxes' column for screen readers alone, with no word over it, as the approved picture has it (#3345)", async () => {
    openNewOffer();
    const table = await screen.findByRole("table", { name: squadTableLabel("Team 1") });
    const head = within(table).getAllByRole("columnheader")[0];
    expect(head.getAttribute("aria-label")).toBe("In the offer"); // one-home-ok: pins the exact words a manager reads
    expect(head.querySelector(":scope > :not(.sr-only)")).toBeNull();
    expect(table.textContent).not.toContain("Tick");
  });

  it("shows each man's season points and form beside him, in both squads (S08.41)", async () => {
    openNewOffer({
      figures: [
        { playerId: SAKA.playerId, seasonPoints: 88, form: [2, 11, null] },
        { playerId: PALMER.playerId, seasonPoints: null, form: [6] },
      ],
    });
    const rowOf = async (team: string, name: string) =>
      within(await screen.findByRole("table", { name: squadTableLabel(team) })).getByRole("row", { name: new RegExp(name) });
    const saka = await rowOf("Team 1", SAKA.name);
    expect(within(saka).getByText("88")).toBeTruthy();
    expect(within(within(saka).getByRole("list", { name: formLabel(SAKA.name) })).getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual(["2", "11", "–"]);
    const palmer = await rowOf("Team 2", PALMER.name);
    expect(within(palmer).getByTitle(noPointsWords).textContent).toBe("–");
    expect(within(palmer).getAllByRole("listitem").map(({ textContent }) => textContent)).toEqual(["6"]);
  });

  it("still ticks and sends while the points load", async () => {
    openNewOffer();
    const table = await screen.findByRole("table", { name: squadTableLabel("Team 1") });
    expect(within(table).queryByRole("listitem")).toBeNull();
    // Each man's points and form say they are loading (S12.112).
    expect(within(within(table).getByRole("row", { name: new RegExp(SAKA.name) })).getAllByText(figureLoadingWords)).toHaveLength(2);
    await tick("Team 1", SAKA.name);
    expect(within(table).getByRole<HTMLInputElement>("checkbox", { name: tickLabel(SAKA.name) }).checked).toBe(true);
  });

  it("ticks players on either side, carries a note, and is sent, back to Offers", async () => {
    const app = openNewOffer();
    await tick("Team 1", SAKA.name);
    await tick("Team 2", PALMER.name);
    await userEvent.type(
      screen.getByRole("textbox", { name: noteLabel }),
      "Fancy it?",
    );
    const summary = screen.getByRole("region", { name: YOUR_OFFER_TITLE });
    expect(summary.textContent).toContain("2 of 20 after the trade");
    await userEvent.click(screen.getByRole("button", { name: sendOfferWords }));
    expect(app.trades.offer).toHaveBeenCalledWith(league.leagueId, THEIR_TEAM, {
      gives: [SAKA.playerId],
      gets: [PALMER.playerId],
      note: "Fancy it?",
    });
    expect(app.path()).toBe(TRADES_PATH);
  });

  it("S08.21: says by Send offer, in one line, to tick a player while nobody is ticked, and not once one is (#4180, #4305)", async () => {
    openNewOffer();
    await userEvent.type(await screen.findByRole("textbox", { name: noteLabel }), "Fancy it?");
    const summary = await screen.findByRole("region", { name: YOUR_OFFER_TITLE });
    expect(within(summary).getAllByText(/^Tick /).map((line) => line.textContent)).toEqual([tickToOfferWords]);
    await tick("Team 2", PALMER.name);
    expect(within(summary).queryByText(/^Tick /)).toBeNull();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: sendOfferWords }).disabled).toBe(false);
  });

  it("can't be sent with nobody ticked, and stays put when refused", async () => {
    const app = openNewOffer({
      refusal: "Saka is in another trade under review.",
    });
    expect(
      (
        await screen.findByRole<HTMLButtonElement>("button", {
          name: sendOfferWords,
        })
      ).disabled,
    ).toBe(true);
    await tick("Team 2", JAMES.name);
    await userEvent.click(screen.getByRole("button", { name: sendOfferWords }));
    expect((await screen.findByRole("alert")).textContent).toBe(
      "Saka is in another trade under review.",
    );
    expect(app.path()).toBe(TRADES_NEW_PATH);
  });

  it("lets go of a ticked player once he leaves either squad (#1437)", async () => {
    const app = openNewOffer();
    await tick("Team 1", SAKA.name);
    await tick("Team 1", RICE.name);
    await tick("Team 2", PALMER.name);
    const [mine, theirs] = quietTrades.teams;
    app.trades.showView({
      ...quietTrades,
      teams: [
        { ...mine, players: mine.players.filter(({ playerId }) => playerId !== SAKA.playerId) },
        { ...theirs, players: theirs.players.filter(({ playerId }) => playerId !== PALMER.playerId) },
      ],
    });
    expect(screen.getByRole("region", { name: YOUR_OFFER_TITLE }).textContent).not.toContain(SAKA.name);
    await userEvent.click(screen.getByRole("button", { name: sendOfferWords }));
    expect(app.trades.offer).toHaveBeenCalledWith(league.leagueId, THEIR_TEAM, {
      gives: [RICE.playerId],
      gets: [],
      note: null,
    });
  });

  it("lets go of a ticked player once he is held in a trade under review", async () => {
    const app = openNewOffer();
    await tick("Team 2", PALMER.name);
    const send = screen.getByRole<HTMLButtonElement>("button", { name: sendOfferWords });
    expect(send.disabled).toBe(false);
    const [mine, theirs] = quietTrades.teams;
    app.trades.showView({
      ...quietTrades,
      teams: [mine, { ...theirs, players: theirs.players.map((each) => (each.playerId === PALMER.playerId ? { ...each, held: "commissioner" as const } : each)) }],
    });
    expect(screen.getByRole<HTMLInputElement>("checkbox", { name: tickLabel(PALMER.name) }).checked).toBe(false);
    expect(send.disabled).toBe(true);
  });

  it("greys a held player, who can't be ticked", async () => {
    openNewOffer({
      view: {
        ...quietTrades,
        teams: [
          {
            ...screenTeam(MY_TEAM, "Team 1", [SAKA]),
            players: [{ ...SAKA, held: "commissioner" }],
          },
          quietTrades.teams[1],
        ],
      },
    });
    const table = await screen.findByRole("table", {
      name: squadTableLabel("Team 1"),
    });
    const tick = within(table).getByRole<HTMLInputElement>("checkbox", {
      name: tickLabel(SAKA.name),
    });
    expect(tick.disabled).toBe(true);
    // Its tick box is dimmed with his chip and name, as the approved picture's Murillo (#1495).
    expect(tick.closest("td")?.className).toContain("opacity-50");
    expect(within(table).getByText(groupWords.inReview)).toBeTruthy();
  });

  it("S08.29: marks a player held in a league vote with the vote's group words, one under a veto with the veto's", async () => {
    const mine = { ...screenTeam(MY_TEAM, "Team 1", []), players: [{ ...SAKA, held: "vote" as const }, { ...RICE, held: "coCommissioner" as const }] };
    openNewOffer({ view: { ...quietTrades, teams: [mine, quietTrades.teams[1]] } });
    const table = await screen.findByRole("table", { name: squadTableLabel("Team 1") });
    const [saka, rice] = within(table).getAllByRole("rowheader");
    expect(inReviewGroupWords("vote")).not.toBe(groupWords.inReview);
    expect(saka.textContent).toContain(inReviewGroupWords("vote"));
    expect(rice.textContent).toContain(groupWords.inReview);
  });

  it("offers no team on the auto team, and changing team clears their ticks", async () => {
    const third = screenTeam("team-3" as never, "Team 3", [RICE]);
    const auto = screenTeam("team-4" as never, "Team 4", [], {
      onAutoTeam: true,
    });
    openNewOffer({
      view: { ...quietTrades, teams: [...quietTrades.teams, third, auto] },
    });
    const picker = await screen.findByRole<HTMLSelectElement>("combobox", {
      name: partnerLabel,
    });
    expect(Array.from(picker.options, (option) => option.text)).toEqual([
      "Team 2",
      "Team 3",
    ]);
    await tick("Team 2", PALMER.name);
    await userEvent.selectOptions(picker, "Team 3");
    expect(
      screen.getByRole("region", { name: YOUR_OFFER_TITLE }).textContent,
    ).not.toContain(PALMER.name);
  });

  it("asks for another team when the chosen one goes on the auto team, and can pick the only one left", async () => {
    const [mine, theirs] = quietTrades.teams;
    const third = screenTeam("team-3" as never, "Team 3", [RICE]);
    const app = openNewOffer({ view: { ...quietTrades, teams: [mine, theirs, third] } });
    await tick("Team 1", SAKA.name);
    app.trades.showView({ ...quietTrades, teams: [mine, { ...theirs, onAutoTeam: true }, third] });
    expect(screen.queryByText(noPartnerWords)).toBeNull();
    expect(screen.getByText(pickPartnerWords)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: sendOfferWords }).disabled).toBe(true);

    const picker = screen.getByRole<HTMLSelectElement>("combobox", { name: partnerLabel });
    // No team reads as chosen, so picking the first one listed is a change.
    expect(picker.selectedOptions[0].value).toBe("");
    await userEvent.selectOptions(picker, "Team 3");
    expect(screen.getByRole("table", { name: squadTableLabel("Team 3") })).toBeTruthy();
    expect(Array.from(picker.options, (option) => option.text)).toEqual(["Team 3"]);
  });

  it("draws Send offer idle once trades shut, with a player still ticked", async () => {
    const app = openNewOffer();
    await tick("Team 2", PALMER.name);
    const send = screen.getByRole<HTMLButtonElement>("button", { name: sendOfferWords });
    expect(send.className).toBe("action");
    app.trades.showView({ ...quietTrades, shut: "tradeDeadline" });
    expect(send.disabled).toBe(true);
    expect(send.className).toBe("action-idle");
  });

  it("says he can't trade while his own team is on the auto team, with Send offer idle", async () => {
    const [mine, theirs] = quietTrades.teams;
    openNewOffer({ view: { ...quietTrades, teams: [{ ...mine, onAutoTeam: true }, theirs] } });
    await tick("Team 1", SAKA.name);
    await tick("Team 2", PALMER.name);
    expect(screen.getByText(youAreAwayWords)).toBeTruthy();
    expect(screen.getByRole<HTMLButtonElement>("button", { name: sendOfferWords }).disabled).toBe(true);
  });

  it("says no other team can trade when every one is on the auto team", async () => {
    const [mine, theirs] = quietTrades.teams;
    openNewOffer({ view: { ...quietTrades, teams: [mine, { ...theirs, onAutoTeam: true }] } });
    expect(await screen.findByText(noPartnerWords)).toBeTruthy();
    expect(screen.queryByRole("combobox", { name: partnerLabel })).toBeNull();
  });
});

describe("a pick offer (#1096)", () => {
  // Before the draft: Team 1 holds its own round-1 pick and Team 2's round-2 pick, which is in a
  // trade under review; Team 2 its own round-1 pick.
  const ONE = { round: 1, teamId: MY_TEAM, teamName: "Team 1", held: null };
  const VIA = { round: 2, teamId: THEIR_TEAM, teamName: "Team 2", held: "vote" as const };
  const THEIRS = {
    round: 1,
    teamId: THEIR_TEAM,
    teamName: "Team 2",
    held: null,
  };
  const beforeDraft = {
    ...quietTrades,
    shut: "beforeDraft" as const,
    teams: [
      screenTeam(MY_TEAM, "Team 1", [SAKA, RICE], { picks: [ONE, VIA] }),
      screenTeam(THEIR_TEAM, "Team 2", [PALMER, JAMES], { picks: [THEIRS] }),
    ],
  };
  const picksTable = async (team: string) =>
    within(await screen.findByRole("table", { name: picksTableLabel(team) }));
  const tickPick = async (team: string, round: number, of: string) =>
    userEvent.click(
      (await picksTable(team)).getByRole("checkbox", {
        name: pickTickLabel(round, of),
      }),
    );
  const send = () =>
    screen.getByRole<HTMLButtonElement>("button", { name: sendOfferWords });

  it("S08.29: lists each team's picks under its squad, one traded to it via its team, one held in a league vote greyed with the vote's group words", async () => {
    openNewOffer({ view: beforeDraft });
    const mine = await picksTable("Team 1");
    const [own, via] = mine.getAllByRole("rowheader");
    expect(own.textContent).toBe(pickRoundWords(1));
    expect(via.textContent).toBe(
      `${pickRoundWords(2)}${viaWords("Team 2")}${inReviewGroupWords("vote")}`,
    );
    expect(
      mine.getByRole<HTMLInputElement>("checkbox", {
        name: pickTickLabel(2, "Team 2"),
      }).disabled,
    ).toBe(true);
  });

  it("is one pick each way and nothing else, sent with both picks", async () => {
    const app = openNewOffer({ view: beforeDraft });
    await tick("Team 1", SAKA.name);
    await tickPick("Team 1", 1, "Team 1");
    // Ticking a pick clears the players.
    expect(
      screen.getByRole<HTMLInputElement>("checkbox", {
        name: tickLabel(SAKA.name),
      }).checked,
    ).toBe(false);
    expect(send().disabled).toBe(true);
    expect(screen.getByText(pickEachWords)).toBeTruthy();
    await tickPick("Team 2", 1, "Team 2");
    const summary = screen.getByRole("region", { name: YOUR_OFFER_TITLE });
    expect(summary.textContent).toContain(pickWords(1, "Team 2"));
    expect(summary.textContent).toContain(pickWords(1, "Team 1"));
    await userEvent.click(send());
    expect(app.trades.offer).toHaveBeenCalledWith(league.leagueId, THEIR_TEAM, {
      gives: [],
      gets: [],
      picks: {
        gives: { round: 1, teamId: MY_TEAM },
        gets: { round: 1, teamId: THEIR_TEAM },
      },
      note: null,
    });
  });

  it.each([
    ["traded away", []],
    ["held in a trade under review", [{ ...THEIRS, held: "commissioner" as const }]],
  ])("lets go of a ticked pick once it is %s", async (_, picks) => {
    const app = openNewOffer({ view: beforeDraft });
    await tickPick("Team 1", 1, "Team 1");
    await tickPick("Team 2", 1, "Team 2");
    expect(send().disabled).toBe(false);
    const [mine, theirs] = beforeDraft.teams;
    app.trades.showView({ ...beforeDraft, teams: [mine, { ...theirs, picks }] });
    expect(send().disabled).toBe(true);
    expect(screen.getByText(pickEachWords)).toBeTruthy();
  });

  it("S08.7: with nothing ticked before the draft, asks only for a pick each side, never a player (#4305)", async () => {
    openNewOffer({ view: beforeDraft });
    const summary = await screen.findByRole("region", { name: YOUR_OFFER_TITLE });
    expect(within(summary).getAllByText(/^Tick /).map((line) => line.textContent)).toEqual([pickEachWords]);
  });

  it("drops its picks once a player is ticked", async () => {
    openNewOffer({ view: beforeDraft });
    await tickPick("Team 1", 1, "Team 1");
    await tickPick("Team 2", 1, "Team 2");
    await tick("Team 2", PALMER.name);
    expect(
      (await picksTable("Team 2")).getByRole<HTMLInputElement>("checkbox")
        .checked,
    ).toBe(false);
    expect(
      (await picksTable("Team 1")).getByRole<HTMLInputElement>("checkbox", {
        name: pickTickLabel(1, "Team 1"),
      }).checked,
    ).toBe(false);
  });

  it("S08.7: says he can't trade while his own team is on the auto team, before the draft too (#4208)", async () => {
    const [mine, theirs] = beforeDraft.teams;
    openNewOffer({ view: { ...beforeDraft, teams: [{ ...mine, onAutoTeam: true }, theirs] } });
    expect(await screen.findByText(youAreAwayWords)).toBeTruthy();
  });

  it("shows no Picks block once the draft has started", async () => {
    openNewOffer();
    await screen.findByRole("table", { name: squadTableLabel("Team 1") });
    expect(
      screen.queryByRole("table", { name: picksTableLabel("Team 1") }),
    ).toBeNull();
  });
});

describe("from a player card's Offer a trade (#1027)", () => {
  const fromCard = (team: string, player: number, trades: TradesData = {}) =>
    openNewOffer(trades, `${TRADES_NEW_PATH}?team=${team}&player=${player}`);
  /** Team 3's one player, whose card the offer comes from. */
  const WISSA = { ...JAMES, playerId: 1009, name: "Wissa" };
  const third = screenTeam("team-3" as never, "Team 3", [WISSA]);
  const ticked = () => screen.getByRole<HTMLInputElement>("checkbox", { name: tickLabel(WISSA.name) }).checked;

  it("opens with his owner chosen and him asked for, so only what you give is added", async () => {
    const app = fromCard("team-3", WISSA.playerId, { view: { ...quietTrades, teams: [...quietTrades.teams, third] } });
    const picker = await screen.findByRole<HTMLSelectElement>("combobox", { name: partnerLabel });
    expect(picker.value).toBe("team-3");
    expect(picker.disabled).toBe(false);
    expect(ticked()).toBe(true);
    await tick("Team 1", SAKA.name);
    await userEvent.click(screen.getByRole("button", { name: sendOfferWords }));
    expect(app.trades.offer).toHaveBeenCalledWith(league.leagueId, "team-3", { gives: [SAKA.playerId], gets: [WISSA.playerId], note: null });
  });

  it("chooses his owner but ticks nobody when he is held in a trade under review", async () => {
    const held = { ...third, players: [{ ...WISSA, held: "commissioner" as const }] };
    fromCard("team-3", WISSA.playerId, { view: { ...quietTrades, teams: [...quietTrades.teams, held] } });
    expect((await screen.findByRole<HTMLSelectElement>("combobox", { name: partnerLabel })).value).toBe("team-3");
    expect(ticked()).toBe(false);
  });

  it("opens as a plain new offer when the team named can't be traded with", async () => {
    fromCard("team-gone", WISSA.playerId);
    expect((await screen.findByRole<HTMLSelectElement>("combobox", { name: partnerLabel })).value).toBe(THEIR_TEAM);
    expect(screen.getAllByRole<HTMLInputElement>("checkbox").every((box) => !box.checked)).toBe(true);
  });
});
