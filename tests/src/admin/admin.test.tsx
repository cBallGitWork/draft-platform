// The admin's dashboard (#87; spec/06 The admin oversees them): reached from Your leagues by the
// admin alone; the queue of new signings and starts waiting; approving a club; how starts count;
// the tabs and what waits on each; and correcting any player's positions.

import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { admin, commissioner, expectNotOffered, expectSentToLeagues, openApp } from "../../support/src/shell.harness";
import { pressAndSayYes } from "../../support/src/confirm";
import type { AdminData } from "../../support/src/admin.harness";
import { EMPTY_QUEUE, fakeAdmin } from "../../support/src/admin.harness";
import { PositionsTab } from "../../../src/admin/positionsTab/PositionsTab";

import { ADMIN_PATH, ADMIN_SETTINGS_PATH } from "../../../src/admin/paths";
import { thresholdRefusals } from "../../../convex/positions/positionSettings";
import { ADMIN_TITLE, adminTabsLabel, clubsTabWords, loadingWords, matchesTabWords, positionsTabWords, saveWords, searchingWords, tabWaitingLabel, testTabWords } from "../../../src/admin/words";
import {
  allWords,
  approveClubAsked,
  approveClubWords,
  approveStartsWords,
  areaLabel,
  asFeedWords,
  nameShownLabel,
  nameShownWords,
  setNameShownWords,
  clubLabel,
  clubWaitingWords,
  confirmLabelWords,
  filterWords,
  findAnyWords,
  flaggedChipWords,
  flaggedWords,
  giveLabel,
  keepWords,
  labelWords,
  noAreaWords,
  nothingWaitingWords,
  openPlayerLabel,
  positionsListLabel,
  proposedWords,
  removedWords,
  removeLabel,
  setAreaWords,
  setPositionLabel,
  startsTableLabel,
  waitingTitle,
} from "../../../src/admin/positionsTab/words";
import { cancelWords } from "../../../src/shared/controls/words";
import { countAtOnceAsked, flagAfterLabel, removeAfterLabel, switchModeWords, thresholdsTitle } from "../../../src/admin/settingsTab/words";
import { AREA_WORDS, noneFoundWords } from "../../../src/shared/words";
import { dayWords } from "../../../src/shared/when/words";
import { refusals } from "../../../convex/shared/leagueAccess";

