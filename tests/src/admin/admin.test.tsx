// The admin's dashboard (#87; spec/06 The admin oversees them): reached from Your leagues by the
// admin alone; the queue of new signings and starts waiting; approving a club; how starts count;
// and correcting any player's positions.

import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { describe, expect, it } from "vitest";
import { LEAGUES_PATH } from "../../../src/leagues/paths";
import { admin, commissioner, expectNotOffered, expectSentToLeagues, openApp } from "../../support/src/shell.harness";
import type { AdminData } from "../../support/src/admin.harness";
import { EMPTY_QUEUE } from "../../support/src/admin.harness";
import { descriptionOf } from "../../support/src/describedBy";
import { ADMIN_PATH } from "../../../src/admin/paths";
import { thresholdRefusals } from "../../../convex/positions/positionSettings";
import { STARTS_FOR_A_POSITION } from "../../../convex/positions/positions";
import {
  ADMIN_TITLE,
  approveClubWords,
  approveLabel,
  clubLabel,
  confirmLabel,
  changesTitle,
  findHint,
  findLabel,
  findTitle,
  flagAfterLabel,
  flaggedTitle,
  flaggedWords,
  foundListLabel,
  labelWords,
  loadingWords,
  newSigningsTitle,
  noChangesWords,
  noNewSigningsWords,
  noWaitingWords,
  positionsListLabel,
  proposalsWords,
  removeAfterLabel,
  removeLabel,
  removedTitle,
  removedWords,
  saveThresholdsWords,
  searchingWords,
  setLabel,
  setWords,
  switchModeWords,
  waitingHints,
  waitingTitle,
  noAreaWords,
  unplacedAreaLabel,
} from "../../../src/admin/words";
import { AREA_WORDS } from "../../../src/shared/words";
import { refusals } from "../../../convex/shared/leagueAccess";

const ARSENAL = { code: 3, name: "Arsenal", colours: { primary: "#E50107", secondary: "#FFFFFF", pattern: "plain" as const } };
const NEWCASTLE = { code: 4, name: "Newcastle", colours: { primary: "#241F20", secondary: "#FFFFFF", pattern: "stripes" as const } };
const LEEDS = { code: 7, name: "Leeds", colours: { primary: "#FFFFFF", secondary: "#1D428A", pattern: "plain" as const } };const STEUR = { code: 1, name: "Steur", fullName: "Jacob Steur", clubCode: NEWCASTLE.code, label: "Centre Central Midfielder" };
const BARNES = { code: 2, name: "Barnes", fullName: "Harvey Barnes", clubCode: NEWCASTLE.code, proposals: ["W" as const] };
const WOLTEMADE = { code: 3, name: "Woltemade", fullName: "Nick Woltemade", clubCode: NEWCASTLE.code };
const DATA: AdminData = {
  queue: {
    newSignings: [STEUR],
    waiting: [BARNES],
    flagged: [{ ...WOLTEMADE, position: "ST", startsElsewhere: 4 }],
    removed: [{ code: 5, name: "Gordon", fullName: "Anthony Gordon", clubCode: NEWCASTLE.code, position: "W" }],
    clubs: [ARSENAL, NEWCASTLE],
    approveMode: "proposals",
    thresholds: { flagAfter: 3, removeAfter: 6 },
  },
  found: [
    {
      ...WOLTEMADE,
      positions: [
        { position: "ST", source: "starts", confirmed: true, flaggedElsewhere: 4 },
        { position: "CAM", source: "label", confirmed: false, flaggedElsewhere: null },
      ],
      unplacedArea: null,
    },
  ],
};
const openDashboard = (data: AdminData = DATA) => openApp(ADMIN_PATH, admin, { admin: data });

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

