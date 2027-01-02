// Scouting's selected player (the approved picture, #1028): a row opens his panel at the top of the
// right column, with his season points and minutes, the player card's pickup or claim and
// shortlist actions, and his card; a shortlisted player is starred in the list.

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it, vi } from "vitest";
import { categoryName } from "../../../convex/scoring/categories";
import { NO_FIGURES } from "../../../convex/scouting/playersOrder";
import type { Stats } from "../../../convex/stats/statTotals";
import { bidInWords, confirmSignWords, pickUpWords, signedHimWords, whoGoesLabel, withdrawWords } from "../../../src/playerCard/words";
import { playerCardPath } from "../../../src/playerCard/paths";
import type { CardAction } from "../../../src/playerCard/seam";
import { freeAgentWords, noPointsWords } from "../../../src/shared/words";
import { roleName } from "../../../convex/lineup/roles";
import { sendScoutWords } from "../../../src/scouting/scouts/words";
import {
  closePanelLabel,
  columns,
  compareWithYourWords,
  noFigureWords,
  notRankedWords,
  panelMinutesWords,
  panelSeasonPointsWords,
  per90Words,
  percentileLabel,
  periodLabel,
  periodWords,
  playerCardLinkWords,
  scoutingTabWords,
  selectPlayerLabel,
  shortlistedLabel,
  statLabel,
  versusWords,
  yourClaimWords,
} from "../../../src/scouting/words";
import type { Id } from "../../../convex/_generated/dataModel";
import type { ListedPlayer } from "../../../convex/scouting/playersList";
import { MY_TEAM_TRANSACTIONS_PATH, SCOUTING_PATH } from "../../../src/frame/menu";
import type { PendingClaim } from "../../../src/myTeam/claims/seam";
import { addToShortlistWords } from "../../../src/scouting/shortlist/words";
import { fakeScouting } from "../../support/src/scouting.harness";
import { HELD, lastAsk, openOnAll, openScouting, PALMER, RICE, rowOf, SAKA, turnTheMinute } from "../../support/src/scoutingScreen.harness";
import { shortlisted } from "../../support/src/shortlist.harness";
import { league, manager, openApp } from "../../support/src/shell.harness";

/** Rice has played 540 minutes and has 42 points. */
const WITH_FIGURES = { ...HELD, players: HELD.players!.map((player) => (player.playerId === RICE.playerId ? { ...player, seasonPoints: 42, figures: { ...NO_FIGURES, minutes: 540 } } : player)) };
const panelOf = (name: string) => screen.getByRole("region", { name: new RegExp(`^${name}`) });
const factIn = (panel: HTMLElement, label: string) => within(panel).getByText(label).nextElementSibling!;