const ARSENAL_CLUB = { clubId: 3, name: "Arsenal", colours: { primary: "#E50107", secondary: "#FFFFFF", pattern: "plain" as const } };
const NEWCASTLE_CLUB = { clubId: 4, name: "Newcastle", colours: { primary: "#241F20", secondary: "#FFFFFF", pattern: "stripes" as const } };
const LEEDS = { clubId: 7, name: "Leeds", colours: { primary: "#FFFFFF", secondary: "#1D428A", pattern: "plain" as const } };
const STEUR = { playerId: 1, name: "Steur", fullName: "Jacob Steur", clubId: NEWCASTLE_CLUB.clubId };
const BARNES = { playerId: 2, name: "Barnes", fullName: "Harvey Barnes", clubId: NEWCASTLE_CLUB.clubId };
const WOLTEMADE = { playerId: 3, name: "Woltemade", fullName: "Nick Woltemade", clubId: NEWCASTLE_CLUB.clubId };
const GORDON = { playerId: 5, name: "Gordon", fullName: "Anthony Gordon", clubId: NEWCASTLE_CLUB.clubId };
const NOT_WAITING = { playerId: 6, name: "Saka", fullName: "Bukayo Saka", clubId: ARSENAL_CLUB.clubId };
const OKAFOR = { playerId: 9, name: "Okafor", fullName: "Chidi Okafor", clubId: NEWCASTLE_CLUB.clubId };
const LABEL = "Centre Central Midfielder";
const THRESHOLDS = { flagAfter: 3, removeAfter: 6 };
const PROPOSED = [{ position: "ST" as const, starts: 4 }];
const THIS_SEASON = Date.now();
const DATA = {
  queue: {
    newSignings: [{ ...STEUR, positions: ["CM"], label: LABEL }],
    unplaced: [{ ...OKAFOR, positions: [] }],
    waiting: [{ ...BARNES, positions: ["W"], proposals: PROPOSED }],
    flagged: [{ ...WOLTEMADE, positions: ["CAM", "ST"], position: "ST", startsElsewhere: 4 }],
    removed: [{ ...GORDON, positions: ["CM"], position: "W" }],
    clubs: [ARSENAL_CLUB, NEWCASTLE_CLUB],
    approveMode: "proposals",
    thresholds: THRESHOLDS,
  },
  found: [{ ...NOT_WAITING, positions: [{ position: "W", source: "starts", confirmed: true, flaggedElsewhere: null }], unplacedArea: null }],
  panels: {
    [STEUR.playerId]: { label: LABEL, positions: [{ position: "CM", source: "label", confirmed: false, flaggedElsewhere: null }] },
    [BARNES.playerId]: {
      positions: [{ position: "W", source: "starts", confirmed: true, flaggedElsewhere: null }],
      proposals: ["ST"],
      starts: [
        { position: "W", starts: 9, last: { kickoff: THIS_SEASON, gameweek: 9 } },
        { position: "ST", starts: 4, last: { kickoff: Date.UTC(2020, 4, 5, 12), gameweek: 30 } },
      ],
    },
    [WOLTEMADE.playerId]: {
      positions: [
        { position: "ST", source: "starts", confirmed: true, flaggedElsewhere: 4 },
        { position: "CAM", source: "label", confirmed: false, flaggedElsewhere: null },
      ],
    },
    [GORDON.playerId]: { positions: [{ position: "CM", source: "admin", confirmed: true, flaggedElsewhere: null }], removed: ["W"] },
    [NOT_WAITING.playerId]: { positions: [{ position: "W", source: "starts", confirmed: true, flaggedElsewhere: null }] },
  },
} satisfies AdminData;
const openDashboard = (data: AdminData = DATA) => openApp(ADMIN_PATH, admin, { admin: data });
const openSettingsTab = () => openApp(ADMIN_SETTINGS_PATH, admin, { admin: DATA });
/** The panel the thresholds are typed and saved in. */
const thresholdsPanel = async () => within(await screen.findByRole("region", { name: thresholdsTitle }));

describe("reaching the dashboard", () => {
  it("the admin opens it from Your leagues", async () => {
    const app = openApp(LEAGUES_PATH, admin);
    await userEvent.click(await screen.findByRole("link", { name: ADMIN_TITLE }));
    expect(await screen.findByRole("heading", { level: 1, name: ADMIN_TITLE })).toBeTruthy();
    expect(app.path()).toBe(ADMIN_PATH);
  });

  it("anyone else isn't offered it, and is sent back to Your leagues if they go there", async () => {
    await expectNotOffered(ADMIN_TITLE, commissioner);
    await expectSentToLeagues(ADMIN_PATH, commissioner);
  });
});

describe("the tabs", () => {
  const tabs = async () => within(await screen.findByRole("navigation", { name: adminTabsLabel }));

  it("#2271: count what waits on Positions and on Clubs, and say nothing on a tab with nothing", async () => {
    openDashboard({ queue: { ...DATA.queue, clubs: [ARSENAL_CLUB, { clubId: 999, name: "Wrexham", colours: null }] } });
    const nav = await tabs();
    expect(nav.getByRole("link", { name: tabWaitingLabel(positionsTabWords, 5) })).toBeTruthy();
    expect(nav.getByRole("link", { name: tabWaitingLabel(clubsTabWords, 1) })).toBeTruthy();
    expect(nav.getByRole("link", { name: matchesTabWords })).toBeTruthy();
  });

  it("S20.25: Test is among them only while test mode is on", async () => {
    openDashboard();
    expect((await tabs()).queryByRole("link", { name: testTabWords })).toBeNull();
    cleanup();
    openDashboard({ ...DATA, testMode: true });
    expect((await tabs()).getByRole("link", { name: testTabWords })).toBeTruthy();
  });
});