describe("the queue", () => {
  it("#87 Done: a new signing shows his label and links to read up on him, and Confirm approves him", async () => {
    const app = openDashboard();
    const signings = await screen.findByRole("list", { name: newSigningsTitle });
    expect(within(signings).getByText(labelWords(STEUR.label))).toBeTruthy();
    const links = within(signings).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Transfermarkt", "FotMob", "Understat"]);
    expect(links[0].getAttribute("href")).toContain(encodeURIComponent("site:transfermarkt.co.uk Jacob Steur"));

    await userEvent.click(within(signings).getByRole("button", { name: confirmLabel("Steur") }));
    expect(app.admin.approvePlayer).toHaveBeenCalledExactlyOnceWith(STEUR.code);
  });

  it("a man whose starts wait shows what they'd give him, and Approve approves him", async () => {
    const app = openDashboard();
    const waiting = await screen.findByRole("list", { name: waitingTitle });
    expect(within(waiting).getByText(proposalsWords(BARNES.proposals))).toBeTruthy();
    await userEvent.click(within(waiting).getByRole("button", { name: approveLabel("Barnes") }));
    expect(app.admin.approvePlayer).toHaveBeenCalledExactlyOnceWith(BARNES.code);
  });

  it("the starts-waiting hint names the server's starts at a place, in words", () => {
    expect(STARTS_FOR_A_POSITION).toBe(3);
    expect(waitingHints.proposals).toBe("A position needs three starts there. It counts once you approve it."); // one-home-ok: pins the hint word for word
  });

  it("S06.14 the starts-waiting hint is true for the way in use: used straight away, nothing says it needs approving", async () => {
    openDashboard({ queue: { ...EMPTY_QUEUE, approveMode: "countAtOnce" } });
    const waiting = await screen.findByRole("region", { name: waitingTitle });
    expect(within(waiting).getByText("A position needs three starts there. It counts straight away.")).toBeTruthy(); // one-home-ok: pins the hint word for word
    expect(within(waiting).queryByText(waitingHints.proposals)).toBeNull();
  });

  it("says so when nothing waits", async () => {
    openDashboard({ queue: EMPTY_QUEUE });
    expect(await screen.findByText(noNewSigningsWords)).toBeTruthy();
    expect(screen.getByText(noWaitingWords)).toBeTruthy();
    expect(screen.getByText(noChangesWords)).toBeTruthy();
  });
});

describe("position changes", () => {
  it("shows each position flagged, as needing him, with its starts in a row elsewhere, and each removed, muted", async () => {
    openDashboard();
    const changes = await screen.findByRole("region", { name: changesTitle });
    expect(within(changes).getByText(/flagged after 3 starts in a row elsewhere and removed after 6, checked between gameweeks/)).toBeTruthy();

    const flagged = within(changes).getByRole("list", { name: flaggedTitle });
    expect(within(flagged).getByText(WOLTEMADE.fullName)).toBeTruthy();
    expect(within(flagged).getByText(flaggedWords("ST", 4)).className).toContain("text-event");

    const removed = within(changes).getByRole("list", { name: removedTitle });
    expect(removed.textContent).toBe(`Anthony Gordon${removedWords("W")}`);
    expect(removed.className).toContain("text-muted");
  });

  it("with only a removed position, doesn't say none changed", async () => {
    openDashboard({ queue: { ...EMPTY_QUEUE, removed: DATA.queue!.removed } });
    const changes = await screen.findByRole("region", { name: changesTitle });
    expect(within(changes).getByRole("list", { name: removedTitle })).toBeTruthy();
    expect(within(changes).queryByText(noChangesWords)).toBeNull();
  });
});

describe("settings", () => {
  it("approves the club chosen, whole", async () => {
    const app = openDashboard();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: clubLabel }), NEWCASTLE.name);
    await userEvent.click(screen.getByRole("button", { name: approveClubWords }));
    expect(app.admin.approveClub).toHaveBeenCalledExactlyOnceWith(NEWCASTLE.code);
  });

  it("#649 when the club chosen leaves the list, approves the club the menu shows instead", async () => {
    const app = openDashboard();
    await userEvent.selectOptions(await screen.findByRole("combobox", { name: clubLabel }), NEWCASTLE.name);
    const newcastleGone = { ...DATA.queue!, clubs: [LEEDS, ARSENAL] };
    app.admin.useQueue.mockReturnValue(newcastleGone);
    // The fake queue isn't live, so another change on the dashboard has it read the queue again.
    await userEvent.click(screen.getByRole("radio", { name: switchModeWords.countAtOnce }));
    await waitFor(() => expect(app.admin.useQueue).toHaveLastReturnedWith(newcastleGone));

    const menu = screen.getByRole("combobox", { name: clubLabel }) as HTMLSelectElement;
    expect(menu.selectedOptions[0].textContent).toBe(LEEDS.name);
    await userEvent.click(screen.getByRole("button", { name: approveClubWords }));
    expect(app.admin.approveClub).toHaveBeenCalledExactlyOnceWith(LEEDS.code);
  });

  it("shows the thresholds, and saves the ones typed", async () => {
    const app = openDashboard();
    const flagAfter = await screen.findByRole("spinbutton", { name: flagAfterLabel });
    const removeAfter = screen.getByRole("spinbutton", { name: removeAfterLabel });
    expect([flagAfter, removeAfter].map((input) => (input as HTMLInputElement).value)).toEqual(["3", "6"]);

    await userEvent.clear(flagAfter);
    await userEvent.type(flagAfter, "2");
    await userEvent.clear(removeAfter);
    await userEvent.type(removeAfter, "5");
    await userEvent.click(screen.getByRole("button", { name: saveThresholdsWords }));

    expect(app.admin.setChangeThresholds).toHaveBeenCalledExactlyOnceWith({ flagAfter: 2, removeAfter: 5 });
  });

  it("shows why thresholds were refused", async () => {
    const app = openDashboard();
    app.admin.setChangeThresholds.mockResolvedValueOnce(thresholdRefusals.removeAfter);
    await userEvent.click(await screen.findByRole("button", { name: saveThresholdsWords }));
    expect((await screen.findByRole("alert")).textContent).toBe(thresholdRefusals.removeAfter);
  });

  it("shows which way positions from starts are used, and switches to the other way", async () => {
    const app = openDashboard();
    expect((await screen.findByRole("radio", { name: switchModeWords.proposals }) as HTMLInputElement).checked).toBe(true);
    await userEvent.click(screen.getByRole("radio", { name: switchModeWords.countAtOnce }));
    expect(app.admin.setApproveMode).toHaveBeenCalledExactlyOnceWith("countAtOnce");
  });
});