describe("selecting a player", () => {
  it("a row opens his panel: his season points and minutes, and the row is marked", async () => {
    openScouting(WITH_FIGURES);
    await userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel("Rice", "CDM") }));
    const panel = panelOf("DM");
    expect(within(panel).getByText("Rice")).toBeTruthy();
    expect(factIn(panel, panelSeasonPointsWords).textContent).toBe("42");
    expect(factIn(panel, panelMinutesWords("season", null)).textContent).toBe("540");
    expect(rowOf("Rice").getAttribute("aria-current")).toBe("true");
  });

  it("before the new season's first match, names his minutes by last season, as the list does (#1566)", async () => {
    openScouting({ ...WITH_FIGURES, pointsSeason: 2025 });
    await userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel("Rice", "CDM") }));
    expect(panelMinutesWords("season", 2025)).toBe("Minutes in 25/26");
    expect(factIn(panelOf("DM"), panelMinutesWords("season", 2025)).textContent).toBe("540");
  });

  it("a player with no points yet reads '—', saying why", async () => {
    await openOnAll();
    await userEvent.click(rowOf("Palmer"));
    const points = factIn(panelOf("AM"), panelSeasonPointsWords);
    expect(points.textContent).toBe(noFigureWords);
    expect(points.getAttribute("title")).toBe(noPointsWords);
  });

  it("offers the player card's pickup and shortlist, and asks the server for each", async () => {
    const app = openScouting({ ...WITH_FIGURES, actions: new Map([[RICE.playerId, { kind: "pickUp", squad: [], full: false }]]) });
    await userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel("Rice", "CDM") }));
    const panel = panelOf("DM");
    await userEvent.click(within(panel).getByRole("button", { name: pickUpWords }));
    expect(app.scouting.waiverChanges.pickUp).toHaveBeenCalledWith(league.leagueId, RICE.playerId, null);
    await userEvent.click(within(panel).getByRole("button", { name: addToShortlistWords }));
    expect(app.scouting.shortlistChanges.add).toHaveBeenCalledWith(league.leagueId, RICE.playerId);
  });

  it("offers a scout on him, and shows the role he suits best once his stars show", async () => {
    const app = openScouting({ ...WITH_FIGURES, scouts: { stars: new Map([[RICE.playerId, [{ area: "midfield", role: "ballWinner", stars: 2 }, { area: "midfield", role: "boxToBox", stars: 4 }]]]) } });
    await userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel("Rice", "CDM") }));
    const panel = panelOf("DM");
    expect(factIn(panel, columns.roleFit.long).textContent).toContain(roleName("boxToBox"));
    await userEvent.click(within(panel).getByRole("button", { name: new RegExp(`^${sendScoutWords}`) }));
    expect(app.scouting.sendScout).toHaveBeenCalledWith(league.leagueId, RICE.playerId);
  });

  it("links to his card, and ✕ closes the panel", async () => {
    const app = openScouting();
    await userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel("Rice", "CDM") }));
    const card = within(panelOf("DM")).getByRole("link", { name: playerCardLinkWords });
    expect(card.getAttribute("href")).toBe(playerCardPath(league.leagueId, RICE.playerId));

    await userEvent.click(within(panelOf("DM")).getByRole("button", { name: closePanelLabel }));
    expect(screen.queryByRole("region", { name: /^DM/ })).toBeNull();
    expect(app.path()).not.toBe(playerCardPath(league.leagueId, RICE.playerId));
  });

  it("UI-165 (spec/12 The frame: keyboard): Escape closes the panel, as ✕ does", async () => {
    openScouting();
    await userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel("Rice", "CDM") }));
    expect(panelOf("DM")).toBeTruthy();
    await userEvent.keyboard("{Escape}");
    expect(screen.queryByRole("region", { name: /^DM/ })).toBeNull();
  });

  it("a pickup that takes him out of the free agents still shows on his panel, with the period's minutes (#1551)", async () => {
    const app = openScouting(WITH_FIGURES);
    await userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel("Rice", "CDM") }));
    expect(lastAsk(app)[5]).toBe(RICE.playerId);
    expect(within(panelOf("DM")).getByText(freeAgentWords)).toBeTruthy();

    // The server now has Rice on Saka Potatoes, with 90 minutes over the last 4: the free agents list drops him.
    const pickedUp = WITH_FIGURES.players!.map((player) => (player.playerId === RICE.playerId ? { ...player, ownerTeamName: "Saka Potatoes", figures: { ...NO_FIGURES, minutes: 90 } } : player));
    app.scouting.usePlayersList.mockImplementation(fakeScouting({ ...WITH_FIGURES, players: pickedUp }).usePlayersList);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: periodLabel }), periodWords.last4);
    expect(screen.queryByRole("button", { name: selectPlayerLabel("Rice", "CDM") })).toBeNull();
    const panel = panelOf("DM");
    expect(within(panel).getByText("Saka Potatoes")).toBeTruthy();
    expect(within(panel).queryByText(freeAgentWords)).toBeNull();
    expect(factIn(panel, panelMinutesWords("last4", null)).textContent).toBe("90");
  });

  it("after one who has left, the next selected shows while his list loads", async () => {
    const app = await openOnAll(WITH_FIGURES);
    await userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel("Rice", "CDM") }));
    // Rice leaves the Premier League: the server keeps nobody and the list drops him.
    const gone = fakeScouting({ ...WITH_FIGURES, players: WITH_FIGURES.players!.filter(({ playerId }) => playerId !== RICE.playerId) }).usePlayersList;
    app.scouting.usePlayersList.mockImplementation(gone);
    await userEvent.selectOptions(screen.getByRole("combobox", { name: periodLabel }), periodWords.last4);
    expect(screen.queryByRole("region", { name: /^DM/ })).toBeNull();

    // Saka's list is still loading, so the last one, kept null for Rice, stays up.
    app.scouting.usePlayersList.mockImplementation((...args) => (args[5] === SAKA.playerId ? undefined : gone(...args)));
    await userEvent.click(screen.getByRole("button", { name: selectPlayerLabel("Saka", "W") }));
    expect(panelOf("W")).toBeTruthy();
  });

  it("Compare with your player stays as the minute turns and his answer reloads (#1777)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const app = await openOnAll({ ...HELD, yours: { player: { position: "CM", playerId: SAKA.playerId, name: "Saka" }, squadFull: false } });
    await userEvent.click(rowOf("Rice"));
    turnTheMinute(app);
    expect(screen.getByRole("button", { name: compareWithYourWords("CM", "Saka") })).toBeTruthy();
  });

  it("his name in the list opens his card, not his panel", async () => {
    const app = openScouting();
    await screen.findByRole("table");
    await userEvent.click(within(rowOf("Rice")).getByRole("link", { name: "Rice" }));
    expect(app.path()).toBe(playerCardPath(league.leagueId, RICE.playerId));
  });
});