const waitingList = async () => within(await screen.findByRole("region", { name: waitingTitle }));
const openRow = async (player: typeof STEUR) =>
  userEvent.click((await waitingList()).getByRole("button", { name: openPlayerLabel(player.fullName, NEWCASTLE_CLUB.name) }));
/** Opens a player's row, and gives his panel. */
async function openPlayer(player: typeof STEUR) {
  await openRow(player);
  return panelOf(player);
}
const panelOf = async (player: typeof STEUR) => within(await screen.findByRole("region", { name: player.fullName }));

describe("the list of who waits", () => {
  it("#2271: holds every kind, each with his positions, why he waits and what", async () => {
    openDashboard();
    const table = within((await waitingList()).getByRole("table"));
    const waits = (words: string) => within(table.getByText(words).closest("tr")!);
    expect(waits(labelWords(LABEL)).getByText(STEUR.fullName)).toBeTruthy();
    expect(waits(setAreaWords).getByText(OKAFOR.fullName)).toBeTruthy();
    expect(waits(proposedWords(PROPOSED)).getByText(BARNES.fullName)).toBeTruthy();
    expect(waits(flaggedWords("ST", 4, THRESHOLDS)).getByText(WOLTEMADE.fullName)).toBeTruthy();
    expect(waits(flaggedWords("ST", 4, THRESHOLDS)).getByText("AM")).toBeTruthy();
    expect(waits(removedWords("W", THRESHOLDS)).getByText(GORDON.fullName)).toBeTruthy();
  });

  it("the filters count each kind, and show one alone", async () => {
    openDashboard();
    const waiting = await waitingList();
    expect(waiting.getByRole("button", { name: `${allWords} 5` }).getAttribute("aria-pressed")).toBe("true");
    await userEvent.click(waiting.getByRole("button", { name: `${filterWords.flagged} 1` }));
    expect(waiting.getAllByRole("row")).toHaveLength(2);
    expect(await panelOf(WOLTEMADE)).toBeTruthy();
  });

  it("says so when nothing waits", async () => {
    openDashboard({ queue: EMPTY_QUEUE });
    expect(await screen.findByText(nothingWaitingWords)).toBeTruthy();
  });

  it("once the player open is dealt with, the one who takes his place opens", async () => {
    const app = openDashboard();
    const barnes = await openPlayer(BARNES);
    app.admin.useQueue.mockReturnValue({ ...DATA.queue, waiting: [] });
    await userEvent.click(barnes.getByRole("button", { name: approveStartsWords(BARNES.name) }));
    // The fake queue isn't live, so another press on his row has the tab read it again.
    await openRow(BARNES);
    expect(await panelOf(WOLTEMADE)).toBeTruthy();
  });

  it("#4171 Done: the player open stays open as another arrives above him, with none pressed and after one is dealt with", async () => {
    const signing = (code: number, fullName: string) => ({ playerId: code, name: fullName, fullName, clubId: NEWCASTLE_CLUB.clubId, positions: ["CM" as const], label: LABEL });
    const seam = fakeAdmin(DATA);
    const tab = render(<PositionsTab seam={seam} />);
    /** The queue becomes `newSignings`, Okafor placed, and the rest as before, as the live queue would. */
    const signingsBecome = (newSignings: ReturnType<typeof signing>[]) => {
      seam.useQueue.mockReturnValue({ ...DATA.queue, newSignings, unplaced: [] });
      tab.rerender(<PositionsTab seam={seam} />);
    };
    expect(await panelOf(STEUR)).toBeTruthy(); // the first waiting is open, none pressed
    signingsBecome([signing(10, "Adams"), ...DATA.queue.newSignings]);
    expect(await panelOf(STEUR)).toBeTruthy();
    signingsBecome([signing(10, "Adams")]); // Steur dealt with: the one in his place opens
    expect(await panelOf(BARNES)).toBeTruthy();
    signingsBecome([signing(11, "Abbott"), signing(10, "Adams")]);
    expect(await panelOf(BARNES)).toBeTruthy();
  });
});

