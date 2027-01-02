// Comparing two players on Scouting (#373, spec/19 The players list; the approved picture, #1028):
// a selected player's Compare with another…, then a second row, or Compare with your [position],
// puts the two side by side: points, minutes, and the first's area's stats with each one's total,
// per 90 and bar, then the first's pickup or claim (Craig, 9 Nov 2026, on #1028, answers 1 and 4).

import { screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useRef } from "react";
import { describe, expect, it, vi } from "vitest";
import { categoryName } from "../../../convex/scoring/categories";
import { per90Stats } from "../../../convex/scouting/per90Figures";
import { DAY_MS, MINUTE_MS } from "../../../convex/shared/time";
import { bidsClosedWords, confirmSignWords, pickUpWords, promisedDropWords, signedHimWords } from "../../../src/playerCard/words";
import { statFigure } from "../../../src/shared/figures";
import { freeAgentWords } from "../../../src/shared/words";
import { scoutNamedWords } from "../../../src/scouting/scouts/words";
import {
  availabilityWords,
  clearComparisonWords,
  clubLabel,
  columns,
  COMPARE_TITLE,
  COMPARE_YOURS_TITLE,
  compareNoteWords,
  compareTakeWords,
  compareWithAnotherWords,
  compareWithYourWords,
  comparingWords,
  noFigureWords,
  onWaiversWords,
  panelMinutesWords,
  percentileLabel,
  pickSecondWords,
  scoutingTabWords,
  seasonPointsColumn,
  yoursWords,
} from "../../../src/scouting/words";
import type { ScoutingData } from "../../support/src/scouting.harness";
import { HELD, openOnAll, PALMER, RICE, rowOf, SAKA, turnTheMinute } from "../../support/src/scoutingScreen.harness";
import { league } from "../../support/src/shell.harness";