describe("his figures per 90", () => {
  // Palmer (CAM) and Saka (W) are both attacking mids with 900 minutes; Palmer has scored twice as often.
  const TOTALS: Record<number, Stats> = {
    [PALMER.playerId]: { minutes: 900, goals_scored: 10, total_att_assist: 9 },
    [SAKA.playerId]: { minutes: 900, goals_scored: 5, total_att_assist: 18 },
    [RICE.playerId]: { minutes: 180, goals_scored: 1 },
  };
  const rowIn = (panel: HTMLElement, name: string) => within(panel).getByRole("rowheader", { name }).closest("tr")!;

  it("lists his area's stats per 90 with a bar as long as his percentile against the area's players, hover giving it", async () => {
    await openOnAll({ ...HELD, totals: TOTALS });
    await userEvent.click(rowOf("Palmer"));
    const panel = panelOf("AM");
    expect(within(panel).getByText(per90Words("season"))).toBeTruthy();
    expect(within(panel).getByText(versusWords("attackingMidfield"))).toBeTruthy();
    const goals = rowIn(panel, categoryName("goals_scored"));
    expect(within(goals).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["1", "", "100"]);
    const bar = within(goals).getByRole("img", { name: percentileLabel(100, "attackingMidfield") });
    expect(bar.getAttribute("title")).toBe(percentileLabel(100, "attackingMidfield"));
    expect(within(rowIn(panel, categoryName("total_att_assist"))).getAllByRole("cell").at(-1)!.textContent).toBe("50");
  });

  it.each([
    [81, "81st"],
    [82, "82nd"],
    [83, "83rd"],
    [85, "85th"],
    [100, "100th"],
  ])("a bar's hover says percentile %i with its right ending, %s (#3337)", (percentile, place) => {
    expect(percentileLabel(percentile, "attackingMidfield")).toBe(`${place} percentile ${versusWords("attackingMidfield")}`);
  });

  it("under 270 minutes he has figures but no bar, saying why", async () => {
    await openOnAll({ ...HELD, totals: TOTALS });
    await userEvent.click(rowOf("Rice"));
    const panel = panelOf("DM");
    expect(within(panel).getByText(notRankedWords)).toBeTruthy();
    expect(within(rowIn(panel, categoryName("goals_scored"))).getAllByRole("cell").map((cell) => cell.textContent)).toEqual(["0.5", "", noFigureWords]);
    expect(within(panel).queryByRole("img", { name: /percentile/ })).toBeNull();
  });

  it("asks for the list's stat to join them", async () => {
    const app = await openOnAll({ ...HELD, totals: TOTALS });
    await userEvent.selectOptions(screen.getByRole("combobox", { name: statLabel }), "Saves");
    await userEvent.click(rowOf("Palmer"));
    expect(app.scouting.usePer90.mock.lastCall).toEqual([league.leagueId, PALMER.playerId, "saves", "season"]);
    expect(within(panelOf("AM")).getByRole("rowheader", { name: categoryName("saves") })).toBeTruthy();
  });
});