describe("a player's panel", () => {
  it("#87 Done: a new signing's shows his label and links to read up on him, and Confirm approves him", async () => {
    const app = openDashboard();
    const steur = await panelOf(STEUR); // the first waiting is open
    expect(steur.getByText(LABEL)).toBeTruthy();
    const links = steur.getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Transfermarkt", "FotMob", "Understat"]);
    expect(links[0].getAttribute("href")).toContain(encodeURIComponent("site:transfermarkt.co.uk Jacob Steur"));

    await userEvent.click(steur.getByRole("button", { name: confirmLabelWords }));
    expect(app.admin.approvePlayer).toHaveBeenCalledExactlyOnceWith(STEUR.playerId);
  });

  it("one whose starts wait shows them, a last one from another season by its day, and Approve approves him", async () => {
    const app = openDashboard();
    const barnes = await openPlayer(BARNES);
    const starts = within(barnes.getByRole("table", { name: startsTableLabel(BARNES.name) })).getAllByRole("row");
    expect(starts.slice(1).map((row) => row.textContent)).toEqual(["W9GW9", `ST4${dayWords(Date.UTC(2020, 4, 5, 12))}`]);
    expect(within(barnes.getByRole("list", { name: positionsListLabel(BARNES.name) })).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "Wfrom his starts, approved✕",
      "STfrom his startsProposed",
    ]);
    await userEvent.click(barnes.getByRole("button", { name: approveStartsWords(BARNES.name) }));
    expect(app.admin.approvePlayer).toHaveBeenCalledExactlyOnceWith(BARNES.playerId);
  });

  it("shows each position, where it came from, and whether it's flagged or unconfirmed; Keep sets the flagged one", async () => {
    const app = openDashboard();
    const woltemade = await openPlayer(WOLTEMADE);
    expect(within(woltemade.getByRole("list", { name: positionsListLabel(WOLTEMADE.name) })).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      `STfrom his starts, approved${flaggedChipWords(4)}✕`,
      "AMfrom his labelUnconfirmed✕",
    ]);
    await userEvent.click(woltemade.getByRole("button", { name: keepWords("ST") }));
    expect(app.admin.setPosition).toHaveBeenCalledExactlyOnceWith(WOLTEMADE.playerId, "ST");
  });

  it("Keep gives a removed position back", async () => {
    const app = openDashboard();
    await userEvent.click((await openPlayer(GORDON)).getByRole("button", { name: keepWords("W") }));
    expect(app.admin.setPosition).toHaveBeenCalledExactlyOnceWith(GORDON.playerId, "W");
  });

  it("removes a position, and sets one he hasn't got, SS among them", async () => {
    const app = openDashboard();
    const woltemade = await openPlayer(WOLTEMADE);
    await userEvent.click(woltemade.getByRole("button", { name: removeLabel("CAM", WOLTEMADE.name) }));
    expect(app.admin.removePosition).toHaveBeenCalledExactlyOnceWith(WOLTEMADE.playerId, "CAM");

    const give = woltemade.getByRole("combobox", { name: giveLabel });
    expect(within(give).queryByRole("option", { name: "ST" })).toBeNull();
    await userEvent.selectOptions(give, "SS");
    await userEvent.click(woltemade.getByRole("button", { name: setPositionLabel }));
    expect(app.admin.setPosition).toHaveBeenCalledExactlyOnceWith(WOLTEMADE.playerId, "SS");
    expect(woltemade.queryByRole("combobox", { name: areaLabel })).toBeNull();
  });

  it("S06.13: the list reads DM, and choosing it saves the stored CDM", async () => {
    const app = openDashboard();
    const woltemade = await openPlayer(WOLTEMADE);
    const give = woltemade.getByRole("combobox", { name: giveLabel });
    expect(within(give).queryByRole("option", { name: "CDM" })).toBeNull();
    await userEvent.selectOptions(give, within(give).getByRole("option", { name: "DM" }));
    await userEvent.click(woltemade.getByRole("button", { name: setPositionLabel }));
    expect(app.admin.setPosition).toHaveBeenCalledExactlyOnceWith(WOLTEMADE.playerId, "CDM");
  });

  it("#911: sets the area a player no feed has placed counts towards, and clears it", async () => {
    const app = openDashboard({ ...DATA, panels: { [OKAFOR.playerId]: { unplacedArea: "defence" } } });
    const okafor = await openPlayer(OKAFOR);
    const area = okafor.getByRole("combobox", { name: areaLabel });
    expect((area as HTMLSelectElement).value).toBe("defence");
    for (const choice of [AREA_WORDS.midfield, noAreaWords]) {
      await userEvent.selectOptions(area, choice);
      await userEvent.click(okafor.getByRole("button", { name: setAreaWords }));
    }
    expect(app.admin.setUnplacedArea.mock.calls).toEqual([
      [OKAFOR.playerId, "midfield"],
      [OKAFOR.playerId, null],
    ]);
  });

  it("S04.64: sets by hand whether his name shows full or short, and goes back to Sportmonks'", async () => {
    const app = openDashboard({ ...DATA, panels: { [OKAFOR.playerId]: { wholeName: { feed: true, byHand: "cut" } } } });
    const okafor = await openPlayer(OKAFOR);
    const shown = okafor.getByRole("combobox", { name: nameShownLabel });
    expect(within(shown).getByRole("option", { name: nameShownWords.cut })).toHaveProperty("selected", true);
    for (const choice of [nameShownWords.whole, asFeedWords(true)]) {
      await userEvent.selectOptions(shown, choice);
      await userEvent.click(okafor.getByRole("button", { name: setNameShownWords }));
    }
    expect(app.admin.setNameByHand.mock.calls).toEqual([
      [OKAFOR.playerId, "whole"],
      [OKAFOR.playerId, null],
    ]);
  });

  it("shows why a change was refused, in his panel", async () => {
    const app = openDashboard();
    app.admin.approvePlayer.mockResolvedValueOnce(refusals.notAdmin);
    const steur = await panelOf(STEUR);
    await userEvent.click(steur.getByRole("button", { name: confirmLabelWords }));
    expect((await steur.findByRole("alert")).textContent).toBe(refusals.notAdmin);
  });
});