describe("comparing two players", () => {
  /** Saka 4 goals in 720 minutes, Palmer 6 in 765: both attacking midfielders, ranked. */
  const TOTALS: ScoutingData["totals"] = {
    [SAKA.playerId]: { goals_scored: 4, assists: 2, minutes: 720 },
    [PALMER.playerId]: { goals_scored: 6, minutes: 765 },
  };
  const openToCompare = (data: Partial<ScoutingData> = {}) => openOnAll({ ...HELD, totals: TOTALS, ...data });
  /** Selects `first`, presses Compare with another… on his panel, then picks `second`'s row. */
  const compare = async (first: string, second: string) => {
    await userEvent.click(rowOf(first));
    await userEvent.click(screen.getByRole("button", { name: compareWithAnotherWords }));
    await userEvent.click(rowOf(second));
  };
  const panel = (title = COMPARE_TITLE) => screen.getByRole("region", { name: title });
  const comparisonTable = () => within(panel()).getByRole("table");
  /** The heads naming each player, and who holds him. */
  const playerHeads = () =>
    within(comparisonTable())
      .getAllByRole("columnheader")
      .filter((head) => head.getAttribute("scope") === "colgroup")
      .map((head) => head.textContent);
  const cellsOf = (label: string) =>
    within(within(comparisonTable()).getByRole("rowheader", { name: label }).closest("tr")!)
      .getAllByRole("cell")
      .map((cell) => cell.textContent);

  it("nothing is compared, or asked for, until a second player is picked", async () => {
    const app = await openToCompare();
    await userEvent.click(rowOf("Saka"));
    expect(screen.queryByRole("region", { name: COMPARE_TITLE })).toBeNull();
    expect(app.scouting.useComparison.mock.lastCall![1]).toBeNull();
  });

  it("Compare with another… asks for a second row, and pressed again stops asking", async () => {
    const app = await openToCompare();
    await userEvent.click(rowOf("Saka"));
    const button = screen.getByRole("button", { name: compareWithAnotherWords });
    await userEvent.click(button);
    expect(button.getAttribute("aria-pressed")).toBe("true");
    expect(screen.getByText(pickSecondWords("Saka"))).toBeTruthy();

    await userEvent.click(button);
    expect(screen.queryByText(pickSecondWords("Saka"))).toBeNull();
    await userEvent.click(rowOf("Palmer"));
    expect(app.scouting.useComparison.mock.lastCall![1]).toBeNull();
  });

  it("before the new season's first match, names the points row by last season, as the list does (#956)", async () => {
    await openToCompare({ pointsSeason: 2025 });
    await compare("Saka", "Palmer");
    expect(cellsOf(seasonPointsColumn(2025).short)).toEqual([noFigureWords, noFigureWords]);
    expect(seasonPointsColumn(2025).short).toBe("Pts 25/26");
    expect(cellsOf(panelMinutesWords("season", 2025))).toEqual(["720", "765"]);
  });

  it("the two are asked for and shown side by side: points, minutes, and the first's area's stats, each one's total, per 90 and bar", async () => {
    const app = await openToCompare();
    await compare("Saka", "Palmer");

    expect(app.scouting.useComparison.mock.lastCall!).toEqual([league.leagueId, [SAKA.playerId, PALMER.playerId], null, "season"]);
    expect(playerHeads()).toEqual(["Saka (Saka Potatoes)", "Palmer (Kroos Control)"]);
    expect(cellsOf(columns.roleFit.long)).toEqual([noFigureWords, noFigureWords]);
    expect(cellsOf(columns.seasonPoints.short)).toEqual([noFigureWords, noFigureWords]);
    expect(cellsOf(panelMinutesWords("season", null))).toEqual(["720", "765"]);
    const rows = within(comparisonTable()).getAllByRole("rowheader").slice(3).map((head) => head.textContent);
    expect(rows).toEqual(per90Stats("attackingMidfield", null).map((stat) => categoryName(stat)));
    // Saka's 4 in 720 is 0.5 a match, below Palmer's 6 in 765, so half the ranked are at or below him.
    expect(cellsOf(categoryName("goals_scored"))).toEqual(["4", statFigure(0.5), "", "6", statFigure((6 / 765) * 90), ""]);
    const goalsRow = within(comparisonTable()).getByRole("rowheader", { name: categoryName("goals_scored") }).closest("tr")!;
    expect(within(goalsRow).getAllByRole("img").map((bar) => bar.getAttribute("aria-label"))).toEqual(
      [50, 100].map((percentile) => percentileLabel(percentile, "attackingMidfield")),
    );
    expect(within(panel()).getByText(compareNoteWords("attackingMidfield", "season"))).toBeTruthy();
  });

  it("gives each one's stars in the role he suits best once they show, and offers a scout on the first while his are hidden", async () => {
    const app = await openToCompare({ scouts: { stars: new Map([[PALMER.playerId, [{ area: "attackingMidfield", role: "number10", stars: 4 }]]]) } });
    await compare("Saka", "Palmer");
    const suits = within(comparisonTable()).getByRole("rowheader", { name: columns.roleFit.long }).closest("tr")!;
    expect(within(suits).getAllByRole("img")).toHaveLength(1);
    await userEvent.click(within(panel()).getByRole("button", { name: scoutNamedWords("Saka") }));
    expect(app.scouting.sendScout).toHaveBeenCalledWith(league.leagueId, SAKA.playerId);
  });

  it("a free agent is said to be one, and the manager's own player his", async () => {
    await openToCompare({ players: [{ ...SAKA, ownerTeamName: league.teamName }, RICE, PALMER] });
    await compare("Saka", "Rice");
    expect(playerHeads()).toEqual([`Saka (${yoursWords})`, `Rice (${freeAgentWords})`]);
  });

  it.each([
    { name: "still to settle, when they do", at: Date.now() + DAY_MS, closed: false },
    { name: "closed but not settled, that they have (S08.39)", at: Date.now() - 2 * MINUTE_MS, closed: true },
  ])("S08.35: a released player is said to be released as the list says it, never a free agent: his bids $name", async ({ at, closed }) => {
    const firstRun = { at, skippedIf: null };
    await openToCompare({ players: [SAKA, { ...RICE, onWaivers: { firstRun } }, PALMER] });
    await compare("Saka", "Rice");
    expect(playerHeads()).toEqual(["Saka (Saka Potatoes)", `Rice (${onWaiversWords(firstRun, closed)})`]);
  });

  it("says so while the comparison loads", async () => {
    await openToCompare({ comparing: true });
    await compare("Saka", "Palmer");
    expect(within(panel()).getByRole("status").textContent).toBe(comparingWords);
  });

  it("Clear drops the comparison", async () => {
    const app = await openToCompare();
    await compare("Saka", "Palmer");
    await userEvent.click(within(panel()).getByRole("button", { name: clearComparisonWords }));
    expect(screen.queryByRole("region", { name: COMPARE_TITLE })).toBeNull();
    expect(app.scouting.useComparison.mock.lastCall![1]).toBeNull();
  });

  it("a row clicked while two are compared drops the comparison and opens his panel", async () => {
    await openToCompare();
    await compare("Saka", "Palmer");
    await userEvent.click(rowOf("Rice"));
    expect(rowOf("Rice").getAttribute("aria-current")).toBe("true");
    expect(screen.queryByRole("region", { name: COMPARE_TITLE })).toBeNull();
    expect(screen.getByRole("button", { name: compareWithAnotherWords })).toBeTruthy();
  });

  it("the comparison stays while a filter hides one of them", async () => {
    const app = await openToCompare();
    await compare("Saka", "Palmer");
    await userEvent.selectOptions(screen.getByRole("combobox", { name: clubLabel }), "Arsenal");
    expect(app.scouting.useComparison.mock.lastCall![1]).toEqual([SAKA.playerId, PALMER.playerId]);
    expect(playerHeads()).toEqual(["Saka (Saka Potatoes)", "Palmer (Kroos Control)"]);
  });
});