describe("correcting a player", () => {
  const findWoltemade = async () => {
    await userEvent.type(await screen.findByRole("searchbox", { name: findLabel }), WOLTEMADE.name);
    return screen.getByRole("list", { name: foundListLabel });
  };

  it("the search box is described by its hint, for screen readers", async () => {
    openDashboard();
    expect(descriptionOf(await screen.findByRole("searchbox", { name: findLabel }))).toBe(findHint);
  });

  it("shows each position, where it came from, and whether it's confirmed", async () => {
    openDashboard();
    const positions = within(await findWoltemade()).getByRole("list", { name: positionsListLabel(WOLTEMADE.name) });
    expect(within(positions).getAllByRole("listitem").map((item) => item.textContent)).toEqual([
      "ST from his starts, flagged: 4 starts in a row elsewhereRemove",
      "AM from his label, unconfirmedRemove",
    ]);
  });

  it("removes a position, and sets one he hasn't got, SS among them", async () => {
    const app = openDashboard();
    const found = await findWoltemade();
    await userEvent.click(within(found).getByRole("button", { name: removeLabel("CAM", WOLTEMADE.name) }));
    expect(app.admin.removePosition).toHaveBeenCalledExactlyOnceWith(WOLTEMADE.code, "CAM");

    const give = within(found).getByRole("combobox", { name: setLabel(WOLTEMADE.name) });
    expect(within(give).queryByRole("option", { name: "ST" })).toBeNull();
    await userEvent.selectOptions(give, "SS");
    await userEvent.click(within(found).getByRole("button", { name: setWords }));
    expect(app.admin.setPosition).toHaveBeenCalledExactlyOnceWith(WOLTEMADE.code, "SS");
    expect(within(found).queryByRole("combobox", { name: unplacedAreaLabel(WOLTEMADE.name) })).toBeNull();
  });

  it("S06.13: the list reads DM, and choosing it saves the stored CDM", async () => {
    const app = openDashboard();
    const found = await findWoltemade();
    const give = within(found).getByRole("combobox", { name: setLabel(WOLTEMADE.name) });
    expect(within(give).queryByRole("option", { name: "CDM" })).toBeNull();
    await userEvent.selectOptions(give, within(give).getByRole("option", { name: "DM" }));
    await userEvent.click(within(found).getByRole("button", { name: setWords }));
    expect(app.admin.setPosition).toHaveBeenCalledExactlyOnceWith(WOLTEMADE.code, "CDM");
  });

  it("#911: sets the area a player no feed has placed counts towards, and clears it", async () => {
    const unplaced = { code: 9, name: "Okafor", fullName: "Chidi Okafor", clubCode: NEWCASTLE.code, positions: [], unplacedArea: "defence" as const };
    const app = openDashboard({ ...DATA, found: [unplaced] });
    await userEvent.type(await screen.findByRole("searchbox", { name: findLabel }), unplaced.name);
    const area = within(screen.getByRole("list", { name: foundListLabel })).getByRole("combobox", { name: unplacedAreaLabel(unplaced.name) });
    expect((area as HTMLSelectElement).value).toBe("defence");
    await userEvent.selectOptions(area, AREA_WORDS.midfield);
    await userEvent.selectOptions(area, noAreaWords);
    expect(app.admin.setUnplacedArea.mock.calls).toEqual([
      [unplaced.code, "midfield"],
      [unplaced.code, null],
    ]);
  });

  it("shows why a change was refused", async () => {
    const app = openDashboard();
    app.admin.approvePlayer.mockResolvedValueOnce(refusals.notAdmin);
    await userEvent.click(await screen.findByRole("button", { name: approveLabel("Barnes") }));
    expect((await screen.findByRole("alert")).textContent).toBe(refusals.notAdmin);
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
    await userEvent.type(await screen.findByRole("searchbox", { name: findLabel }), WOLTEMADE.name);
    expect(within(screen.getByRole("region", { name: findTitle })).getByRole("status").textContent).toBe(searchingWords);
  });
});