describe("approving a club", () => {
  it("offers the club with most waiting first, and approves the one chosen, whole", async () => {
    const app = openDashboard();
    const menu = (await screen.findByRole("combobox", { name: clubLabel })) as HTMLSelectElement;
    expect([...menu.options].map((option) => option.textContent)).toEqual([clubWaitingWords(NEWCASTLE_CLUB.name, 2), clubWaitingWords(ARSENAL_CLUB.name, 0)]);
    await userEvent.selectOptions(menu, ARSENAL_CLUB.name);
    await pressAndSayYes(approveClubWords, approveClubAsked(ARSENAL_CLUB.name));
    expect(app.admin.approveClub).toHaveBeenCalledExactlyOnceWith(ARSENAL_CLUB.clubId);
  });

  it("#649 when the club chosen leaves the list, approves the club the menu shows instead", async () => {
    const app = openDashboard();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: clubLabel }), ARSENAL_CLUB.name);
    const arsenalGone = { ...DATA.queue, newSignings: [], waiting: [], clubs: [LEEDS, NEWCASTLE_CLUB] };
    app.admin.useQueue.mockReturnValue(arsenalGone);
    // The fake queue isn't live, so another press has the tab read the queue again.
    await userEvent.click((await waitingList()).getByRole("button", { name: `${filterWords.removed} 1` }));
    await waitFor(() => expect(app.admin.useQueue).toHaveLastReturnedWith(arsenalGone));

    const menu = screen.getByRole("combobox", { name: clubLabel }) as HTMLSelectElement;
    expect(menu.selectedOptions[0].textContent).toBe(LEEDS.name);
    await pressAndSayYes(approveClubWords, approveClubAsked(LEEDS.name));
    expect(app.admin.approveClub).toHaveBeenCalledExactlyOnceWith(LEEDS.clubId);
  });
});