describe("compare with your player (Craig, 9 Nov 2026, on #1028, answers 1 and 4)", () => {
  /** The manager holds Saka; Rice, a free agent, is compared with him. */
  const YOURS: ScoutingData["yours"] = { player: { position: "CM", playerId: SAKA.playerId, name: "Saka" }, squadFull: false };
  const SQUAD = [{ playerId: SAKA.playerId, playerName: "Saka" }];
  const open = (data: Partial<ScoutingData> = {}) =>
    openOnAll({ ...HELD, yours: YOURS, actions: new Map([[RICE.playerId, { kind: "pickUp", squad: SQUAD, full: false }]]), ...data });
  const compareWithYours = async () => {
    await userEvent.click(rowOf("Rice"));
    await userEvent.click(screen.getByRole("button", { name: compareWithYourWords("CM", "Saka") }));
  };

  it("his panel names your player at his position, and pressing it compares the two", async () => {
    const app = await open();
    await compareWithYours();
    expect(app.scouting.useComparison.mock.lastCall![1]).toEqual([RICE.playerId, SAKA.playerId]);
    expect(screen.getByRole("region", { name: COMPARE_YOURS_TITLE })).toBeTruthy();
  });

  it("stays up as his stars come in hidden, asking for the same things each time it draws", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const app = await open();
    // A live read holds a hook of React's own, so one asked for only now and then takes the page
    // down. Put in while the other tab is open, so the Players tab draws afresh with it.
    const { useMyScouts, useStarsOf } = app.scouting;
    const scouts = useMyScouts(league.leagueId);
    await userEvent.click(screen.getByRole("button", { name: scoutingTabWords.statRace }));
    useMyScouts.mockImplementation(() => useRef(scouts).current);
    useStarsOf.mockReturnValue(undefined);
    await userEvent.click(screen.getByRole("button", { name: scoutingTabWords.players }));
    await userEvent.click(await screen.findByRole("radio", { name: availabilityWords.all }));
    await compareWithYours();
    useStarsOf.mockReturnValue(null);
    turnTheMinute(app);
    expect(screen.getByRole("region", { name: COMPARE_YOURS_TITLE })).toBeTruthy();
  });

  it("with no player of yours at his position, only Compare with another… shows", async () => {
    await open({ yours: { player: null, squadFull: false } });
    await userEvent.click(rowOf("Rice"));
    expect(screen.queryByRole("button", { name: /Compare with your/ })).toBeNull();
    expect(screen.getByRole("button", { name: compareWithAnotherWords })).toBeTruthy();
  });

  it("with room in the squad, Pick up drops nobody", async () => {
    const app = await open();
    await compareWithYours();
    await userEvent.click(within(screen.getByRole("region", { name: COMPARE_YOURS_TITLE })).getByRole("button", { name: compareTakeWords("pickUp", "Rice", null) }));
    expect(app.scouting.waiverChanges.pickUp).toHaveBeenCalledWith(league.leagueId, RICE.playerId, null);
  });

  it("with the squad full, it drops your player", async () => {
    const app = await open({ yours: { ...YOURS, squadFull: true } });
    await compareWithYours();
    await userEvent.click(screen.getByRole("button", { name: compareTakeWords("pickUp", "Rice", "Saka") }));
    expect(screen.getByText(confirmSignWords("Rice", "Saka"))).toBeTruthy(); // asked first (S08.59)
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(app.scouting.waiverChanges.pickUp).toHaveBeenCalledWith(league.leagueId, RICE.playerId, SAKA.playerId);
  });

  it("S08.60: says he is yours and who went, once there is nobody left to sign here", async () => {
    await open({ yours: { ...YOURS, squadFull: true } });
    await compareWithYours();
    await userEvent.click(screen.getByRole("button", { name: compareTakeWords("pickUp", "Rice", "Saka") }));
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(await within(screen.getByRole("region", { name: COMPARE_YOURS_TITLE })).findByText(signedHimWords("Rice", "Saka"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: pickUpWords })).toBeNull();
  });

  it("with the squad full, the drop stays on the button as the minute turns and his answer reloads (#1777)", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const app = await open({ yours: { ...YOURS, squadFull: true } });
    await compareWithYours();
    turnTheMinute(app);
    await userEvent.click(screen.getByRole("button", { name: compareTakeWords("pickUp", "Rice", "Saka") }));
    expect(screen.getByText(confirmSignWords("Rice", "Saka"))).toBeTruthy(); // asked first (S08.59)
    await userEvent.click(screen.getByRole("button", { name: pickUpWords }));
    expect(app.scouting.waiverChanges.pickUp).toHaveBeenCalledWith(league.leagueId, RICE.playerId, SAKA.playerId);
  });

  it("a player on waivers is claimed the same way", async () => {
    const app = await open({ yours: { ...YOURS, squadFull: true }, actions: new Map([[RICE.playerId, { kind: "claim", firstRun: null, squad: SQUAD, full: false, closed: false, order: "reverseStandings", wonBid: false, bids: [], promised: [] }]]) });
    await compareWithYours();
    await userEvent.click(screen.getByRole("button", { name: compareTakeWords("claim", "Rice", "Saka") }));
    expect(app.scouting.waiverChanges.claim).toHaveBeenCalledWith(league.leagueId, RICE.playerId, SAKA.playerId);
  });

  it("S08.57: a bid here that drops a man in a trade under review is warned of, and still offered", async () => {
    await open({ yours: { ...YOURS, squadFull: true }, actions: new Map([[RICE.playerId, { kind: "claim", firstRun: null, squad: SQUAD, full: false, closed: false, order: "reverseStandings", wonBid: false, bids: [], promised: [SAKA.playerId] }]]) });
    await compareWithYours();
    expect(screen.getByText(promisedDropWords("Saka"))).toBeTruthy();
    expect(screen.getByRole("button", { name: compareTakeWords("claim", "Rice", "Saka") })).toBeTruthy();
  });

  it("S08.39: a player whose bids have closed offers no bid, and says so", async () => {
    const firstRun = { at: Date.now() - 2 * MINUTE_MS, skippedIf: null };
    await open({ actions: new Map([[RICE.playerId, { kind: "claim", firstRun, squad: SQUAD, full: false, closed: true, order: "reverseStandings", wonBid: false, bids: [], promised: [] }]]) });
    await compareWithYours();
    expect(screen.getByText(bidsClosedWords("Rice"))).toBeTruthy();
    expect(screen.queryByRole("button", { name: compareTakeWords("claim", "Rice", null) })).toBeNull();
  });
});