describe("a pending claim on him", () => {
  const WED = Date.parse("2026-11-11T18:00:00Z");
  const THU = WED + 24 * 60 * 60 * 1000;
  const claimOn = (id: string, { playerId, name, positions, club }: ListedPlayer, at: number, yours = true): PendingClaim => ({
    claimId: id as Id<"waiverClaims">,
    teamId: id as unknown as Id<"teams">,
    teamName: yours ? "Kroos Control" : "Saka Potatoes",
    yours,
    claim: { playerId, playerName: name, positions, club, recentPoints: null },
    drop: null,
    dropPromised: false,
    run: { at, skippedIf: null },
  });

  it("says where it stands in its run, linking to My team's Transactions; another team's claim says nothing", async () => {
    const claims = [claimOn("c1", SAKA, THU), claimOn("c2", PALMER, WED), claimOn("c3", RICE, WED), claimOn("c4", SAKA, WED, false)];
    const app = await openOnAll({ ...HELD, claims });
    await userEvent.click(rowOf("Rice"));
    expect(within(panelOf("DM")).getByRole("link", { name: yourClaimWords(2, { at: WED, skippedIf: null }) })).toBeTruthy();
    expect(yourClaimWords(2, { at: WED, skippedIf: null })).toBe("Your bid 2, settles Wed");
    expect(yourClaimWords(2, { at: WED, skippedIf: 12 })).toBe("Your bid 2, settles after GW12's last match");
    await userEvent.click(rowOf("Saka"));
    await userEvent.click(within(panelOf("W")).getByRole("link", { name: yourClaimWords(1, { at: THU, skippedIf: null }) }));
    expect(app.path()).toBe(MY_TEAM_TRANSACTIONS_PATH);
  });

  it("S08.32: a bid he has in is said once, with Withdraw beside his other buttons", async () => {
    const bids = [{ claimId: "c1" as Id<"waiverClaims">, dropName: null }];
    const action: CardAction = { kind: "claim", firstRun: { at: WED, skippedIf: null }, squad: [], full: false, closed: false, order: "reverseStandings", wonBid: false, bids, promised: [] };
    await openOnAll({ ...HELD, claims: [claimOn("c1", RICE, WED)], actions: new Map([[RICE.playerId, action]]) });
    await userEvent.click(rowOf("Rice"));
    const panel = within(panelOf("DM"));
    expect(panel.getByRole("link", { name: yourClaimWords(1, { at: WED, skippedIf: null }) })).toBeTruthy();
    expect(panel.getByRole("button", { name: withdrawWords })).toBeTruthy();
    expect(panel.queryByText(bidInWords(action.firstRun))).toBeNull();
  });

  it("with no claim of his on him, the panel says nothing of claims", async () => {
    await openOnAll({ ...HELD, claims: [claimOn("c1", PALMER, WED, false)] });
    await userEvent.click(rowOf("Palmer"));
    expect(within(panelOf("AM")).queryByRole("link", { name: /^Your claim/ })).toBeNull();
  });
});