describe("settings", () => {
  it("shows the thresholds, and saves the ones typed", async () => {
    const app = openSettingsTab();
    const panel = await thresholdsPanel();
    const flagAfter = panel.getByRole("spinbutton", { name: flagAfterLabel });
    const removeAfter = panel.getByRole("spinbutton", { name: removeAfterLabel });
    expect([flagAfter, removeAfter].map((input) => (input as HTMLInputElement).value)).toEqual(["3", "6"]);

    await userEvent.clear(flagAfter);
    await userEvent.type(flagAfter, "2");
    await userEvent.clear(removeAfter);
    await userEvent.type(removeAfter, "5");
    await userEvent.click(panel.getByRole("button", { name: saveWords }));

    expect(app.admin.setChangeThresholds).toHaveBeenCalledExactlyOnceWith({ flagAfter: 2, removeAfter: 5 });
  });

  it("shows why thresholds were refused", async () => {
    const app = openSettingsTab();
    app.admin.setChangeThresholds.mockResolvedValueOnce(thresholdRefusals.removeAfter);
    const panel = await thresholdsPanel();
    await userEvent.click(panel.getByRole("button", { name: saveWords }));
    expect((await panel.findByRole("alert")).textContent).toBe(thresholdRefusals.removeAfter);
  });

  it("shows which way positions from starts are used, and switches to the other way", async () => {
    const app = openSettingsTab();
    expect((await screen.findByRole("radio", { name: switchModeWords.proposals }) as HTMLInputElement).checked).toBe(true);
    const straightAway = screen.getByRole("radio", { name: switchModeWords.countAtOnce });
    await userEvent.click(straightAway);
    await userEvent.click(screen.getByRole("button", { name: cancelWords }));
    expect(app.admin.setApproveMode).not.toHaveBeenCalled();
    await userEvent.click(straightAway);
    await userEvent.click(screen.getByRole("button", { name: countAtOnceAsked.yes }));
    expect(app.admin.setApproveMode).toHaveBeenCalledExactlyOnceWith("countAtOnce");
  });
});

describe("finding any player", () => {
  const find = async (name: string) => userEvent.type(await screen.findByRole("searchbox", { name: findAnyWords }), name);

  it("opens one who isn't waiting, with nothing to approve", async () => {
    openDashboard();
    await find(NOT_WAITING.name);
    const saka = await panelOf(NOT_WAITING);
    expect(saka.getByRole("button", { name: removeLabel("W", NOT_WAITING.name) })).toBeTruthy();
    expect(saka.queryByRole("button", { name: approveStartsWords(NOT_WAITING.name) })).toBeNull();
  });

  it("opens one who is waiting with what waits on him", async () => {
    openDashboard({ ...DATA, found: [{ ...BARNES, positions: [], unplacedArea: null }] });
    await find(BARNES.name);
    expect((await panelOf(BARNES)).getByRole("button", { name: approveStartsWords(BARNES.name) })).toBeTruthy();
  });

  it("says so when no one is found", async () => {
    openDashboard({ ...DATA, found: [] });
    await find("Nobody");
    expect((await waitingList()).getByText(noneFoundWords)).toBeTruthy();
  });
});

describe("while the server answers", () => {
  it("says the queue is loading, to screen readers too", async () => {
    openDashboard({ loading: true });
    await screen.findByRole("heading", { level: 1, name: ADMIN_TITLE });
    expect(screen.getByRole("status").textContent).toBe(loadingWords);
  });

  it("says a search is under way, to screen readers too", async () => {
    openDashboard({ ...DATA, searching: true });
    await userEvent.type(await screen.findByRole("searchbox", { name: findAnyWords }), WOLTEMADE.name);
    expect((await waitingList()).getByRole("status").textContent).toBe(searchingWords);
  });
});