describe("the shortlist in the list", () => {
  it("a shortlisted player is starred after his name, and in his panel", async () => {
    await openOnAll({ ...HELD, shortlist: { players: [shortlisted(PALMER.playerId, "Palmer")] } });
    expect(within(rowOf("Palmer")).getByRole("img", { name: shortlistedLabel })).toBeTruthy();
    expect(within(rowOf("Rice")).queryByRole("img", { name: shortlistedLabel })).toBeNull();
    await userEvent.click(rowOf("Palmer"));
    expect(within(panelOf("AM")).getByRole("img", { name: shortlistedLabel })).toBeTruthy();
  });
});

describe("the tabs", () => {
  it("the title plate carries Players, chosen, and Stat race, which shows the plate alone for now", async () => {
    openScouting();
    await screen.findByRole("table");
    const players = screen.getByRole("button", { name: scoutingTabWords.players });
    expect(players.getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(screen.getByRole("button", { name: scoutingTabWords.statRace }));
    expect(screen.queryByRole("table")).toBeNull();
    expect(screen.getByRole("heading", { level: 1 }).textContent).toBe("Scouting");
  });
});

describe("replacing a man, from the Squad tab's Replace him (S08.45)", () => {
  const SQUAD = [
    { playerId: 11, playerName: "Collins" },
    { playerId: 12, playerName: "Keane" },
  ];
  const signing = { ...WITH_FIGURES, actions: new Map<number, CardAction>([[RICE.playerId, { kind: "pickUp", squad: SQUAD, full: true }]]) };
  const openReplacing = (search: string) => openApp(`${SCOUTING_PATH}${search}`, manager, { scouting: signing });
  const pickRice = async () => userEvent.click(await screen.findByRole("button", { name: selectPlayerLabel("Rice", "CDM") }));
  const goes = () => screen.getByRole<HTMLSelectElement>("combobox", { name: whoGoesLabel });

  it("opens on his position's free agents, and signs one with him going", async () => {
    const app = openReplacing("?replacing=11&position=CDM");
    await pickRice();
    expect(lastAsk(app)[1]).toEqual({ availability: "freeAgents", position: "CDM", clubId: null });
    expect(goes().value).toBe("11");
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    await userEvent.click(screen.getByRole("button", { name: pickUpWords })); // asked first (S08.59)
    expect(app.scouting.waiverChanges.pickUp).toHaveBeenCalledExactlyOnceWith(league.leagueId, RICE.playerId, 11);
    expect(await screen.findByText(signedHimWords("Rice", "Collins"))).toBeTruthy(); // and his panel says so (S08.60)
  });

  it("lets the manager name another instead", async () => {
    const app = openReplacing("?replacing=11&position=CDM");
    await pickRice();
    await userEvent.selectOptions(goes(), "Keane");
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    await userEvent.click(screen.getByRole("button", { name: pickUpWords })); // asked first (S08.59)
    expect(app.scouting.waiverChanges.pickUp).toHaveBeenCalledExactlyOnceWith(league.leagueId, RICE.playerId, 12);
  });

  it("S08.59: keeps the Drop list while Sign asks, so the buttons under it stay put, and asks about the man named last", async () => {
    openReplacing("?replacing=11&position=CDM");
    await pickRice();
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(screen.getByText(confirmSignWords("Rice", "Collins"))).toBeTruthy();
    await userEvent.selectOptions(goes(), "Keane");
    expect(screen.getByText(confirmSignWords("Rice", "Keane"))).toBeTruthy();
  });

  it("names nobody for a man not in the squad, and drops a position no league has", async () => {
    const app = openReplacing("?replacing=99&position=XX");
    await pickRice();
    expect(lastAsk(app)[1].position).toBeNull();
    expect(goes().value).toBe("");
  });
});
